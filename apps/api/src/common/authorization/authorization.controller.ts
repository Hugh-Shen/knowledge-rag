
import {
  Controller,
  Get,
  UseGuards,
} from '@nestjs/common';

import { JwtAccessGuard } from '../guards/jwt-access.guard.js';
import { TenantMembershipGuard } from '../guards/tenant-membership.guard.js';
import { KnowledgeBaseAccessGuard } from '../guards/knowledge-base-access.guard.js';
import { ConversationAccessGuard } from '../guards/conversation-access.guard.js';

import {
  CurrentTenant,
  CurrentKnowledgeBase,
  CurrentConversation,
} from './authorization.decorators.js';

import type {
  TenantContext,
  KnowledgeBaseContext,
  ConversationContext,
} from './authorization.types.js';


@Controller('tenants/:tenantId')
export class AuthorizationController {
  /**
   * 查询当前用户在目标租户中的授权上下文。
   *
   * 需要：
   * 1. 有效 Access Token。
   * 2. 有效 TenantMembership。
   */
  @Get('access')
  @UseGuards(
    JwtAccessGuard,
    TenantMembershipGuard,
  )
  getTenantAccess(
    @CurrentTenant()
    tenant: TenantContext,
  ) {
    return {
      tenant,
    };
  }

  /**
   * 查询当前用户在目标知识库中的授权上下文。
   *
   * 需要：
   * 1. 有效 Access Token。
   * 2. 有效 TenantMembership。
   * 3. 知识库属于当前租户且处于 ACTIVE 状态。
   * 4. 用户拥有知识库成员关系，或者是租户管理员。
   */
  @Get('knowledge-bases/:knowledgeBaseId/access')
  @UseGuards(
    JwtAccessGuard,
    TenantMembershipGuard,
    KnowledgeBaseAccessGuard,
  )
  getKnowledgeBaseAccess(
    @CurrentKnowledgeBase()
    knowledgeBase: KnowledgeBaseContext,
  ) {
    return {
      knowledgeBase,
    };
  }

  /**
   * 查询当前用户拥有的会话访问上下文。
   *
   * 需要：
   * 1. 有效 Access Token。
   * 2. 有效 TenantMembership。
   * 3. Conversation 属于当前用户和当前租户。
   * 4. Conversation 没有被软删除。
   */
  @Get('conversations/:conversationId/access')
  @UseGuards(
    JwtAccessGuard,
    TenantMembershipGuard,
    ConversationAccessGuard,
  )
  getConversationAccess(
    @CurrentConversation()
    conversation: ConversationContext,
  ) {
    return {
      conversation,
    };
  }
}
