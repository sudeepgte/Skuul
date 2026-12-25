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
import request from 'supertest';
import { TokenService } from '../src/modules/auth/token.service';
import { PrismaService } from '../src/modules/database/prisma.service';
import { createTestApp } from './utils/create-test-app';

describe('Teacher Portal E2E & Cross-Dashboard Security (isolated *_test DB)', () => {
  let app: INestApplication;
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

    // Register & approve School A and School B
    const regA = await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      email: 'sa-t@school.edu',
      password,
      fullName: 'Admin A',
      role: UserRole.SCHOOL_ADMIN,
      schoolName: 'Alpha Academy',
    }).expect(201);
    schoolAId = regA.body.data.school.id;
    schoolACode = regA.body.data.school.code;
    await prisma.school.update({ where: { id: schoolAId }, data: { status: SchoolStatus.APPROVED, approvedAt: new Date() } });

    const regB = await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      email: 'sb-t@school.edu',
      password,
      fullName: 'Admin B',
      role: UserRole.SCHOOL_ADMIN,
      schoolName: 'Beta Academy',
    }).expect(201);
    schoolBId = regB.body.data.school.id;
    schoolBCode = regB.body.data.school.code;
    await prisma.school.update({ where: { id: schoolBId }, data: { status: SchoolStatus.APPROVED, approvedAt: new Date() } });

    schoolAToken = (await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: 'sa-t@school.edu', password }).expect(200)).body.data.accessToken;
    const sbUser = await prisma.user.findUniqueOrThrow({ where: { email: 'sb-t@school.edu' }, select: { id: true, email: true, role: true, status: true } });
    schoolBToken = await tokenService.signAccessToken(sbUser);

    // Register Teacher A (PENDING) -> School Admin receives notification
    await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      email: 'teacher-a@school.edu',
      password,
      fullName: 'Dr. Meera Nair',
      role: UserRole.TEACHER,
      schoolCode: schoolACode,
      employeeId: 'EMP-A01',
      department: 'Science',
      subject: 'Science',
    }).expect(201);

    // Pending teacher MUST NOT login
    await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: 'teacher-a@school.edu', password }).expect(401);

    const pendingTeacher = await prisma.teacherProfile.findFirstOrThrow({ where: { employeeId: 'EMP-A01' } });
    teacherAId = pendingTeacher.id;

    // Verify School Admin got notification
    const adminNotifs = await prisma.notification.findMany({ where: { schoolId: schoolAId, type: 'NEW_TEACHER_REGISTRATION' } });
    expect(adminNotifs.length).toBe(1);

    // School Admin approves Teacher A
    await request(app.getHttpServer())
      .patch(`/api/v1/teachers/${teacherAId}/status`)
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({ status: TeacherStatus.APPROVED })
      .expect(200);

    // Teacher A logs in
    const loginTA = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: 'teacher-a@school.edu', password }).expect(200);
    teacherAToken = loginTA.body.data.accessToken;
    expect(loginTA.body.data.school.id).toBe(schoolAId);

    // School Admin assigns Teacher A to Class 10-A Science
    await request(app.getHttpServer())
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

    // Register & approve Teacher B in School B
    await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      email: 'teacher-b@school.edu',
      password,
      fullName: 'Mr. Vikram',
      role: UserRole.TEACHER,
      schoolCode: schoolBCode,
      employeeId: 'EMP-B01',
      subject: 'Science',
    }).expect(201);
    const tB = await prisma.teacherProfile.findFirstOrThrow({ where: { employeeId: 'EMP-B01' } });
    await request(app.getHttpServer())
      .patch(`/api/v1/teachers/${tB.id}/status`)
      .set('Authorization', `Bearer ${schoolBToken}`)
      .send({ status: TeacherStatus.APPROVED })
      .expect(200);
    const tbUser = await prisma.user.findUniqueOrThrow({ where: { email: 'teacher-b@school.edu' }, select: { id: true, email: true, role: true, status: true } });
    teacherBToken = await tokenService.signAccessToken(tbUser);

    // Register & approve Student A (Class 10-A) and Student Unassigned (Class 9-B)
    await request(app.getHttpServer()).post('/api/v1/auth/register').send({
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
    }).expect(201);
    const sA = await prisma.studentProfile.findFirstOrThrow({ where: { admissionNumber: 'ADM-10A' } });
    studentAId = sA.id;
    await request(app.getHttpServer()).patch(`/api/v1/students/${studentAId}/status`).set('Authorization', `Bearer ${schoolAToken}`).send({ status: StudentStatus.APPROVED }).expect(200);
    const saUser = await prisma.user.findUniqueOrThrow({ where: { email: 'stu-10a@school.edu' }, select: { id: true, email: true, role: true, status: true } });
    studentAToken = await tokenService.signAccessToken(saUser);

    await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      email: 'stu-9b@school.edu',
      password,
      fullName: 'Rohan Unassigned',
      role: UserRole.USER,
      schoolCode: schoolACode,
      admissionNumber: 'ADM-9B',
      studentClass: '9',
      section: 'B',
      consentAccepted: true,
    }).expect(201);
    const sU = await prisma.studentProfile.findFirstOrThrow({ where: { admissionNumber: 'ADM-9B' } });
    studentUnassignedId = sU.id;
    await request(app.getHttpServer()).patch(`/api/v1/students/${studentUnassignedId}/status`).set('Authorization', `Bearer ${schoolAToken}`).send({ status: StudentStatus.APPROVED }).expect(200);

    // School Admin creates Science Club assigned to Teacher A
    const clubRes = await request(app.getHttpServer())
      .post('/api/v1/school-admin/clubs')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .send({
        name: 'Science Explorers',
        category: 'STEM',
        coordinatorId: teacherAId,
        membershipType: ClubMembershipType.OPEN,
      })
      .expect(201);
    clubAId = clubRes.body.data.id;

    // Seed published competition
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
    await request(app.getHttpServer()).get('/api/v1/teacher-portal/dashboard').set('Authorization', `Bearer ${studentAToken}`).expect(403);
    await request(app.getHttpServer()).get('/api/v1/school-admin/dashboard').set('Authorization', `Bearer ${teacherAToken}`).expect(403);
  });

  it('shows assigned Class 10-A and hides unassigned Class 9-B and parent contact details', async () => {
    const stuRes = await request(app.getHttpServer())
      .get('/api/v1/teacher-portal/students')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);
    expect(stuRes.body.data.students.map((s: { id: string }) => s.id)).toContain(studentAId);
    expect(stuRes.body.data.students.map((s: { id: string }) => s.id)).not.toContain(studentUnassignedId);

    const profRes = await request(app.getHttpServer())
      .get(`/api/v1/teacher-portal/students/${studentAId}`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);
    expect(JSON.stringify(profRes.body.data)).not.toContain('Secret Parent Name');
    expect(JSON.stringify(profRes.body.data)).not.toContain('+91-9999900000');

    // Unassigned student MUST return 403
    await request(app.getHttpServer())
      .get(`/api/v1/teacher-portal/students/${studentUnassignedId}`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(403);
  });

  it('runs complete Teacher -> Student -> Teacher -> School Admin learning flow', async () => {
    // 1. Learning content
    await request(app.getHttpServer())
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

    // 2. Assignment creation
    const asgRes = await request(app.getHttpServer())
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
    const assignmentId = asgRes.body.data.id;

    // Cross-school / cross-teacher evaluation MUST be blocked (404 avoids cross-school ID enumeration)
    await request(app.getHttpServer())
      .get(`/api/v1/teacher-portal/assignments/${assignmentId}/submissions`)
      .set('Authorization', `Bearer ${teacherBToken}`)
      .expect(404);

    // 3. Student sees content & assignment in Learning Hub and submits
    const hub = await request(app.getHttpServer())
      .get('/api/v1/student-portal/learning')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);
    expect(hub.body.data.activities.length).toBeGreaterThanOrEqual(2);

    const subRes = await request(app.getHttpServer())
      .post(`/api/v1/student-portal/learning/${assignmentId}/submit`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ submissionText: 'F = ma solution attached.' })
      .expect(201);
    const submissionId = subRes.body.data.id;

    // 4. Teacher evaluates and releases marks
    await request(app.getHttpServer())
      .post(`/api/v1/teacher-portal/assignments/${assignmentId}/submissions/${submissionId}/evaluate`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ score: 45, feedback: 'Great clarity!', status: 'GRADED', releaseFeedback: true })
      .expect(201);

    // Marks > maxMarks rejected
    await request(app.getHttpServer())
      .post(`/api/v1/teacher-portal/assignments/${assignmentId}/submissions/${submissionId}/evaluate`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ score: 999, feedback: 'Too high', status: 'GRADED' })
      .expect(400);

    // 5. Quiz creation, answer key protection, objective auto-scoring
    const quizRes = await request(app.getHttpServer())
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
    const quizId = quizRes.body.data.id;
    const qId = quizRes.body.data.quizQuestions[0].id;

    // Student hub MUST NOT leak correctAnswer before release
    const hubWithQuiz = await request(app.getHttpServer())
      .get('/api/v1/student-portal/learning')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);
    const quizItem = hubWithQuiz.body.data.activities.find((a: { id: string }) => a.id === quizId);
    expect(quizItem.quizQuestions[0].correctAnswer).toBeUndefined();

    // Student attempts quiz -> auto-scored, withheld until release
    const attemptRes = await request(app.getHttpServer())
      .post(`/api/v1/student-portal/learning/${quizId}/quiz-attempt`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ answers: { [qId]: 'Newton' } })
      .expect(201);
    expect(attemptRes.body.data.score).toBeNull();

    // Second attempt blocked by maxAttempts
    await request(app.getHttpServer())
      .post(`/api/v1/student-portal/learning/${quizId}/quiz-attempt`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ answers: { [qId]: 'Joule' } })
      .expect(400);

    // Teacher releases quiz results
    await request(app.getHttpServer())
      .post(`/api/v1/teacher-portal/quizzes/${quizId}/release-results`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(201);

    // 6. Announcement
    await request(app.getHttpServer())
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

    // Teacher cannot publish school-wide announcement (ALL)
    await request(app.getHttpServer())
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

    // 7. Club activity & attendance
    await request(app.getHttpServer()).post(`/api/v1/student-portal/communities/${clubAId}/join`).set('Authorization', `Bearer ${studentAToken}`).expect(201);
    const actRes = await request(app.getHttpServer())
      .post(`/api/v1/teacher-portal/clubs/${clubAId}/activities`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ title: 'Telescope Session', activityDate: new Date(Date.now() + 86400000).toISOString(), location: 'Rooftop Lab' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/teacher-portal/clubs/${clubAId}/activities/${actRes.body.data.id}/attendance`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ records: [{ studentId: studentAId, status: 'PRESENT' }] })
      .expect(201);

    // 8. Competition recommendation
    await request(app.getHttpServer())
      .post(`/api/v1/teacher-portal/competitions/${competitionId}/recommend`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ studentId: studentAId, reason: 'Consistent top lab performer', relevantSkills: ['Physics'] })
      .expect(201);

    // 9. Achievement verification & external organiser lock
    const schoolAch = await request(app.getHttpServer())
      .post('/api/v1/student-portal/passport/achievements')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ title: 'Science Exhibition Winner', category: AchievementCategory.ACADEMIC, achievementDate: '2026-12-01' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/teacher-portal/achievements/${schoolAch.body.data.id}/review`)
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
        submittedById: (await prisma.studentProfile.findUniqueOrThrow({ where: { id: studentAId } })).userId,
        verificationLevel: AchievementVerificationLevel.EXTERNAL_ORGANISER,
      },
    });
    await request(app.getHttpServer())
      .post(`/api/v1/teacher-portal/achievements/${extAch.id}/review`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ action: 'VERIFIED' })
      .expect(403);

    // 10. School Admin monitors teacher activities read-only
    const adminMon = await request(app.getHttpServer())
      .get('/api/v1/school-admin/learning-activities')
      .set('Authorization', `Bearer ${schoolAToken}`)
      .expect(200);
    expect(adminMon.body.data.activities.length).toBeGreaterThanOrEqual(2);

    // 11. Teacher Reports & Exports (CSV, XLSX, PDF)
    await request(app.getHttpServer()).get('/api/v1/teacher-portal/reports/student-progress').set('Authorization', `Bearer ${teacherAToken}`).expect(200);
    await request(app.getHttpServer()).get('/api/v1/teacher-portal/reports/class-summary/export?format=csv').set('Authorization', `Bearer ${teacherAToken}`).expect(200);
    await request(app.getHttpServer()).get('/api/v1/teacher-portal/reports/class-summary/export?format=xlsx').set('Authorization', `Bearer ${teacherAToken}`).expect(200);
    await request(app.getHttpServer()).get('/api/v1/teacher-portal/reports/class-summary/export?format=pdf').set('Authorization', `Bearer ${teacherAToken}`).expect(200);
  });
});
