import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiTags,
} from '@nestjs/swagger';

import {
  CurrentTenant,
  TenantRoles,
} from '../common/authorization/authorization.decorators.js';

import type {
  AuthorizationRequest,
  TenantContext,
} from '../common/authorization/authorization.types.js';

import {
  JwtAccessGuard,
} from '../common/guards/jwt-access.guard.js';

import {
  TenantMembershipGuard,
} from '../common/guards/tenant-membership.guard.js';

import {
  TenantRolesGuard,
} from '../common/guards/tenant-roles.guard.js';

import {
  ZodValidationPipe,
} from '../common/pipes/zod-validation.pipe.js';

import {
  CreateInvitationRequestSchema,
  CreateKnowledgeBaseRequestSchema,
} from '@knowledge-rag/contracts';

import type {
  CreateInvitationRequest,
  CreateKnowledgeBaseRequest,
  KnowledgeBaseCapability,
} from '@knowledge-rag/contracts';

import {
  TenantsService,
} from './tenants.service.js';

@ApiTags('Tenants')
@ApiBearerAuth()
@Controller('tenants')
@UseGuards(JwtAccessGuard)
export class TenantsController {
  constructor(
    private readonly tenantsService: TenantsService,
  ) {}

  private getUserId(request: AuthorizationRequest): string {
    if (!request.user) {
      throw new UnauthorizedException('请先登录');
    }

    return request.user.userId;
  }

  /**
   * 解析 knowledge-bases 列表的访问能力参数。
   *
   * 缺省为 read，未知取值直接报错，
   * 避免拼错的参数被静默当成只读查询。
   */
  private parseCapability(
    capability?: string,
  ): KnowledgeBaseCapability {
    if (capability === undefined || capability === '') {
      return 'read';
    }

    if (capability === 'read' || capability === 'write') {
      return capability;
    }

    throw new BadRequestException(
      'capability 只支持 read 或 write',
    );
  }

  /**
   * 租户下当前用户可访问的知识库列表。
   *
   * capability = 'read'（默认）返回可读取的知识库，用于对话检索范围。
   * capability = 'write' 只返回可写入的知识库，
   * 用户在该知识库只有 VIEWER 角色时不会返回。
   *
   * tenantId 必须通过 TenantMembership 验证，
   * 不能信任前端任意传入的 tenantId。
   */
  @Get(':tenantId/knowledge-bases')
  @UseGuards(TenantMembershipGuard)
  listKnowledgeBases(
    @Req() request: AuthorizationRequest,

    @CurrentTenant()
    tenant: TenantContext,

    @Query('capability')
    capability?: string,
  ) {
    return this.tenantsService.listKnowledgeBases({
      tenant,
      userId: this.getUserId(request),
      capability: this.parseCapability(capability),
    });
  }

  /**
   * 新建知识库。
   *
   * 只有租户 OWNER / ADMIN 可以新建，
   * 成员由后续独立的成员管理接口处理。
   */
  @Post(':tenantId/knowledge-bases')
  @UseGuards(TenantMembershipGuard, TenantRolesGuard)
  @TenantRoles('OWNER', 'ADMIN')
  createKnowledgeBase(
    @CurrentTenant()
    tenant: TenantContext,

    @Body(new ZodValidationPipe(CreateKnowledgeBaseRequestSchema))
    body: CreateKnowledgeBaseRequest,
  ) {
    return this.tenantsService.createKnowledgeBase({
      tenant,
      name: body.name,
      description: body.description,
    });
  }

  /**
   * 生成租户邀请码。
   *
   * 只有租户 OWNER / ADMIN 可以生成，
   * 邀请码在有效期内可以让新用户只读加入该租户。
   */
  @Post(':tenantId/invitations')
  @UseGuards(TenantMembershipGuard, TenantRolesGuard)
  @TenantRoles('OWNER', 'ADMIN')
  createInvitation(
    @Req() request: AuthorizationRequest,

    @CurrentTenant()
    tenant: TenantContext,

    @Body(new ZodValidationPipe(CreateInvitationRequestSchema))
    body: CreateInvitationRequest,
  ) {
    return this.tenantsService.createInvitation({
      tenant,
      userId: this.getUserId(request),
      expiresInDays: body.expiresInDays,
    });
  }
}
