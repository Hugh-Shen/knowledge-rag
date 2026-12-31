import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { WorkerConfigModule } from '../config/config.module.js';

import {
  EMBEDDING_PROVIDER,
} from './embedding.tokens.js';

import {
  createEmbeddingProvider,
} from '@knowledge-rag/ai';

import type {
  AiProviderName,
} from '@knowledge-rag/ai';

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
        const baseURL =
          configService.get<string>('OPENAI_BASE_URL');

        return createEmbeddingProvider(
          configService.getOrThrow<AiProviderName>(
            'AI_PROVIDER',
          ),

          {
            apiKey: configService.getOrThrow<string>(
              'OPENAI_API_KEY',
            ),

            model: configService.getOrThrow<string>(
              'OPENAI_EMBEDDING_MODEL',
            ),

            dimensions:
              configService.getOrThrow<number>(
                'OPENAI_EMBEDDING_DIMENSIONS',
              ),

            ...(baseURL ? { baseURL } : {}),
          },
        );
      },
    },
  ],

  exports: [
    EMBEDDING_PROVIDER,
  ],
})
export class EmbeddingModule {}