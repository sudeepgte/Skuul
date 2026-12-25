import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { School, StudentProfile } from '@prisma/client';
import { RequestWithUser } from '../auth/types/auth.types';

export interface StudentContext extends StudentProfile {
  school: School;
}

export interface RequestWithStudent extends RequestWithUser {
  student?: StudentContext;
}

export const CurrentStudent = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): StudentContext | undefined => {
    const request = ctx.switchToHttp().getRequest<RequestWithStudent>();
    return request.student;
  },
);
