import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ChangeRequestStatus, SchoolStatus, UserRole } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { UpdateSchoolStatusDto } from './dto/update-school-status.dto';
import { SchoolsService } from './schools.service';

class ReviewChangeRequestDto {
  @IsEnum(ChangeRequestStatus)
  status!: ChangeRequestStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reviewerRemarks?: string;
}

@ApiTags('Schools')
@ApiBearerAuth()
@Controller('schools')
export class SchoolsController {
  constructor(private readonly schoolsService: SchoolsService) {}

  private assertSuperAdmin(user: AuthenticatedUser): void {
    if (user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Admin can access school management');
    }
  }

  @Public()
  @Get('by-code/:code')
  @ApiOperation({ summary: 'Look up school name by platform-generated school code' })
  async findByCode(@Param('code') code: string) {
    return this.schoolsService.findByCode(code);
  }

  @Get('change-requests')
  @ApiOperation({ summary: 'List sensitive school profile change requests (Super Admin only)' })
  @ApiQuery({ name: 'status', enum: ChangeRequestStatus, required: false })
  async listChangeRequests(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: ChangeRequestStatus,
  ) {
    this.assertSuperAdmin(user);
    return this.schoolsService.listChangeRequests(status);
  }

  @Patch('change-requests/:id')
  @ApiOperation({
    summary: 'Approve or reject a sensitive school profile change request (Super Admin only)',
  })
  async reviewChangeRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewChangeRequestDto,
  ) {
    this.assertSuperAdmin(user);
    return this.schoolsService.reviewChangeRequest(id, user.id, dto.status, dto.reviewerRemarks);
  }

  @Get()
  @ApiOperation({ summary: 'List all schools with optional status filter (Super Admin only)' })
  @ApiQuery({ name: 'status', enum: SchoolStatus, required: false })
  async listSchools(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: SchoolStatus,
  ) {
    this.assertSuperAdmin(user);
    return this.schoolsService.listSchools(status);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update school approval/lifecycle status (Super Admin only)' })
  async updateSchoolStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSchoolStatusDto,
  ) {
    this.assertSuperAdmin(user);
    return this.schoolsService.updateSchoolStatus(id, dto.status, dto.platformRemarks);
  }
}
