/**
 * NestJS DI 使用的存储抽象 Token。
 *
 * Token 放在共享 Storage 包中，API 和 Worker
 * 可以使用同一个抽象注册不同进程中的实例。
 */
export const OBJECT_STORAGE = Symbol.for(
  'knowledge-rag.object-storage',
);

export interface ObjectStorage {
  put(
    storageKey: string,
    content: NodeJS.ReadableStream,
  ): Promise<void>;

  get(
    storageKey: string,
  ): Promise<NodeJS.ReadableStream>;

  delete(
    storageKey: string,
  ): Promise<void>;

  exists(
    storageKey: string,
  ): Promise<boolean>;
}