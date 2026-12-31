/**
 * 极简的 localStorage 读写封装。
 *
 * 仅用于保存「当前选中租户 / 知识库」这类临时客户端状态，
 * 服务端状态一律由 TanStack Vue Query 管理。
 */
export function readStoredString(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStoredString(key: string, value: string | null): void {
  try {
    if (value === null) {
      window.localStorage.removeItem(key)
      return
    }

    window.localStorage.setItem(key, value)
  } catch {
    // 隐私模式等场景下 localStorage 不可用，静默降级为内存状态。
  }
}
