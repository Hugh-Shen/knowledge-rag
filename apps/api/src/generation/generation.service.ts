
import {
  Inject,
  Injectable,
} from '@nestjs/common';

import {
  ContextAssemblyService,
} from '../retrieval/context-assembly.service.js';

import type {
  TenantContext,
} from '../common/authorization/authorization.types.js';

import {
  validateGenerationOutput,
} from '@knowledge-rag/rag-core';

import type {
  GenerationExecutionResult,
  GenerationProvider,
  GenerationStreamEvent,
} from '@knowledge-rag/rag-core';

import {
  RAG_GENERATION_PROMPT_VERSION,
} from '@knowledge-rag/ai';

import {
  GENERATION_PROVIDER,
} from './generation.tokens.js';

import {
  SourceMappingService,
} from './source-mapping.service.js';

@Injectable()
export class GenerationService {
  constructor(
    private readonly contextAssemblyService:
      ContextAssemblyService,

    private readonly sourceMappingService:
      SourceMappingService,

    @Inject(GENERATION_PROVIDER)
    private readonly generationProvider:
      GenerationProvider,
  ) {}

  get model(): string {
    return this.generationProvider.model;
  }

  async generate(input: {
    query: string;
    userId: string;
    tenant: TenantContext;
    asOf?: Date;
  }): Promise<GenerationExecutionResult> {
    const query = input.query.trim();

    if (!query) {
      throw new Error(
        'Generation query must not be empty',
      );
    }

    /**
     * 1. Retrieval + Context Assembly。
     *
     * 不接受前端提交的 Evidence 或 Context。
     * 必须由服务端重新完成权限过滤和上下文组装。
     */
    const context =
      await this.contextAssemblyService
        .retrieveAndAssemble({
          query,
          userId: input.userId,
          tenant: input.tenant,
          ...(input.asOf
            ? { asOf: input.asOf }
            : {}),
        });

    /**
     * 2. 没有任何可用 Evidence 时直接 Abstention。
     *
     * 这是正常业务结果，不需要浪费一次 LLM 调用。
     */
    if (context.evidence.length === 0) {
      return {
        answer: {
          status: 'insufficient_evidence',

          segments: [
            {
              content:
                '当前可访问的知识库中没有找到足够的证据，暂时无法可靠地回答这个问题。',

              evidenceIds: [],
            },
          ],

          uncertainties: [
            '本次检索和上下文组装没有产生可用于回答的 Evidence。',
          ],

          clarificationQuestion: null,
        },

        citations: [],

        model: this.generationProvider.model,

        promptVersion:
          RAG_GENERATION_PROMPT_VERSION,

        generatedAt: new Date(),

        context: {
          evidenceCount: 0,
          usedTokens: context.tokenBudget.usedTokens,
          maxTokens: context.tokenBudget.maxTokens,
          asOf: context.asOf,
        },
      };
    }

    /**
     * 3. 调用 LLM。
     *
     * 只传递当前 Query 和已完成组装的 Evidence Context。
     */
    const rawOutput =
      await this.generationProvider.generate({
        query,

        evidenceContext:
          context.renderedContext,
      });

    /**
     * 4. 运行时业务校验。
     *
     * 模型输出不直接进入 API Response。
     */
    const answer = validateGenerationOutput(
      rawOutput,
      context,
    );

    /**
     * 5. Evidence ID -> 真实来源。
     *
     * 这里会重新检查当前用户的 KnowledgeBase Scope。
     */
    const citations =
      await this.sourceMappingService.mapCitations({
        answer,
        context,
        userId: input.userId,
        tenant: input.tenant,
      });

    /**
     * 6. 返回经过校验和映射的结果。
     *
     * 不向前端暴露内部 Scope Snapshot。
     */
    return {
      answer,

      citations,

      model: this.generationProvider.model,

      promptVersion:
        RAG_GENERATION_PROMPT_VERSION,

      generatedAt: new Date(),

      context: {
        evidenceCount: context.evidence.length,

        usedTokens:
          context.tokenBudget.usedTokens,

        maxTokens:
          context.tokenBudget.maxTokens,

        asOf: context.asOf,
      },
    };
  }

  /**
   * 流式生成。
   *
   * 与 generate() 一样：
   * - 后端负责 Retrieval 和 Context Assembly。
   * - 后端负责 Evidence Validation。
   * - 后端负责 Source Mapping。
   *
   * 差异在于：
   * - 模型生成过程中会逐步 yield delta。
   * - 最终完成后 yield 经过完整校验的 result。
   */
  async *generateStream(input: {
    query: string;
    userId: string;
    tenant: TenantContext;
    asOf?: Date;
  }): AsyncGenerator<GenerationStreamEvent> {
    const query = input.query.trim();
  
    if (!query) {
      throw new Error(
        'Generation query must not be empty',
      );
    }
  
    /**
     * 1. Retrieval + Context Assembly。
     *
     * 和非流式 Generation 使用相同的权限与检索链路。
     */
    const context =
      await this.contextAssemblyService
        .retrieveAndAssemble({
          query,
        
          userId: input.userId,
        
          tenant: input.tenant,
        
          ...(input.asOf
            ? { asOf: input.asOf }
            : {}),
        });
      
    /**
     * 2. 没有证据时直接 Abstention。
     *
     * 即使没有调用 LLM，也需要输出一个完整的业务结果。
     */
    if (context.evidence.length === 0) {
      const content =
        '当前可访问的知识库中没有找到足够的证据，暂时无法可靠地回答这个问题。';
    
      const result: GenerationExecutionResult = {
        answer: {
          status: 'insufficient_evidence',
        
          segments: [
            {
              content,
              evidenceIds: [],
            },
          ],
        
          uncertainties: [
            '本次检索和上下文组装没有产生可用于回答的 Evidence。',
          ],
        
          clarificationQuestion: null,
        },
      
        citations: [],
      
        model: this.generationProvider.model,
      
        promptVersion:
          RAG_GENERATION_PROMPT_VERSION,
      
        generatedAt: new Date(),
      
        context: {
          evidenceCount: 0,
          usedTokens: context.tokenBudget.usedTokens,
          maxTokens: context.tokenBudget.maxTokens,
          asOf: context.asOf,
        },
      };
    
      yield {
        type: 'delta',
        delta: content,
      };
    
      yield {
        type: 'completed',
        result,
      };
    
      return;
    }
  
    /**
     * 3. 消费 Provider 流。
     *
     * 这里的 delta 只是展示文本。
     * 只有 completed 中的 output 才进入完整业务校验。
     */
    let rawOutput: unknown;
  
    let tokenUsage:
      | GenerationExecutionResult['tokenUsage']
      | undefined;
  
    for await (
      const event of this.generationProvider.stream({
        query,
      
        evidenceContext:
          context.renderedContext,
      })
    ) {
      if (event.type === 'delta') {
        yield {
          type: 'delta',
          delta: event.delta,
        };
      
        continue;
      }
    
      rawOutput = event.output;
    
      tokenUsage = event.tokenUsage;
    }
  
    if (rawOutput === undefined) {
      throw new Error(
        'Generation provider did not return a final output',
      );
    }
  
    /**
     * 4. 完整业务校验。
     *
     * 与非流式路径完全相同。
     */
    const answer = validateGenerationOutput(
      rawOutput,
      context,
    );
  
    /**
     * 5. 引用来源映射和权限复核。
     */
    const citations =
      await this.sourceMappingService.mapCitations({
        answer,
        context,
        userId: input.userId,
        tenant: input.tenant,
      });
    
    /**
     * 6. 形成最终可信业务结果。
     */
    const result: GenerationExecutionResult = {
      answer,
    
      citations,
    
      model: this.generationProvider.model,
    
      promptVersion:
        RAG_GENERATION_PROMPT_VERSION,
    
      generatedAt: new Date(),
    
      ...(tokenUsage ? { tokenUsage } : {}),
    
      context: {
        evidenceCount: context.evidence.length,
        usedTokens: context.tokenBudget.usedTokens,
        maxTokens: context.tokenBudget.maxTokens,
        asOf: context.asOf,
      },
    };
  
    yield {
      type: 'completed',
      result,
    };
  }
}
