import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import {
  FileInterceptor,
} from '@nestjs/platform-express';

import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiTags,
} from '@nestjs/swagger';

import type {
  AuthorizationRequest,
} from '../common/authorization/authorization.types.js';

import {
  KnowledgeBaseRoles,
} from '../common/authorization/authorization.decorators.js';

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
  DocumentsService,
} from './documents.service.js';

import {
  MAX_DOCUMENT_UPLOAD_SIZE,
  type UploadedDocumentFile,
} from './document-upload.validator.js';

import type {
  DocumentAccessScope,
} from './documents.types.js';

function getDocumentScope(
  request: AuthorizationRequest,
): DocumentAccessScope {
  const user = request.user;
  const tenant = request.tenantContext;
  const knowledgeBase = request.knowledgeBaseContext;

  if (!user || !tenant || !knowledgeBase) {
    throw new ForbiddenException(
      '尚未建立有效的文档访问上下文',
    );
  }

  if (knowledgeBase.tenantId !== tenant.tenantId) {
    throw new ForbiddenException(
      '租户与知识库上下文不匹配',
    );
  }

  return {
    userId: user.userId,
    tenantId: tenant.tenantId,
    knowledgeBaseId: knowledgeBase.knowledgeBaseId,
  };
}

@ApiTags('Documents')
@ApiBearerAuth()
@Controller(
  'tenants/:tenantId/knowledge-bases/:knowledgeBaseId/documents',
)
@UseGuards(
  JwtAccessGuard,
  TenantMembershipGuard,
  KnowledgeBaseAccessGuard,
)
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
  ) {}

  /**
   * 获取当前知识库下的文档列表。
   *
   * Viewer 也可以读取。
   */
  @Get()
  listDocuments(
    @Req() request: AuthorizationRequest,
    @Query('limit') limit?: string,
  ) {
    return this.documentsService.listDocuments({
      scope: getDocumentScope(request),
      limit: limit === undefined ? undefined : Number(limit),
    });
  }

  /**
   * 获取文档详情和所有版本。
   */
  @Get(':documentId')
  getDocument(
    @Req() request: AuthorizationRequest,
    @Param('documentId', ParseUUIDPipe)
    documentId: string,
  ) {
    return this.documentsService.getDocument({
      scope: getDocumentScope(request),
      documentId,
    });
  }

  /**
   * 上传新文档。
   *
   * 文件字段名称为 file。
   * 必须提供 Idempotency-Key。
   */
  @Post()
  @KnowledgeBaseRoles('ADMIN', 'EDITOR')
  @UseGuards(KnowledgeBaseRolesGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: MAX_DOCUMENT_UPLOAD_SIZE,
        files: 1,
        fields: 0,
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  uploadDocument(
    @Req() request: AuthorizationRequest,
    @UploadedFile() file: UploadedDocumentFile | undefined,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    return this.documentsService.uploadDocument({
      scope: getDocumentScope(request),
      file: file!,
      idempotencyKey,
    });
  }

  /**
   * 上传已有逻辑文档的新版本。
   */
  @Post(':documentId/versions')
  @KnowledgeBaseRoles('ADMIN', 'EDITOR')
  @UseGuards(KnowledgeBaseRolesGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: MAX_DOCUMENT_UPLOAD_SIZE,
        files: 1,
        fields: 0,
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  uploadDocumentVersion(
    @Req() request: AuthorizationRequest,
    @Param('documentId', ParseUUIDPipe)
    documentId: string,
    @UploadedFile() file: UploadedDocumentFile | undefined,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    return this.documentsService.uploadDocumentVersion({
      scope: getDocumentScope(request),
      documentId,
      file: file!,
      idempotencyKey,
    });
  }

  /**
   * 修改文档逻辑名称。
   */
  @Patch(':documentId')
  @KnowledgeBaseRoles('ADMIN', 'EDITOR')
  @UseGuards(KnowledgeBaseRolesGuard)
  renameDocument(
    @Req() request: AuthorizationRequest,
    @Param('documentId', ParseUUIDPipe)
    documentId: string,
    @Body('name') name: unknown,
  ) {
    return this.documentsService.renameDocument({
      scope: getDocumentScope(request),
      documentId,
      name,
    });
  }

  /**
   * 软删除文档。
   */
  @Delete(':documentId')
  @KnowledgeBaseRoles('ADMIN', 'EDITOR')
  @UseGuards(KnowledgeBaseRolesGuard)
  deleteDocument(
    @Req() request: AuthorizationRequest,
    @Param('documentId', ParseUUIDPipe)
    documentId: string,
  ) {
    return this.documentsService.deleteDocument({
      scope: getDocumentScope(request),
      documentId,
    });
  }

  /**
   * 对已有文档版本重新创建索引任务。
   */
  @Post(':documentId/versions/:documentVersionId/reindex')
  @KnowledgeBaseRoles('ADMIN', 'EDITOR')
  @UseGuards(KnowledgeBaseRolesGuard)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
  })
  reindexDocumentVersion(
    @Req() request: AuthorizationRequest,
    @Param('documentId', ParseUUIDPipe)
    documentId: string,
    @Param('documentVersionId', ParseUUIDPipe)
    documentVersionId: string,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    return this.documentsService.reindexDocumentVersion({
      scope: getDocumentScope(request),
      documentId,
      documentVersionId,
      idempotencyKey,
    });
  }
}