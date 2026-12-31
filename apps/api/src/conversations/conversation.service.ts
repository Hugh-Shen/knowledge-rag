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

import type {
  GenerationExecutionResult,
} from '@knowledge-rag/rag-core';

import type {
  ConversationStreamEvent,
} from './conversation-stream.types.js';

type ExistingSubmission = NonNullable<
  Awaited<
    ReturnType<
      ConversationRepository['findIdempotentSubmission']
    >
  >
>;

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

  /**
   * 处理已经存在的幂等请求。
   *
   * 注意：
   * 第一版可以恢复已经持久化的最终结果，
   * 但不会订阅另一个请求正在运行的内存流。
   */
  private async *replayExisting(
    existing: ExistingSubmission,
  ): AsyncGenerator<ConversationStreamEvent> {
    const generationRun =
      existing.generationRunsAsUser[0];
  
    if (!generationRun) {
      yield {
        event: 'generation.error',
      
        data: {
          conversationId: existing.conversationId,
          userMessageId: existing.id,
          assistantMessageId: '',
          generationRunId: '',
          code: 'GENERATION_RECORD_NOT_FOUND',
          message: '未找到该请求对应的生成记录。',
          replayed: true,
        },
      };
    
      return;
    }
  
    const assistantMessage =
      generationRun.assistantMessage;
  
    if (assistantMessage.status === 'COMPLETED') {
      yield {
        event: 'answer.completed',
      
        data: {
          conversationId: existing.conversationId,
          userMessage: existing,
          assistantMessage,
          generationRun,
          result: assistantMessage.structuredContent,
          replayed: true,
        },
      };
    
      return;
    }
  
    if (
      assistantMessage.status === 'FAILED' ||
      generationRun.status === 'FAILED' ||
      assistantMessage.status === 'INTERRUPTED' ||
      generationRun.status === 'INTERRUPTED'
    ) {
      yield {
        event: 'generation.error',
      
        data: {
          conversationId: existing.conversationId,
          userMessageId: existing.id,
          assistantMessageId: assistantMessage.id,
          generationRunId: generationRun.id,
          code: 'GENERATION_NOT_COMPLETED',
          message: '该请求已经结束，但没有生成成功的回答。',
          replayed: true,
        },
      };
    
      return;
    }
  
    /**
     * 请求已经被接收且仍在执行。
     *
     * 当前版本不支持连接到另一个请求的实时流，
     * 所以这里仅返回其持久化状态。
     */
    yield {
      event: 'generation.started',
    
      data: {
        conversationId: existing.conversationId,
        userMessageId: existing.id,
        assistantMessageId: assistantMessage.id,
        generationRunId: generationRun.id,
        replayed: true,
        status: assistantMessage.status,
      },
    };
  }
  
  /**
   * 流式发送消息。
   *
   * 业务顺序：
   * 1. 检查幂等请求。
   * 2. 创建 User / Assistant / GenerationRun。
   * 3. Assistant Message -> STREAMING。
   * 4. 发送 generation.started。
   * 5. 消费 GenerationService 的增量事件。
   * 6. 持久化完整结果。
   * 7. 发送 answer.completed。
   */
  async *streamMessage(input: {
    conversationId: string;
    tenant: TenantContext;
    userId: string;
    content: string;
    idempotencyKey: string;
    asOf?: Date;
  }): AsyncGenerator<ConversationStreamEvent> {
    /**
     * 1. 普通重复请求。
     */
    const existing =
      await this.conversationRepository
        .findIdempotentSubmission({
          conversationId: input.conversationId,
          idempotencyKey: input.idempotencyKey,
        });
      
    if (existing) {
      yield* this.replayExisting(existing);
      return;
    }
  
    /**
     * 2. 原子创建业务记录。
     *
     * GenerationRun 在数据库中创建为 RUNNING。
     */
    let bundle: Awaited<
      ReturnType<
        ConversationRepository['createGenerationBundle']
      >
    >;
  
    try {
      bundle =
        await this.conversationRepository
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
      /**
       * 处理两个相同幂等请求并发到达的情况。
       *
       * 如果唯一约束冲突后能查询到已经存在的消息，
       * 说明这是同一个业务请求的重复提交。
       */
      const duplicate =
        await this.conversationRepository
          .findIdempotentSubmission({
            conversationId: input.conversationId,
            idempotencyKey: input.idempotencyKey,
          });
        
      if (duplicate) {
        yield* this.replayExisting(duplicate);
        return;
      }
    
      throw error;
    }
  
    /**
     * 3. Assistant Message 进入 STREAMING。
     */
    await this.conversationRepository
      .markAssistantStreaming({
        assistantMessageId:
          bundle.assistantMessage.id,
      });
    
    /**
     * 4. 告诉前端本次生成已经开始。
     */
    yield {
      event: 'generation.started',
    
      data: {
        conversationId: input.conversationId,
        userMessageId: bundle.userMessage.id,
        assistantMessageId: bundle.assistantMessage.id,
        generationRunId: bundle.generationRun.id,
        model: this.generationService.model,
        promptVersion: RAG_GENERATION_PROMPT_VERSION,
      },
    };
  
    const startedAt = Date.now();
  
    try {
      /**
       * 5. 消费 GenerationService 的流式事件。
       */
      let result: GenerationExecutionResult | undefined;
    
      for await (
        const event of this.generationService.generateStream({
          query: input.content,
          userId: input.userId,
          tenant: input.tenant,
          ...(input.asOf ? { asOf: input.asOf } : {}),
        })
      ) {
        if (event.type === 'delta') {
          yield {
            event: 'answer.delta',
          
            data: {
              assistantMessageId:
                bundle.assistantMessage.id,
            
              delta: event.delta,
            },
          };
        
          continue;
        }
      
        result = event.result;
      }
    
      if (!result) {
        throw new Error(
          'Generation stream completed without a final result',
        );
      }
    
      /**
       * 6. 保存最终结构化答案。
       *
       * 前端展示的普通文本是 segments.content 的拼接，
       * structuredContent 保存完整答案和引用数据。
       */
      const content = result.answer.segments
        .map((segment) => segment.content)
        .join('\n\n');
    
      const structuredContent = {
        answer: result.answer,
        citations: result.citations,
        model: result.model,
        promptVersion: result.promptVersion,
        generatedAt: result.generatedAt.toISOString(),
      
        tokenUsage: result.tokenUsage ?? null,
      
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
              evidenceCount: result.context.evidenceCount,
              asOf: result.context.asOf.toISOString(),
            },
          
            ...(result.tokenUsage
              ? {
                  tokenUsage: result.tokenUsage,
                }
              : {}),
              
            latencyMs: Date.now() - startedAt,
          });
        
      /**
       * 7. 只有持久化成功后才能发送 completed。
       */
      yield {
        event: 'answer.completed',
      
        data: {
          conversationId: input.conversationId,
          userMessage: bundle.userMessage,
          assistantMessage: persisted.assistantMessage,
          generationRun: persisted.generationRun,
          result,
          replayed: false,
        },
      };
    } catch {
      /**
       * 生成、解析、Evidence 校验或引用映射失败，
       * 都应留下明确的失败状态。
       */
      await this.conversationRepository
        .failGeneration({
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
      
      yield {
        event: 'generation.error',
      
        data: {
          conversationId: input.conversationId,
          userMessageId: bundle.userMessage.id,
          assistantMessageId: bundle.assistantMessage.id,
          generationRunId: bundle.generationRun.id,
          code: 'GENERATION_FAILED',
          message: '回答生成失败，请重试。',
        },
      };
    }
  }
}