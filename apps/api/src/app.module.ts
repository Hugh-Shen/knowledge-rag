import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  LoggingModule,
} from '@knowledge-rag/config/logging';

import {
  DatabaseModule,
} from '@knowledge-rag/database';

import {
  AppController,
} from './app.controller.js';

import {
  AppService,
} from './app.service.js';

import {
  AppConfigModule,
} from './config/config.module.js';

import {
  HealthModule,
} from './health/health.module.js';

import {
  AuthorizationModule,
} from './common/authorization/authorization.module.js';

import {
  AllExceptionsFilter,
} from './common/filters/all-exceptions.filter.js';

import {
  DocumentsModule,
} from './documents/documents.module.js';

import {
  RetrievalModule,
} from './retrieval/retrieval.module.js';

import {
  GenerationModule,
} from './generation/generation.module.js';

import {
  ConversationModule,
} from './conversations/conversation.module.js';

import {
  TenantsModule,
} from './tenants/tenants.module.js';

import {
  KnowledgeBasesModule,
} from './knowledge-bases/knowledge-bases.module.js';

@Module({
  imports: [
    AppConfigModule,
    LoggingModule,
    
    // API 进程的数据库实例。
    DatabaseModule.forRootAsync({
      imports: [AppConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connectionString:
          configService.getOrThrow<string>('DATABASE_URL'),
      }),
    }),

    HealthModule,
    AuthorizationModule,
    DocumentsModule,
    RetrievalModule,
    GenerationModule,
    ConversationModule,
    TenantsModule,
    KnowledgeBasesModule,
  ],

  controllers: [
    AppController,
  ],

  providers: [
    AppService,
    AllExceptionsFilter,
  ],
})
export class AppModule {}