import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { JwtService } from '@nestjs/jwt';
import { env } from '@/utils/env';
import { LoggedInUserDto } from '@/modules/auth/dtos/logged-in-user.dto';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';

@Injectable()
export class VerifyAccessTokenGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @Inject(CACHE_MANAGER) private cache: Cache
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const authHeader = req.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    const access_token = authHeader.split(" ")[1];

    try {
      const user = await this.jwtService.verifyAsync<LoggedInUserDto>(access_token, {
        secret: env.JWT_ACCESS_TOKEN_SECRET,
      });
      // Attach payload to request for downstream use (optional)
      req.user = user;
      return true;
    } catch (e) {
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }
}
