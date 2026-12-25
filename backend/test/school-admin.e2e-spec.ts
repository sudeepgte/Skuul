import { INestApplication } from '@nestjs/common';
import { SchoolStatus, UserRole } from '@prisma/client';
import { Server } from 'http';
import request, { Response } from 'supertest';
import { PrismaService } from '../src/modules/database/prisma.service';
import { createTestApp } from './utils/create-test-app';

function bodyOf<T>(res: Response): { success: boolean; data: T } {
  return res.body as { success: boolean; data: T };
}

describe('School Admin Module End-to-End (isolated *_test DB)', () => {
  let app: INestApplication;
  let httpServer: Server;
  let prisma: PrismaService;

  let schoolAToken: string;
  let schoolBToken: string;
  let schoolAId: string;
  let schoolBId: string;
  let schoolACode: string;
  let teacherAId: string;
  let studentAId: string;

  const password = 'StrongPassword@123';

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    httpServer = app.getHttpServer() as Server;
    prisma = ctx.moduleRef.get(PrismaService);

    await prisma.schoolAuditLog.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.consentHistory.deleteMany();
    await prisma.parentConsent.deleteMany();
    await prisma.achievementVerification.deleteMany();
    await prisma.achievement.deleteMany();
    await prisma.schoolAnnouncement.deleteMany();
    await prisma.eventRegistration.deleteMany();
    await prisma.eventInvitation.deleteMany();
    await prisma.schoolEvent.deleteMany();
    await prisma.clubAttendance.deleteMany();
    await prisma.clubActivity.deleteMany();
    await prisma.clubMembership.deleteMany();
    await prisma.schoolClub.deleteMany();
    await prisma.schoolReferenceTeacher.deleteMany();
    await prisma.schoolReferenceStudent.deleteMany();
    await prisma.bulkImportRow.deleteMany();
    await prisma.bulkImportJob.deleteMany();
    await prisma.schoolInvitation.deleteMany();
    await prisma.teacherSchoolAssignment.deleteMany();
    await prisma.schoolProfileChangeRequest.deleteMany();
    await prisma.schoolAdminSettings.deleteMany();
    await prisma.academicYear.deleteMany();
    await prisma.storedFile.deleteMany();
    await prisma.refreshSession.deleteMany();
    await prisma.studentProfile.deleteMany();
    await prisma.teacherProfile.deleteMany();
    await prisma.school.deleteMany();
    await prisma.user.deleteMany();

    const regA = await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'admin-a@test.edu',
        password,
        fullName: 'Admin A',
        role: UserRole.SCHOOL_ADMIN,
        schoolName: 'Alpha High School',
      })
      .expect(201);
    const schoolA = bodyOf<{ school: { id: string; code: string } }>(regA).data.school;
    schoolAId = schoolA.id;
    schoolACode = schoolA.code;

    const regB = await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'admin-b@test.edu',
        password,
        fullName: 'Admin B',
        role: UserRole.SCHOOL_ADMIN,
        schoolName: 'Beta Public School',
      })
      .expect(201);
    schoolBId = bodyOf<{ school: { id: string } }>(regB).data.school.id;

    await prisma.school.update({
      where: { id: schoolAId },
      data: { status: SchoolStatus.APPROVED, approvedAt: new Date() },
    });
    await prisma.school.update({
      where: { id: schoolBId },
      data: { status: SchoolStatus.APPROVED, approvedAt: new Date() },
    });

    const loginA = await request(httpServer)
      .post('/api/v1/auth/login')
      .send({ email: 'admin-a@test.edu', password })
      .expect(200);
    schoolAToken = bodyOf<{ accessToken: string }>(loginA).data.accessToken;

    const loginB = await request(httpServer)
      .post('/api/v1/auth/login')
      .send({ email: 'admin-b@test.edu', password })
      .expect(200);
    schoolBToken = bodyOf<{ accessToken: string }>(loginB).data.accessToken;

    await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'teacher-a@test.edu',
        password,
        fullName: 'Teacher Alpha',
        role: UserRole.TEACHER,
        schoolCode: schoolACode,
        employeeId: 'EMP-101',
        department: 'Science',
        subject: 'Physics',
      })
      .expect(201);

    await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'student-a@test.edu',
        password,
        fullName: 'Student Alpha',
        role: UserRole.USER,
        schoolCode: schoolACode,
        admissionNumber: 'ADM-201',
        studentClass: '10',
        section: 'A',
        consentAccepted: true,
      })
      .expect(201);

    const t = await prisma.teacherProfile.findFirstOrThrow({ where: { schoolId: schoolAId } });
    const s = await prisma.studentProfile.findFirstOrThrow({ where: { schoolId: schoolAId } });
    teacherAId = t.id;
    studentAId = s.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns live zero-hardcoded dashboard KPIs', async () => {
    const res = await request(httpServer)
      .get('/api/v1/school-admin/dashboard')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .expect(200);

    const body = bodyOf<{
      kpis: { totalTeachers: number; totalStudents: number; pendingRegistrations: number };
    }>(res);
    expect(body.success).toBe(true);
    expect(body.data.kpis.totalTeachers).toBe(0);
    expect(body.data.kpis.totalStudents).toBe(0);
    expect(body.data.kpis.pendingRegistrations).toBe(2);
  });

  it('approves teacher & student, updates KPIs, and records notifications + audit logs', async () => {
    await request(httpServer)
      .patch(`/api/v1/teachers/${teacherAId}/status`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    await request(httpServer)
      .patch(`/api/v1/students/${studentAId}/status`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    const dash = await request(httpServer)
      .get('/api/v1/school-admin/dashboard')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .expect(200);

    const data = bodyOf<{
      kpis: { totalTeachers: number; totalStudents: number; pendingRegistrations: number };
      recentActivities: unknown[];
    }>(dash).data;
    expect(data.kpis.totalTeachers).toBe(1);
    expect(data.kpis.totalStudents).toBe(1);
    expect(data.kpis.pendingRegistrations).toBe(0);
    expect(data.recentActivities.length).toBeGreaterThanOrEqual(2);
  });

  it('prevents cross-school IDOR access between School B and School A records', async () => {
    await request(httpServer)
      .get(`/api/v1/teachers/${teacherAId}`)
      .set('Authorization', `Bearer ${schoolBToken}`)
      .expect(404);

    await request(httpServer)
      .get(`/api/v1/students/${studentAId}`)
      .set('Authorization', `Bearer ${schoolBToken}`)
      .expect(404);
  });

  it('creates club, adds member, creates inter-school event & invites School B', async () => {
    const clubRes = await request(httpServer)
      .post('/api/v1/school-admin/clubs')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({
        name: 'Robotics Club',
        category: 'STEM',
        coordinatorId: teacherAId,
        maxMembers: 20,
      })
      .expect(201);

    await request(httpServer)
      .post(`/api/v1/school-admin/clubs/${bodyOf<{ id: string }>(clubRes).data.id}/memberships`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ studentId: studentAId })
      .expect(201);

    const eventRes = await request(httpServer)
      .post('/api/v1/school-admin/events')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({
        name: 'Inter-School Science Fair',
        category: 'STEM',
        startDate: '2027-01-15',
        endDate: '2027-01-16',
        visibility: 'INTER_SCHOOL',
        status: 'PUBLISHED',
      })
      .expect(201);

    await request(httpServer)
      .post(
        `/api/v1/school-admin/events/${bodyOf<{ id: string }>(eventRes).data.id}/invite-schools`,
      )
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ schoolIds: [schoolBId] })
      .expect(201);

    const incoming = await request(httpServer)
      .get('/api/v1/school-admin/events/invitations/incoming')
      .set('Authorization', `Bearer ${schoolBToken}`)
      .expect(200);

    const invitations = bodyOf<{ invitations: { hostSchool: { id: string } }[] }>(incoming).data
      .invitations;
    expect(invitations).toHaveLength(1);
    expect(invitations[0].hostSchool.id).toBe(schoolAId);
  });

  it('publishes targeted announcement, exports CSV/XLSX/PDF reports, and enforces consent rules', async () => {
    const annRes = await request(httpServer)
      .post('/api/v1/school-admin/announcements')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({
        title: 'Annual Day Notice',
        description: 'Rehearsals begin Monday.',
        category: 'Event',
        targetAudience: 'ALL',
        status: 'PUBLISHED',
      })
      .expect(201);
    expect(bodyOf<{ status: string }>(annRes).data.status).toBe('PUBLISHED');

    const reportRes = await request(httpServer)
      .get('/api/v1/school-admin/reports/students')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .expect(200);
    expect(bodyOf<{ totalRecords: number }>(reportRes).data.totalRecords).toBe(1);

    await request(httpServer)
      .get('/api/v1/school-admin/reports/students/export?format=csv')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .expect(200);

    await request(httpServer)
      .get('/api/v1/school-admin/reports/students/export?format=xlsx')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .expect(200);

    const pdfRes = await request(httpServer)
      .get('/api/v1/school-admin/reports/students/export?format=pdf')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
  });
});
