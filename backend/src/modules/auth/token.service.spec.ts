import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AccountStatus, UserRole } from '@prisma/client';
import { TokenService } from './token.service';

describe('TokenService', () => {
  const secret = 'test-secret-key-with-at-least-32-characters-123456';
  let tokenService: TokenService;
  let jwtService: JwtService;

  beforeEach(() => {
    jwtService = new JwtService();
    const configService = new ConfigService({
      JWT_ACCESS_SECRET: secret,
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_ISSUER: 'skillskuul-api',
      JWT_AUDIENCE: 'skillskuul-client',
      REFRESH_TOKEN_TTL_DAYS: 7,
    });
    tokenService = new TokenService(jwtService, configService);
  });

  it('should sign and verify a valid access token with issuer and audience', async () => {
    const token = await tokenService.signAccessToken({
      id: 'user-1',
      email: 'user@example.com',
      status: AccountStatus.ACTIVE,
      role: UserRole.USER,
    });

    const payload = await tokenService.verifyAccessToken(token);
    expect(payload.sub).toBe('user-1');
    expect(payload.email).toBe('user@example.com');
    expect(payload.status).toBe(AccountStatus.ACTIVE);
    expect(payload.iss).toBe('skillskuul-api');
    expect(payload.aud).toBe('skillskuul-client');
  });

  it('should reject expired access tokens', async () => {
    const expiredToken = await jwtService.signAsync(
      { sub: 'user-1', email: 'user@example.com', status: AccountStatus.ACTIVE },
      {
        secret,
        algorithm: 'HS256',
        issuer: 'skillskuul-api',
        audience: 'skillskuul-client',
        expiresIn: -10,
      },
    );

    await expect(tokenService.verifyAccessToken(expiredToken)).rejects.toThrow();
  });

  it('should reject tokens with wrong issuer or audience', async () => {
    const badIssuerToken = await jwtService.signAsync(
      { sub: 'user-1', email: 'user@example.com', status: AccountStatus.ACTIVE },
      {
        secret,
        algorithm: 'HS256',
        issuer: 'wrong-issuer',
        audience: 'skillskuul-client',
        expiresIn: '15m',
      },
    );

    await expect(tokenService.verifyAccessToken(badIssuerToken)).rejects.toThrow();
  });

  it('should generate unique opaque refresh tokens and deterministic SHA-256 hashes', () => {
    const t1 = tokenService.generateRefreshToken();
    const t2 = tokenService.generateRefreshToken();

    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThan(60);

    const h1 = tokenService.hashRefreshToken(t1);
    const h2 = tokenService.hashRefreshToken(t1);
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(t1);
  });
});
