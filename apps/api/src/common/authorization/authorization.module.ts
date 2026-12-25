
import { Module } from '@nestjs/common';

import { AuthModule } from '../../auth/auth.module.js';

import { TenantMembershipGuard } from '../guards/tenant-membership.guard.js';
import { TenantRolesGuard } from '../guards/tenant-roles.guard.js';
import { KnowledgeBaseAccessGuard } from '../guards/knowledge-base-access.guard.js';
import { KnowledgeBaseRolesGuard } from '../guards/knowledge-base-roles.guard.js';

import { AuthorizationController } from './authorization.controller.js';
import { ConversationAccessGuard } from '../guards/conversation-access.guard.js';

@Module({
  imports: [
    // 复用身份认证模块导出的 JwtAccessGuard。
    AuthModule,
  ],

  controllers: [
    AuthorizationController,
  ],

  providers: [
    TenantMembershipGuard,
    TenantRolesGuard,
    KnowledgeBaseAccessGuard,
    KnowledgeBaseRolesGuard,
    ConversationAccessGuard,
  ],

  exports: [
    TenantMembershipGuard,
    TenantRolesGuard,
    KnowledgeBaseAccessGuard,
    KnowledgeBaseRolesGuard,
    ConversationAccessGuard,
  ],
})
export class AuthorizationModule {}
