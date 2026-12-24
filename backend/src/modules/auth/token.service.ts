import { createHash, randomBytes } from 'crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { AccessTokenPayload, AuthenticatedUser } from './types/auth.types';

@Injectable()
export class TokenService {
  private readonly jwtSecret: string;
  private readonly jwtExpiresIn: JwtSignOptions['expiresIn'];
  private readonly jwtIssuer: string;
  private readonly jwtAudience: string;
  private readonly refreshTokenTtlDays: number;

  constructor(
    private readonly jwtService: JwtService,
    configService: ConfigService,
  ) {
    const secret = configService.get<string>('JWT_ACCESS_SECRET');
    if (!secret || secret.trim().length < 32) {
      throw new Error('JWT_ACCESS_SECRET (>= 32 chars) must be configured.');
    }

    this.jwtSecret = secret;
    this.jwtExpiresIn = configService.get<string>(
      'JWT_ACCESS_EXPIRES_IN',
      '15m',
    ) as JwtSignOptions['expiresIn'];
    this.jwtIssuer = configService.get<string>('JWT_ISSUER', 'skillskuul-api');
    this.jwtAudience = configService.get<string>('JWT_AUDIENCE', 'skillskuul-client');
    this.refreshTokenTtlDays = configService.get<number>('REFRESH_TOKEN_TTL_DAYS', 7);
  }

  async signAccessToken(user: AuthenticatedUser): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      email: user.email,
      status: user.status,
      role: user.role,
    };

    return this.jwtService.signAsync(payload, {
      secret: this.jwtSecret,
      algorithm: 'HS256',
      expiresIn: this.jwtExpiresIn,
      issuer: this.jwtIssuer,
      audience: this.jwtAudience,
    });
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    return this.jwtService.verifyAsync<AccessTokenPayload>(token, {
      secret: this.jwtSecret,
      algorithms: ['HS256'],
      issuer: this.jwtIssuer,
      audience: this.jwtAudience,
    });
  }

  generateRefreshToken(): string {
    return randomBytes(64).toString('base64url');
  }

  hashRefreshToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  getRefreshTokenExpiry(now: Date = new Date()): Date {
    return new Date(now.getTime() + this.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
  }

  getRefreshCookieMaxAgeMs(): number {
    return this.refreshTokenTtlDays * 24 * 60 * 60 * 1000;
  }
}
