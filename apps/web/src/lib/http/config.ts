/**
 * 后端 API 根地址。
 *
 * 默认使用同源相对路径 /api/v1，
 * 开发环境由 Vite 的 server.proxy 转发到 NestJS，
 * 生产环境由反向代理指向同一域名。
 */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'
