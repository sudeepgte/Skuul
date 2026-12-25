import { INestApplication } from '@nestjs/common';
import {
  AchievementCategory,
  AchievementVerificationLevel,
  ClubMembershipType,
  CompetitionStatus,
  SchoolStatus,
  StudentStatus,
  TeacherStatus,
  UserRole,
} from '@prisma/client';
import { Server } from 'http';
import request, { Response } from 'supertest';
import { TokenService } from '../src/modules/auth/token.service';
import { PrismaService } from '../src/modules/database/prisma.service';
import { createTestApp } from './utils/create-test-app';

function dataOf<T>(res: Response): T {
  return (res.body as { data: T }).data;
}

describe('Teacher Portal E2E & Cross-Dashboard Security (isolated *_test DB)', () => {
  let app: INestApplication;
  let httpServer: Server;
  let prisma: PrismaService;
  let tokenService: TokenService;

  const password = 'StrongPassword@123';
  let schoolAToken: string;
  let schoolAId: string;
  let schoolACode: string;
  let schoolBToken: string;
  let schoolBId: string;
  let schoolBCode: string;

  let teacherAToken: string;
  let teacherAId: string;
  let teacherBToken: string;
  let studentAToken: string;
  let studentAId: string;
  let studentUnassignedId: string;
  let clubAId: string;
  let competitionId: string;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    httpServer = app.getHttpServer() as Server;
    prisma = ctx.moduleRef.get(PrismaService);
    tokenService = ctx.moduleRef.get(TokenService);

    await prisma.teacherProgressObservation.deleteMany();
    await prisma.competitionRecommendation.deleteMany();
    await prisma.quizAttemptReview.deleteMany();
    await prisma.quizAttempt.deleteMany();
    await prisma.quizQuestion.deleteMany();
    await prisma.learningSubmissionReview.deleteMany();
    await prisma.learningSubmission.deleteMany();
    await prisma.learningActivity.deleteMany();
    await prisma.achievementVerification.deleteMany();
    await prisma.achievement.deleteMany();
    await prisma.clubAttendance.deleteMany();
    await prisma.clubActivity.deleteMany();
    await prisma.clubMembership.deleteMany();
    await prisma.schoolClub.deleteMany();
    await prisma.competitionResult.deleteMany();
    await prisma.competitionTeamMember.deleteMany();
    await prisma.competitionTeam.deleteMany();
    await prisma.competitionParticipation.deleteMany();
    await prisma.competition.deleteMany();
    await prisma.schoolAnnouncement.deleteMany();
    await prisma.teacherSchoolAssignment.deleteMany();
    await prisma.schoolAuditLog.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.consentHistory.deleteMany();
    await prisma.parentConsent.deleteMany();
    await prisma.refreshSession.deleteMany();
    await prisma.studentProfile.deleteMany();
    await prisma.teacherProfile.deleteMany();
    await prisma.school.deleteMany();
    await prisma.user.deleteMany();

    const regA = await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'sa-t@school.edu',
        password,
        fullName: 'Admin A',
        role: UserRole.SCHOOL_ADMIN,
        schoolName: 'Alpha Academy',
      })
      .expect(201);
    const schoolA = dataOf<{ school: { id: string; code: string } }>(regA).school;
    schoolAId = schoolA.id;
    schoolACode = schoolA.code;
    await prisma.school.update({
      where: { id: schoolAId },
      data: { status: SchoolStatus.APPROVED, approvedAt: new Date() },
    });

    const regB = await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'sb-t@school.edu',
        password,
        fullName: 'Admin B',
        role: UserRole.SCHOOL_ADMIN,
        schoolName: 'Beta Academy',
      })
      .expect(201);
    const schoolB = dataOf<{ school: { id: string; code: string } }>(regB).school;
    schoolBId = schoolB.id;
    schoolBCode = schoolB.code;
    await prisma.school.update({
      where: { id: schoolBId },
      data: { status: SchoolStatus.APPROVED, approvedAt: new Date() },
    });

    const loginSA = await request(httpServer)
      .post('/api/v1/auth/login')
      .send({ email: 'sa-t@school.edu', password })
      .expect(200);
    schoolAToken = dataOf<{ accessToken: string }>(loginSA).accessToken;

    const sbUser = await prisma.user.findUniqueOrThrow({
      where: { email: 'sb-t@school.edu' },
      select: { id: true, email: true, role: true, status: true },
    });
    schoolBToken = await tokenService.signAccessToken(sbUser);

    await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'teacher-a@school.edu',
        password,
        fullName: 'Dr. Meera Nair',
        role: UserRole.TEACHER,
        schoolCode: schoolACode,
        employeeId: 'EMP-A01',
        department: 'Science',
        subject: 'Science',
      })
      .expect(201);

    await request(httpServer)
      .post('/api/v1/auth/login')
      .send({ email: 'teacher-a@school.edu', password })
      .expect(401);

    const pendingTeacher = await prisma.teacherProfile.findFirstOrThrow({
      where: { employeeId: 'EMP-A01' },
    });
    teacherAId = pendingTeacher.id;

    const adminNotifs = await prisma.notification.findMany({
      where: { schoolId: schoolAId, type: 'NEW_TEACHER_REGISTRATION' },
    });
    expect(adminNotifs.length).toBe(1);

    await request(httpServer)
      .patch(`/api/v1/teachers/${teacherAId}/status`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: TeacherStatus.APPROVED })
      .expect(200);

    const loginTA = await request(httpServer)
      .post('/api/v1/auth/login')
      .send({ email: 'teacher-a@school.edu', password })
      .expect(200);
    const loginTAData = dataOf<{ accessToken: string; school: { id: string } }>(loginTA);
    teacherAToken = loginTAData.accessToken;
    expect(loginTAData.school.id).toBe(schoolAId);

    await request(httpServer)
      .post('/api/v1/teachers/assignments')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({
        teacherId: teacherAId,
        className: '10',
        section: 'A',
        subject: 'Science',
        roleLabel: 'CLASS_TEACHER',
      })
      .expect(201);

    await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'teacher-b@school.edu',
        password,
        fullName: 'Mr. Vikram',
        role: UserRole.TEACHER,
        schoolCode: schoolBCode,
        employeeId: 'EMP-B01',
        subject: 'Science',
      })
      .expect(201);
    const tB = await prisma.teacherProfile.findFirstOrThrow({ where: { employeeId: 'EMP-B01' } });
    await request(httpServer)
      .patch(`/api/v1/teachers/${tB.id}/status`)
      .set('Authorization', `Bearer ${schoolBToken}`)
      .send({ status: TeacherStatus.APPROVED })
      .expect(200);
    const tbUser = await prisma.user.findUniqueOrThrow({
      where: { email: 'teacher-b@school.edu' },
      select: { id: true, email: true, role: true, status: true },
    });
    teacherBToken = await tokenService.signAccessToken(tbUser);

    await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'stu-10a@school.edu',
        password,
        fullName: 'Ananya Verma',
        role: UserRole.USER,
        schoolCode: schoolACode,
        admissionNumber: 'ADM-10A',
        studentClass: '10',
        section: 'A',
        parentName: 'Secret Parent Name',
        parentContact: '+91-9999900000',
        consentAccepted: true,
      })
      .expect(201);
    const sA = await prisma.studentProfile.findFirstOrThrow({
      where: { admissionNumber: 'ADM-10A' },
    });
    studentAId = sA.id;
    await request(httpServer)
      .patch(`/api/v1/students/${studentAId}/status`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: StudentStatus.APPROVED })
      .expect(200);
    const saUser = await prisma.user.findUniqueOrThrow({
      where: { email: 'stu-10a@school.edu' },
      select: { id: true, email: true, role: true, status: true },
    });
    studentAToken = await tokenService.signAccessToken(saUser);

    await request(httpServer)
      .post('/api/v1/auth/register')
      .send({
        email: 'stu-9b@school.edu',
        password,
        fullName: 'Rohan Unassigned',
        role: UserRole.USER,
        schoolCode: schoolACode,
        admissionNumber: 'ADM-9B',
        studentClass: '9',
        section: 'B',
        consentAccepted: true,
      })
      .expect(201);
    const sU = await prisma.studentProfile.findFirstOrThrow({
      where: { admissionNumber: 'ADM-9B' },
    });
    studentUnassignedId = sU.id;
    await request(httpServer)
      .patch(`/api/v1/students/${studentUnassignedId}/status`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: StudentStatus.APPROVED })
      .expect(200);

    const clubRes = await request(httpServer)
      .post('/api/v1/school-admin/clubs')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({
        name: 'Science Explorers',
        category: 'STEM',
        coordinatorId: teacherAId,
        membershipType: ClubMembershipType.OPEN,
      })
      .expect(201);
    clubAId = dataOf<{ id: string }>(clubRes).id;

    const comp = await prisma.competition.create({
      data: {
        organiserName: 'National Science Trust',
        name: 'National Science Olympiad',
        category: 'Science',
        registrationDeadline: new Date(Date.now() + 14 * 86400000),
        competitionDate: new Date(Date.now() + 30 * 86400000),
        status: CompetitionStatus.PUBLISHED,
      },
    });
    competitionId = comp.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces RBAC: Student cannot access Teacher APIs, Teacher cannot access School Admin APIs', async () => {
    await request(httpServer)
      .get('/api/v1/teacher-portal/dashboard')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(403);
    await request(httpServer)
      .get('/api/v1/school-admin/dashboard')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(403);
  });

  it('shows assigned Class 10-A and hides unassigned Class 9-B and parent contact details', async () => {
    const stuRes = await request(httpServer)
      .get('/api/v1/teacher-portal/students')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);
    const ids = dataOf<{ students: { id: string }[] }>(stuRes).students.map((s) => s.id);
    expect(ids).toContain(studentAId);
    expect(ids).not.toContain(studentUnassignedId);

    const profRes = await request(httpServer)
      .get(`/api/v1/teacher-portal/students/${studentAId}`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);
    const profJson = JSON.stringify(dataOf<unknown>(profRes));
    expect(profJson).not.toContain('Secret Parent Name');
    expect(profJson).not.toContain('+91-9999900000');

    await request(httpServer)
      .get(`/api/v1/teacher-portal/students/${studentUnassignedId}`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(403);
  });

  it('runs complete Teacher -> Student -> Teacher -> School Admin learning flow', async () => {
    await request(httpServer)
      .post('/api/v1/teacher-portal/learning-content')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        title: 'Laws of Motion Notes',
        subject: 'Science',
        contentType: 'PDF_NOTES',
        materialUrl: 'https://example.edu/laws-of-motion.pdf',
        targetClass: '10',
        targetSection: 'A',
      })
      .expect(201);

    const asgRes = await request(httpServer)
      .post('/api/v1/teacher-portal/assignments')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        title: 'Force & Acceleration Worksheet',
        subject: 'Science',
        targetClass: '10',
        targetSection: 'A',
        maxMarks: 50,
        startDate: new Date(Date.now() - 3600000).toISOString(),
        deadline: new Date(Date.now() + 7 * 86400000).toISOString(),
      })
      .expect(201);
    const assignmentId = dataOf<{ id: string }>(asgRes).id;

    await request(httpServer)
      .get(`/api/v1/teacher-portal/assignments/${assignmentId}/submissions`)
      .set('Authorization', `Bearer ${teacherBToken}`)
      .expect(404);

    const hub = await request(httpServer)
      .get('/api/v1/student-portal/learning')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);
    expect(dataOf<{ activities: unknown[] }>(hub).activities.length).toBeGreaterThanOrEqual(2);

    const subRes = await request(httpServer)
      .post(`/api/v1/student-portal/learning/${assignmentId}/submit`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ submissionText: 'F = ma solution attached.' })
      .expect(201);
    const submissionId = dataOf<{ id: string }>(subRes).id;

    await request(httpServer)
      .post(
        `/api/v1/teacher-portal/assignments/${assignmentId}/submissions/${submissionId}/evaluate`,
      )
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ score: 45, feedback: 'Great clarity!', status: 'GRADED', releaseFeedback: true })
      .expect(201);

    await request(httpServer)
      .post(
        `/api/v1/teacher-portal/assignments/${assignmentId}/submissions/${submissionId}/evaluate`,
      )
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ score: 999, feedback: 'Too high', status: 'GRADED' })
      .expect(400);

    const quizRes = await request(httpServer)
      .post('/api/v1/teacher-portal/quizzes')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        title: 'Unit 1 Science Quiz',
        subject: 'Science',
        targetClass: '10',
        targetSection: 'A',
        startDate: new Date(Date.now() - 3600000).toISOString(),
        deadline: new Date(Date.now() + 7 * 86400000).toISOString(),
        maxAttempts: 1,
        resultReleasePolicy: 'MANUAL',
        status: 'PUBLISHED',
        questions: [
          {
            questionText: 'SI unit of force?',
            questionType: 'MULTIPLE_CHOICE',
            options: ['Newton', 'Joule', 'Watt'],
            correctAnswer: 'Newton',
            marks: 5,
          },
        ],
      })
      .expect(201);
    const quizData = dataOf<{ id: string; quizQuestions: { id: string }[] }>(quizRes);
    const quizId = quizData.id;
    const qId = quizData.quizQuestions[0].id;

    const hubWithQuiz = await request(httpServer)
      .get('/api/v1/student-portal/learning')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);
    const activities = dataOf<{
      activities: { id: string; quizQuestions: { correctAnswer?: unknown }[] }[];
    }>(hubWithQuiz).activities;
    const quizItem = activities.find((a) => a.id === quizId);
    expect(quizItem?.quizQuestions[0].correctAnswer).toBeUndefined();

    const attemptRes = await request(httpServer)
      .post(`/api/v1/student-portal/learning/${quizId}/quiz-attempt`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ answers: { [qId]: 'Newton' } })
      .expect(201);
    expect(dataOf<{ score: number | null }>(attemptRes).score).toBeNull();

    await request(httpServer)
      .post(`/api/v1/student-portal/learning/${quizId}/quiz-attempt`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ answers: { [qId]: 'Joule' } })
      .expect(400);

    await request(httpServer)
      .post(`/api/v1/teacher-portal/quizzes/${quizId}/release-results`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(201);

    await request(httpServer)
      .post('/api/v1/teacher-portal/announcements')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        title: 'Lab Safety Reminder',
        description: 'Bring lab coats on Friday.',
        category: 'Reminder',
        targetAudience: 'SECTION',
        targetClass: '10',
        targetSection: 'A',
        status: 'PUBLISHED',
      })
      .expect(201);

    await request(httpServer)
      .post('/api/v1/teacher-portal/announcements')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        title: 'School Wide',
        description: 'Should fail',
        category: 'General',
        targetAudience: 'ALL',
        targetClass: '10',
        status: 'PUBLISHED',
      })
      .expect(400);

    await request(httpServer)
      .post(`/api/v1/student-portal/communities/${clubAId}/join`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(201);
    const actRes = await request(httpServer)
      .post(`/api/v1/teacher-portal/clubs/${clubAId}/activities`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        title: 'Telescope Session',
        activityDate: new Date(Date.now() + 86400000).toISOString(),
        location: 'Rooftop Lab',
      })
      .expect(201);
    await request(httpServer)
      .post(
        `/api/v1/teacher-portal/clubs/${clubAId}/activities/${dataOf<{ id: string }>(actRes).id}/attendance`,
      )
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ records: [{ studentId: studentAId, status: 'PRESENT' }] })
      .expect(201);

    await request(httpServer)
      .post(`/api/v1/teacher-portal/competitions/${competitionId}/recommend`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        studentId: studentAId,
        reason: 'Consistent top lab performer',
        relevantSkills: ['Physics'],
      })
      .expect(201);

    const schoolAch = await request(httpServer)
      .post('/api/v1/student-portal/passport/achievements')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        title: 'Science Exhibition Winner',
        category: AchievementCategory.ACADEMIC,
        achievementDate: '2026-12-01',
      })
      .expect(201);
    await request(httpServer)
      .post(`/api/v1/teacher-portal/achievements/${dataOf<{ id: string }>(schoolAch).id}/review`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ action: 'VERIFIED', remarks: 'Verified by class teacher' })
      .expect(201);

    const extAch = await prisma.achievement.create({
      data: {
        schoolId: schoolAId,
        studentId: studentAId,
        title: 'External Cert',
        category: AchievementCategory.EXTERNAL_CERTIFICATE,
        achievementDate: new Date('2026-12-01'),
        submittedById: (
          await prisma.studentProfile.findUniqueOrThrow({ where: { id: studentAId } })
        ).userId,
        verificationLevel: AchievementVerificationLevel.EXTERNAL_ORGANISER,
      },
    });
    await request(httpServer)
      .post(`/api/v1/teacher-portal/achievements/${extAch.id}/review`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ action: 'VERIFIED' })
      .expect(403);

    const adminMon = await request(httpServer)
      .get('/api/v1/school-admin/learning-activities')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .expect(200);
    expect(dataOf<{ activities: unknown[] }>(adminMon).activities.length).toBeGreaterThanOrEqual(2);

    await request(httpServer)
      .get('/api/v1/teacher-portal/reports/student-progress')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);
    await request(httpServer)
      .get('/api/v1/teacher-portal/reports/class-summary/export?format=csv')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);
    await request(httpServer)
      .get('/api/v1/teacher-portal/reports/class-summary/export?format=xlsx')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);
    await request(httpServer)
      .get('/api/v1/teacher-portal/reports/class-summary/export?format=pdf')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);
  });
});
