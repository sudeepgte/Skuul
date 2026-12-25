import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AccountStatus,
  ConsentStatus,
  ConsentType,
  ReferenceMatchStatus,
  SchoolStatus,
  StudentStatus,
  TeacherStatus,
  UserRole,
} from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { AuthenticatedUser } from './types/auth.types';

export interface SessionMetadata {
  userAgent?: string;
  ipAddress?: string;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: AuthenticatedUser;
  school?: { id: string; name: string; code: string; status: SchoolStatus } | null;
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
}

type AtomicRotationOutcome =
  { rotated: true; user: AuthenticatedUser; refreshToken: string } | { rotated: false };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
  ) {}

  async register(dto: RegisterDto): Promise<{
    user: {
      id: string;
      email: string;
      fullName: string | null;
      role: UserRole;
      status: AccountStatus;
    };
    school?: { id: string; name: string; status: SchoolStatus };
  }> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await this.passwordService.hash(dto.password);
    const role = dto.role as UserRole;

    let teacherSchool: { id: string; name: string; code: string } | null = null;
    if (role === UserRole.TEACHER) {
      const code = dto.schoolCode?.trim().toUpperCase();
      if (!code) {
        throw new BadRequestException('School Code is required for Teacher registration');
      }
      teacherSchool = await this.prisma.school.findUnique({
        where: { code },
        select: { id: true, name: true, code: true },
      });
      if (!teacherSchool) {
        throw new BadRequestException('Invalid School Code. No matching school found.');
      }
    }

    let studentSchool: { id: string; name: string; code: string } | null = null;
    if (role === UserRole.USER) {
      if (!dto.consentAccepted) {
        throw new BadRequestException('Privacy and Data Consent must be accepted');
      }
      if (dto.schoolCode?.trim()) {
        studentSchool = await this.prisma.school.findUnique({
          where: { code: dto.schoolCode.trim().toUpperCase() },
          select: { id: true, name: true, code: true },
        });
        if (!studentSchool) {
          throw new BadRequestException('Invalid School Code. No matching school found.');
        }
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          fullName: dto.fullName?.trim() || null,
          passwordHash,
          role,
          status:
            role === UserRole.TEACHER || role === UserRole.USER
              ? AccountStatus.PENDING
              : AccountStatus.ACTIVE,
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          status: true,
        },
      });

      if (role === UserRole.SCHOOL_ADMIN && dto.schoolName) {
        const generatedCode = `SKL-${randomUUID().slice(0, 6).toUpperCase()}`;
        const school = await tx.school.create({
          data: {
            name: dto.schoolName.trim(),
            code: generatedCode,
            registrationNumber: dto.registrationNumber?.trim() || null,
            schoolType: dto.schoolType?.trim() || null,
            board: dto.board?.trim() || null,
            address: dto.address?.trim() || null,
            contactEmail: dto.contactEmail?.trim().toLowerCase() || null,
            contactNumber: dto.contactNumber?.trim() || null,
            principalName: dto.principalName?.trim() || null,
            documents: dto.documents ?? [],
            status: SchoolStatus.PENDING_APPROVAL,
            adminId: user.id,
          },
          select: {
            id: true,
            name: true,
            code: true,
            status: true,
          },
        });

        return { user, school };
      }

      if (role === UserRole.TEACHER && teacherSchool) {
        const createdTeacher = await tx.teacherProfile.create({
          data: {
            userId: user.id,
            schoolId: teacherSchool.id,
            mobileNumber: dto.mobileNumber?.trim() || null,
            employeeId: dto.employeeId?.trim() || null,
            department: dto.department?.trim() || null,
            subject: dto.subject?.trim() || null,
            qualification: dto.qualification?.trim() || null,
            designation: dto.designation?.trim() || null,
            experience: dto.experience?.trim() || null,
            supportingDocuments: dto.supportingDocuments ?? [],
            status: TeacherStatus.PENDING,
          },
        });

        // Match imported school reference strictly by employeeId + email (school code alone never proves employment).
        const empId = dto.employeeId?.trim().toUpperCase();
        if (empId) {
          await tx.schoolReferenceTeacher.updateMany({
            where: {
              schoolId: teacherSchool.id,
              employeeId: empId,
              email: normalizedEmail,
              matchedTeacherId: null,
            },
            data: {
              matchedTeacherId: createdTeacher.id,
              matchStatus: ReferenceMatchStatus.MATCHED,
            },
          });
        }

        // Notify the school's School Admin about the pending teacher registration.
        const targetSchool = await tx.school.findUnique({
          where: { id: teacherSchool.id },
          select: { adminId: true, name: true },
        });
        if (targetSchool) {
          await tx.notification.create({
            data: {
              schoolId: teacherSchool.id,
              recipientId: targetSchool.adminId,
              type: 'NEW_TEACHER_REGISTRATION',
              title: 'New Teacher Registration Pending',
              message: `${dto.fullName?.trim() || normalizedEmail} registered as a teacher at ${targetSchool.name} (Employee ID: ${dto.employeeId?.trim() || 'N/A'}).`,
              entityType: 'TeacherProfile',
              entityId: createdTeacher.id,
            },
          });
        }

        return {
          user,
          school: {
            id: teacherSchool.id,
            name: teacherSchool.name,
            code: teacherSchool.code,
            status: SchoolStatus.APPROVED,
          },
        };
      }

      if (role === UserRole.USER) {
        const createdStudent = await tx.studentProfile.create({
          data: {
            userId: user.id,
            schoolId: studentSchool?.id ?? null,
            admissionNumber: dto.admissionNumber?.trim() || null,
            studentId: dto.studentId?.trim() || null,
            dateOfBirth: dto.dateOfBirth?.trim() || null,
            mobileNumber: dto.mobileNumber?.trim() || null,
            studentClass: dto.studentClass?.trim() || null,
            section: dto.section?.trim() || null,
            academicYear: dto.academicYear?.trim() || null,
            parentName: dto.parentName?.trim() || null,
            parentContact: dto.parentContact?.trim() || null,
            consentAccepted: Boolean(dto.consentAccepted),
          },
        });

        if (studentSchool) {
          // Match imported school reference strictly by admissionNumber + email (never name alone).
          const adm = dto.admissionNumber?.trim().toUpperCase();
          if (adm) {
            await tx.schoolReferenceStudent.updateMany({
              where: {
                schoolId: studentSchool.id,
                admissionNumber: adm,
                email: normalizedEmail,
                matchedStudentId: null,
              },
              data: {
                matchedStudentId: createdStudent.id,
                matchStatus: ReferenceMatchStatus.MATCHED,
              },
            });
          }

          // Record separate auditable ParentConsent entries for School Admin monitoring.
          const consentStatus = dto.consentAccepted
            ? ConsentStatus.GRANTED
            : ConsentStatus.PENDING;
          const now = new Date();
          for (const consentType of [
            ConsentType.ACCOUNT_REGISTRATION,
            ConsentType.DATA_PROCESSING,
          ]) {
            const consent = await tx.parentConsent.create({
              data: {
                schoolId: studentSchool.id,
                studentId: createdStudent.id,
                parentName: dto.parentName?.trim() || 'Pending Guardian Verification',
                parentContact: dto.parentContact?.trim() || null,
                consentType,
                status: consentStatus,
                consentVersion: '1.0',
                consentSource: 'SELF_REGISTRATION',
                submittedAt: dto.consentAccepted ? now : null,
              },
            });
            await tx.consentHistory.create({
              data: {
                consentId: consent.id,
                previousStatus: null,
                newStatus: consentStatus,
                action: 'REGISTRATION_SUBMITTED',
                actorRole: UserRole.USER,
                actorId: user.id,
                notes: 'Initial consent status captured during student registration',
              },
            });
          }

          const targetSchool = await tx.school.findUnique({
            where: { id: studentSchool.id },
            select: { adminId: true, name: true },
          });
          if (targetSchool) {
            await tx.notification.create({
              data: {
                schoolId: studentSchool.id,
                recipientId: targetSchool.adminId,
                type: 'NEW_STUDENT_REGISTRATION',
                title: 'New Student Registration Pending',
                message: `${dto.fullName?.trim() || normalizedEmail} registered for ${targetSchool.name} (Adm: ${dto.admissionNumber?.trim() || 'N/A'}).`,
                entityType: 'StudentProfile',
                entityId: createdStudent.id,
              },
            });
          }
        }

        return {
          user,
          school: studentSchool
            ? {
                id: studentSchool.id,
                name: studentSchool.name,
                code: studentSchool.code,
                status: SchoolStatus.APPROVED,
              }
            : undefined,
        };
      }

      return { user };
    });
  }

  async login(email: string, password: string, metadata: SessionMetadata): Promise<LoginResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        status: true,
        role: true,
        schools: {
          take: 1,
          select: {
            id: true,
            name: true,
            code: true,
            status: true,
          },
        },
        teacherProfile: {
          select: {
            status: true,
            isActiveInSchool: true,
            school: {
              select: {
                id: true,
                name: true,
                code: true,
                status: true,
              },
            },
          },
        },
        studentProfile: {
          select: {
            status: true,
            isActiveInSchool: true,
            school: {
              select: {
                id: true,
                name: true,
                code: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      await this.passwordService.verifyDummy(password);
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordValid = await this.passwordService.verify(user.passwordHash, password);
    if (!passwordValid || user.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (
      user.role === UserRole.TEACHER &&
      (!user.teacherProfile ||
        user.teacherProfile.status !== TeacherStatus.APPROVED ||
        !user.teacherProfile.isActiveInSchool ||
        !user.teacherProfile.school ||
        user.teacherProfile.school.status !== SchoolStatus.APPROVED)
    ) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (
      user.role === UserRole.USER &&
      user.studentProfile &&
      (user.studentProfile.status !== StudentStatus.APPROVED ||
        !user.studentProfile.isActiveInSchool)
    ) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const authenticatedUser: AuthenticatedUser = {
      id: user.id,
      email: user.email,
      status: user.status,
      role: user.role,
    };

    const rawRefreshToken = this.tokenService.generateRefreshToken();
    const tokenHash = this.tokenService.hashRefreshToken(rawRefreshToken);
    const expiresAt = this.tokenService.getRefreshTokenExpiry();

    await this.prisma.refreshSession.create({
      data: {
        userId: user.id,
        familyId: randomUUID(),
        tokenHash,
        expiresAt,
        userAgent: metadata.userAgent?.slice(0, 512),
        ipAddress: metadata.ipAddress?.slice(0, 45),
      },
    });

    const accessToken = await this.tokenService.signAccessToken(authenticatedUser);

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      user: authenticatedUser,
      school:
        user.schools?.[0] ??
        user.teacherProfile?.school ??
        user.studentProfile?.school ??
        null,
    };
  }

  async refresh(rawRefreshToken: string, metadata: SessionMetadata): Promise<RefreshResult> {
    if (!rawRefreshToken || rawRefreshToken.length > 256) {
      throw new UnauthorizedException('Unauthorized');
    }

    const tokenHash = this.tokenService.hashRefreshToken(rawRefreshToken);
    const now = new Date();
    const nextRawRefreshToken = this.tokenService.generateRefreshToken();
    const nextTokenHash = this.tokenService.hashRefreshToken(nextRawRefreshToken);
    const nextExpiresAt = this.tokenService.getRefreshTokenExpiry(now);

    // Return a sentinel rather than throwing inside the transaction so that
    // reuse-detection revocations commit instead of being rolled back.
    const outcome: AtomicRotationOutcome = await this.prisma.$transaction(async (tx) => {
      const session = await tx.refreshSession.findUnique({
        where: { tokenHash },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              status: true,
              role: true,
            },
          },
        },
      });

      if (!session) {
        return { rotated: false };
      }

      if (session.revokedAt !== null) {
        // Reuse detected: revoke all active sessions in the token family.
        await tx.refreshSession.updateMany({
          where: { familyId: session.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { rotated: false };
      }

      if (session.expiresAt <= now || session.user.status !== AccountStatus.ACTIVE) {
        await tx.refreshSession.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: now },
        });
        return { rotated: false };
      }

      // Atomic conditional revoke prevents concurrent double-rotation races.
      const revoked = await tx.refreshSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: now },
      });

      if (revoked.count !== 1) {
        await tx.refreshSession.updateMany({
          where: { familyId: session.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { rotated: false };
      }

      await tx.refreshSession.create({
        data: {
          userId: session.user.id,
          familyId: session.familyId,
          tokenHash: nextTokenHash,
          expiresAt: nextExpiresAt,
          userAgent: metadata.userAgent?.slice(0, 512),
          ipAddress: metadata.ipAddress?.slice(0, 45),
        },
      });

      return {
        rotated: true,
        user: {
          id: session.user.id,
          email: session.user.email,
          status: session.user.status,
          role: session.user.role,
        },
        refreshToken: nextRawRefreshToken,
      };
    });

    if (!outcome.rotated) {
      throw new UnauthorizedException('Unauthorized');
    }

    const accessToken = await this.tokenService.signAccessToken(outcome.user);

    return {
      accessToken,
      refreshToken: outcome.refreshToken,
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) {
      return;
    }

    const tokenHash = this.tokenService.hashRefreshToken(rawRefreshToken);
    await this.prisma.refreshSession.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async logoutAll(userId: string): Promise<void> {
    await this.prisma.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getCurrentUser(userId: string): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, status: true, role: true },
    });

    if (!user || user.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('Unauthorized');
    }

    return user;
  }
}
