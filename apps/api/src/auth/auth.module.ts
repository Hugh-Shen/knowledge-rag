import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseModule, UserRepository, AuthRepository } from '@knowledge-rag/database';
import { AppConfigModule } from '../config/config.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';
import { JwtAccessGuard } from '../common/guards/jwt-access.guard.js';

@Module({
  imports: [
    AppConfigModule,

    DatabaseModule,

    JwtModule.registerAsync({
      imports: [AppConfigModule],

      inject: [ConfigService],

      useFactory: (configService: ConfigService) => {
        const secret = configService.getOrThrow<string>(
          'JWT_ACCESS_SECRET',
        );

        const issuer = configService.getOrThrow<string>(
          'JWT_ISSUER',
        );

        const audience = configService.getOrThrow<string>(
          'JWT_AUDIENCE',
        );

        const expiresIn = configService.getOrThrow<number>(
          'JWT_ACCESS_TTL_SECONDS',
        );

        return {
          secret,

          signOptions: {
            algorithm: 'HS256',
            issuer,
            audience,
            expiresIn,
          },

          verifyOptions: {
            algorithms: ['HS256'],
            issuer,
            audience,
          },
        };
      },
    }),
  ],

  controllers: [
    AuthController,
  ],

  providers: [
    AuthService,
    AuthRepository,
    UserRepository,
    PasswordService,
    JwtAccessGuard,
  ],

  exports: [
    JwtAccessGuard,
  ],
})
export class AuthModule {}