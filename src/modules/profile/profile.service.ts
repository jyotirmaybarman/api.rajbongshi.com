import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Profile } from './entities/profile.entity';
import { LoggedInUserDto } from '../auth/dtos/logged-in-user.dto';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

@Injectable()
export class ProfileService {
  constructor(
    @InjectRepository(Profile)
    private readonly profileRepository: Repository<Profile>,
  ) {}

  async getProfile(user: LoggedInUserDto) {
    return await this.profileRepository.findOne({
      where: { user: { id: user.id } },
      relations: ['user'],
    });
  }

  async updateProfile(
    user: LoggedInUserDto,
    data: Partial<Profile>,
    avatar?: Express.Multer.File,
  ) {
    const profile = await this.profileRepository.findOne({
      where: { user: { id: user.id } },
      relations: ['user'],
    });

    if (!profile) {
      throw new NotFoundException('Profile not found');
    }

    // Update profile fields
    Object.assign(profile, data);

    // Handle avatar upload if provided
    if (avatar) {
      const file_name = randomBytes(16).toString('hex') + avatar.originalname;
      const convertedBuffer = Buffer.from(avatar.buffer);
      const outputPath = join(
        __dirname,
        '..',
        '..',
        '..',
        '..',
        'uploads',
        'images',
        file_name,
      );
      writeFileSync(outputPath, convertedBuffer);
      profile.avatar = avatar.path; // Assuming avatar.path is the file path
    }

    return await this.profileRepository.save(profile);
  }
}
