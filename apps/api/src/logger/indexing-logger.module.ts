import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { createPinoOptions } from '@knowledge-rag/config/logging';

@Module({
  imports: [ LoggerModule.forRootAsync({
    inject: [ConfigService],
    useFactory: (configService: ConfigService) => createPinoOptions(configService.getOrThrow<string>('NODE_ENV')),
  })],
})
export class IndexingLoggerModule {}
