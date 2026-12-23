import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../../auth/auth.service.js';
import type { AccessTokenPayload, AuthenticatedUser } from '../../auth/auth.types.js';
import type { Request } from 'express';

type AuthenticatedRequest = Request & {
  user?: AuthenticatedUser;
};

@Injectable()
export class JwtAccessGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly authService: AuthService,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    const authorization = request.headers.authorization;

    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException(
        '缺少访问凭证',
      );
    }

    const token = authorization.slice('Bearer '.length).trim();

    if (!token) {
      throw new UnauthorizedException(
        '访问凭证无效',
      );
    }

    let payload: AccessTokenPayload;

    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(
        token,
      );
    } catch {
      throw new UnauthorizedException(
        '访问凭证无效或已经过期',
      );
    }

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.sid !== 'string' ||
      payload.tokenUse !== 'access'
    ) {
      throw new UnauthorizedException(
        '访问凭证内容无效',
      );
    }

    const active = await this.authService.isSessionActive(
      payload.sid,
      payload.sub,
    );

    if (!active) {
      throw new UnauthorizedException(
        '登录会话已经失效',
      );
    }

    // 将经过验证的身份信息挂载到 Request。
    request.user = {
      userId: payload.sub,
      sessionId: payload.sid,
    };

    return true;
  }
}