import { Module } from '@nestjs/common';
import { OauthService } from './oauth.service';
import { OauthController } from './oauth.controller';
import { UserService } from '../user/user.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../user/entities/user.entity';
import { Provider } from './entities/provider.entity';

@Module({
  imports: [TypeOrmModule.forFeature([User, Provider])],
  providers: [OauthService, UserService],
  controllers: [OauthController],
})
export class OauthModule {}
