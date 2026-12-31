/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 后端 API 根地址。缺省时使用同源相对路径 /api/v1（开发环境由 Vite 代理转发）。 */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
