import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';

import {
  LocalFileStorage,
} from '../dist/index.js';

const testDirectory = await mkdtemp(
  resolve(tmpdir(), 'knowledge-rag-storage-'),
);

const storage = new LocalFileStorage(testDirectory);

const storageKey = 'tenant-1/document-1/version-1/original.txt';

const content = 'Hello Knowledge RAG Storage';

try {
  // 1. 初始状态：文件不存在
  assert.equal(
    await storage.exists(storageKey),
    false,
  );

  // 2. 保存文件
  await storage.put(
    storageKey,
    Readable.from([content]),
  );

  assert.equal(
    await storage.exists(storageKey),
    true,
  );

  // 3. 读取文件
  const readable = await storage.get(storageKey);

  let result = '';

  for await (const chunk of readable) {
    result += chunk.toString();
  }

  assert.equal(result, content);

  // 4. 删除文件
  await storage.delete(storageKey);

  assert.equal(
    await storage.exists(storageKey),
    false,
  );

  // 5. 重复删除
  await storage.delete(storageKey);

  // 6. 路径穿越防护
  await assert.rejects(
    storage.exists('../.env'),
    /Invalid storage key/,
  );

  console.log('Storage verification passed.');
} finally {
  await rm(testDirectory, {
    recursive: true,
    force: true,
  });
}