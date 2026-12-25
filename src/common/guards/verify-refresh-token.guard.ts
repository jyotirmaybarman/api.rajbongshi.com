import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { JwtService } from '@nestjs/jwt';
import { env } from '@/utils/env';
import { LoggedInUserDto } from '@/modules/auth/dtos/logged-in-user.dto';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';

export const REFRESH_TOKEN_COOKIE_NAME = 'refresh_token';

@Injectable()
export class VerifyRefreshTokenGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @Inject(CACHE_MANAGER) private cache: Cache
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const refresh_token = req.cookies[REFRESH_TOKEN_COOKIE_NAME]; 
    
    if (!refresh_token) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    try {
      const user = await this.jwtService.verifyAsync<LoggedInUserDto>(refresh_token, {
        secret: env.JWT_REFRESH_TOKEN_SECRET,
      });
      // check the cache for refresh token sessions
      const found = await this.cache.get(`refresh_token:${user.id}:${refresh_token}`);
      if (!found) {
        throw new UnauthorizedException('Invalid or expired refresh token');
      }
      req.user = user;
      req.refresh_token = refresh_token; // Store the refresh token in request for further use
      return true;
    } catch (e) {      
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }
}
