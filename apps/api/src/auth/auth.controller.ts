import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';

import type { Request, Response } from 'express';

import {
  LoginRequestSchema,
  RegisterRequestSchema,
} from '@knowledge-rag/contracts';

import type {
  LoginRequest,
  RegisterRequest,
  TenantListResponse,
} from '@knowledge-rag/contracts';

import type { UserProfileRecord } from '@knowledge-rag/database';

import { AuthService } from './auth.service.js';
import { JwtAccessGuard } from '../common/guards/jwt-access.guard.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';

import {
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE_PATH,
} from './auth.constants.js';

import type { AuthenticatedUser } from './auth.types.js';

type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * 用户注册。
   */
  @Post('register')
  async register(
    @Body(new ZodValidationPipe(RegisterRequestSchema))
    body: RegisterRequest,

    @Res({ passthrough: true })
    response: Response,
  ) {
    const result = await this.authService.register(body);

    this.setRefreshCookie(
      response,
      result.refreshToken,
      result.refreshExpiresAt,
    );

    return {
      accessToken: result.accessToken,
      tokenType: 'Bearer',
      expiresIn: result.expiresIn,

      user: result.user,
      tenant: result.tenant,
    };
  }

  /**
   * 用户登录。
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(LoginRequestSchema))
    body: LoginRequest,

    @Res({ passthrough: true })
    response: Response,
  ) {
    const result = await this.authService.login(body);

    this.setRefreshCookie(
      response,
      result.refreshToken,
      result.refreshExpiresAt,
    );

    return {
      accessToken: result.accessToken,
      tokenType: 'Bearer',
      expiresIn: result.expiresIn,
      user: result.user,
    };
  }

  /**
   * 刷新 Access Token 和 Refresh Token。
   */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req()
    request: Request,

    @Res({ passthrough: true })
    response: Response,
  ) {
    const refreshToken = request.cookies?.[
      REFRESH_TOKEN_COOKIE
    ];

    if (typeof refreshToken !== 'string') {
      throw new UnauthorizedException(
        '缺少 Refresh Token',
      );
    }

    const result = await this.authService.refresh(
      refreshToken,
    );

    this.setRefreshCookie(
      response,
      result.refreshToken,
      result.refreshExpiresAt,
    );

    return {
      accessToken: result.accessToken,
      tokenType: 'Bearer',
      expiresIn: result.expiresIn,
    };
  }

  /**
   * 用户登出。
   *
   * 撤销当前 Refresh Token 所属 Session。
   */
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req()
    request: Request,

    @Res({ passthrough: true })
    response: Response,
  ) {
    const refreshToken = request.cookies?.[
      REFRESH_TOKEN_COOKIE
    ];

    await this.authService.logout(
      typeof refreshToken === 'string'
        ? refreshToken
        : undefined,
    );

    this.clearRefreshCookie(response);

    return {
      success: true,
    };
  }

  /**
   * 当前用户信息。
   *
   * 需要有效 Access Token。
   */
  @Get('me')
  @UseGuards(JwtAccessGuard)
  async me(
    @Req()
    request: AuthenticatedRequest,
  ): Promise<{ user: UserProfileRecord }> {
    const user = await this.authService.getCurrentUser(
      request.user.userId,
    );

    return {
      user,
    };
  }

  /**
   * 登录后取得用户所属的有效租户。
   *
   * 登录响应不包含租户信息，
   * 前端依赖该接口确定后续请求使用的 tenantId。
   */
  @Get('tenants')
  @UseGuards(JwtAccessGuard)
  async listTenants(
    @Req()
    request: AuthenticatedRequest,
  ): Promise<TenantListResponse> {
    return this.authService.listTenants(
      request.user.userId,
    );
  }

  /**
   * 设置 HttpOnly Refresh Token Cookie。
   */
  private setRefreshCookie(
    response: Response,
    token: string,
    expiresAt: Date,
  ): void {
    const isProduction =
      this.configService.getOrThrow<string>('NODE_ENV') ===
      'production';

    response.cookie(
      REFRESH_TOKEN_COOKIE,
      token,
      {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'strict',
        path: REFRESH_TOKEN_COOKIE_PATH,
        expires: expiresAt,
      },
    );
  }

  /**
   * 清除 Cookie 时必须使用相同的 Path。
   */
  private clearRefreshCookie(
    response: Response,
  ): void {
    const isProduction =
      this.configService.getOrThrow<string>('NODE_ENV') ===
      'production';

    response.clearCookie(
      REFRESH_TOKEN_COOKIE,
      {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'strict',
        path: REFRESH_TOKEN_COOKIE_PATH,
      },
    );
  }
}