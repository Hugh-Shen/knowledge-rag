import OpenAI from 'openai';
import { encode } from 'gpt-tokenizer';

import type {
  EmbeddingProvider,
} from '@knowledge-rag/rag-core';

interface EmbeddingItem {
  index: number;
  text: string;
  tokenCount: number;
}

interface EmbeddingBatch {
  items: EmbeddingItem[];
}

const MAX_INPUT_TOKENS = 8192;
const MAX_BATCH_SIZE = 64;
const MAX_BATCH_TOKENS = 100_000;
const MAX_CONCURRENT_REQUESTS = 2;

export interface OpenAIEmbeddingProviderOptions {
  apiKey: string;
  model: string;

  /**
   * 期望的向量维度。
   *
   * 必须与数据库 vector 列声明的维度一致，
   * text-embedding-3 系列可通过该参数裁剪输出维度。
   */
  dimensions: number;

  /**
   * 可选的 OpenAI 兼容端点地址。
   *
   * 留空时使用官方地址，填写后即可指向
   * DeepSeek / Qwen / Ollama / vLLM / Azure 等兼容服务。
   */
  baseURL?: string;
}

export class OpenAIEmbeddingProvider
  implements EmbeddingProvider
{
  readonly model: string;

  readonly dimensions: number;

  private readonly client: OpenAI;

  constructor(
    options: OpenAIEmbeddingProviderOptions,
  ) {
    this.model = options.model;
    this.dimensions = options.dimensions;

    this.client = new OpenAI({
      apiKey: options.apiKey,

      ...(options.baseURL
        ? { baseURL: options.baseURL }
        : {}),

      timeout: 60_000,

      // 使用 SDK 的自动重试机制处理限流及临时错误。
      maxRetries: 3,
    });
  }

  async embedDocuments(
    texts: readonly string[],
  ): Promise<readonly (readonly number[])[]> {
    if (texts.length === 0) {
      return [];
    }

    const batches = this.createBatches(texts);
    const results: number[][] = new Array(texts.length);

    let nextBatchIndex = 0;

    const workerCount = Math.min(
      MAX_CONCURRENT_REQUESTS,
      batches.length,
    );

    await Promise.all(
      Array.from(
        { length: workerCount },
        async () => {
          while (nextBatchIndex < batches.length) {
            const batch = batches[nextBatchIndex++]!;

            const vectors = await this.requestBatch(
              batch.items.map((item) => item.text),
            );

            batch.items.forEach((item, index) => {
              results[item.index] = vectors[index]!;
            });
          }
        },
      ),
    );

    if (results.some((vector) => !vector)) {
      throw new Error(
        'Embedding response is incomplete',
      );
    }

    return results;
  }

  async embedQuery(
    text: string,
  ): Promise<readonly number[]> {
    const vectors = await this.embedDocuments([text]);

    return vectors[0]!;
  }

  private createBatches(
    texts: readonly string[],
  ): EmbeddingBatch[] {
    const batches: EmbeddingBatch[] = [];

    let currentItems: EmbeddingItem[] = [];
    let currentTokens = 0;

    const flush = () => {
      if (currentItems.length === 0) {
        return;
      }

      batches.push({
        items: currentItems,
      });

      currentItems = [];
      currentTokens = 0;
    };

    for (const [index, text] of texts.entries()) {
      if (!text.trim()) {
        throw new Error(
          `Embedding input at index ${index} is empty`,
        );
      }

      const tokenCount = encode(text).length;

      if (tokenCount > MAX_INPUT_TOKENS) {
        throw new Error(
          `Embedding input at index ${index} exceeds ` +
          `${MAX_INPUT_TOKENS} tokens`,
        );
      }

      const shouldFlush =
        currentItems.length >= MAX_BATCH_SIZE ||
        currentTokens + tokenCount > MAX_BATCH_TOKENS;

      if (shouldFlush) {
        flush();
      }

      currentItems.push({
        index,
        text,
        tokenCount,
      });

      currentTokens += tokenCount;
    }

    flush();

    return batches;
  }

  private async requestBatch(
    texts: readonly string[],
  ): Promise<number[][]> {
    const response = await this.client.embeddings.create({
      model: this.model,
      input: [...texts],
      dimensions: this.dimensions,
      encoding_format: 'float',
    });

    const vectors: number[][] = new Array(texts.length);

    for (const item of response.data) {
      if (
        item.index < 0 ||
        item.index >= texts.length ||
        vectors[item.index]
      ) {
        throw new Error(
          'Invalid or duplicated embedding response index',
        );
      }

      this.validateVector(item.embedding);

      vectors[item.index] = item.embedding;
    }

    if (vectors.some((vector) => !vector)) {
      throw new Error(
        'Embedding response does not contain all inputs',
      );
    }

    return vectors;
  }

  private validateVector(
    vector: readonly number[],
  ): void {
    if (vector.length !== this.dimensions) {
      throw new Error(
        `Invalid embedding dimensions: expected ` +
        `${this.dimensions}, received ${vector.length}`,
      );
    }

    if (!vector.every(Number.isFinite)) {
      throw new Error(
        'Embedding contains non-finite values',
      );
    }
  }
}