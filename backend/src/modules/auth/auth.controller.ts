import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CookieOptions, Request, Response } from 'express';
import { CookieSameSite, isCookieSecure, NodeEnvironment } from '../../config/env.validation';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import {
  AuthUserDto,
  LoginResponseDto,
  LogoutResponseDto,
  RefreshResponseDto,
} from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { TokenService } from './token.service';
import { AuthenticatedUser } from './types/auth.types';

const REFRESH_COOKIE_PATH = '/api/v1/auth';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  private readonly cookieName: string;
  private readonly cookieSecure: boolean;
  private readonly cookieSameSite: CookieSameSite;
  private readonly allowedOrigins: Set<string>;

  constructor(
    private readonly authService: AuthService,
    private readonly tokenService: TokenService,
    configService: ConfigService,
  ) {
    const nodeEnv = configService.get<NodeEnvironment>('NODE_ENV', NodeEnvironment.Development);
    this.cookieName = configService.get<string>('REFRESH_COOKIE_NAME', 'refresh_token');
    this.cookieSecure = isCookieSecure(
      nodeEnv,
      configService.get<boolean | undefined>('COOKIE_SECURE'),
    );
    this.cookieSameSite = configService.get<CookieSameSite>('COOKIE_SAME_SITE', CookieSameSite.Lax);
    // Browsers reject SameSite=None cookies unless Secure=true
    if (this.cookieSameSite === CookieSameSite.None) {
      this.cookieSecure = true;
    }
    const origins = configService
      .get<string>('CORS_ORIGINS', 'http://localhost:3000')
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0);
    this.allowedOrigins = new Set(origins);
  }

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register a new School Admin, Teacher, or User account' })
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Authenticate with email and password' })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid credentials' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponseDto> {
    const result = await this.authService.login(dto.email, dto.password, {
      userAgent: req.header('user-agent'),
      ipAddress: req.ip,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    res.cookie(this.cookieName, result.refreshToken, this.buildCookieOptions(true));

    return {
      accessToken: result.accessToken,
      user: result.user,
      school: result.school ?? null,
    };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Rotate refresh cookie and issue a new access token' })
  @ApiOkResponse({ type: RefreshResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing, expired, revoked, or reused refresh token' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RefreshResponseDto> {
    this.assertAllowedOrigin(req);

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');

    const rawRefreshToken = this.extractRefreshCookie(req);
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Unauthorized');
    }

    try {
      const result = await this.authService.refresh(rawRefreshToken, {
        userAgent: req.header('user-agent'),
        ipAddress: req.ip,
      });

      res.cookie(this.cookieName, result.refreshToken, this.buildCookieOptions(true));

      return { accessToken: result.accessToken };
    } catch (error) {
      res.clearCookie(this.cookieName, this.buildCookieOptions(false));
      throw error;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Revoke current refresh session and clear refresh cookie' })
  @ApiOkResponse({ type: LogoutResponseDto })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LogoutResponseDto> {
    this.assertAllowedOrigin(req);

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');

    const rawRefreshToken = this.extractRefreshCookie(req);
    await this.authService.logout(rawRefreshToken);
    res.clearCookie(this.cookieName, this.buildCookieOptions(false));

    return { loggedOut: true };
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Revoke all active refresh sessions for the current user' })
  @ApiOkResponse({ type: LogoutResponseDto })
  @ApiUnauthorizedResponse({ description: 'Unauthorized' })
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LogoutResponseDto> {
    if (!user) {
      throw new UnauthorizedException('Unauthorized');
    }

    await this.authService.logoutAll(user.id);
    res.clearCookie(this.cookieName, this.buildCookieOptions(false));

    return { loggedOut: true };
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Return current authenticated user identity' })
  @ApiOkResponse({ type: AuthUserDto })
  @ApiUnauthorizedResponse({ description: 'Unauthorized' })
  async me(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthUserDto> {
    if (!user) {
      throw new UnauthorizedException('Unauthorized');
    }

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    return this.authService.getCurrentUser(user.id);
  }

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active sessions and recent session history for current user' })
  async listSessions(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!user) {
      throw new UnauthorizedException('Unauthorized');
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    return this.authService.listSessions(user.id, this.extractRefreshCookie(req));
  }

  @Delete('sessions/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke an individual session owned by the current user' })
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    if (!user) {
      throw new UnauthorizedException('Unauthorized');
    }
    return this.authService.revokeSessionById(user.id, id);
  }

  @Post('sessions/revoke-others')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all active sessions except the current device' })
  async revokeOtherSessions(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Req() req: Request,
  ) {
    if (!user) {
      throw new UnauthorizedException('Unauthorized');
    }
    return this.authService.revokeOtherSessions(user.id, this.extractRefreshCookie(req));
  }

  private buildCookieOptions(includeMaxAge: boolean): CookieOptions {
    const options: CookieOptions = {
      httpOnly: true,
      secure: this.cookieSecure,
      sameSite: this.cookieSameSite,
      path: REFRESH_COOKIE_PATH,
    };

    if (includeMaxAge) {
      options.maxAge = this.tokenService.getRefreshCookieMaxAgeMs();
    }

    return options;
  }

  private extractRefreshCookie(req: Request): string | undefined {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const raw = cookies?.[this.cookieName];
    return typeof raw === 'string' && raw.length > 0 ? raw : undefined;
  }

  private assertAllowedOrigin(req: Request): void {
    const origin = req.header('origin');
    if (origin) {
      if (!this.allowedOrigins.has(origin)) {
        throw new ForbiddenException('Origin not allowed');
      }
      return;
    }

    // Fallback check against Referer when Origin header is omitted by client/proxy
    const referer = req.header('referer');
    if (referer) {
      try {
        const refererOrigin = new URL(referer).origin;
        if (!this.allowedOrigins.has(refererOrigin)) {
          throw new ForbiddenException('Origin not allowed');
        }
      } catch (error) {
        if (error instanceof ForbiddenException) {
          throw error;
        }
        throw new ForbiddenException('Origin not allowed');
      }
    }
  }
}
