import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SchoolStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import {
  ALLOW_UNAPPROVED_SCHOOL_KEY,
  RequestWithSchool,
} from './school-context.decorators';

@Injectable()
export class SchoolAdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithSchool>();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException('Unauthorized');
    }

    if (user.role !== UserRole.SCHOOL_ADMIN) {
      throw new ForbiddenException('Only School Admin can access this resource');
    }

    const school = await this.prisma.school.findFirst({
      where: { adminId: user.id },
      orderBy: { createdAt: 'asc' },
    });

    if (!school) {
      throw new ForbiddenException('No school is associated with this School Admin account');
    }

    const allowUnapproved = this.reflector.getAllAndOverride<boolean>(
      ALLOW_UNAPPROVED_SCHOOL_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!allowUnapproved && school.status !== SchoolStatus.APPROVED) {
      throw new ForbiddenException(
        `School must be APPROVED to perform this action (current status: ${school.status})`,
      );
    }

    request.school = school;
    return true;
  }
}
