import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { AccountStatus } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AccessTokenPayload, AuthenticatedUser } from '../types/auth.types';

@Injectable()
export class JwtAccessStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(configService: ConfigService) {
    const secret = configService.get<string>('JWT_ACCESS_SECRET');
    if (!secret || secret.trim().length < 32) {
      throw new Error('JWT_ACCESS_SECRET (>= 32 chars) must be configured.');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
      algorithms: ['HS256'],
      issuer: configService.get<string>('JWT_ISSUER', 'skillskuul-api'),
      audience: configService.get<string>('JWT_AUDIENCE', 'skillskuul-client'),
    });
  }

  validate(payload: AccessTokenPayload): AuthenticatedUser {
    if (!payload.sub || !payload.email || payload.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('Unauthorized');
    }

    return {
      id: payload.sub,
      email: payload.email,
      status: payload.status,
      role: payload.role,
    };
  }
}
