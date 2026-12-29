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

import {
  ContextAssemblyService,
} from './context-assembly.service.js';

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

    private readonly contextAssemblyService: ContextAssemblyService,
  ) {}

  /**
   * 执行 Retrieval Pipeline。
   *
   * 用于独立观察向量召回、Reranker 评分和版本有效性。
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

  /**
   * 执行 Retrieval + Context Assembly。
   *
   * 前端只提供 Query 和可选的业务查询时间。
   * 不接受 Chunk、Document 或 KnowledgeBase IDs。
   */
  @Post('context')
  async assembleContext(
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

    const context =
      await this.contextAssemblyService.retrieveAndAssemble({
        query: body.query,

        userId: request.user.userId,

        tenant,

        asOf: body.asOf
          ? new Date(body.asOf)
          : undefined,
      });

    /**
     * 不将内部授权快照和原始 Source Mapping
     * 直接暴露为前端的引用接口。
     *
     * 后续真正的引用展示由 SourceMappingService 负责。
     */
    const {
      scopeSnapshot,
      sourceMappings: _sourceMappings,
      ...response
    } = context;

    return {
      ...response,

      scope: {
        accessibleKnowledgeBaseCount:
          scopeSnapshot.knowledgeBaseIds.length,

        resolvedAt: scopeSnapshot.resolvedAt,
      },
    };
  }
}