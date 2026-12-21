import {
  access,
  mkdir,
  rename,
  unlink,
} from 'node:fs/promises';

import {
  createReadStream,
  createWriteStream,
} from 'node:fs';

import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';

import type { ObjectStorage } from './object-storage.js';

export class LocalFileStorage implements ObjectStorage {
  private readonly rootDirectory: string;

  constructor(rootDirectory: string) {
    this.rootDirectory = path.resolve(rootDirectory);
  }

  /**
   * 将 Storage Key 转换为真实文件路径。
   * 防止路径穿越，确保文件始终处于存储根目录中。
   */
  private resolveStoragePath(storageKey: string): string {
    if (
      !storageKey ||
      storageKey.includes('\0') ||
      storageKey.includes('\\') ||
      path.posix.isAbsolute(storageKey)
    ) {
      throw new Error('Invalid storage key');
    }

    const segments = storageKey.split('/');

    if (
      segments.some(
        (segment) =>
          !segment ||
          segment === '.' ||
          segment === '..',
      )
    ) {
      throw new Error('Invalid storage key');
    }

    const resolvedPath = path.resolve(
      this.rootDirectory,
      ...segments,
    );

    const relativePath = path.relative(
      this.rootDirectory,
      resolvedPath,
    );

    if (
      relativePath === '..' ||
      relativePath.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativePath)
    ) {
      throw new Error('Storage key is outside root directory');
    }

    return resolvedPath;
  }

  /**
   * 保存文件。
   *
   * 先写入临时文件，再 rename 为正式文件，
   * 避免其他进程读取到尚未写完的文件。
   */
  async put(
    storageKey: string,
    content: NodeJS.ReadableStream,
  ): Promise<void> {
    const targetPath = this.resolveStoragePath(storageKey);

    const directory = path.dirname(targetPath);

    await mkdir(directory, {
      recursive: true,
    });

    const temporaryPath = `${targetPath}.${randomUUID()}.tmp`;

    try {
      await pipeline(
        content,
        createWriteStream(temporaryPath, {
          flags: 'wx',
        }),
      );

      await rename(temporaryPath, targetPath);
    } catch (error) {
      await unlink(temporaryPath).catch(() => undefined);

      throw error;
    }
  }

  /**
   * 根据 Storage Key 读取文件。
   */
  async get(
    storageKey: string,
  ): Promise<NodeJS.ReadableStream> {
    const targetPath = this.resolveStoragePath(storageKey);

    await access(targetPath);

    return createReadStream(targetPath);
  }

  /**
   * 删除文件。
   * 文件不存在时视为已经删除，支持重复调用。
   */
  async delete(storageKey: string): Promise<void> {
    const targetPath = this.resolveStoragePath(storageKey);

    try {
      await unlink(targetPath);
    } catch (error) {
      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        return;
      }

      throw error;
    }
  }

  /**
   * 检查文件是否存在。
   */
  async exists(storageKey: string): Promise<boolean> {
    const targetPath = this.resolveStoragePath(storageKey);

    try {
      await access(targetPath);
      return true;
    } catch (error) {
      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        return false;
      }

      throw error;
    }
  }
}