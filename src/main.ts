import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { env } from './utils/env';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import { WinstonLogger } from './utils/winston-logger/winston-logger';
import * as cookieParser from 'cookie-parser';
import { LoggedInUserDto } from './modules/auth/dtos/logged-in-user.dto';

// import Keyv from 'keyv';
// import KeyvRedis, { RedisClientOptions } from '@keyv/redis';

// const redisOptions: RedisClientOptions = {
//   socket: {
//     host: 'localhost', // Hostname of the Redis server
//     port: 63792,        // Port number
//   },
//   username: env.REDIS_USERNAME,
//   password: env.REDIS_PASSWORD,
//   database: env.REDIS_CACHE_DB
// };

// const keyv = new Keyv(new KeyvRedis(redisOptions, {
//   throwOnConnectError: true,
//   throwOnErrors: true
// }));

// keyv.on('error', (err) => {
//   console.error(err);
// });

// (async () => {
//   await keyv.set('foo', 'bar');
// })();

declare global {
  namespace Express {
    interface Request {
      user: LoggedInUserDto;
      refresh_token?: string;
    }
  }
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: new WinstonLogger(), });

  app.use(helmet())
  app.use(cookieParser());

  // Enable Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true
    }),
  );

  // Enable cors
  app.enableCors({
    origin: env.CLIENT_URL,
    credentials: true,
  });

  const config = new DocumentBuilder()
    .setTitle('Title')
    .setDescription('The description')
    .setVersion('1.0')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  await app.listen(env.PORT);
}
bootstrap();
