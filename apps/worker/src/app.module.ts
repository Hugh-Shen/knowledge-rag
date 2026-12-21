import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { WorkerConfigModule } from './config/config.module.js';
import { IndexingQueueModule } from './queue/indexing-queue.module.js';
import { IndexingLoggerModule } from './logger/indexing-logger.module.js';


@Module({
  imports: [
    WorkerConfigModule, 
    IndexingQueueModule,
    IndexingLoggerModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
