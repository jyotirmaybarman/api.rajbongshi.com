import { Inject, MiddlewareConsumer, Module } from '@nestjs/common';
import { MyTypeOrmModule } from './providers/typeorm/my-typeorm.module';
import { UserModule } from 'src/modules/user/user.module';
import { QueueModule } from './providers/queue/queue.module';
import { CacheModule } from '@nestjs/cache-manager';
import KeyvRedis, { RedisClientOptions } from '@keyv/redis';
import { env } from './utils/env';
import { RequestLoggerMiddleware } from './common/middlewares/request-logger.middleware';
import { JwtModule } from '@nestjs/jwt';
import { JwksModule } from './providers/jwks/jwks.module';
import { AuthModule } from './modules/auth/auth.module';
import { OauthModule } from './modules/oauth/oauth.module';
import { ProfileModule } from './modules/profile/profile.module';
import { WinstonLogger } from './utils/winston-logger/winston-logger';

const logger = new WinstonLogger('AppModule');

const options: RedisClientOptions = {
  socket: {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
  },
  username: env.REDIS_USERNAME,
  password: env.REDIS_PASSWORD,
  database: env.REDIS_CACHE_DB,
};

const redisStore = new KeyvRedis(options, {
  throwOnConnectError: true,
  throwOnErrors: true,
});

redisStore.on('error', (err) => {
  logger.error(err);
});

(async () => {
  await redisStore.set('foo', 'bar');
})();

@Module({
  imports: [
    MyTypeOrmModule,
    UserModule,
    QueueModule,
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: () => {
        return {
          stores: [redisStore],
        };
      },
    }),
    JwtModule.register({
      global: true,
    }),
    JwksModule,
    AuthModule,
    OauthModule,
    ProfileModule,
  ],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('*');
  }
}
