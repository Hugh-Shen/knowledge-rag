import { Global, Module } from '@nestjs/common';

import type {
  DynamicModule,
  FactoryProvider,
  ModuleMetadata,
} from '@nestjs/common';

import type { DatabaseClientOptions } from './client.js';

import { DATABASE_CLIENT_OPTIONS } from './tokens.js';
import { PrismaService } from './prisma.service.js';
import { UserRepository } from './repositories/user.repository.js';
import { AuthorizationRepository } from './repositories/authorization.repository.js';
import { ConversationRepository } from './repositories/conversation.repository.js';
import { DocumentRepository } from './repositories/document.repository.js';
import { DocumentIngestionRepository } from './repositories/document-ingestion.repository.js';
import { VectorRepository } from './repositories/vector.repository.js';
import { ContextRepository } from './repositories/context.repository.js';
import { InvitationRepository } from './repositories/invitation.repository.js';
import { KnowledgeBaseRepository } from './repositories/knowledge-base.repository.js';
import { TenantMemberRepository } from './repositories/tenant-member.repository.js';

/**
 * DatabaseModule 的异步注册配置。
 *
 * 不直接依赖 @nestjs/config。
 * 由 API 或 Worker 自己提供配置来源。
 */
export interface DatabaseModuleAsyncOptions {
  imports?: ModuleMetadata['imports'];

  inject?: FactoryProvider['inject'];

  useFactory: NonNullable<FactoryProvider['useFactory']>;
}

/**
 * 数据库基础设施模块。
 *
 * 每个 NestJS 应用进程只注册一次。
 */
@Global()
@Module({})
export class DatabaseModule {
  static forRootAsync(
    options: DatabaseModuleAsyncOptions,
  ): DynamicModule {
    const optionsProvider: FactoryProvider = {
      provide: DATABASE_CLIENT_OPTIONS,

      inject: options.inject ?? [],

      useFactory: options.useFactory,
    };

    return {
      module: DatabaseModule,

      imports: options.imports ?? [],

      providers: [
        optionsProvider,
        PrismaService,
        UserRepository,
        AuthorizationRepository,
        ConversationRepository,
        DocumentRepository, 
        DocumentIngestionRepository,
        VectorRepository,
        ContextRepository,
        InvitationRepository,
        KnowledgeBaseRepository,
        TenantMemberRepository,
      ],

      exports: [
        PrismaService,
        UserRepository,
        AuthorizationRepository,
        ConversationRepository,
        DocumentRepository, 
        DocumentIngestionRepository,
        VectorRepository,
        ContextRepository,
        InvitationRepository,
        KnowledgeBaseRepository,
        TenantMemberRepository,
      ],
    };
  }
}