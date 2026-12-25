import { UserRole } from '@/modules/user/entities/user.entity';
import { IsEmail, IsIn, IsString } from 'class-validator';

export class LoggedInUserDto {
  @IsString()
  id: string;

  @IsString()
  @IsEmail()
  email: string;

  @IsIn(Object.values(UserRole))
  @IsString()
  role: UserRole;
}
