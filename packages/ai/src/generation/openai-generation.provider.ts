import {
  ChatOpenAI,
} from '@langchain/openai';

import {
  JsonOutputParser,
} from '@langchain/core/output_parsers';

import {
  z,
} from 'zod';

import type {
  GenerationModelInput,
  GenerationProvider,
  GenerationProviderStreamEvent,
  GenerationTokenUsage,
} from '@knowledge-rag/rag-core';

import {
  ragGenerationPrompt,
} from './rag-generation.prompt.js';

/**
 * 模型最终输出 Schema。
 *
 * 非流式路径由 withStructuredOutput 约束；
 * 流式路径由 JsonOutputParser 逐步解析，
 * 最终再由该 Zod Schema 校验完整对象。
 */
const GenerationOutputSchema = z
  .object({
    status: z.enum([
      'answered',
      'insufficient_evidence',
      'conflicting_evidence',
      'clarification_required',
    ]),

    segments: z.array(
      z.object({
        content: z.string(),

        evidenceIds: z.array(
          z.string(),
        ),
      }),
    ),

    uncertainties: z.array(
      z.string(),
    ),

    clarificationQuestion: z.string().nullable(),
  })
  .strict();

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

/**
 * 从 JsonOutputParser 产生的部分对象中提取回答文本。
 *
 * 这里不提取 Evidence ID，也不把部分 JSON 发给前端。
 * Evidence ID 要等完整结果到达后再进行业务校验。
 */
function extractSegmentText(
  value: unknown,
): string {
  if (!isRecord(value) || !Array.isArray(value.segments)) {
    return '';
  }

  return value.segments
    .map((segment) => {
      if (!isRecord(segment)) {
        return '';
      }

      return typeof segment.content === 'string'
        ? segment.content
        : '';
    })
    .filter((content) => content.length > 0)
    .join('\n\n');
}

export interface OpenAIGenerationProviderOptions {
  apiKey: string;
  model: string;

  /**
   * 可选的 OpenAI 兼容端点地址。
   *
   * 留空时使用官方地址，填写后即可指向兼容服务。
   */
  baseURL?: string;
}

export class OpenAIGenerationProvider
  implements GenerationProvider
{
  readonly model: string;

  private readonly modelClient: ChatOpenAI;

  private readonly generationChain;

  constructor(
    options: OpenAIGenerationProviderOptions,
  ) {
    this.model = options.model;

    this.modelClient = new ChatOpenAI({
      apiKey: options.apiKey,

      model: options.model,

      ...(options.baseURL
        ? { configuration: { baseURL: options.baseURL } }
        : {}),

      temperature: 0,

      maxTokens: 2000,

      timeout: 60_000,

      maxRetries: 2,
    });

    /**
     * 非流式路径仍然使用严格结构化输出。
     */
    const structuredModel = this.modelClient.withStructuredOutput(
      GenerationOutputSchema,
      {
        name: 'rag_generation_result',    
        method: 'functionCalling',    
        strict: true,
      },
    );    

    this.generationChain = ragGenerationPrompt.pipe(structuredModel);
  }

  async generate(
    input: GenerationModelInput,
  ): Promise<unknown> {
    return this.generationChain.invoke({
      query: input.query,

      evidenceContext:
        input.evidenceContext,
    });
  }

  /**
   * 流式生成。
   */
  async *stream(
    input: GenerationModelInput,
  ): AsyncGenerator<GenerationProviderStreamEvent> {
    const stream = await this.generationChain.stream({
      query: input.query,
      evidenceContext: input.evidenceContext,
    });
  
    let finalOutput: unknown;
    let emittedText = '';
  
    for await (const partial of stream) {
      finalOutput = partial;
    
      const currentText = extractSegmentText(partial);
    
      if (!currentText.startsWith(emittedText)) {
        throw new Error(
          'Generation stream returned non-monotonic content',
        );
      }
    
      const delta = currentText.slice(
        emittedText.length,
      );
    
      if (delta.length > 0) {
        emittedText = currentText;
      
        yield {
          type: 'delta',
          delta,
        };
      }
    }
  
    // 最终输出仍然必须经过完整 Schema 校验。
    const output = GenerationOutputSchema.parse(
      finalOutput,
    );
  
    yield {
      type: 'completed',
      output,
    };
  }
}