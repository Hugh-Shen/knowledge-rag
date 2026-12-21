import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AppConfigModule } from './config/config.module.js';
import { IndexingQueueModule } from './queue/indexing-queue.module.js';
import { IndexingLoggerModule } from './logger/indexing-logger.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';

@Module({
  imports: [
    AppConfigModule, 
    IndexingQueueModule,
    IndexingLoggerModule,
  ],
  controllers: [AppController],
  providers: [AppService, AllExceptionsFilter],
})
export class AppModule {}
