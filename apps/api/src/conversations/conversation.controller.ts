import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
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
  CreateConversationRequestSchema,
  UpdateConversationRequestSchema,
  SendMessageRequestSchema,
} from '@knowledge-rag/contracts';

import type {
  CreateConversationRequest,
  UpdateConversationRequest,
  SendMessageRequest,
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
  ConversationAccessGuard,
} from '../common/guards/conversation-access.guard.js';

import {
  ZodValidationPipe,
} from '../common/pipes/zod-validation.pipe.js';

import {
  ConversationService,
} from './conversation.service.js';

@ApiTags('Conversations')
@ApiBearerAuth()
@Controller('tenants/:tenantId/conversations')
@UseGuards(
  JwtAccessGuard,
  TenantMembershipGuard,
)
export class ConversationController {
  constructor(
    private readonly conversationService:
      ConversationService,
  ) {}

  private getUserId(request: AuthorizationRequest): string {
    if (!request.user) {
      throw new UnauthorizedException('请先登录');
    }

    return request.user.userId;
  }

  @Post()
  create(
    @Req() request: AuthorizationRequest,

    @CurrentTenant()
    tenant: TenantContext,

    @Body(new ZodValidationPipe(
      CreateConversationRequestSchema,
    ))
    body: CreateConversationRequest,
  ) {
    return this.conversationService.create({
      tenant,
      userId: this.getUserId(request),
      ...(body.title ? { title: body.title } : {}),
    });
  }

  @Get()
  list(
    @Req() request: AuthorizationRequest,

    @CurrentTenant()
    tenant: TenantContext,

    @Query('limit')
    limit = '20',

    @Query('cursor')
    cursor?: string,
  ) {
    const parsedLimit = Number(limit);

    return this.conversationService.list({
      tenant,
      userId: this.getUserId(request),
      limit: Number.isInteger(parsedLimit)
        ? Math.min(Math.max(parsedLimit, 1), 50)
        : 20,
      ...(cursor ? { cursorId: cursor } : {}),
    });
  }

  @Get(':conversationId')
  @UseGuards(ConversationAccessGuard)
  get(
    @Req() request: AuthorizationRequest,

    @CurrentTenant()
    tenant: TenantContext,

    @Param('conversationId')
    conversationId: string,
  ) {
    return this.conversationService.get({
      conversationId,
      tenant,
      userId: this.getUserId(request),
    });
  }

  @Patch(':conversationId')
  @UseGuards(ConversationAccessGuard)
  update(
    @Req() request: AuthorizationRequest,

    @CurrentTenant()
    tenant: TenantContext,

    @Param('conversationId')
    conversationId: string,

    @Body(new ZodValidationPipe(
      UpdateConversationRequestSchema,
    ))
    body: UpdateConversationRequest,
  ) {
    return this.conversationService.updateTitle({
      conversationId,
      tenant,
      userId: this.getUserId(request),
      title: body.title,
    });
  }

  @Delete(':conversationId')
  @UseGuards(ConversationAccessGuard)
  delete(
    @Req() request: AuthorizationRequest,

    @CurrentTenant()
    tenant: TenantContext,

    @Param('conversationId')
    conversationId: string,
  ) {
    return this.conversationService.delete({
      conversationId,
      tenant,
      userId: this.getUserId(request),
    });
  }

  @Get(':conversationId/messages')
  @UseGuards(ConversationAccessGuard)
  getMessages(
    @Req() request: AuthorizationRequest,

    @CurrentTenant()
    tenant: TenantContext,

    @Param('conversationId')
    conversationId: string,

    @Query('limit')
    limit = '30',

    @Query('beforeSequence')
    beforeSequence?: string,
  ) {
    const parsedLimit = Number(limit);
    const parsedSequence = beforeSequence
      ? Number(beforeSequence)
      : undefined;

    return this.conversationService.getMessages({
      conversationId,
      tenant,
      userId: this.getUserId(request),
      limit: Number.isInteger(parsedLimit)
        ? Math.min(Math.max(parsedLimit, 1), 100)
        : 30,
      ...(parsedSequence !== undefined &&
      Number.isInteger(parsedSequence) &&
      parsedSequence > 0
        ? { beforeSequence: parsedSequence }
        : {}),
    });
  }

  @Post(':conversationId/messages')
  @UseGuards(ConversationAccessGuard)
  sendMessage(
    @Req() request: AuthorizationRequest,

    @CurrentTenant()
    tenant: TenantContext,

    @Param('conversationId')
    conversationId: string,

    @Headers('idempotency-key')
    idempotencyKey: string | undefined,

    @Body(new ZodValidationPipe(
      SendMessageRequestSchema,
    ))
    body: SendMessageRequest,
  ) {
    if (!idempotencyKey?.trim()) {
      throw new UnauthorizedException(
        '缺少 Idempotency-Key',
      );
    }

    return this.conversationService.sendMessage({
      conversationId,
      tenant,
      userId: this.getUserId(request),
      content: body.content,
      idempotencyKey: idempotencyKey.trim(),
      ...(body.asOf
        ? { asOf: new Date(body.asOf) }
        : {}),
    });
  }
}