import {
  Body,
  Controller,
  Get,
  Post,
  Res,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { RegisterDto } from './dtos/register.dto';
import { ValidateJwtTokenDto } from './dtos/validate-jwt-token.dto';
import { ResendVerificationDto } from './dtos/resend-verification.dto';
import { LoginDto } from './dtos/login.dto';
import { Request, Response } from 'express';
import { User } from '../user/entities/user.entity';
import { LoggedInUserDto } from './dtos/logged-in-user.dto';
import { VerifyAccessTokenGuard } from '@/common/guards/verify-access-token.guard';
import {
  REFRESH_TOKEN_COOKIE_NAME,
  VerifyRefreshTokenGuard,
} from '@/common/guards/verify-refresh-token.guard';
import { ResetPasswordDto } from './dtos/reset-password.dto';
import { ValidateEmailDto } from './dtos/validate-email.dto';
import { UpdateProfileDto } from '../profile/dtos/update-profile.dto';
import { serializeToDto } from '@/common/utils/serialize-to-dto';
import { env } from '@/utils/env';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(@Body() data: RegisterDto) {
    await this.authService.register(data);
    return {
      message:
        'Registration successful! Please check your email for the verification link.',
    };
  }

  @Post('verify-email')
  async verifyEmail(@Body() data: ValidateJwtTokenDto) {
    await this.authService.verifyEmail(data.token);
    return {
      message: 'Email verified successfully!',
    };
  }

  @Post('resend-verification')
  async resendVerificationEmail(@Body() data: ResendVerificationDto) {
    await this.authService.resendVerificationEmail(data);
    return {
      message: 'Verification email resent successfully!',
    };
  }

  @Post('login')
  async login(@Body() data: LoginDto, @Res() res: Response) {
    let result = await this.authService.login(data);
    return res
      .status(200)
      .cookie(REFRESH_TOKEN_COOKIE_NAME, result.refresh_token, {
        httpOnly: true,
        secure: env.NODE_ENV === 'development' ? false : true,
        sameSite: env.NODE_ENV === 'development' ? false : 'strict',
        expires: new Date(Date.now() + env.JWT_REFRESH_TOKEN_EXPIRES_IN),
      })
      .json({
        message: 'Logged in successfully',
        access_token: result.access_token,
        user: serializeToDto(User, result.user),
      });
  }

  // @Get('me')
  // @UseGuards(VerifyAccessTokenGuard)
  // async getLoggedInUserData(@CurrentUser() user: LoggedInUserDto) {
  //   const userData = await this.authService.getLoggedInUserData(user);
  //   return {
  //     user: serializeToDto(User, userData),
  //     message: 'User data retrieved successfully',
  //   };
  // }

  @Post('renew-access-token')
  @UseGuards(VerifyRefreshTokenGuard)
  async generateNewAccessToken(@CurrentUser() user: LoggedInUserDto) {
    const access_token = await this.authService.generateNewAccessToken(user);
    return {
      access_token,
      message: 'Access token generated',
    };
  }

  @Post('logout')
  @UseGuards(VerifyRefreshTokenGuard)
  async logout(
    @CurrentUser() user: LoggedInUserDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.authService.logout(user, req.refresh_token);
    return res
      .status(200)
      .cookie(REFRESH_TOKEN_COOKIE_NAME, null, {
        httpOnly: true,
        secure: env.NODE_ENV === 'development' ? false : true,
        sameSite: env.NODE_ENV === 'development' ? false : 'strict',
        expires: new Date(Date.now() + env.JWT_REFRESH_TOKEN_EXPIRES_IN),
      })
      .json({
        message: 'Logged out successfully',
        access_token: null,
      });
  }

  @Post('forgot-password')
  async sendPasswordResetLink(@Body() data: ValidateEmailDto) {
    await this.authService.sendPasswordResetLink(data.email);
    return {
      message: 'A password reset link will be sent shortly.',
    };
  }

  @Post('reset-password')
  async resetPassword(@Body() data: ResetPasswordDto) {
    await this.authService.resetPassword(data);
    return {
      message: 'Password reset successful',
    };
  }

  // @Post('update-profile')
  // @UseGuards(VerifyAccessTokenGuard)
  // async updateProfile(
  //   @Body() data: UpdateProfileDto,
  //   @CurrentUser() user: LoggedInUserDto,
  // ) {
  //   // const updatedUser = await this.authService.updateProfile(data, user);
  //   // return {
  //   //   user: serializeToDto(User, updatedUser),
  //   //   message: 'Profile updated successfully',
  //   // };
  // }
}
