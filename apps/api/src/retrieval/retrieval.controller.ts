import {
  Body,
  Controller,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiTags,
} from '@nestjs/swagger';

import {
  RetrievalSearchRequestSchema,
} from '@knowledge-rag/contracts';

import type {
  RetrievalSearchRequest,
} from '@knowledge-rag/contracts';

import {
  CurrentTenant,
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
  ZodValidationPipe,
} from '../common/pipes/zod-validation.pipe.js';

import {
  RetrievalService,
} from './retrieval.service.js';

@ApiTags('Retrieval')
@ApiBearerAuth()
@Controller('tenants/:tenantId/retrieval')
@UseGuards(
  JwtAccessGuard,
  TenantMembershipGuard,
)
export class RetrievalController {
  constructor(
    private readonly retrievalService: RetrievalService,
  ) {}

  /**
   * 执行一次完整检索。
   *
   * 用户只提供 Query 和可选的查询时间。
   * 知识库范围完全由服务端解析。
   */
  @Post('search')
  async search(
    @Req()
    request: AuthorizationRequest,

    @CurrentTenant()
    tenant: TenantContext,

    @Body(
      new ZodValidationPipe(
        RetrievalSearchRequestSchema,
      ),
    )
    body: RetrievalSearchRequest,
  ) {
    if (!request.user) {
      throw new UnauthorizedException(
        '请先登录',
      );
    }

    const result = await this.retrievalService.retrieve({
      query: body.query,

      userId: request.user.userId,

      tenant,

      asOf: body.asOf
        ? new Date(body.asOf)
        : undefined,
    });

    /**
     * scopeSnapshot 包含内部审计需要的 KnowledgeBase IDs。
     *
     * 当前诊断 API 不把这些 ID 返回给前端。
     */
    const {
      scopeSnapshot,
      results,
      ...response
    } = result;

    return {
      ...response,

      scope: {
        accessibleKnowledgeBaseCount:
          scopeSnapshot.knowledgeBaseIds.length,

        resolvedAt: scopeSnapshot.resolvedAt,
      },

      results: results.map((result) => {
        const {
          tenantId: _tenantId,
          knowledgeBaseId: _knowledgeBaseId,
          ...document
        } = result.document;

        return {
          ...result,
          document,
        };
      }),
    };
  }
}