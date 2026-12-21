import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';

import { createPinoOptions, type LogLevel } from './pino-options.js';

@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ConfigService],

      useFactory: (configService: ConfigService) => {
        const nodeEnv = configService.getOrThrow<string>('NODE_ENV');
        const logLevel = configService.getOrThrow<LogLevel>('LOG_LEVEL');

        return createPinoOptions(nodeEnv, logLevel);
      },
    }),
  ],
  exports: [LoggerModule],
})
export class LoggingModule {}