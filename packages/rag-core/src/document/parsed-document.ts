export type ParsedBlockType =
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'code'
  | 'quote';

export interface ParsedBlockInput {
  type: ParsedBlockType;
  text: string;
  sectionPath?: readonly string[];
  structureConfidence?: number;
  pageNumber?: number;
}

export interface ParsedBlock extends ParsedBlockInput {
  startIndex: number;
  endIndex: number;
}

export interface ParserMetadata {
  parserName: string;
  parserVersion: string;
  sourceMimeType: string;
  parsedAt: string;
}

export interface ParsedDocument {
  documentId: string;
  documentVersionId: string;
  canonicalText: string;
  blocks: ParsedBlock[];
  parserMetadata: ParserMetadata;
}

export interface DocumentParseInput {
  documentId: string;
  documentVersionId: string;
  originalFilename: string;
  mimeType: string;
  buffer: Uint8Array;
}

export interface DocumentParser {
  readonly name: string;
  readonly version: string;

  supports(input: {
    originalFilename: string;
    mimeType: string;
  }): boolean;

  parse(input: DocumentParseInput): Promise<ParsedBlockInput[]>;
}

/**
 * 规范化单个 Block。
 *
 * 注意：这里的规范化必须发生在生成文本坐标之前。
 * 生成 Canonical Text 后，不能再单独修改文本。
 */
function normalizeBlockText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\0/g, '')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

/**
 * 将 Parser 输出的结构化 Block 转换为统一 Canonical Text。
 *
 * 每个 Block 之间使用两个换行符连接。
 * startIndex / endIndex 使用 JavaScript UTF-16 code unit。
 */
export function buildParsedDocument(input: {
  documentId: string;
  documentVersionId: string;
  blocks: ParsedBlockInput[];
  parserMetadata: ParserMetadata;
}): ParsedDocument {
  const normalizedBlocks = input.blocks
    .map((block) => ({
      ...block,
      text: normalizeBlockText(block.text),
    }))
    .filter((block) => block.text.length > 0);

  const blocks: ParsedBlock[] = [];

  let canonicalText = '';
  let cursor = 0;

  for (const block of normalizedBlocks) {
    if (canonicalText.length > 0) {
      canonicalText += '\n\n';
      cursor += 2;
    }

    const startIndex = cursor;
    const endIndex = startIndex + block.text.length;

    blocks.push({
      ...block,
      startIndex,
      endIndex,
    });

    canonicalText += block.text;
    cursor = endIndex;
  }

  return {
    documentId: input.documentId,
    documentVersionId: input.documentVersionId,
    canonicalText,
    blocks,
    parserMetadata: input.parserMetadata,
  };
}