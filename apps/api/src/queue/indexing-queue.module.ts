import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';

import { INDEXING_QUEUE_NAME } from '@knowledge-rag/contracts';
import { parseRedisConnectionUrl } from '@knowledge-rag/config/runtime';

import { AppConfigModule } from '../config/config.module.js';
import { IndexingQueueService } from './indexing-queue.service.js';
import { QueueSmokeTestController } from './queue-smoke-test.controller.js';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [AppConfigModule],
      inject: [ConfigService],

      useFactory: (configService: ConfigService) => ({
        connection: {
          ...parseRedisConnectionUrl(
            configService.getOrThrow<string>('REDIS_URL'),
          ),

          // API 是生产者，连接失败时尽快返回错误
          maxRetriesPerRequest: 1,
        },
      }),
    }),

    BullModule.registerQueue({
      name: INDEXING_QUEUE_NAME,

      defaultJobOptions: {
        // 最多执行三次
        attempts: 3,

        // 指数退避，初始延迟 2 秒
        backoff: {
          type: 'exponential',
          delay: 2_000,
        },

        // 成功任务保留一小时，最多保留 5000 条
        removeOnComplete: {
          age: 60 * 60,
          count: 5_000,
        },

        // 失败任务保留七天，最多保留 20000 条
        removeOnFail: {
          age: 7 * 24 * 60 * 60,
          count: 20_000,
        },

        stackTraceLimit: 20,
      },
    }),
  ],

  controllers: [QueueSmokeTestController],

  providers: [IndexingQueueService],

  exports: [IndexingQueueService, BullModule],
})
export class IndexingQueueModule {}