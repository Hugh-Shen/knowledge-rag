import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { RequestMethod } from '@nestjs/common';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { setupSwagger } from './config/swagger.config.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  const configService = app.get(ConfigService);

  app.useLogger(app.get(Logger));

  app.useGlobalFilters(
    app.get(AllExceptionsFilter),
  );

  app.setGlobalPrefix('api/v1', {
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