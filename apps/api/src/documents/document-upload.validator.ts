import { extname, posix } from 'node:path';

import { BadRequestException } from '@nestjs/common';

export const MAX_DOCUMENT_UPLOAD_SIZE = 25 * 1024 * 1024;

export interface UploadedDocumentFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface ValidatedDocumentFile {
  originalFilename: string;
  extension: string;
  mimeType: string;
}

const MIME_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.md': 'text/markdown',
  '.txt': 'text/plain',
  '.html': 'text/html',
  '.htm': 'text/html',
};

const ACCEPTED_DECLARED_MIME_TYPES: Record<string, string[]> = {
  '.pdf': ['application/pdf', 'application/octet-stream'],
  '.docx': [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream',
  ],
  '.md': ['text/markdown', 'text/plain', 'application/octet-stream'],
  '.txt': ['text/plain', 'application/octet-stream'],
  '.html': ['text/html', 'application/xhtml+xml', 'application/octet-stream'],
  '.htm': ['text/html', 'application/xhtml+xml', 'application/octet-stream'],
};

function validateTextBuffer(buffer: Buffer): void {
  if (buffer.includes(0)) {
    throw new BadRequestException('文本文件包含无效的空字符');
  }

  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new BadRequestException('当前版本仅支持 UTF-8 编码的文本文件');
  }
}

function validateFileSignature(
  extension: string,
  buffer: Buffer,
): void {
  if (extension === '.pdf') {
    const header = buffer.subarray(0, 1024);

    if (!header.includes(Buffer.from('%PDF-'))) {
      throw new BadRequestException('文件内容不是有效的 PDF 格式');
    }

    return;
  }

  if (extension === '.docx') {
    const hasZipSignature =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b;

    const hasWordDocument =
      buffer.includes(Buffer.from('word/document.xml'));

    if (!hasZipSignature || !hasWordDocument) {
      throw new BadRequestException('文件内容不是有效的 DOCX 格式');
    }

    return;
  }

  validateTextBuffer(buffer);
}

export function validateDocumentFile(
  file: UploadedDocumentFile | undefined,
): ValidatedDocumentFile {
  if (!file) {
    throw new BadRequestException('请选择需要上传的文件');
  }

  if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new BadRequestException('上传文件不能为空');
  }

  if (file.buffer.length > MAX_DOCUMENT_UPLOAD_SIZE) {
    throw new BadRequestException('文件大小超过限制');
  }

  const originalFilename = posix
    .basename(file.originalname.replace(/\\/g, '/'))
    .normalize('NFC')
    .trim();

  if (
    !originalFilename ||
    originalFilename.length > 255 ||
    /[\u0000-\u001f\u007f]/.test(originalFilename)
  ) {
    throw new BadRequestException('文件名不合法');
  }

  const extension = extname(originalFilename).toLowerCase();

  const mimeType = MIME_TYPES[extension];
  const acceptedMimeTypes = ACCEPTED_DECLARED_MIME_TYPES[extension];

  if (!mimeType || !acceptedMimeTypes) {
    throw new BadRequestException('不支持的文件格式');
  }

  const declaredMimeType = file.mimetype.toLowerCase();

  if (!acceptedMimeTypes.includes(declaredMimeType)) {
    throw new BadRequestException('文件 MIME 类型与扩展名不匹配');
  }

  validateFileSignature(extension, file.buffer);

  return {
    originalFilename,
    extension,
    mimeType,
  };
}