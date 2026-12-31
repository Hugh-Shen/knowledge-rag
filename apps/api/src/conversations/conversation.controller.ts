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
  BadRequestException,
  HttpCode,
  Res,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiTags,
} from '@nestjs/swagger';

import type {
  Response,
} from 'express';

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

import type {
  ConversationStreamEvent,
} from './conversation-stream.types.js';


function writeSseEvent(
  response: Response,
  event: ConversationStreamEvent,
): void {
  response.write(
    `event: ${event.event}\n` +
    `data: ${JSON.stringify(event.data)}\n\n`,
  );
}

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

  /**
   * SSE 流式发送消息。
   *
   * 使用 POST + Fetch Streaming：
   * - 可以携带 JSON Body。
   * - 可以携带 Authorization。
   * - 可以携带 Idempotency-Key。
   *
   * 连接中断只停止网络写入，不主动终止后台生成。
   */
  @Post(':conversationId/messages/stream')
  @HttpCode(200)
  @UseGuards(ConversationAccessGuard)
  async streamMessage(
    @Req()
    request: AuthorizationRequest,
  
    @CurrentTenant()
    tenant: TenantContext,
  
    @Param('conversationId')
    conversationId: string,
  
    @Headers('idempotency-key')
    idempotencyKey: string | undefined,
  
    @Body(
      new ZodValidationPipe(
        SendMessageRequestSchema,
      ),
    )
    body: SendMessageRequest,
  
    @Res()
    response: Response,
  ): Promise<void> {
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException(
        '缺少 Idempotency-Key',
      );
    }
  
    /**
     * 先完成身份验证、租户验证、会话归属验证，
     * 再打开 SSE Response。
     */
    const userId = this.getUserId(request);
  
    response.status(200);
  
    response.set({
      'Content-Type': 'text/event-stream; charset=utf-8',
    
      'Cache-Control': 'no-cache, no-transform',
    
      Connection: 'keep-alive',
    
      'X-Accel-Buffering': 'no',
    });
  
    response.flushHeaders();
  
    let clientConnected = true;
  
    /**
     * 长时间没有 token 时，发送 SSE 注释作为心跳。
     *
     * 注释不会被解析为业务事件。
     */
    const heartbeat = setInterval(() => {
      if (
        clientConnected &&
        !response.destroyed &&
        !response.writableEnded
      ) {
        response.write(': keep-alive\n\n');
      }
    }, 15_000);
  
    heartbeat.unref();
  
    /**
     * 监听网络连接关闭。
     *
     * 注意：这里只修改 clientConnected，
     * 不取消 ConversationService 的 AsyncGenerator。
     */
    response.once('close', () => {
      if (!response.writableEnded) {
        clientConnected = false;
      }
    
      clearInterval(heartbeat);
    });
  
    try {
      for await (
        const event of this.conversationService.streamMessage({
          conversationId,
          tenant,
          userId,
          content: body.content,
          idempotencyKey: idempotencyKey.trim(),
          ...(body.asOf
            ? { asOf: new Date(body.asOf) }
            : {}),
        })
      ) {
        /**
         * 即使客户端已经断开，后台仍然继续消费生成流，
         * 使 ConversationService 可以完成最终持久化。
         */
        if (
          clientConnected &&
          !response.destroyed &&
          !response.writableEnded
        ) {
          writeSseEvent(response, event);
        }
      }
    } catch {
      /**
       * 连接已经断开时，不再尝试写入。
       *
       * 如果连接仍然存在，发送统一的传输层错误事件，
       * 不将内部异常堆栈暴露给客户端。
       */
      if (
        clientConnected &&
        !response.destroyed &&
        !response.writableEnded
      ) {
        writeSseEvent(response, {
          event: 'generation.error',
        
          data: {
            conversationId,
            userMessageId: '',
            assistantMessageId: '',
            generationRunId: '',
            code: 'STREAM_REQUEST_FAILED',
            message: '流式请求处理失败，请刷新会话后重试。',
          },
        });
      }
    } finally {
      clearInterval(heartbeat);
    
      if (
        clientConnected &&
        !response.destroyed &&
        !response.writableEnded
      ) {
        response.end();
      }
    }
  }
}