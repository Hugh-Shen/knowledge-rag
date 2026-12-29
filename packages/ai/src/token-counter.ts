import {
  encode,
} from 'gpt-tokenizer';

/**
 * 计算当前 tokenizer 下的 Token 数量。
 *
 * 注意：
 * 这是当前使用的 tokenizer 对文本的计数，
 * 不代表所有 Generation 模型使用相同的 Tokenization 规则。
 */
export function countOpenAITokens(
  text: string,
): number {
  return encode(text).length;
}