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
import { SchoolStatus, UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { UpdateSchoolStatusDto } from './dto/update-school-status.dto';
import { SchoolsService } from './schools.service';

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
    return this.schoolsService.updateSchoolStatus(id, dto.status);
  }
}
