import { Profile } from '@/modules/profile/entities/profile.entity';
import { Provider } from '@/modules/oauth/entities/provider.entity';
import { ApiProperty } from '@nestjs/swagger';
import { Exclude, Expose } from 'class-transformer';
import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  OneToOne,
} from 'typeorm';

export enum UserRole {
  USER = 'user',
  SUPERADMIN = 'superadmin',
}

@Entity({ name: 'users' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  @ApiProperty()
  @Expose()
  id: string;

  @Column({ unique: true })
  @ApiProperty()
  @Expose()
  email: string;

  @Column({ nullable: true, default: null })
  @Exclude()
  password: string;

  @Column({ nullable: true, default: null })
  @Exclude()
  verification_token: string;

  @Column({ nullable: true, default: null })
  @Exclude()
  reset_token: string;

  @Column({ type: 'boolean', default: false })
  @ApiProperty()
  @Expose()
  is_verified: boolean;

  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.USER,
  })
  @ApiProperty()
  @Expose()
  role: UserRole;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToOne(() => Profile, (profile) => profile.user, { cascade: true })
  profile: Profile;

  @OneToMany(() => Provider, (provider) => provider.user)
  providers: Provider[];
}
