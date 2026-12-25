import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { School } from '@prisma/client';
import { RequestWithUser } from '../auth/types/auth.types';

export const ALLOW_UNAPPROVED_SCHOOL_KEY = 'allow_unapproved_school';

export const AllowUnapprovedSchool = (): MethodDecorator & ClassDecorator =>
  SetMetadata(ALLOW_UNAPPROVED_SCHOOL_KEY, true);

export interface RequestWithSchool extends RequestWithUser {
  school?: School;
}

export const CurrentSchool = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): School | undefined => {
    const request = ctx.switchToHttp().getRequest<RequestWithSchool>();
    return request.school;
  },
);
