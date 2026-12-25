import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { User } from '@/modules/user/entities/user.entity';

export enum AuthProvider {
  GOOGLE = 'google',
  FACEBOOK = 'facebook',
  GITHUB = 'github',
  TWITTER = 'twitter',
  INSTAGRAM = 'instagram',
  APPLE = 'apple',
  DISCORD = 'discord',
  SPOTIFY = 'spotify',
}

@Entity({ name: 'providers' })
export class Provider {
  @PrimaryGeneratedColumn('uuid')
  @ApiProperty()
  @Expose()
  id: string;

  @ManyToOne(() => User, (user) => user.id, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  @ApiProperty({ type: () => User })
  @Expose()
  user: User;

  @Column({ type: 'enum', enum: AuthProvider })
  @ApiProperty({ enum: AuthProvider })
  @Expose()
  provider: AuthProvider;

  @Column()
  @ApiProperty({ description: 'Provider-specific user id (eg. Google ID)' })
  @Expose()
  @Index()
  provider_user_id: string;

  @Column({ nullable: true })
  @ApiProperty({ description: 'OAuth access token', required: false })
  @Expose()
  access_token: string;

  @Column({ nullable: true })
  @ApiProperty({ description: 'OAuth refresh token', required: false })
  @Expose()
  refresh_token: string;

  @Column({ type: 'json', nullable: true })
  @ApiProperty({
    description: 'Additional information from provider',
    required: false,
    type: 'string',
  })
  @Expose()
  raw: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
