import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  LocalFileStorage,
  OBJECT_STORAGE,
} from '@knowledge-rag/storage';

import { AppConfigModule } from '../config/config.module.js';

@Module({
  imports: [AppConfigModule],

  providers: [
    {
      provide: OBJECT_STORAGE,

      inject: [ConfigService],

      useFactory: (configService: ConfigService) => {
        const rootDirectory =
          configService.getOrThrow<string>('STORAGE_ROOT');

        return new LocalFileStorage(rootDirectory);
      },
    },
  ],

  exports: [OBJECT_STORAGE],
})
export class StorageModule {}