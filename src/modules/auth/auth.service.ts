import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RegisterDto } from './dtos/register.dto';
import { UserService } from '../user/user.service';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { env } from '@/utils/env';
import { QueueService } from '@/providers/queue/lib/queue.service';
import { ResendVerificationDto } from './dtos/resend-verification.dto';
import { LoginDto } from './dtos/login.dto';
import { LoggedInUserDto } from './dtos/logged-in-user.dto';
import { ResetPasswordDto } from './dtos/reset-password.dto';
import { UpdateProfileDto } from '../profile/dtos/update-profile.dto';
import * as ms from 'ms';

@Injectable()
export class AuthService {
  constructor(
    private userService: UserService,
    private readonly jwt: JwtService,
    @Inject(CACHE_MANAGER) private cache: Cache,
    private readonly queueService: QueueService,
  ) {}

  async register(data: RegisterDto) {
    let user = await this.userService.getUserByEmail(data.email);
    if (user) throw new BadRequestException('Email address already in use');

    // hash password with bcrypt
    data.password = await bcrypt.hash(data.password, 13);

    user = await this.userService.createUser({
      email: data.email,
      password: data.password,
      profile: {
        first_name: '',
      },
    });

    // generate email verification token
    const emailVerificationToken = this.jwt.sign(
      { email: user.email, id: user.id },
      {
        secret: env.JWT_EMAIL_VERIFICATION_SECRET,
        expiresIn: ms(env.JWT_EMAIL_VERIFICATION_EXPIRES_IN),
      },
    );

    // Update user with verification token
    await this.userService.updateUser(user.id, {
      verification_token: emailVerificationToken,
    });

    // Add job to queue to send verification email
    this.queueService.addJob({
      task: 'sendVerificationEmail',
      payload: {
        email: user.email,
        token: emailVerificationToken,
      },
    });

    return true;
  }

  async verifyEmail(verification_token: string) {
    let payload: { email?: string };
    try {
      payload = await this.jwt.verifyAsync(verification_token, {
        secret: env.JWT_EMAIL_VERIFICATION_SECRET,
      });
    } catch (error) {
      throw new BadRequestException('invalid verification token');
    }
    if (!payload?.email) {
      throw new BadRequestException('invalid verification token');
    }
    // Proceed with email verification logic
    const user = await this.userService.getUserByEmail(payload.email);
    if (!user) {
      throw new BadRequestException('user not found');
    }
    if (user.is_verified) {
      throw new BadRequestException('email already verified');
    }
    await this.userService.updateUser(user.id, {
      is_verified: true,
      verification_token: null,
    });

    return true;
  }

  async resendVerificationEmail(data: ResendVerificationDto) {
    const user = await this.userService.getUserByEmail(data.email);
    if (!user) {
      throw new BadRequestException('user not found');
    }
    if (user.is_verified) {
      return false;
    }

    // generate email verification token
    const emailVerificationToken = this.jwt.sign(
      { email: user.email, id: user.id },
      {
        secret: env.JWT_EMAIL_VERIFICATION_SECRET,
        expiresIn: ms(env.JWT_EMAIL_VERIFICATION_EXPIRES_IN),
      },
    );

    // Update user with new verification token
    await this.userService.updateUser(user.id, {
      verification_token: emailVerificationToken,
    });

    // Add job to queue to send verification email
    this.queueService.addJob({
      task: 'sendVerificationEmail',
      payload: {
        email: user.email,
        token: emailVerificationToken,
      },
    });

    return true;
  }

  async login(data: LoginDto) {
    const user = await this.userService.getVerifiedUserByEmail(data.email);
    if (!user) throw new BadRequestException('invalid username or password');
    if (user.password === null)
      throw new BadRequestException(
        'You must reset password before logging in',
      );
    const isPasswordValid = await bcrypt.compare(data.password, user.password);
    if (!isPasswordValid)
      throw new BadRequestException('invalid username or password');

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
  }

  async generateNewAccessToken(user: LoggedInUserDto) {
    const access_token = this.jwt.sign(
      { email: user.email, id: user.id, role: user.role },
      {
        secret: env.JWT_ACCESS_TOKEN_SECRET,
        expiresIn: ms(env.JWT_ACCESS_TOKEN_EXPIRES_IN),
      },
    );

    return access_token;
  }

  async logout(user: LoggedInUserDto, refresh_token: string) {
    // Invalidate all refresh tokens for the user
    await this.cache.del(`refresh_token:${user.id}:${refresh_token}`);
    return true;
  }

  async sendPasswordResetLink(email: string) {
    const user = await this.userService.getUserByEmail(email);

    if (!user) return false;

    const reset_token = this.jwt.sign(
      {
        email: user.email,
      },
      {
        secret: env.JWT_PASSWORD_RESET_SECRET,
        expiresIn: ms(env.JWT_PASSWORD_RESET_EXPIRES_IN),
      },
    );

    // Update user with reset token
    await this.userService.updateUser(user.id, {
      reset_token,
    });

    // Add job to queue to send password reset email
    this.queueService.addJob({
      task: 'sendResetPasswordEmail',
      payload: {
        email: user.email,
        token: reset_token,
      },
    });

    return true;
  }

  async resetPassword(data: ResetPasswordDto) {
    let valid_token: any;
    try {
      valid_token = await this.jwt.verifyAsync(data.token, {
        secret: env.JWT_PASSWORD_RESET_SECRET,
      });
    } catch (e) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    if (!valid_token?.email) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const user = await this.userService.getUserByEmail(valid_token.email);
    if (!user) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    if (user.reset_token !== data.token) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const hashed_password = await bcrypt.hash(data.password, 13);

    // Adapt update to your actual UserService API; shown here with TypeORM's update().
    await this.userService.updateUser(user.id, {
      password: hashed_password,
      reset_token: null, // Clear reset token after use
    });

    // Invalidate sessions (if your session keys are different, adapt accordingly)
    const refreshTokens = await this.cache.get<string[]>(
      `refresh_tokens:${user.id}:*`,
    );
    if (refreshTokens) {
      for (const token of refreshTokens) {
        await this.cache.del(token);
      }
    }

    return true;
  }
}
