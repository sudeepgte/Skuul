import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { extname, join, resolve } from 'path';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FileCategory, UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { PrismaService } from '../database/prisma.service';
import { isClassEligible } from '../learning-hub/class-eligibility.util';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB for images/docs
const MAX_VIDEO_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB for mp4/webm videos

const ALLOWED_EXTENSIONS = new Set([
  '.csv',
  '.xlsx',
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.txt',
  '.mp4',
  '.webm',
  '.mp3',
  '.wav',
  '.ogg',
  '.m4a',
]);
const ALLOWED_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'text/plain', // browsers occasionally send csv/txt as text/plain
]);

@Injectable()
export class StorageService {
  private readonly uploadRoot: string;

  constructor(private readonly prisma: PrismaService) {
    this.uploadRoot = resolve(process.cwd(), 'storage', 'uploads');
    if (!existsSync(this.uploadRoot)) {
      mkdirSync(this.uploadRoot, { recursive: true });
    }
  }

  validateFile(file: Express.Multer.File | undefined, allowedExtensions?: Set<string>): void {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    if (file.size <= 0) {
      throw new BadRequestException('Uploaded file is empty');
    }
    const ext = extname(file.originalname).toLowerCase();
    const isVideo = file.mimetype.startsWith('video/') || ext === '.mp4' || ext === '.webm';
    const maxBytes = isVideo ? MAX_VIDEO_SIZE_BYTES : MAX_FILE_SIZE_BYTES;
    if (file.size > maxBytes) {
      throw new BadRequestException(
        isVideo
          ? 'Video exceeds maximum allowed size of 25 MB'
          : 'File exceeds maximum allowed size of 10 MB',
      );
    }

    const extSet = allowedExtensions ?? ALLOWED_EXTENSIONS;
    if (!extSet.has(ext)) {
      throw new BadRequestException(
        `Unsupported file extension "${ext}". Allowed: ${Array.from(extSet).join(', ')}`,
      );
    }

    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(`Unsupported MIME type "${file.mimetype}"`);
    }

    // Basic magic-byte check to reject disguised executables claiming to be PDF or images.
    if (file.buffer && file.buffer.length >= 4) {
      const b = file.buffer;
      if (ext === '.pdf' && b.subarray(0, 4).toString('ascii') !== '%PDF') {
        throw new BadRequestException('Invalid PDF file signature');
      }
      if (ext === '.png' && !(b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)) {
        throw new BadRequestException('Invalid PNG file signature');
      }
      if (
        (ext === '.jpg' || ext === '.jpeg') &&
        !(b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
      ) {
        throw new BadRequestException('Invalid JPEG file signature');
      }
      if (ext === '.webp' && b.length >= 12 && b.subarray(0, 4).toString('ascii') !== 'RIFF') {
        throw new BadRequestException('Invalid WebP file signature');
      }
    }
  }

  async savePrivateFile(params: {
    file: Express.Multer.File;
    schoolId: string | null;
    uploadedById: string;
    category: FileCategory;
    allowedExtensions?: Set<string>;
  }) {
    this.validateFile(params.file, params.allowedExtensions);

    const ext = extname(params.file.originalname).toLowerCase();
    const storedName = `${randomUUID()}${ext}`;
    const folder = params.schoolId ? join(this.uploadRoot, params.schoolId) : this.uploadRoot;
    if (!existsSync(folder)) {
      mkdirSync(folder, { recursive: true });
    }

    const fullPath = join(folder, storedName);
    writeFileSync(fullPath, params.file.buffer);

    const storageKey = params.schoolId ? `${params.schoolId}/${storedName}` : storedName;

    return this.prisma.storedFile.create({
      data: {
        schoolId: params.schoolId,
        uploadedById: params.uploadedById,
        category: params.category,
        originalName: params.file.originalname.slice(0, 255),
        storedName,
        mimeType: params.file.mimetype,
        sizeBytes: params.file.size,
        storageKey,
        isPrivate: true,
      },
      select: {
        id: true,
        schoolId: true,
        category: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
    });
  }

  async readAuthorizedFile(
    fileId: string,
    user: AuthenticatedUser,
  ): Promise<{
    buffer: Buffer;
    originalName: string;
    mimeType: string;
  }> {
    const record = await this.prisma.storedFile.findUnique({
      where: { id: fileId },
    });

    if (!record) {
      throw new NotFoundException('File not found');
    }

    if (user.role !== UserRole.SUPER_ADMIN) {
      // Platform-wide Learning Hub attachments (schoolId === null, LEARNING_CONTENT)
      if (!record.schoolId && record.category === FileCategory.LEARNING_CONTENT) {
        const publishedResource = await this.prisma.learningResource.findFirst({
          where: { attachmentFileId: record.id, status: 'PUBLISHED' },
          select: { id: true, targetClasses: true, visibility: true },
        });
        if (!publishedResource) {
          throw new ForbiddenException('This platform resource is not published');
        }
        if (user.role === UserRole.USER) {
          const student = await this.prisma.studentProfile.findUnique({
            where: { userId: user.id },
            select: { studentClass: true, status: true },
          });
          if (!student || student.status !== 'APPROVED') {
            throw new ForbiddenException('Access denied to this platform resource');
          }
          if (
            publishedResource.targetClasses.length > 0 &&
            !isClassEligible(student.studentClass, publishedResource.targetClasses)
          ) {
            throw new ForbiddenException('This resource is not eligible for your class');
          }
        }
      } else if (user.role === UserRole.SCHOOL_ADMIN) {
        const school = await this.prisma.school.findFirst({
          where: { adminId: user.id },
          select: { id: true },
        });
        if (!school) {
          throw new ForbiddenException('Access denied to this file');
        }
        if (record.schoolId && record.schoolId !== school.id) {
          const isEventAsset =
            record.category === FileCategory.EVENT_BANNER ||
            record.category === FileCategory.EVENT_ATTACHMENT;
          if (!isEventAsset) {
            throw new ForbiddenException('Access denied to this file');
          }
          const sharedEvent = await this.prisma.schoolEvent.findFirst({
            where: {
              OR: [{ bannerFileId: record.id }, { attachmentFileId: record.id }],
              status: { in: ['PUBLISHED', 'ONGOING', 'COMPLETED'] },
              AND: [
                {
                  OR: [
                    { visibility: 'WIDER_AUDIENCE' },
                    {
                      visibility: 'INTER_SCHOOL',
                      invitations: { some: { invitedSchoolId: school.id } },
                    },
                  ],
                },
              ],
            },
            select: { id: true },
          });
          if (!sharedEvent) {
            throw new ForbiddenException('Access denied to this file');
          }
        }
      } else if (user.role === UserRole.TEACHER) {
        if (record.uploadedById !== user.id) {
          const teacher = await this.prisma.teacherProfile.findUnique({
            where: { userId: user.id },
            select: { id: true, schoolId: true, status: true, isActiveInSchool: true },
          });
          if (!teacher || teacher.status !== 'APPROVED' || !teacher.isActiveInSchool) {
            throw new ForbiddenException('Access denied to this file');
          }
          if (!record.schoolId || record.schoolId !== teacher.schoolId) {
            if (record.category !== FileCategory.COMPETITION_CERTIFICATE) {
              throw new ForbiddenException('Access denied to this file');
            }
            const compCert = await this.prisma.competitionResult.findFirst({
              where: { certificateFileId: record.id, schoolId: teacher.schoolId },
              select: { id: true },
            });
            if (!compCert) {
              throw new ForbiddenException('Access denied to this file');
            }
          }
          // Teachers may download submissions for their own activities, achievement evidence, or school attachments.
          const allowedCategories = new Set<FileCategory>([
            FileCategory.SUBMISSION_ATTACHMENT,
            FileCategory.ACHIEVEMENT_EVIDENCE,
            FileCategory.SKILL_EVIDENCE,
            FileCategory.PROJECT_DOCUMENT,
            FileCategory.CERTIFICATE_FILE,
            FileCategory.ANNOUNCEMENT_ATTACHMENT,
            FileCategory.CLUB_LOGO,
            FileCategory.CLUB_ACTIVITY_ATTACHMENT,
            FileCategory.EVENT_BANNER,
            FileCategory.EVENT_ATTACHMENT,
            FileCategory.LEARNING_CONTENT,
            FileCategory.ASSIGNMENT_ATTACHMENT,
            FileCategory.COMPETITION_CERTIFICATE,
            FileCategory.PROFILE_PICTURE,
            FileCategory.SOCIAL_MEDIA,
            FileCategory.SOCIAL_IMAGE,
            FileCategory.SOCIAL_VIDEO,
            FileCategory.PROJECT_IMAGE,
            FileCategory.PROJECT_VIDEO,
          ]);
          if (!allowedCategories.has(record.category)) {
            throw new ForbiddenException('Access denied to this file');
          }
          if (record.category === FileCategory.SUBMISSION_ATTACHMENT) {
            const sub = await this.prisma.learningSubmission.findFirst({
              where: { attachmentFileId: record.id, activity: { teacherId: teacher.id } },
              select: { id: true },
            });
            if (!sub) {
              throw new ForbiddenException('Access denied to this student submission');
            }
          }
          const skillfolioEvidenceCats = new Set<FileCategory>([
            FileCategory.ACHIEVEMENT_EVIDENCE,
            FileCategory.SKILL_EVIDENCE,
            FileCategory.PROJECT_DOCUMENT,
            FileCategory.CERTIFICATE_FILE,
          ]);
          if (skillfolioEvidenceCats.has(record.category)) {
            const uploaderStudent = await this.prisma.studentProfile.findUnique({
              where: { userId: record.uploadedById },
              select: { id: true, schoolId: true, studentClass: true, section: true },
            });
            if (uploaderStudent) {
              const [assignments, clubMember] = await Promise.all([
                this.prisma.teacherSchoolAssignment.findMany({
                  where: { schoolId: teacher.schoolId, teacherId: teacher.id, isActive: true },
                  select: { className: true, section: true },
                }),
                this.prisma.clubMembership.findFirst({
                  where: {
                    studentId: uploaderStudent.id,
                    status: 'APPROVED',
                    club: { coordinatorId: teacher.id },
                  },
                  select: { id: true },
                }),
              ]);
              const inAssignedClass = assignments.some((a) => {
                if (!uploaderStudent.studentClass) return false;
                if (
                  a.className.trim().toLowerCase() !==
                  uploaderStudent.studentClass.trim().toLowerCase()
                ) {
                  return false;
                }
                if (a.section?.trim()) {
                  return (
                    uploaderStudent.section?.trim().toLowerCase() === a.section.trim().toLowerCase()
                  );
                }
                return true;
              });
              if (!inAssignedClass && !clubMember) {
                throw new ForbiddenException(
                  'Teachers can only inspect Skillfolio evidence for students in their assigned scope',
                );
              }
            }
          }
        }
      } else if (user.role === UserRole.USER) {
        if (record.uploadedById !== user.id) {
          const student = await this.prisma.studentProfile.findUnique({
            where: { userId: user.id },
            select: { id: true, schoolId: true, studentClass: true, section: true, status: true },
          });
          if (!student || student.status !== 'APPROVED') {
            throw new ForbiddenException('Access denied to this file');
          }
          const isEventAsset =
            record.category === FileCategory.EVENT_BANNER ||
            record.category === FileCategory.EVENT_ATTACHMENT;
          if (record.category === FileCategory.COMPETITION_CERTIFICATE) {
            const compResult = await this.prisma.competitionResult.findFirst({
              where: { certificateFileId: record.id, studentId: student.id },
              select: { id: true },
            });
            const legacyCert = compResult
              ? compResult
              : await this.prisma.studentCertificate.findFirst({
                  where: { certificateFileId: record.id, studentId: student.id },
                  select: { id: true },
                });
            if (!legacyCert && (!record.schoolId || record.schoolId !== student.schoolId)) {
              throw new ForbiddenException('Access denied to this competition certificate');
            }
          } else if (isEventAsset) {
            const visibleEvent = await this.prisma.schoolEvent.findFirst({
              where: {
                AND: [
                  { OR: [{ bannerFileId: record.id }, { attachmentFileId: record.id }] },
                  { status: { in: ['PUBLISHED', 'ONGOING', 'COMPLETED'] } },
                  {
                    OR: [
                      { schoolId: student.schoolId ?? undefined },
                      { visibility: 'WIDER_AUDIENCE' },
                      {
                        visibility: 'INTER_SCHOOL',
                        invitations: {
                          some: {
                            invitedSchoolId: student.schoolId ?? undefined,
                            status: 'ACCEPTED',
                          },
                        },
                      },
                    ],
                  },
                ],
              },
              select: { id: true },
            });
            if (!visibleEvent) {
              throw new ForbiddenException('Access denied to this event file');
            }
          } else {
            if (!record.schoolId || record.schoolId !== student.schoolId) {
              throw new ForbiddenException('Access denied to this file');
            }
            const studentReadable = new Set<FileCategory>([
              FileCategory.LEARNING_CONTENT,
              FileCategory.ASSIGNMENT_ATTACHMENT,
              FileCategory.ANNOUNCEMENT_ATTACHMENT,
              FileCategory.CLUB_LOGO,
              FileCategory.CLUB_ACTIVITY_ATTACHMENT,
              FileCategory.COMPETITION_CERTIFICATE,
              FileCategory.ACHIEVEMENT_EVIDENCE,
              FileCategory.CERTIFICATE_FILE,
              FileCategory.SKILL_EVIDENCE,
              FileCategory.PROJECT_DOCUMENT,
              FileCategory.PROFILE_PICTURE,
              FileCategory.SOCIAL_MEDIA,
              FileCategory.SOCIAL_IMAGE,
              FileCategory.SOCIAL_VIDEO,
              FileCategory.PROJECT_IMAGE,
              FileCategory.PROJECT_VIDEO,
            ]);
            if (!studentReadable.has(record.category)) {
              throw new ForbiddenException('Access denied to this file');
            }
            if (
              record.category === FileCategory.ACHIEVEMENT_EVIDENCE ||
              record.category === FileCategory.CERTIFICATE_FILE ||
              record.category === FileCategory.SKILL_EVIDENCE
            ) {
              // Private Skillfolio evidence & certificates belong strictly to the target student unless it is a public club award.
              const [ownAch, ownCert, ownSkill] = await Promise.all([
                this.prisma.achievement.findFirst({
                  where: { evidenceFileId: record.id, studentId: student.id },
                  select: { id: true },
                }),
                this.prisma.studentCertificate.findFirst({
                  where: { certificateFileId: record.id, studentId: student.id },
                  select: { id: true },
                }),
                this.prisma.studentSkill.findFirst({
                  where: { evidenceFileId: record.id, studentId: student.id },
                  select: { id: true },
                }),
              ]);
              if (!ownAch && !ownCert && !ownSkill) {
                throw new ForbiddenException(
                  'Access denied to another student private evidence file',
                );
              }
            } else if (
              record.category === FileCategory.PROJECT_IMAGE ||
              record.category === FileCategory.PROJECT_VIDEO ||
              record.category === FileCategory.PROJECT_DOCUMENT
            ) {
              const [visibleProject, visiblePost] = await Promise.all([
                this.prisma.studentProject.findFirst({
                  where: {
                    AND: [
                      {
                        OR: [
                          { thumbnailFileId: record.id },
                          { mediaFileIds: { has: record.id } },
                          { demoFileIds: { has: record.id } },
                          { docFileIds: { has: record.id } },
                          { presentationFileIds: { has: record.id } },
                        ],
                      },
                      {
                        OR: [
                          { studentId: student.id },
                          {
                            visibility: { in: ['SCHOOL', 'COMMUNITY', 'PUBLIC'] },
                            schoolId: student.schoolId ?? undefined,
                          },
                          { visibility: 'PUBLIC' },
                        ],
                      },
                    ],
                  },
                  select: { id: true },
                }),
                this.prisma.socialPost.findFirst({
                  where: {
                    mediaFileIds: { has: record.id },
                    moderationStatus: 'ACTIVE',
                    OR: [
                      { visibility: 'PUBLIC' },
                      { visibility: 'SCHOOL', schoolId: student.schoolId ?? undefined },
                    ],
                  },
                  select: { id: true },
                }),
              ]);
              if (!visibleProject && !visiblePost) {
                throw new ForbiddenException('Access denied to this project file');
              }
            } else if (
              record.category === FileCategory.LEARNING_CONTENT ||
              record.category === FileCategory.ASSIGNMENT_ATTACHMENT
            ) {
              const activity = await this.prisma.learningActivity.findFirst({
                where: {
                  attachmentFileId: record.id,
                  schoolId: student.schoolId,
                  status: {
                    in: ['ACTIVE', 'PUBLISHED', 'CLOSED', 'EVALUATED', 'RESULTS_RELEASED'],
                  },
                  ...(student.studentClass ? { targetClass: student.studentClass } : {}),
                },
                select: { id: true, targetSection: true },
              });
              if (
                !activity ||
                (activity.targetSection &&
                  student.section &&
                  activity.targetSection.toLowerCase() !== student.section.toLowerCase())
              ) {
                throw new ForbiddenException('Access denied to this learning resource');
              }
            }
          }
        }
      } else if (record.uploadedById !== user.id) {
        throw new ForbiddenException('Access denied to this file');
      }
    }

    const fullPath = resolve(this.uploadRoot, record.storageKey);
    if (!fullPath.startsWith(this.uploadRoot) || !existsSync(fullPath)) {
      throw new NotFoundException('Stored file content not found');
    }

    return {
      buffer: readFileSync(fullPath),
      originalName: record.originalName,
      mimeType: record.mimeType,
    };
  }
}
