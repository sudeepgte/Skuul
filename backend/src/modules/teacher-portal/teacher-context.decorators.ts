import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AccountStatus, School, TeacherProfile } from '@prisma/client';
import { Request } from 'express';
import { AuthenticatedUser } from '../auth/types/auth.types';

export interface TeacherContext extends TeacherProfile {
  school: School;
  user: {
    id: string;
    email: string;
    fullName: string | null;
    mobileNumber: string | null;
    profilePictureFileId: string | null;
    status: AccountStatus;
  };
}

export interface RequestWithTeacher extends Request {
  user?: AuthenticatedUser;
  teacher?: TeacherContext;
}

export const CurrentTeacher = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TeacherContext => {
    const request = ctx.switchToHttp().getRequest<RequestWithTeacher>();
    return request.teacher!;
  },
);
