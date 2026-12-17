/**
 * 表示 Canonical Text 中的一个文本区间。
 *
 * 使用左闭右开的区间：
 * [startIndex, endIndex)
 *
 * 索引单位统一使用 UTF-16 code unit。
 */
export interface TextRange {
  readonly startIndex: number;
  readonly endIndex: number;
}

/**
 * 判断两个左闭右开文本区间是否存在重叠。
 *
 * 调用前应保证两个区间均已通过合法性校验。
 */
export function rangesOverlap(
  left: TextRange,
  right: TextRange,
): boolean {
  return (
    left.startIndex < right.endIndex &&
    right.startIndex < left.endIndex
  );
}