import { Injectable, BadRequestException, Inject } from '@nestjs/common';
import {
  AppOauthTokenResponse,
  AppOauthUserInfo,
  oauthProviders,
} from './providers';
import { UserService } from '../user/user.service';
import { InjectRepository } from '@nestjs/typeorm';
import { AuthProvider, Provider } from './entities/provider.entity';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { env } from '@/utils/env';
import { WinstonLogger } from '@/utils/winston-logger/winston-logger';
import * as ms from 'ms';

@Injectable()
export class OauthService {
  private logger = new WinstonLogger(OauthService.name);
  constructor(
    private readonly userService: UserService,
    @InjectRepository(Provider)
    private readonly providerRepository: Repository<Provider>,
    private readonly jwt: JwtService,
    @Inject(CACHE_MANAGER) private cache: Cache,
  ) {}

  getAuthUrl(provider: string): string {
    const prov = oauthProviders[provider];
    if (!prov) throw new BadRequestException('Unsupported provider');
    return prov.getAuthUrl();
  }

  async handleCallback(provider: string, code: string) {
    try {
      const prov = oauthProviders[provider];
      if (!prov) throw new BadRequestException('Unsupported provider');
      let tokens: AppOauthTokenResponse, user_info: AppOauthUserInfo;
      try {
        tokens = await prov.getTokens(code);
      } catch (error) {
        this.logger.error(error);
        throw new BadRequestException();
      }

      try {
        user_info = await prov.getUserInfo(tokens);
      } catch (error) {
        this.logger.error(error);
        throw new BadRequestException();
      }
      let user = await this.userService.getUserByEmail(user_info.email);
      const name = this.splitName(user_info.name);
      if (!user) {
        user = await this.userService.createUser({
          email: user_info.email,
          password: null,
          is_verified: true,
          profile: {
            first_name: name.first_name,
            last_name: name.last_name,
            avatar: user_info.avatar,
          },
        });
        const providerRecord = this.providerRepository.create({
          user,
          provider: AuthProvider[provider.toUpperCase()],
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
          provider_user_id: user_info.id,
          raw: user_info.raw,
        });
        await this.providerRepository.save(providerRecord);
      }

      // generate access token
      const access_token = this.jwt.sign(
        { email: user.email, id: user.id, role: user.role },
        {
          secret: env.JWT_ACCESS_TOKEN_SECRET,
          expiresIn: ms(env.JWT_ACCESS_TOKEN_EXPIRES_IN),
        },
      );
      // generate refresh token
      const refresh_token = this.jwt.sign(
        { email: user.email, id: user.id, role: user.role },
        {
          secret: env.JWT_REFRESH_TOKEN_SECRET,
          expiresIn: ms(env.JWT_REFRESH_TOKEN_EXPIRES_IN),
        },
      );

      // store refresh token in cache
      await this.cache.set(
        `refresh_token:${user.id}:${refresh_token}`,
        1,
        env.JWT_REFRESH_TOKEN_EXPIRES_IN,
      );

      return {
        access_token,
        refresh_token,
        user,
      };
    } catch (error) {
      this.logger.error(error);
      return null;
    }
  }

  splitName(full_name: string): { first_name: string; last_name: string } {
    const trimmed = (full_name || '').trim();
    if (!trimmed) {
      return { first_name: '', last_name: '' };
    }
    const parts = trimmed.split(/\s+/);
    if (parts.length === 1) {
      return { first_name: parts[0], last_name: '' };
    }
    return {
      first_name: parts[0],
      last_name: parts.slice(1).join(' '),
    };
  }
}
