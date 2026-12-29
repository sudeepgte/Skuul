import { INestApplication } from '@nestjs/common';
import { SchoolStatus, UserRole } from '@prisma/client';
import { Server } from 'http';
import request, { Response } from 'supertest';
import { PrismaService } from '../src/modules/database/prisma.service';
import { createTestApp } from './utils/create-test-app';

function dataOf<T>(res: Response): T {
  return (res.body as { data: T }).data;
}

describe('Student Portal & School Admin Integration (isolated *_test DB)', () => {
  let app: INestApplication;
  let httpServer: Server;
  let prisma: PrismaService;

  const password = 'StrongPassword@123';
  let schoolAToken: string;
  let schoolAId: string;
  let schoolACode: string;
  let studentAToken: string;
  let studentAId: string;
  let studentBToken: string;
  let clubAId: string;
  let eventAId: string;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    httpServer = app.getHttpServer() as Server;
    prisma = ctx.moduleRef.get(PrismaService);

    await prisma.specialExperienceParticipation.deleteMany();
    await prisma.specialExperience.deleteMany();
    await prisma.leaderboardPointTransaction.deleteMany();
    await prisma.quizAttempt.deleteMany();
    await prisma.learningSubmission.deleteMany();
    await prisma.learningActivity.deleteMany();
    await prisma.message.deleteMany();
    await prisma.conversationMember.deleteMany();
    await prisma.conversation.deleteMany();
    await prisma.userBlock.deleteMany();
    await prisma.contentReport.deleteMany();
    await prisma.savedPost.deleteMany();
    await prisma.socialFollow.deleteMany();
    await prisma.socialReaction.deleteMany();
    await prisma.socialComment.deleteMany();
    await prisma.socialPost.deleteMany();
    await prisma.studentProject.deleteMany();
    await prisma.studentSkill.deleteMany();
    await prisma.studentInterest.deleteMany();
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
    await prisma.schoolReferenceStudent.deleteMany();
    await prisma.schoolReferenceTeacher.deleteMany();
    await prisma.refreshSession.deleteMany();
    await prisma.studentProfile.deleteMany();
    await prisma.teacherProfile.deleteMany();
    await prisma.school.deleteMany();
    await prisma.user.deleteMany();

    const regSchoolA = await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'sa-int@school.edu',
        password,
        fullName: 'School Admin A',
        role: UserRole.SCHOOL_ADMIN,
        schoolName: 'Horizon High',
      })
      .expect(201);
    const schoolA = dataOf<{ school: { id: string; code: string } }>(regSchoolA).school;
    schoolAId = schoolA.id;
    schoolACode = schoolA.code;

    await prisma.school.update({
      where: { id: schoolAId },
      data: { status: SchoolStatus.APPROVED, approvedAt: new Date() },
    });

    const loginAdmin = await request(httpServer)
      .post('/api/v1/auth/login')
      .send({ email: 'sa-int@school.edu', password })
      .expect(200);
    schoolAToken = dataOf<{ accessToken: string }>(loginAdmin).accessToken;

    const regSchoolB = await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'sb-int@school.edu',
        password,
        fullName: 'School Admin B',
        role: UserRole.SCHOOL_ADMIN,
        schoolName: 'Valley High',
      })
      .expect(201);
    const schoolB = dataOf<{ school: { id: string; code: string } }>(regSchoolB).school;
    await prisma.school.update({
      where: { id: schoolB.id },
      data: { status: SchoolStatus.APPROVED, approvedAt: new Date() },
    });

    await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'stu-a@school.edu',
        password,
        fullName: 'Asha Rao',
        role: UserRole.USER,
        schoolCode: schoolACode,
        admissionNumber: 'ADM-501',
        studentClass: '10',
        section: 'A',
        academicYear: '2026-2027',
        parentName: 'Ramesh Rao',
        parentContact: '9876543210',
        consentAccepted: true,
      })
      .expect(201);

    await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'stu-b@school.edu',
        password,
        fullName: 'Rohan Nair',
        role: UserRole.USER,
        schoolCode: schoolB.code,
        admissionNumber: 'ADM-901',
        studentClass: '10',
        section: 'A',
        academicYear: '2026-2027',
        parentName: 'Maya Nair',
        parentContact: '9123456789',
        consentAccepted: true,
      })
      .expect(201);

    const stuA = await prisma.studentProfile.findFirstOrThrow({ where: { schoolId: schoolAId } });
    studentAId = stuA.id;
    const stuB = await prisma.studentProfile.findFirstOrThrow({ where: { schoolId: schoolB.id } });

    await prisma.user.update({ where: { id: stuB.userId }, data: { status: 'ACTIVE' } });
    await prisma.studentProfile.update({ where: { id: stuB.id }, data: { status: 'APPROVED' } });
    const loginB = await request(httpServer)
      .post('/api/v1/auth/login')
      .send({ email: 'stu-b@school.edu', password })
      .expect(200);
    studentBToken = dataOf<{ accessToken: string }>(loginB).accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('blocks unapproved student from logging in & creates consent records + admin notification', async () => {
    await request(httpServer)
      .post('/api/v1/auth/login')
      .send({ email: 'stu-a@school.edu', password })
      .expect(401);

    const consents = await prisma.parentConsent.findMany({ where: { studentId: studentAId } });
    expect(consents.length).toBeGreaterThanOrEqual(2);

    const notifs = await request(httpServer)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .expect(200);
    expect(dataOf<{ items: unknown[] }>(notifs).items.length).toBeGreaterThanOrEqual(1);
  });

  it('allows login and Student Portal access after School Admin approves student', async () => {
    await request(httpServer)
      .patch(`/api/v1/students/${studentAId}/status`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    const loginA = await request(httpServer)
      .post('/api/v1/auth/login')
      .send({ email: 'stu-a@school.edu', password })
      .expect(200);
    const loginData = dataOf<{ accessToken: string; school: { id: string } }>(loginA);
    studentAToken = loginData.accessToken;
    expect(loginData.school.id).toBe(schoolAId);

    const home = await request(httpServer)
      .get('/api/v1/student-portal/home')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);
    expect(dataOf<{ welcome: { schoolCode: string } }>(home).welcome.schoolCode).toBe(schoolACode);
  });

  it('enforces RBAC: student cannot access School Admin endpoints or edit official identity', async () => {
    await request(httpServer)
      .get('/api/v1/school-admin/dashboard')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(403);

    await request(httpServer)
      .patch('/api/v1/student-portal/profile')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ admissionNumber: 'HACK-999' })
      .expect(400);
  });

  it('completes club & event workflows end-to-end with School Admin', async () => {
    const club = await request(httpServer)
      .post('/api/v1/school-admin/clubs')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ name: 'Astronomy Club', category: 'Science', membershipType: 'APPROVAL_REQUIRED' })
      .expect(201);
    clubAId = dataOf<{ id: string }>(club).id;

    const joinRes = await request(httpServer)
      .post(`/api/v1/student-portal/communities/${clubAId}/join`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(201);
    const membership = dataOf<{ id: string; status: string }>(joinRes);
    expect(membership.status).toBe('PENDING');

    await request(httpServer)
      .patch(`/api/v1/school-admin/clubs/memberships/${membership.id}`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    const ev = await request(httpServer)
      .post('/api/v1/school-admin/events')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({
        name: 'School Tech Expo',
        category: 'STEM',
        startDate: '2027-02-10',
        endDate: '2027-02-11',
        visibility: 'SCHOOL_ONLY',
        status: 'PUBLISHED',
      })
      .expect(201);
    eventAId = dataOf<{ id: string }>(ev).id;

    await request(httpServer)
      .post(`/api/v1/student-portal/events/${eventAId}/register`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(201);

    await request(httpServer)
      .post(`/api/v1/student-portal/events/${eventAId}/register`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(409);

    await request(httpServer)
      .post(`/api/v1/student-portal/events/${eventAId}/register`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(404);
  });

  it('enforces self-declared skill unverified, social ownership, and safe messaging isolation', async () => {
    const skill = await request(httpServer)
      .post('/api/v1/student-portal/profile/skills')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ name: 'Astrophotography' })
      .expect(201);
    expect(dataOf<{ isVerified: boolean }>(skill).isVerified).toBe(false);

    const post = await request(httpServer)
      .post('/api/v1/student-portal/feed/posts')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ content: 'My telescope photo!', visibility: 'SCHOOL' })
      .expect(201);

    await request(httpServer)
      .delete(`/api/v1/student-portal/feed/posts/${dataOf<{ id: string }>(post).id}`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(403);

    const stuB = await prisma.studentProfile.findFirstOrThrow({
      where: { user: { email: 'stu-b@school.edu' } },
    });
    await request(httpServer)
      .post('/api/v1/student-portal/messages/conversations')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ type: 'DIRECT', memberUserIds: [stuB.userId] })
      .expect(403);

    const ach = await request(httpServer)
      .post('/api/v1/student-portal/passport/achievements')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        title: 'Science Quiz Winner',
        category: 'ACADEMIC',
        achievementDate: '2026-12-20',
      })
      .expect(201);
    expect(dataOf<{ status: string }>(ach).status).toBe('PENDING');
  });

  it('enforces School Admin confirmation before students can see or register for competitions', async () => {
    const comp = await prisma.competition.create({
      data: {
        organiserName: 'SkillSkuul Platform',
        name: 'National Young Innovators Challenge 2027',
        category: 'Science & Technology',
        participationType: 'BOTH',
        registrationDeadline: new Date('2027-02-15T23:59:59Z'),
        competitionDate: new Date('2027-02-20'),
        status: 'PUBLISHED',
      },
    });

    const beforeA = await request(httpServer)
      .get('/api/v1/student-portal/competitions')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);
    expect(
      dataOf<{ competitions: Array<{ id: string }> }>(beforeA).competitions.some(
        (c) => c.id === comp.id,
      ),
    ).toBe(false);

    await request(httpServer)
      .post(`/api/v1/student-portal/competitions/${comp.id}/register`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ name: 'Alpha Innovators' })
      .expect(403);

    await request(httpServer)
      .post(`/api/v1/school-admin/competitions/${comp.id}/participate`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: 'CONFIRMED' })
      .expect(201);

    await request(httpServer)
      .post(`/api/v1/school-admin/competitions/${comp.id}/participate`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: 'CONFIRMED' })
      .expect(201);

    const partCount = await prisma.competitionParticipation.count({
      where: { competitionId: comp.id, schoolId: schoolAId },
    });
    expect(partCount).toBe(1);

    const afterA = await request(httpServer)
      .get('/api/v1/student-portal/competitions')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);
    expect(
      dataOf<{ competitions: Array<{ id: string }> }>(afterA).competitions.some(
        (c) => c.id === comp.id,
      ),
    ).toBe(true);

    const afterB = await request(httpServer)
      .get('/api/v1/student-portal/competitions')
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(200);
    expect(
      dataOf<{ competitions: Array<{ id: string }> }>(afterB).competitions.some(
        (c) => c.id === comp.id,
      ),
    ).toBe(false);

    await request(httpServer)
      .post(`/api/v1/student-portal/competitions/${comp.id}/register`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ name: 'Alpha Innovators' })
      .expect(201);
  });
});
