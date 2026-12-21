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