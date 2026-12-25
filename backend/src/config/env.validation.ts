import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export enum NodeEnvironment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

export enum LogLevel {
  Error = 'error',
  Warn = 'warn',
  Log = 'log',
  Debug = 'debug',
  Verbose = 'verbose',
}

export enum CookieSameSite {
  Lax = 'lax',
  Strict = 'strict',
  None = 'none',
}

function parseOptionalBoolean(value: unknown): boolean | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') {
      return true;
    }
    if (normalized === 'false' || normalized === '0') {
      return false;
    }
  }
  return Boolean(value);
}

export class EnvironmentVariables {
  @IsEnum(NodeEnvironment)
  NODE_ENV: NodeEnvironment = NodeEnvironment.Development;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 4000;

  @IsString()
  API_PREFIX = 'api';

  @IsString()
  CORS_ORIGINS = 'http://localhost:3000';

  @IsEnum(LogLevel)
  LOG_LEVEL: LogLevel = LogLevel.Log;

  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    parseOptionalBoolean(obj['SWAGGER_ENABLED']),
  )
  @IsBoolean()
  SWAGGER_ENABLED?: boolean;

  @IsString()
  BODY_LIMIT = '1mb';

  @Type(() => Number)
  @IsInt()
  @Min(1000)
  THROTTLE_TTL_MS = 60_000;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  THROTTLE_LIMIT = 100;

  @IsOptional()
  @IsString()
  DATABASE_URL?: string;

  // Transactional Email (SMTP — optional in local dev; never hardcoded)
  @IsOptional()
  @IsString()
  MAIL_PROVIDER = 'gmail';

  @IsOptional()
  @IsString()
  SMTP_HOST?: string;

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  SMTP_PORT?: number;

  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    parseOptionalBoolean(obj['SMTP_SECURE']),
  )
  @IsBoolean()
  SMTP_SECURE = false;

  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @IsOptional()
  @IsString()
  SMTP_PASSWORD?: string;

  @IsOptional()
  @IsString()
  SMTP_FROM_EMAIL?: string;

  @IsOptional()
  @IsString()
  SMTP_FROM_NAME = 'Skiilskuul';

  @IsOptional()
  @IsString()
  FRONTEND_URL = 'http://localhost:5173';

  // Authentication & Cookies
  @IsOptional()
  @IsString()
  @MinLength(32)
  JWT_ACCESS_SECRET?: string;

  @IsString()
  JWT_ACCESS_EXPIRES_IN = '15m';

  @IsString()
  JWT_ISSUER = 'skillskuul-api';

  @IsString()
  JWT_AUDIENCE = 'skillskuul-client';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  REFRESH_TOKEN_TTL_DAYS = 7;

  @IsString()
  REFRESH_COOKIE_NAME = 'refresh_token';

  @IsEnum(CookieSameSite)
  COOKIE_SAME_SITE: CookieSameSite = CookieSameSite.Lax;

  @IsOptional()
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    parseOptionalBoolean(obj['COOKIE_SECURE']),
  )
  @IsBoolean()
  COOKIE_SECURE?: boolean;
}

export function isSwaggerEnabled(
  nodeEnv: NodeEnvironment,
  swaggerEnabledEnv: boolean | undefined,
): boolean {
  if (typeof swaggerEnabledEnv === 'boolean') {
    return swaggerEnabledEnv;
  }
  return nodeEnv !== NodeEnvironment.Production;
}

export function isCookieSecure(
  nodeEnv: NodeEnvironment,
  cookieSecureEnv: boolean | undefined,
): boolean {
  if (nodeEnv === NodeEnvironment.Production) {
    return true;
  }
  if (typeof cookieSecureEnv === 'boolean') {
    return cookieSecureEnv;
  }
  return false;
}

export function validateEnvironment(config: Record<string, unknown>): EnvironmentVariables {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    throw new Error(`Environment validation failed:\n${errors.toString()}`);
  }

  // Production fail-fast guards
  if (validatedConfig.NODE_ENV === NodeEnvironment.Production) {
    if (!validatedConfig.DATABASE_URL || validatedConfig.DATABASE_URL.trim().length === 0) {
      throw new Error('Environment validation failed: DATABASE_URL is required in production.');
    }

    if (
      !validatedConfig.JWT_ACCESS_SECRET ||
      validatedConfig.JWT_ACCESS_SECRET.trim().length < 32
    ) {
      throw new Error(
        'Environment validation failed: JWT_ACCESS_SECRET (>= 32 chars) is required in production.',
      );
    }

    const origins = validatedConfig.CORS_ORIGINS.split(',').map((origin) => origin.trim());
    if (origins.includes('*')) {
      throw new Error(
        'Environment validation failed: CORS_ORIGINS must not contain wildcard "*" in production.',
      );
    }
  }

  return validatedConfig;
}
