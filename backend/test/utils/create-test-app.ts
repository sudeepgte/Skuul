import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { resolveSafeTestDatabaseUrl } from './test-db-guard';

// MUST resolve and override DATABASE_URL BEFORE importing AppModule,
// because ConfigModule.forRoot() reads process.env at decorator evaluation time.
const BOOTSTRAP_TEST_DB_URL = resolveSafeTestDatabaseUrl();
process.env['NODE_ENV'] = 'test';
process.env['DATABASE_URL'] = BOOTSTRAP_TEST_DB_URL;

import { AppModule } from '../../src/app.module';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { ResponseTransformInterceptor } from '../../src/common/interceptors/response-transform.interceptor';

export const TEST_CORS_ORIGIN = 'http://localhost:3000';
export const TEST_JWT_SECRET = 'integration-test-jwt-secret-key-at-least-32-characters-long';

export interface TestAppContext {
  app: INestApplication;
  moduleRef: TestingModule;
}

let cachedSafeTestDbUrl: string | null = BOOTSTRAP_TEST_DB_URL;

export async function createTestApp(overrides?: {
  bodyLimit?: string;
  throttleLimit?: string;
}): Promise<TestAppContext> {
  if (!cachedSafeTestDbUrl) {
    cachedSafeTestDbUrl = resolveSafeTestDatabaseUrl();
  }
  const safeTestDbUrl = cachedSafeTestDbUrl;

  process.env['NODE_ENV'] = 'test';
  process.env['DATABASE_URL'] = safeTestDbUrl;
  process.env['JWT_ACCESS_SECRET'] = process.env['JWT_ACCESS_SECRET'] ?? TEST_JWT_SECRET;
  process.env['JWT_ACCESS_EXPIRES_IN'] = '15m';
  process.env['JWT_ISSUER'] = 'skillskuul-api';
  process.env['JWT_AUDIENCE'] = 'skillskuul-client';
  process.env['CORS_ORIGINS'] = TEST_CORS_ORIGIN;
  process.env['BODY_LIMIT'] = overrides?.bodyLimit ?? '1mb';
  process.env['THROTTLE_TTL_MS'] = '60000';
  process.env['THROTTLE_LIMIT'] = overrides?.throttleLimit ?? '1000';
  process.env['COOKIE_SAME_SITE'] = 'lax';
  process.env['COOKIE_SECURE'] = 'false';
  process.env['SWAGGER_ENABLED'] = 'false';

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(ConfigService)
    .useValue(
      new ConfigService({
        NODE_ENV: 'test',
        DATABASE_URL: safeTestDbUrl,
        JWT_ACCESS_SECRET: process.env['JWT_ACCESS_SECRET'],
        JWT_ACCESS_EXPIRES_IN: '15m',
        JWT_ISSUER: 'skillskuul-api',
        JWT_AUDIENCE: 'skillskuul-client',
        CORS_ORIGINS: TEST_CORS_ORIGIN,
        BODY_LIMIT: overrides?.bodyLimit ?? '1mb',
        THROTTLE_TTL_MS: 60000,
        THROTTLE_LIMIT: Number(overrides?.throttleLimit ?? '1000'),
        COOKIE_SAME_SITE: 'lax',
        COOKIE_SECURE: false,
        SWAGGER_ENABLED: false,
      }),
    )
    .compile();

  const app = moduleRef.createNestApplication({ logger: false });
  const bodyLimit = overrides?.bodyLimit ?? '1mb';

  app.use(helmet());
  app.use(cookieParser());
  app.use(json({ limit: bodyLimit }));
  app.use(urlencoded({ extended: true, limit: bodyLimit }));

  app.enableCors({
    origin: [TEST_CORS_ORIGIN],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  });

  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      stopAtFirstError: false,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new ResponseTransformInterceptor());
  app.enableShutdownHooks();

  await app.init();

  return { app, moduleRef };
}
