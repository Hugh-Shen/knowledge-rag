import {
  Module,
} from '@nestjs/common';

import {
  ConfigService,
} from '@nestjs/config';

import {
  createEmbeddingProvider,
  createRelevanceScorer,
} from '@knowledge-rag/ai';

import type {
  AiProviderName,
} from '@knowledge-rag/ai';

import {
  AppConfigModule,
} from '../config/config.module.js';

import {
  AuthModule,
} from '../auth/auth.module.js';

import {
  AuthorizationModule,
} from '../common/authorization/authorization.module.js';

import {
  EMBEDDING_PROVIDER,
  RELEVANCE_SCORER,
} from './retrieval.tokens.js';

import {
  RetrievalService,
} from './retrieval.service.js';

import {
  ContextAssemblyService,
} from './context-assembly.service.js';

import {
  RetrievalController,
} from './retrieval.controller.js';

@Module({
  imports: [
    AppConfigModule,
    AuthModule,
    AuthorizationModule,
  ],

  controllers: [
    RetrievalController,
  ],

  providers: [
    {
      provide: EMBEDDING_PROVIDER,

      inject: [ConfigService],

      useFactory: (
        configService: ConfigService,
      ) => {
        return createEmbeddingProvider(
          configService.getOrThrow<AiProviderName>(
            'AI_PROVIDER',
          ),

          {
            apiKey: configService.getOrThrow<string>(
              'QWEN_API_KEY',
            ),

            baseURL: configService.getOrThrow<string>(
              'EMBEDDING_BASE_URL',
            ),

            model: configService.getOrThrow<string>(
              'EMBEDDING_MODEL',
            ),

            dimensions:
              configService.getOrThrow<number>(
                'EMBEDDING_DIMENSIONS',
              ),

            sendDimensions:
              configService.getOrThrow<boolean>(
                'EMBEDDING_SEND_DIMENSIONS',
              ),
          },
        );
      },
    },

    {
      provide: RELEVANCE_SCORER,

      inject: [ConfigService],

      useFactory: (
        configService: ConfigService,
      ) => {
        return createRelevanceScorer(
          configService.getOrThrow<AiProviderName>(
            'AI_PROVIDER',
          ),

          {
            apiKey: configService.getOrThrow<string>(
              'DS_API_KEY',
            ),

            baseURL: configService.getOrThrow<string>(
              'GENERATION_BASE_URL',
            ),

            model: configService.getOrThrow<string>(
              'RERANK_MODEL',
            ),
          },
        );
      },
    },

    RetrievalService,

    ContextAssemblyService,
  ],

  exports: [
    RetrievalService,
    ContextAssemblyService,
  ],
})
export class RetrievalModule {}