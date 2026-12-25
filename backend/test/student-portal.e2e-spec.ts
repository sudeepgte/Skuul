import { INestApplication } from '@nestjs/common';
import { SchoolStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/modules/database/prisma.service';
import { createTestApp } from './utils/create-test-app';

describe('Student Portal & School Admin Integration (isolated *_test DB)', () => {
  let app: INestApplication;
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

    // Register & approve School A
    const regSchoolA = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'sa-int@school.edu',
        password,
        fullName: 'School Admin A',
        role: UserRole.SCHOOL_ADMIN,
        schoolName: 'Horizon High',
      })
      .expect(201);
    schoolAId = regSchoolA.body.data.school.id;
    schoolACode = regSchoolA.body.data.school.code;

    await prisma.school.update({
      where: { id: schoolAId },
      data: { status: SchoolStatus.APPROVED, approvedAt: new Date() },
    });

    const loginAdmin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'sa-int@school.edu', password })
      .expect(200);
    schoolAToken = loginAdmin.body.data.accessToken;

    // Seed School B for cross-school isolation check
    const regSchoolB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'sb-int@school.edu',
        password,
        fullName: 'School Admin B',
        role: UserRole.SCHOOL_ADMIN,
        schoolName: 'Valley High',
      })
      .expect(201);
    const schoolBId = regSchoolB.body.data.school.id;
    const schoolBCode = regSchoolB.body.data.school.code;
    await prisma.school.update({
      where: { id: schoolBId },
      data: { status: SchoolStatus.APPROVED, approvedAt: new Date() },
    });

    // Register Student A under School A (remains PENDING)
    await request(app.getHttpServer())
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

    // Register Student B under School B & approve
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'stu-b@school.edu',
        password,
        fullName: 'Rohan Nair',
        role: UserRole.USER,
        schoolCode: schoolBCode,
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
    const stuB = await prisma.studentProfile.findFirstOrThrow({ where: { schoolId: schoolBId } });

    await prisma.user.update({ where: { id: stuB.userId }, data: { status: 'ACTIVE' } });
    await prisma.studentProfile.update({ where: { id: stuB.id }, data: { status: 'APPROVED' } });
    const loginB = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'stu-b@school.edu', password })
      .expect(200);
    studentBToken = loginB.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('blocks unapproved student from logging in & creates consent records + admin notification', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'stu-a@school.edu', password })
      .expect(401);

    const consents = await prisma.parentConsent.findMany({ where: { studentId: studentAId } });
    expect(consents.length).toBeGreaterThanOrEqual(2);

    const notifs = await request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .expect(200);
    expect(notifs.body.data.items.length).toBeGreaterThanOrEqual(1);
  });

  it('allows login and Student Portal access after School Admin approves student', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/students/${studentAId}/status`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    const loginA = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'stu-a@school.edu', password })
      .expect(200);
    studentAToken = loginA.body.data.accessToken;
    expect(loginA.body.data.school.id).toBe(schoolAId);

    const home = await request(app.getHttpServer())
      .get('/api/v1/student-portal/home')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);
    expect(home.body.data.welcome.schoolCode).toBe(schoolACode);
  });

  it('enforces RBAC: student cannot access School Admin endpoints or edit official identity', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/school-admin/dashboard')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch('/api/v1/student-portal/profile')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ admissionNumber: 'HACK-999' })
      .expect(400);
  });

  it('completes club & event workflows end-to-end with School Admin', async () => {
    const club = await request(app.getHttpServer())
      .post('/api/v1/school-admin/clubs')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ name: 'Astronomy Club', category: 'Science', membershipType: 'APPROVAL_REQUIRED' })
      .expect(201);
    clubAId = club.body.data.id;

    const joinRes = await request(app.getHttpServer())
      .post(`/api/v1/student-portal/communities/${clubAId}/join`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(201);
    expect(joinRes.body.data.status).toBe('PENDING');

    await request(app.getHttpServer())
      .patch(`/api/v1/school-admin/clubs/memberships/${joinRes.body.data.id}`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    // Event
    const ev = await request(app.getHttpServer())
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
    eventAId = ev.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/student-portal/events/${eventAId}/register`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(201);

    // Duplicate blocked
    await request(app.getHttpServer())
      .post(`/api/v1/student-portal/events/${eventAId}/register`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(409);

    // Cross-school student blocked from SCHOOL_ONLY event
    await request(app.getHttpServer())
      .post(`/api/v1/student-portal/events/${eventAId}/register`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(404);
  });

  it('enforces self-declared skill unverified, social ownership, and safe messaging isolation', async () => {
    const skill = await request(app.getHttpServer())
      .post('/api/v1/student-portal/profile/skills')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ name: 'Astrophotography' })
      .expect(201);
    expect(skill.body.data.isVerified).toBe(false);

    const post = await request(app.getHttpServer())
      .post('/api/v1/student-portal/feed/posts')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ content: 'My telescope photo!', visibility: 'SCHOOL' })
      .expect(201);

    // Student B cannot edit or delete Student A's post
    await request(app.getHttpServer())
      .delete(`/api/v1/student-portal/feed/posts/${post.body.data.id}`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(403);

    // Cross-school direct messaging blocked
    const stuB = await prisma.studentProfile.findFirstOrThrow({ where: { user: { email: 'stu-b@school.edu' } } });
    await request(app.getHttpServer())
      .post('/api/v1/student-portal/messages/conversations')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ type: 'DIRECT', memberUserIds: [stuB.userId] })
      .expect(403);

    // Achievement submission stays PENDING
    const ach = await request(app.getHttpServer())
      .post('/api/v1/student-portal/passport/achievements')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        title: 'Science Quiz Winner',
        category: 'ACADEMIC',
        achievementDate: '2026-12-20',
      })
      .expect(201);
    expect(ach.body.data.status).toBe('PENDING');
  });
});
