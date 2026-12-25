import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  BadRequestException,
  Post,
  Body,
} from '@nestjs/common';
import { OauthService } from './oauth.service';
import { Response } from 'express';
import { REFRESH_TOKEN_COOKIE_NAME } from '@/common/guards/verify-refresh-token.guard';
import { env } from '@/utils/env';
import { User } from '../user/entities/user.entity';
import { serializeToDto } from '@/common/utils/serialize-to-dto';

@Controller('oauth')
export class OauthController {
  constructor(private readonly oauthService: OauthService) {}

  @Get(':provider')
  async oauthLogin(@Param('provider') provider: string, @Res() res: Response) {
    const url = this.oauthService.getAuthUrl(provider);
    return res.redirect(url);
  }

  @Post(':provider/callback')
  async oauthCallback(
    @Param('provider') provider: string,
    @Body('code') code: string,
    @Res() res: Response,
  ) {
    if (!code) throw new BadRequestException('No code received from provider');
    const data = await this.oauthService.handleCallback(provider, code);
    if (!data) throw new BadRequestException();

    // Find or create your user, sign JWT/session, etc. Here’s just demo output:
    return res
      .status(200)
      .cookie(REFRESH_TOKEN_COOKIE_NAME, data.refresh_token, {
        httpOnly: true,
        secure: env.NODE_ENV === 'development' ? false : true,
        sameSite: env.NODE_ENV === 'development' ? false : 'strict',
        expires: new Date(Date.now() + env.JWT_REFRESH_TOKEN_EXPIRES_IN),
      })
      .json({
        message: 'Logged in successfully',
        access_token: data.access_token,
        user: serializeToDto(User, data.user),
      });
  }
}
