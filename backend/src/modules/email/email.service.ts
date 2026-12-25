import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailDeliveryStatus, Prisma } from '@prisma/client';
import nodemailer from 'nodemailer';
import { PrismaService } from '../database/prisma.service';
import { EmailTemplateKey, EmailTemplatePayload, renderEmailTemplate } from './email-templates';

export interface EmailTransport {
  send(message: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<void>;
}

export interface DispatchEmailInput {
  idempotencyKey: string;
  recipientEmail: string;
  recipientUserId?: string | null;
  schoolId?: string | null;
  template: EmailTemplateKey;
  payload: EmailTemplatePayload;
}

const PLACEHOLDER_PASSWORDS = new Set([
  '',
  'YOUR_NEW_GMAIL_APP_PASSWORD',
  'your_gmail_app_password',
  'change_me',
]);

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private customTransport: EmailTransport | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    if (this.config.get<string>('NODE_ENV') === 'test') return;
    if (!this.isSmtpConfigured()) {
      this.logger.warn(
        'Gmail SMTP is not yet fully configured (set SMTP_PASSWORD to a real Gmail App Password in backend/.env). Outgoing emails will stay PENDING in email_delivery_logs.',
      );
    } else {
      const host = this.config.get<string>('SMTP_HOST');
      const port = this.config.get<number>('SMTP_PORT') ?? 587;
      const from = this.config.get<string>('SMTP_FROM_EMAIL');
      this.logger.log(`SMTP email provider initialized (${host}:${port}, sender: ${from})`);
    }
  }

  /** Allows automated tests to inject a mock transport so no real emails are sent. */
  setTransport(transport: EmailTransport | null): void {
    this.customTransport = transport;
  }

  private getFrontendUrl(): string {
    return this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:5173';
  }

  isSmtpConfigured(): boolean {
    const host = this.config.get<string>('SMTP_HOST')?.trim();
    const from = this.config.get<string>('SMTP_FROM_EMAIL')?.trim();
    const user = this.config.get<string>('SMTP_USER')?.trim();
    const pass = this.config.get<string>('SMTP_PASSWORD')?.trim() ?? '';
    if (!host || !from || !user) return false;
    if (PLACEHOLDER_PASSWORDS.has(pass)) return false;
    return true;
  }

  private createNodemailerTransport() {
    const host = this.config.get<string>('SMTP_HOST') ?? 'smtp.gmail.com';
    const port = Number(this.config.get<number>('SMTP_PORT') ?? 587);
    const secure = this.config.get<boolean>('SMTP_SECURE') ?? false;
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASSWORD');

    return nodemailer.createTransport({
      host,
      port,
      secure, // false for STARTTLS on port 587
      requireTLS: !secure && port === 587,
      auth: user && pass ? { user, pass } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }

  /** Safe SMTP connectivity verification — never returns or logs credentials. */
  async verifyConnection(): Promise<{
    configured: boolean;
    connected: boolean;
    provider: string;
    sender: string | null;
    error?: string;
  }> {
    const provider = this.config.get<string>('MAIL_PROVIDER') ?? 'gmail';
    const sender = this.config.get<string>('SMTP_FROM_EMAIL') ?? null;

    if (!this.isSmtpConfigured()) {
      return {
        configured: false,
        connected: false,
        provider,
        sender,
        error: 'SMTP_PASSWORD is missing or still set to a placeholder value.',
      };
    }

    try {
      const transporter = this.createNodemailerTransport();
      await transporter.verify();
      return { configured: true, connected: true, provider, sender };
    } catch (err) {
      const message = err instanceof Error ? err.message.slice(0, 300) : 'SMTP verification failed';
      this.logger.warn(`SMTP verify failed: ${message}`);
      return { configured: true, connected: false, provider, sender, error: message };
    }
  }

  /**
   * Persists an idempotent EmailDeliveryLog entry and attempts delivery outside
   * critical DB transactions. Never silently discards failures and never throws
   * back into the caller's approval transaction.
   */
  async queueAndSend(input: DispatchEmailInput) {
    const frontendUrl = this.getFrontendUrl();
    const rendered = renderEmailTemplate(input.template, {
      ...input.payload,
      loginUrl: input.payload.loginUrl ?? `${frontendUrl}/login`,
      statusUrl: input.payload.statusUrl ?? `${frontendUrl}/login`,
    });

    const existing = await this.prisma.emailDeliveryLog.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      return existing;
    }

    const log = await this.prisma.emailDeliveryLog.create({
      data: {
        idempotencyKey: input.idempotencyKey.slice(0, 180),
        recipientEmail: input.recipientEmail.trim().toLowerCase(),
        recipientUserId: input.recipientUserId ?? null,
        schoolId: input.schoolId ?? null,
        template: input.template,
        subject: rendered.subject.slice(0, 220),
        status: EmailDeliveryStatus.PENDING,
        metadata: {
          schoolName: input.payload.schoolName ?? null,
          schoolCode: input.payload.schoolCode ?? null,
        } as Prisma.InputJsonValue,
      },
    });

    return this.attemptDelivery(log.id, rendered.html, rendered.text);
  }

  async attemptDelivery(logId: string, html: string, text: string) {
    const record = await this.prisma.emailDeliveryLog.findUnique({ where: { id: logId } });
    if (!record) throw new NotFoundException('Email delivery record not found');
    if (record.status === EmailDeliveryStatus.SENT) return record;

    if (!this.customTransport && !this.isSmtpConfigured()) {
      return this.prisma.emailDeliveryLog.update({
        where: { id: logId },
        data: {
          status: EmailDeliveryStatus.PENDING,
          lastError:
            'SMTP credentials incomplete (enter a valid Gmail App Password in SMTP_PASSWORD).',
        },
      });
    }

    await this.prisma.emailDeliveryLog.update({
      where: { id: logId },
      data: {
        status: EmailDeliveryStatus.PROCESSING,
        attempts: { increment: 1 },
      },
    });

    const fromName = this.config.get<string>('SMTP_FROM_NAME') ?? 'Skiilskuul';
    const fromEmail = this.config.get<string>('SMTP_FROM_EMAIL') ?? 'kvsudeep014@gmail.com';
    const from = `"${fromName}" <${fromEmail}>`;

    try {
      if (this.customTransport) {
        await this.customTransport.send({
          from,
          to: record.recipientEmail,
          subject: record.subject,
          html,
          text,
        });
      } else {
        const transporter = this.createNodemailerTransport();
        await transporter.sendMail({
          from,
          to: record.recipientEmail,
          subject: record.subject,
          html,
          text,
        });
      }

      return this.prisma.emailDeliveryLog.update({
        where: { id: logId },
        data: {
          status: EmailDeliveryStatus.SENT,
          sentAt: new Date(),
          lastError: null,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message.slice(0, 500) : 'Email delivery error';
      this.logger.warn(`Email delivery failed for log ${logId}: ${msg}`);
      return this.prisma.emailDeliveryLog.update({
        where: { id: logId },
        data: {
          status: EmailDeliveryStatus.FAILED,
          lastError: msg,
        },
      });
    }
  }

  async sendTestEmail(toEmail: string, actorUserId: string) {
    return this.queueAndSend({
      idempotencyKey: `test:${actorUserId}:${Date.now()}`,
      recipientEmail: toEmail,
      recipientUserId: actorUserId,
      template: 'SCHOOL_REGISTERED',
      payload: {
        schoolName: 'Skiilskuul SMTP Test',
        schoolCode: 'TEST-SMTP',
        applicantName: 'Administrator',
      },
    });
  }

  async listLogs(params: {
    status?: EmailDeliveryStatus;
    schoolId?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.EmailDeliveryLogWhereInput = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.schoolId ? { schoolId: params.schoolId } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.emailDeliveryLog.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.emailDeliveryLog.count({ where }),
    ]);
    return {
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }
}
