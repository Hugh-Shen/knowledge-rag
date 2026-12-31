import {
  CurrentUserResponseSchema,
  LoginResponseSchema,
  LogoutResponseSchema,
  RegisterResponseSchema,
} from '@knowledge-rag/contracts'
import type {
  CurrentUserResponse,
  LoginRequest,
  LoginResponse,
  LogoutResponse,
  RegisterRequest,
  RegisterResponse,
} from '@knowledge-rag/contracts'

import { requestJson } from '@/lib/http/client'
import { setAccessToken } from '@/lib/http/session'

export async function login(request: LoginRequest): Promise<LoginResponse> {
  const result = await requestJson(
    {
      path: '/auth/login',
      method: 'POST',
      json: request,
      auth: false,
    },
    LoginResponseSchema,
  )

  setAccessToken(result.accessToken)

  return result
}

export async function register(request: RegisterRequest): Promise<RegisterResponse> {
  const result = await requestJson(
    {
      path: '/auth/register',
      method: 'POST',
      json: request,
      auth: false,
    },
    RegisterResponseSchema,
  )

  setAccessToken(result.accessToken)

  return result
}

export async function fetchCurrentUser(): Promise<CurrentUserResponse> {
  return requestJson({ path: '/auth/me' }, CurrentUserResponseSchema)
}

export async function logout(): Promise<LogoutResponse> {
  const result = await requestJson(
    {
      path: '/auth/logout',
      method: 'POST',
      auth: false,
    },
    LogoutResponseSchema,
  )

  setAccessToken(null)

  return result
}
