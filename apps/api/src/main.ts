import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { RequestMethod } from '@nestjs/common';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { setupSwagger } from './config/swagger.config.js';
import { API_GLOBAL_PREFIX } from './config/api-routing.constants.js';
import cookieParser from 'cookie-parser';

const getCorsOptions = (configService: ConfigService) => {
  return {
    origin: configService.getOrThrow<string>('WEB_ORIGIN'),
    credentials: true,
    methods: [
      'GET',
      'POST',
      'PATCH',
      'DELETE',
      'OPTIONS',
    ],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Idempotency-Key',
    ],
  };
};

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  const configService = app.get(ConfigService);

  app.useLogger(app.get(Logger));
  // 解析 HTTP Cookie。
  app.use(cookieParser());

  // 只允许配置中的前端 Origin 访问 API。 
  // credentials=true 允许浏览器在请求中携带 HttpOnly Cookie。
  app.enableCors(getCorsOptions(configService));

  app.useGlobalFilters(
    app.get(AllExceptionsFilter),
  );

  app.setGlobalPrefix(API_GLOBAL_PREFIX, {
    exclude: [
      {
        path: 'health/live',
        method: RequestMethod.GET,
      },
      {
        path: 'health/ready',
        method: RequestMethod.GET,
      },
    ],
  });

  setupSwagger(
    app,
    configService.getOrThrow<string>('NODE_ENV'),
  );

  app.enableShutdownHooks();

  await app.listen(
    configService.getOrThrow<number>('PORT'),
  );
}

await bootstrap();