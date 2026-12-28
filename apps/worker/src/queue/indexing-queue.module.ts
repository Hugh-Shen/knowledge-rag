import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';

import {
  INDEXING_QUEUE_NAME,
} from '@knowledge-rag/contracts';

import {
  parseRedisConnectionUrl,
} from '@knowledge-rag/config/runtime';

import { WorkerConfigModule } from '../config/config.module.js';
import { DocumentIngestionModule } from '../ingestion/document-ingestion.module.js';
import { IndexingJobProcessor } from './indexing-job.processor.js';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [WorkerConfigModule],
      inject: [ConfigService],

      useFactory: (configService: ConfigService) => ({
        connection: {
          ...parseRedisConnectionUrl(
            configService.getOrThrow<string>('REDIS_URL'),
          ),

          // Worker 必须能够持续重连 Redis
          maxRetriesPerRequest: null,
        },
      }),
    }),

    BullModule.registerQueue({
      name: INDEXING_QUEUE_NAME,
    }),
    DocumentIngestionModule,
  ],

  providers: [
    IndexingJobProcessor,
  ],
})
export class IndexingQueueModule {}