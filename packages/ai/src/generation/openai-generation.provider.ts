
import {
  ChatOpenAI,
} from '@langchain/openai';

import {
  z,
} from 'zod';

import type {
  GenerationModelInput,
  GenerationProvider,
} from '@knowledge-rag/rag-core';

import {
  ragGenerationPrompt,
} from './rag-generation.prompt.js';

/**
 * 模型输出 Schema。
 *
 * 注意：这只是模型输出的第一层结构约束。
 * 真正的业务校验仍然由 rag-core 完成。
 */
const GenerationOutputSchema = z.object({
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
});

export class OpenAIGenerationProvider
  implements GenerationProvider
{
  private readonly modelClient: ChatOpenAI;

  private readonly generationChain;

  constructor(
    apiKey: string,
    readonly model: string,
  ) {
    this.modelClient = new ChatOpenAI({
      apiKey,

      model: this.model,

      temperature: 0,

      maxTokens: 2000,

      timeout: 60_000,

      maxRetries: 2,
    });

    /**
     * 将普通 Chat Model 包装成结构化输出模型。
     *
     * 使用 jsonSchema 模式，要求模型按照 JSON Schema 返回。
     */
    const structuredModel =
      this.modelClient.withStructuredOutput(
        GenerationOutputSchema,
        {
          name: 'rag_generation_result',

          method: 'jsonSchema',

          strict: true,
        },
      );

    /**
     * Prompt -> Structured Model
     *
     * 这里建立的是模型执行链，
     * 不包含数据库、权限或会话逻辑。
     */
    this.generationChain =
      ragGenerationPrompt.pipe(
        structuredModel,
      );
  }

  async generate(
    input: GenerationModelInput,
  ): Promise<unknown> {
    const result =
      await this.generationChain.invoke({
        query: input.query,

        evidenceContext:
          input.evidenceContext,
      });

    return result;
  }
}
