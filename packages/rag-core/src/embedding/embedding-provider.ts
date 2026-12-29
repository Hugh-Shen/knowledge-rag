/**
 * Embedding 模型提供者。
 *
 * 只描述 RAG 领域需要的能力，不依赖具体模型厂商。
 */
export interface EmbeddingProvider {
  /**
   * 当前使用的模型标识。
   */
  readonly model: string;

  /**
   * 模型输出维度。
   */
  readonly dimensions: number;

  /**
   * 批量生成文档向量。
   *
   * 返回顺序必须与输入文本顺序一致。
   */
  embedDocuments(
    texts: readonly string[],
  ): Promise<readonly (readonly number[])[]>;

  /**
   * 生成查询向量。
   *
   * 后续 Retrieval 会使用同一个 Provider，
   * 确保 Query 与 Document 处于同一 Embedding Space。
   */
  embedQuery(
    text: string,
  ): Promise<readonly number[]>;
}