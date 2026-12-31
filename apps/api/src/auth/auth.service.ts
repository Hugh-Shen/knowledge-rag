import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash,randomBytes } from 'node:crypto';

import {
  AuthRepository,
  AuthorizationRepository,
  InvitationRepository,
  UserRepository,
} from '@knowledge-rag/database';

import type { UserProfileRecord } from '@knowledge-rag/database';

import type {
  LoginRequest,
  RegisterRequest,
  TenantListResponse,
} from '@knowledge-rag/contracts';

import { PasswordService } from './password.service.js';
import type { AccessTokenPayload } from './auth.types.js';

interface AuthResult {
  accessToken: string;
  expiresIn: number;

  refreshToken: string;
  refreshExpiresAt: Date;

  user: {
    id: string;
    email: string;
    displayName: string;
    status: string;
  };

  tenant?: {
    id: string;
    name: string;
    slug: string;
  };
}

@Injectable()
export class AuthService {
  private readonly accessTokenTtlSeconds: number;

  private readonly refreshTokenTtlDays: number;

  constructor(
    private readonly configService: ConfigService,

    private readonly jwtService: JwtService,

    private readonly passwordService: PasswordService,

    private readonly userRepository: UserRepository,

    private readonly authRepository: AuthRepository,

    private readonly invitationRepository: InvitationRepository,

    private readonly authorizationRepository: AuthorizationRepository,
  ) {
    this.accessTokenTtlSeconds =
      this.configService.getOrThrow<number>(
        'JWT_ACCESS_TTL_SECONDS',
      );

    this.refreshTokenTtlDays =
      this.configService.getOrThrow<number>(
        'REFRESH_TOKEN_TTL_DAYS',
      );
  }

  /**
   * 注册。
   *
   * 填写邀请码时加入邀请码对应的租户，只读角色。
   * 没有邀请码时创建自己的 Tenant，并自动成为 OWNER。
   */
  async register(input: RegisterRequest): Promise<AuthResult> {
    const passwordHash = await this.passwordService.hash(
      input.password,
    );

    const refreshToken = this.createRefreshToken();

    const refreshTokenHash = this.hashRefreshToken(
      refreshToken,
    );

    const now = new Date();

    const sessionExpiresAt = new Date(
      now.getTime() +
        this.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    );

    const baseRecord = {
      email: input.email,
      passwordHash,
      displayName: input.displayName,

      refreshTokenHash,
      sessionExpiresAt,
    };

    let registration: {
      user: AuthResult['user'];
      tenant: AuthResult['tenant'];
      sessionId: string;
    };

    try {
      if (input.invitationCode) {
        registration = await this.registerWithInvitation({
          ...baseRecord,
          invitationCode: input.invitationCode,
          now,
        });
      } else {
        if (!input.tenantName) {
          throw new BadRequestException(
            '请填写组织名称或邀请码',
          );
        }

        registration =
          await this.authRepository.createRegistration({
            ...baseRecord,

            tenantName: input.tenantName,
            tenantSlug: this.createTenantSlug(
              input.tenantName,
            ),
          });
      }
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException(
          '邮箱或组织标识已经存在',
        );
      }

      throw error;
    }

    const accessToken = await this.createAccessToken(
      registration.user.id,
      registration.sessionId,
    );

    return {
      accessToken,
      expiresIn: this.accessTokenTtlSeconds,

      refreshToken,
      refreshExpiresAt: sessionExpiresAt,

      user: registration.user,
      tenant: registration.tenant,
    };
  }

  /**
   * 通过邀请码注册。
   *
   * 邀请码无效或已过期时直接拒绝，
   * 不会退化为创建新租户。
   */
  private async registerWithInvitation(input: {
    email: string;
    passwordHash: string;
    displayName: string;
    refreshTokenHash: string;
    sessionExpiresAt: Date;
    invitationCode: string;
    now: Date;
  }) {
    const invitation =
      await this.invitationRepository.findActiveByCode(
        input.invitationCode,
        input.now,
      );

    if (!invitation) {
      throw new BadRequestException(
        '邀请码无效或已过期',
      );
    }

    return this.authRepository.createInvitedRegistration({
      email: input.email,
      passwordHash: input.passwordHash,
      displayName: input.displayName,

      tenantId: invitation.tenantId,

      refreshTokenHash: input.refreshTokenHash,
      sessionExpiresAt: input.sessionExpiresAt,
    });
  }

  /**
   * 登录后取得用户所属的有效租户。
   *
   * 登录响应本身不携带租户信息，
   * 前端需要它来确定后续请求使用的 tenantId。
   */
  async listTenants(userId: string): Promise<TenantListResponse> {
    const memberships =
      await this.authorizationRepository
        .findTenantMembershipsForUser(userId);

    return {
      items: memberships.map((membership) => ({
        id: membership.tenant.id,
        name: membership.tenant.name,
        slug: membership.tenant.slug,
        role: membership.role,
      })),
    };
  }

  /**
   * 登录。
   *
   * 登录成功后创建新的 AuthSession。
   */
  async login(input: LoginRequest): Promise<AuthResult> {
    const user = await this.userRepository.findForAuthentication(
      input.email,
    );

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException(
        '邮箱或密码错误',
      );
    }

    const passwordMatches = await this.passwordService.verify(
      user.passwordHash,
      input.password,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException(
        '邮箱或密码错误',
      );
    }

    const refreshToken = this.createRefreshToken();

    const refreshTokenHash = this.hashRefreshToken(
      refreshToken,
    );

    const now = new Date();

    const sessionExpiresAt = new Date(
      now.getTime() +
        this.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    );

    const session = await this.authRepository.createSession({
      userId: user.id,
      refreshTokenHash,
      sessionExpiresAt,
    });

    const updatedUser = await this.userRepository.updateLastLogin(
      user.id,
      now,
    );

    const accessToken = await this.createAccessToken(
      user.id,
      session.id,
    );

    return {
      accessToken,
      expiresIn: this.accessTokenTtlSeconds,

      refreshToken,
      refreshExpiresAt: sessionExpiresAt,

      user: updatedUser,
    };
  }

  /**
   * 使用 Refresh Token 获取新的 Access Token。
   *
   * 每次成功刷新都会轮换 Refresh Token。
   */
  async refresh(rawRefreshToken: string): Promise<AuthResult> {
    if (!this.isValidRefreshTokenFormat(rawRefreshToken)) {
      throw new UnauthorizedException(
        'Refresh Token 无效',
      );
    }

    const oldTokenHash = this.hashRefreshToken(
      rawRefreshToken,
    );

    const record = await this.authRepository.findRefreshTokenByHash(
      oldTokenHash,
    );

    if (!record) {
      throw new UnauthorizedException(
        'Refresh Token 无效',
      );
    }

    const now = new Date();

    // 已消费的 Token 再次使用，视为重用行为。
    // 撤销整个会话。
    if (record.consumedAt !== null) {
      await this.authRepository.revokeSession(
        record.sessionId,
        'REFRESH_TOKEN_REUSE',
        now,
      );

      throw new UnauthorizedException(
        'Refresh Token 已被使用',
      );
    }

    if (
      record.expiresAt <= now ||
      record.session.expiresAt <= now ||
      record.session.revokedAt !== null ||
      record.session.user.status !== 'ACTIVE'
    ) {
      throw new UnauthorizedException(
        '登录会话已经失效',
      );
    }

    const nextRefreshToken = this.createRefreshToken();

    const nextRefreshTokenHash = this.hashRefreshToken(
      nextRefreshToken,
    );

    const rotated = await this.authRepository.rotateRefreshToken({
      sessionId: record.sessionId,

      currentTokenId: record.id,

      nextTokenHash: nextRefreshTokenHash,

      expiresAt: record.session.expiresAt,

      now,
    });

    if (!rotated) {
      // 当前 Token 已被其他请求消费，
      // 按重用风险处理并撤销会话。
      await this.authRepository.revokeSession(
        record.sessionId,
        'REFRESH_TOKEN_REUSE',
        now,
      );

      throw new UnauthorizedException(
        'Refresh Token 已失效',
      );
    }

    const accessToken = await this.createAccessToken(
      record.session.user.id,
      record.sessionId,
    );

    return {
      accessToken,
      expiresIn: this.accessTokenTtlSeconds,

      refreshToken: nextRefreshToken,
      refreshExpiresAt: record.session.expiresAt,

      user: {
        id: record.session.user.id,
        email: '',
        displayName: '',
        status: record.session.user.status,
      },
    };
  }

  /**
   * 登出。
   *
   * 撤销 Refresh Token 所属的整个 Session。
   */
  async logout(refreshToken?: string): Promise<void> {
    if (!refreshToken || !this.isValidRefreshTokenFormat(refreshToken)) {
      return;
    }

    await this.authRepository.revokeSessionByRefreshToken(
      this.hashRefreshToken(refreshToken),
    );
  }

  /**
   * 获取当前登录用户资料。
   */
  async getCurrentUser(
    userId: string,
  ): Promise<UserProfileRecord> {
    const user = await this.userRepository.findProfileById(
      userId,
    );

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException(
        '用户账号不可用',
      );
    }

    return user;
  }

  /**
   * 检查 Access Token 所属会话。
   *
   * JwtAccessGuard 调用该方法对应的 Repository 能力，
   * 保证已经登出的 Session 无法继续访问 API。
   */
  async isSessionActive(
    sessionId: string,
    userId: string,
  ): Promise<boolean> {
    return this.authRepository.isSessionActive(
      sessionId,
      userId,
    );
  }

  /**
   * 签发短期 Access Token。
   */
  private createAccessToken(
    userId: string,
    sessionId: string,
  ) {
    return this.jwtService.signAsync(
      {
        sid: sessionId,
        tokenUse: 'access',
      },
      {
        subject: userId,
      },
    );
  }

  /**
   * 生成 256-bit 随机 Refresh Token。
   */
  private createRefreshToken(): string {
    return randomBytes(32).toString('base64url');
  }

  /**
   * 计算 Refresh Token 的 SHA-256 Hash。
   */
  private hashRefreshToken(token: string): string {
    return createHash('sha256')
      .update(token)
      .digest('hex');
  }

  /**
   * 校验随机 Token 格式。
   *
   * 32 bytes 使用 base64url 编码后为 43 个字符。
   */
  private isValidRefreshTokenFormat(token: string): boolean {
    return /^[A-Za-z0-9_-]{43}$/.test(token);
  }

  /**
   * 为新租户生成唯一 Slug。
   *
   * 对非拉丁字符名称使用 workspace 作为基础名称，
   * 后面追加随机后缀。
   */
  private createTenantSlug(tenantName: string): string {
    const normalized = tenantName
      .normalize('NFKD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);

    const base = normalized || 'workspace';

    const suffix = randomBytes(4).toString('hex');

    return `${base}-${suffix}`;
  }

  private isUniqueConstraintError(
    error: unknown,
  ): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    );
  }
}