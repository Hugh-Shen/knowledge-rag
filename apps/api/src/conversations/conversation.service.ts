import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  ConversationRepository,
} from '@knowledge-rag/database';

import {
  GenerationService,
} from '../generation/generation.service.js';

import type {
  TenantContext,
} from '../common/authorization/authorization.types.js';

import {
  RAG_GENERATION_PROMPT_VERSION,
} from '@knowledge-rag/ai';

@Injectable()
export class ConversationService {
  constructor(
    private readonly conversationRepository:
      ConversationRepository,

    private readonly generationService:
      GenerationService,
  ) {}

  async create(input: {
    tenant: TenantContext;
    userId: string;
    title?: string;
  }) {
    return this.conversationRepository.createConversation({
      tenantId: input.tenant.tenantId,
      userId: input.userId,
      ...(input.title ? { title: input.title } : {}),
    });
  }

  async list(input: {
    tenant: TenantContext;
    userId: string;
    limit: number;
    cursorId?: string;
  }) {
    const rows =
      await this.conversationRepository
        .findConversationsForUser({
          tenantId: input.tenant.tenantId,
          userId: input.userId,
          limit: input.limit,
          ...(input.cursorId
            ? { cursorId: input.cursorId }
            : {}),
        });

    const hasMore = rows.length > input.limit;

    const items = hasMore
      ? rows.slice(0, input.limit)
      : rows;

    return {
      items,
      nextCursor: hasMore
        ? items.at(-1)?.id ?? null
        : null,
    };
  }

  async get(input: {
    conversationId: string;
    tenant: TenantContext;
    userId: string;
  }) {
    const conversation =
      await this.conversationRepository
        .findConversationForUser({
          conversationId: input.conversationId,
          tenantId: input.tenant.tenantId,
          userId: input.userId,
        });

    if (!conversation) {
      throw new NotFoundException('会话不存在');
    }

    return conversation;
  }

  async updateTitle(input: {
    conversationId: string;
    tenant: TenantContext;
    userId: string;
    title: string;
  }) {
    return this.conversationRepository.updateTitle({
      conversationId: input.conversationId,
      tenantId: input.tenant.tenantId,
      userId: input.userId,
      title: input.title,
    });
  }

  async delete(input: {
    conversationId: string;
    tenant: TenantContext;
    userId: string;
  }) {
    await this.conversationRepository.softDelete({
      conversationId: input.conversationId,
      tenantId: input.tenant.tenantId,
      userId: input.userId,
    });

    return {
      success: true,
    };
  }

  async getMessages(input: {
    conversationId: string;
    tenant: TenantContext;
    userId: string;
    limit: number;
    beforeSequence?: number;
  }) {
    const items =
      await this.conversationRepository
        .findMessagesForUser({
          conversationId: input.conversationId,
          tenantId: input.tenant.tenantId,
          userId: input.userId,
          limit: input.limit,
          ...(input.beforeSequence !== undefined
            ? {
                beforeSequence: input.beforeSequence,
              }
            : {}),
        });

    /**
     * Repository 为了向历史方向翻页，按 sequence 倒序读取。
     * 返回前反转，前端就可以按正常聊天顺序渲染。
     */
    return {
      items: items.reverse(),
      nextBeforeSequence:
        items.length > 0
          ? items[0].sequence
          : null,
    };
  }

  /**
   * 非流式发送消息。
   *
   * 先创建持久化记录，再执行模型生成。
   */
  async sendMessage(input: {
    conversationId: string;
    tenant: TenantContext;
    userId: string;
    content: string;
    idempotencyKey: string;
    asOf?: Date;
  }) {
    const existing =
      await this.conversationRepository
        .findIdempotentSubmission({
          conversationId: input.conversationId,
          idempotencyKey: input.idempotencyKey,
        });

    /**
     * 已经处理过的请求不能再次触发 LLM。
     *
     * 对已经完成或失败的请求，返回现有记录。
     * 对仍在执行的请求，返回当前状态。
     */
    if (existing) {
      return {
        replayed: true,
        userMessage: existing,
        generationRuns: existing.generationRunsAsUser,
      };
    }

    let bundle: Awaited<
      ReturnType<
        ConversationRepository['createGenerationBundle']
      >
    >;
      
    try {
      bundle = await this.conversationRepository
        .createGenerationBundle({
          conversationId: input.conversationId,
          tenantId: input.tenant.tenantId,
          userId: input.userId,
          content: input.content,
          idempotencyKey: input.idempotencyKey,
          model: this.generationService.model,
          promptVersion: RAG_GENERATION_PROMPT_VERSION,
        });
    } catch (error) {
      const existing =
        await this.conversationRepository
          .findIdempotentSubmission({
            conversationId: input.conversationId,
            idempotencyKey: input.idempotencyKey,
          });
        
      if (existing) {
        return {
          replayed: true,
          userMessage: existing,
          generationRuns: existing.generationRunsAsUser,
        };
      }
    
      throw error;
    }

    const startedAt = Date.now();

    try {
      const result =
        await this.generationService.generate({
          query: input.content,
          userId: input.userId,
          tenant: input.tenant,
          ...(input.asOf ? { asOf: input.asOf } : {}),
        });

      const content = result.answer.segments
        .map((segment) => segment.content)
        .join('\n\n');

      const structuredContent = {
        answer: result.answer,
        citations: result.citations,
        model: result.model,
        promptVersion: result.promptVersion,
        generatedAt: result.generatedAt.toISOString(),
        context: {
          evidenceCount: result.context.evidenceCount,
          usedTokens: result.context.usedTokens,
          maxTokens: result.context.maxTokens,
          asOf: result.context.asOf.toISOString(),
        },
      };

      const persisted =
        await this.conversationRepository
          .completeGeneration({
            assistantMessageId:
              bundle.assistantMessage.id,

            generationRunId:
              bundle.generationRun.id,

            content,

            structuredContent,

            evidenceSnapshot: {
              citations: result.citations,
              answerStatus: result.answer.status,
            },

            latencyMs: Date.now() - startedAt,
          });

      return {
        replayed: false,
        userMessage: bundle.userMessage,
        assistantMessage: persisted.assistantMessage,
        generationRun: persisted.generationRun,
      };
    } catch (error) {
      /**
       * 失败也必须留下明确的业务状态。
       *
       * 不把错误文本写入 Assistant Message.content，
       * 也不把失败结果伪装成 COMPLETED。
       */
      await this.conversationRepository.failGeneration({
        assistantMessageId:
          bundle.assistantMessage.id,

        generationRunId:
          bundle.generationRun.id,

        error: {
          code: 'GENERATION_FAILED',
          message: 'The generation process failed.',
        },

        latencyMs: Date.now() - startedAt,
      });

      throw error;
    }
  }
}