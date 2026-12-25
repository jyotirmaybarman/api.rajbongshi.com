import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { User } from '@/modules/user/entities/user.entity';

@Entity({ name: 'profiles' })
export class Profile {
  @PrimaryGeneratedColumn('uuid')
  @ApiProperty()
  @Expose()
  id: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  @ApiProperty({ type: () => User })
  @Expose()
  user: User;

  @Column({ nullable: true })
  @ApiProperty()
  @Expose()
  first_name: string;

  @Column({ nullable: true })
  @ApiProperty()
  @Expose()
  last_name: string;

  @Column({ type: 'text', nullable: true })
  @ApiProperty()
  @Expose()
  bio: string;

  @Column({ nullable: true })
  @ApiProperty()
  @Expose()
  avatar: string;

  @Column({ type: 'json', nullable: true })
  @ApiProperty({ description: 'Social links (object with {platform: url})' })
  @Expose()
  social_links: Record<string, string>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
