import { computed, ref } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import type { AuthUser, LoginRequest, RegisterRequest } from '@knowledge-rag/contracts'

import {
  fetchCurrentUser,
  login as loginRequest,
  logout as logoutRequest,
  register as registerRequest,
} from '@/api/auth'
import { refreshAccessToken, setAccessToken } from '@/lib/http/session'

/**
 * 登录态属于跨组件共享的客户端状态，用模块级 ref 保存。
 *
 * Access Token 本身存放在 lib/http/session 中，
 * 这里只保存用户资料与初始化标记。
 */
const currentUser = ref<AuthUser | null>(null)

const sessionInitialized = ref(false)

let bootstrapPromise: Promise<void> | null = null

async function runBootstrap(): Promise<void> {
  try {
    // Refresh Token 在 HttpOnly Cookie 中，刷新页面后先换取 Access Token。
    await refreshAccessToken()

    const response = await fetchCurrentUser()

    currentUser.value = response.user
  } catch {
    setAccessToken(null)
    currentUser.value = null
  } finally {
    sessionInitialized.value = true
  }
}

/**
 * 应用启动时恢复登录态，全局只会真正执行一次。
 */
export function bootstrapSession(): Promise<void> {
  if (!bootstrapPromise) {
    bootstrapPromise = runBootstrap()
  }

  return bootstrapPromise
}

export function useSession() {
  const queryClient = useQueryClient()

  const isAuthenticated = computed(() => currentUser.value !== null)

  const loginMutation = useMutation({
    mutationFn: (request: LoginRequest) => loginRequest(request),
    onSuccess: async (result) => {
      currentUser.value = result.user
      await queryClient.invalidateQueries()
    },
  })

  const registerMutation = useMutation({
    mutationFn: (request: RegisterRequest) => registerRequest(request),
    onSuccess: async (result) => {
      currentUser.value = result.user
      await queryClient.invalidateQueries()
    },
  })

  const logoutMutation = useMutation({
    mutationFn: () => logoutRequest(),
    onSettled: () => {
      currentUser.value = null
      setAccessToken(null)
      queryClient.clear()
    },
  })

  return {
    currentUser,
    sessionInitialized,
    isAuthenticated,
    login: loginMutation,
    register: registerMutation,
    logout: logoutMutation,
  }
}
