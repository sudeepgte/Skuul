import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FileCategory, UserRole } from '@prisma/client';
import { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { PrismaService } from '../database/prisma.service';
import { StorageService } from './storage.service';

@ApiTags('Files')
@ApiBearerAuth()
@Controller('files')
export class StorageController {
  constructor(
    private readonly storageService: StorageService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a private file scoped to the authenticated user school' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  async upload(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Body('category') categoryRaw?: string,
  ) {
    const validCategories = Object.values(FileCategory) as string[];
    const category =
      categoryRaw && validCategories.includes(categoryRaw) ? (categoryRaw as FileCategory) : null;
    if (!category) {
      throw new BadRequestException(
        categoryRaw
          ? `Invalid file category "${categoryRaw}". Allowed categories include: ${validCategories.join(', ')}`
          : `Missing upload category. Allowed categories include: ${validCategories.join(', ')}`,
      );
    }

    let schoolId: string | null = null;
    if (user.role === UserRole.SCHOOL_ADMIN) {
      const school = await this.prisma.school.findFirst({
        where: { adminId: user.id },
        select: { id: true },
      });
      if (!school) {
        throw new ForbiddenException('No school assigned to this admin');
      }
      schoolId = school.id;
    } else if (user.role === UserRole.TEACHER) {
      const teacher = await this.prisma.teacherProfile.findUnique({
        where: { userId: user.id },
        select: { schoolId: true, status: true, isActiveInSchool: true },
      });
      if (!teacher || teacher.status !== 'APPROVED' || !teacher.isActiveInSchool) {
        throw new ForbiddenException('Teacher must be approved and active to upload files');
      }
      schoolId = teacher.schoolId;
    } else if (user.role === UserRole.USER) {
      const student = await this.prisma.studentProfile.findUnique({
        where: { userId: user.id },
        select: { schoolId: true },
      });
      schoolId = student?.schoolId ?? null;
    }

    return this.storageService.savePrivateFile({
      file,
      schoolId,
      uploadedById: user.id,
      category,
    });
  }

  @Get(':id/view')
  @ApiOperation({ summary: 'Inline view/stream an authorized media file (images/videos)' })
  async viewInline(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.storageService.readAuthorizedFile(id, user);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${file.originalName.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Download a private file after ownership verification' })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.storageService.readAuthorizedFile(id, user);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.originalName.replace(/"/g, '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  }
}
