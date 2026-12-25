import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ProfileService } from './profile.service';
import { VerifyAccessTokenGuard } from '@/common/guards/verify-access-token.guard';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { LoggedInUserDto } from '../auth/dtos/logged-in-user.dto';
import { serializeToDto } from '@/common/utils/serialize-to-dto';
import { User } from '../user/entities/user.entity';
import { memoryStorage } from 'multer';
import { FileInterceptor } from '@nestjs/platform-express';
import { UpdateProfileDto } from './dtos/update-profile.dto';

@Controller('profile')
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get('/')
  @UseGuards(VerifyAccessTokenGuard)
  async getProfile(@CurrentUser() user: LoggedInUserDto) {
    const profileData = await this.profileService.getProfile(user);
    if (!profileData) {
      throw new NotFoundException(
        'Profile not created, contact customer support',
      );
    }
    profileData.user = serializeToDto(User, profileData.user);
    return {
      message: 'Profile data retrieved successfully',
      profile: profileData,
    };
  }

  @Patch('/')
  @UseGuards(VerifyAccessTokenGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
    }),
  )
  async updateProfile(
    @UploadedFile() avatar: Express.Multer.File,
    @Body() body: UpdateProfileDto,
    @CurrentUser() user: LoggedInUserDto,
  ) {
    const profile = await this.profileService.updateProfile(
      user,
      body,
      avatar,
    );
    profile.user = serializeToDto(User, profile.user);
    return {
      message: 'Profile updated successfully',
      profile,
    };
  }
}
