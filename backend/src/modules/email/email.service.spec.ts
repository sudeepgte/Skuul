import { ConfigService } from '@nestjs/config';
import { EmailDeliveryStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { renderEmailTemplate } from './email-templates';
import { EmailService } from './email.service';

describe('EmailService & Transactional Templates', () => {
  it('renders HTML and plain-text fallback for school approval and rejection without leaking internal markup', () => {
    const approved = renderEmailTemplate('SCHOOL_APPROVED', {
      schoolName: 'Sunrise <Academy>',
      schoolCode: 'SKL-ABC123',
      applicantName: 'Principal Rao',
      loginUrl: 'http://localhost:5173/login',
    });
    expect(approved.subject).toContain('approved');
    expect(approved.html).toContain('Sunrise &lt;Academy&gt;');
    expect(approved.html).toContain('#DA7B93');
    expect(approved.text).toContain('SKL-ABC123');

    const rejected = renderEmailTemplate('SCHOOL_REJECTED', {
      schoolName: 'Sunrise Academy',
      schoolCode: 'SKL-ABC123',
      reason: 'Missing affiliation proof',
    });
    expect(rejected.html).toContain('Missing affiliation proof');
    expect(rejected.text).toContain('Missing affiliation proof');
  });

  it('prevents duplicate dispatch with idempotency keys and marks SENT via mock transport', async () => {
    const store = new Map<string, Record<string, unknown>>();
    const prisma = {
      emailDeliveryLog: {
        findUnique: jest.fn(
          ({ where }: { where: { idempotencyKey?: string; id?: string } }) => {
            if (where.idempotencyKey) return Promise.resolve(store.get(where.idempotencyKey) ?? null);
            for (const v of store.values()) {
              if (v['id'] === where.id) return Promise.resolve(v);
            }
            return Promise.resolve(null);
          },
        ),
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          const rec = { id: 'log-1', ...data, status: EmailDeliveryStatus.PENDING, attempts: 0 };
          store.set(String(data['idempotencyKey']), rec);
          return Promise.resolve(rec);
        }),
        update: jest.fn(
          ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
            for (const [k, v] of store.entries()) {
              if (v['id'] === where.id) {
                const next = { ...v, ...data };
                store.set(k, next);
                return Promise.resolve(next);
              }
            }
            return Promise.resolve(null);
          },
        ),
      },
    } as unknown as PrismaService;

    const config = { get: jest.fn(() => undefined) } as unknown as ConfigService;
    const service = new EmailService(prisma, config);
    const sendSpy = jest.fn().mockResolvedValue(undefined);
    service.setTransport({ send: sendSpy });

    const first = await service.queueAndSend({
      idempotencyKey: 'school:1:APPROVED',
      recipientEmail: 'principal@school.edu',
      schoolId: 'school-1',
      template: 'SCHOOL_APPROVED',
      payload: { schoolName: 'Alpha School', schoolCode: 'SKL-1' },
    });
    expect(first?.status).toBe(EmailDeliveryStatus.SENT);
    expect(sendSpy).toHaveBeenCalledTimes(1);

    // Second call with same idempotencyKey must NOT send duplicate email
    await service.queueAndSend({
      idempotencyKey: 'school:1:APPROVED',
      recipientEmail: 'principal@school.edu',
      schoolId: 'school-1',
      template: 'SCHOOL_APPROVED',
      payload: { schoolName: 'Alpha School', schoolCode: 'SKL-1' },
    });
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  it('tracks transient transport failure as FAILED without throwing', async () => {
    const rec = {
      id: 'log-fail',
      idempotencyKey: 'fail-key',
      recipientEmail: 'bad@school.edu',
      subject: 'Test',
      status: EmailDeliveryStatus.PENDING,
      attempts: 0,
    };
    const prisma = {
      emailDeliveryLog: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(rec),
        create: jest.fn().mockResolvedValue(rec),
        update: jest
          .fn()
          .mockImplementation(({ data }: { data: Record<string, unknown> }) =>
            Promise.resolve({ ...rec, ...data }),
          ),
      },
    } as unknown as PrismaService;

    const config = { get: jest.fn(() => undefined) } as unknown as ConfigService;
    const service = new EmailService(prisma, config);
    service.setTransport({ send: jest.fn().mockRejectedValue(new Error('SMTP timeout')) });

    const res = await service.queueAndSend({
      idempotencyKey: 'fail-key',
      recipientEmail: 'bad@school.edu',
      template: 'SCHOOL_REJECTED',
      payload: { schoolName: 'Beta School', schoolCode: 'SKL-2', reason: 'Incomplete' },
    });
    expect(res?.status).toBe(EmailDeliveryStatus.FAILED);
    expect(res?.lastError).toContain('SMTP timeout');
  });
});
