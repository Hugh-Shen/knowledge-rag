import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiTags,
} from '@nestjs/swagger';

import {
  AddKnowledgeBaseMemberRequestSchema,
  UpdateKnowledgeBaseMemberRoleRequestSchema,
} from '@knowledge-rag/contracts';

import type {
  AddKnowledgeBaseMemberRequest,
  UpdateKnowledgeBaseMemberRoleRequest,
} from '@knowledge-rag/contracts';

import {
  CurrentKnowledgeBase,
  KnowledgeBaseRoles,
} from '../common/authorization/authorization.decorators.js';

import type {
  KnowledgeBaseContext,
} from '../common/authorization/authorization.types.js';

import {
  JwtAccessGuard,
} from '../common/guards/jwt-access.guard.js';

import {
  TenantMembershipGuard,
} from '../common/guards/tenant-membership.guard.js';

import {
  KnowledgeBaseAccessGuard,
} from '../common/guards/knowledge-base-access.guard.js';

import {
  KnowledgeBaseRolesGuard,
} from '../common/guards/knowledge-base-roles.guard.js';

import {
  ZodValidationPipe,
} from '../common/pipes/zod-validation.pipe.js';

import {
  KnowledgeBaseMembersService,
} from './knowledge-base-members.service.js';

/**
 * 知识库成员管理。
 *
 * 访问权限：
 * - Tenant OWNER / ADMIN：拥有当前租户下所有知识库的管理权限。
 * - KnowledgeBase ADMIN：可以管理当前知识库的普通成员，
 *   但不能授予或撤销 ADMIN 权限。
 *
 * 精细的角色分配规则在 Service 中执行，
 * Guard 只负责区分「可管理成员」与「普通成员」。
 */
@ApiTags('KnowledgeBaseMembers')
@ApiBearerAuth()
@Controller(
  'tenants/:tenantId/knowledge-bases/:knowledgeBaseId/members',
)
@UseGuards(
  JwtAccessGuard,
  TenantMembershipGuard,
  KnowledgeBaseAccessGuard,
  KnowledgeBaseRolesGuard,
)
export class KnowledgeBaseMembersController {
  constructor(
    private readonly knowledgeBaseMembersService:
      KnowledgeBaseMembersService,
  ) {}

  /**
   * 知识库成员列表。
   */
  @Get()
  @KnowledgeBaseRoles('ADMIN')
  listMembers(
    @CurrentKnowledgeBase()
    knowledgeBase: KnowledgeBaseContext,
  ) {
    return this.knowledgeBaseMembersService.listMembers({
      knowledgeBase,
    });
  }

  /**
   * 添加知识库成员。
   */
  @Post()
  @KnowledgeBaseRoles('ADMIN')
  addMember(
    @CurrentKnowledgeBase()
    knowledgeBase: KnowledgeBaseContext,

    @Body(
      new ZodValidationPipe(
        AddKnowledgeBaseMemberRequestSchema,
      ),
    )
    body: AddKnowledgeBaseMemberRequest,
  ) {
    return this.knowledgeBaseMembersService.addMember({
      knowledgeBase,
      userId: body.userId,
      role: body.role,
    });
  }

  /**
   * 修改知识库成员角色。
   */
  @Patch(':userId')
  @KnowledgeBaseRoles('ADMIN')
  updateMemberRole(
    @CurrentKnowledgeBase()
    knowledgeBase: KnowledgeBaseContext,

    @Param('userId', ParseUUIDPipe)
    userId: string,

    @Body(
      new ZodValidationPipe(
        UpdateKnowledgeBaseMemberRoleRequestSchema,
      ),
    )
    body: UpdateKnowledgeBaseMemberRoleRequest,
  ) {
    return this.knowledgeBaseMembersService.updateMemberRole(
      {
        knowledgeBase,
        userId,
        role: body.role,
      },
    );
  }

  /**
   * 移除知识库成员。
   */
  @Delete(':userId')
  @KnowledgeBaseRoles('ADMIN')
  removeMember(
    @CurrentKnowledgeBase()
    knowledgeBase: KnowledgeBaseContext,

    @Param('userId', ParseUUIDPipe)
    userId: string,
  ) {
    return this.knowledgeBaseMembersService.removeMember({
      knowledgeBase,
      userId,
    });
  }
}
