import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  LocalFileStorage,
  OBJECT_STORAGE,
} from '@knowledge-rag/storage';

import { WorkerConfigModule } from '../config/config.module.js';

@Module({
  imports: [
    WorkerConfigModule,
  ],

  providers: [
    {
      provide: OBJECT_STORAGE,

      inject: [ConfigService],

      useFactory: (configService: ConfigService) => {
        return new LocalFileStorage(
          configService.getOrThrow<string>('STORAGE_ROOT'),
        );
      },
    },
  ],

  exports: [
    OBJECT_STORAGE,
  ],
})
export class WorkerStorageModule {}