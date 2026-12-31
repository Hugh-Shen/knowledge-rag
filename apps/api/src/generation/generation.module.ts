import {
  Module,
} from '@nestjs/common';

import {
  ConfigService,
} from '@nestjs/config';

import {
  createGenerationProvider,
} from '@knowledge-rag/ai';

import type {
  AiProviderName,
} from '@knowledge-rag/ai';

import {
  AppConfigModule,
} from '../config/config.module.js';

import {
  AuthorizationModule,
} from '../common/authorization/authorization.module.js';

import {
  RetrievalModule,
} from '../retrieval/retrieval.module.js';

import {
  GENERATION_PROVIDER,
} from './generation.tokens.js';

import {
  SourceMappingService,
} from './source-mapping.service.js';

import {
  GenerationService,
} from './generation.service.js';

@Module({
  imports: [
    AppConfigModule,
    AuthorizationModule,
    RetrievalModule,
  ],

  providers: [
    {
      provide: GENERATION_PROVIDER,

      inject: [ConfigService],

      useFactory: (
        configService: ConfigService,
      ) => {
        return createGenerationProvider(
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
              'GENERATION_MODEL',
            ),
          },
        );
      },
    },

    SourceMappingService,

    GenerationService,
  ],

  exports: [
    GenerationService,
  ],
})
export class GenerationModule {}