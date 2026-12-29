import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { WorkerConfigModule } from '../config/config.module.js';

import {
  EMBEDDING_PROVIDER,
} from './embedding.tokens.js';

import {
  OpenAIEmbeddingProvider,
} from './openai-embedding.provider.js';

@Module({
  imports: [
    WorkerConfigModule,
  ],

  providers: [
    {
      provide: EMBEDDING_PROVIDER,

      inject: [ConfigService],

      useFactory: (
        configService: ConfigService,
      ) => {
        return new OpenAIEmbeddingProvider(
          configService.getOrThrow<string>(
            'OPENAI_API_KEY',
          ),

          configService.getOrThrow<string>(
            'OPENAI_EMBEDDING_MODEL',
          ),
        );
      },
    },
  ],

  exports: [
    EMBEDDING_PROVIDER,
  ],
})
export class EmbeddingModule {}