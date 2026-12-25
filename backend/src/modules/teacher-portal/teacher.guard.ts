import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { SchoolStatus, TeacherStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { RequestWithTeacher, TeacherContext } from './teacher-context.decorators';

@Injectable()
export class TeacherGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithTeacher>();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException('Unauthorized');
    }

    if (user.role !== UserRole.TEACHER) {
      throw new ForbiddenException('Only approved Teacher accounts can access this resource');
    }

    const profile = await this.prisma.teacherProfile.findUnique({
      where: { userId: user.id },
      include: {
        school: true,
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            mobileNumber: true,
            profilePictureFileId: true,
            status: true,
          },
        },
      },
    });

    if (!profile) {
      throw new ForbiddenException('Teacher profile not found');
    }

    if (profile.status !== TeacherStatus.APPROVED || !profile.isActiveInSchool) {
      throw new ForbiddenException(
        `Teacher account must be APPROVED and active to access the Teacher Dashboard (status: ${profile.status})`,
      );
    }

    if (!profile.school || profile.school.status !== SchoolStatus.APPROVED) {
      throw new ForbiddenException('Your school is not currently approved or active');
    }

    request.teacher = profile as TeacherContext;
    return true;
  }
}
