import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HttpLoggingMiddleware } from './common/middleware/http-logging.middleware';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { validateEnvironment } from './config/env.validation';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';
import { DatabaseModule } from './modules/database/database.module';
import { EmailModule } from './modules/email/email.module';
import { JudgeModule } from './modules/judge/judge.module';
import { HealthModule } from './modules/health/health.module';
import { LearningHubModule } from './modules/learning-hub/learning-hub.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { SchoolAdminModule } from './modules/school-admin/school-admin.module';
import { SkillfolioModule } from './modules/skillfolio/skillfolio.module';
import { SchoolContextModule } from './modules/school-context/school-context.module';
import { SchoolsModule } from './modules/schools/schools.module';
import { SocialFeedModule } from './modules/social-feed/social-feed.module';
import { StorageModule } from './modules/storage/storage.module';
import { StudentPortalModule } from './modules/student-portal/student-portal.module';
import { StudentsModule } from './modules/students/students.module';
import { SuperAdminModule } from './modules/super-admin/super-admin.module';
import { TeacherPortalModule } from './modules/teacher-portal/teacher-portal.module';
import { TeachersModule } from './modules/teachers/teachers.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => [
        {
          ttl: configService.get<number>('THROTTLE_TTL_MS', 60_000),
          limit: configService.get<number>('THROTTLE_LIMIT', 100),
        },
      ],
    }),
    DatabaseModule,
    AuditModule,
    EmailModule,
    NotificationsModule,
    StorageModule,
    SchoolContextModule,
    AuthModule,
    HealthModule,
    JudgeModule,
    SchoolsModule,
    SocialFeedModule,
    StudentsModule,
    TeachersModule,
    SchoolAdminModule,
    StudentPortalModule,
    TeacherPortalModule,
    SuperAdminModule,
    LearningHubModule,
    SkillfolioModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware, HttpLoggingMiddleware).forRoutes('{*path}');
  }
}
