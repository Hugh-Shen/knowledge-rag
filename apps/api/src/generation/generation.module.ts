import {
  Module,
} from '@nestjs/common';

import {
  ConfigService,
} from '@nestjs/config';

import {
  OpenAIGenerationProvider,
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
        return new OpenAIGenerationProvider(
          configService.getOrThrow<string>(
            'OPENAI_API_KEY',
          ),

          configService.getOrThrow<string>(
            'OPENAI_GENERATION_MODEL',
          ),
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