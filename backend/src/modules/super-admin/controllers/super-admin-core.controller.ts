import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AccountStatus,
  AdminPermissionAction,
  ConsentStatus,
  SchoolStatus,
  StudentStatus,
  TeacherStatus,
  UserRole,
} from '@prisma/client';
import {
  CreateAdminRoleDto,
  CreateDelegatedAdminDto,
  CreateSchoolAdminDto,
  CreateSchoolDto,
  CreateUserDto,
  UpdateAdminAssignmentDto,
  UpdateRolePermissionsDto,
  UpdateSchoolDto,
  UpdateSchoolLifecycleDto,
  UpdateUserDto,
} from '../dto/super-admin.dto';
import { AllowAnyPlatformAdmin, RequireSuperAdminPermission } from '../super-admin.decorators';
import { RequestWithSuperAdmin, SuperAdminGuard } from '../super-admin.guard';
import { SuperAdminCoreService } from '../services/super-admin-core.service';
import { SuperAdminRbacService } from '../services/super-admin-rbac.service';

@ApiTags('Super Admin - Core & RBAC')
@ApiBearerAuth()
@UseGuards(SuperAdminGuard)
@Controller('super-admin')
export class SuperAdminCoreController {
  constructor(
    private readonly core: SuperAdminCoreService,
    private readonly rbac: SuperAdminRbacService,
  ) {}

  @AllowAnyPlatformAdmin()
  @Get('me')
  @ApiOperation({ summary: 'Get authenticated platform administrator context and permissions' })
  getMe(@Req() req: RequestWithSuperAdmin) {
    return this.rbac.getMeContext(req.superAdminContext!);
  }

  @RequireSuperAdminPermission('dashboard', AdminPermissionAction.VIEW)
  @Get('dashboard')
  @ApiOperation({ summary: 'Get live platform-wide command centre metrics and trends' })
  getDashboard(@Query('rangeDays') rangeDays?: string) {
    return this.core.getDashboard(rangeDays ? Number(rangeDays) : 30);
  }

  @AllowAnyPlatformAdmin()
  @Get('search')
  @ApiOperation({ summary: 'Permission-aware global platform search' })
  search(@Req() req: RequestWithSuperAdmin, @Query('q') q = '') {
    return this.core.globalSearch(req.superAdminContext!, q);
  }

  // ---- Schools ----
  @RequireSuperAdminPermission('schools', AdminPermissionAction.VIEW)
  @Get('schools')
  listSchools(
    @Query('search') search?: string,
    @Query('status') status?: SchoolStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.core.listSchools({
      search,
      status,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @RequireSuperAdminPermission('schools', AdminPermissionAction.VIEW)
  @Get('schools/:id')
  getSchoolDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.core.getSchoolDetail(id);
  }

  @RequireSuperAdminPermission('schools', AdminPermissionAction.CREATE)
  @Post('schools')
  createSchool(@Req() req: RequestWithSuperAdmin, @Body() dto: CreateSchoolDto) {
    return this.core.createSchool(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('schools', AdminPermissionAction.EDIT)
  @Patch('schools/:id')
  updateSchool(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSchoolDto,
  ) {
    return this.core.updateSchool(req.superAdminContext!, id, dto);
  }

  @RequireSuperAdminPermission('schools', AdminPermissionAction.APPROVE)
  @Patch('schools/:id/status')
  updateSchoolStatus(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSchoolLifecycleDto,
  ) {
    return this.core.updateSchoolStatus(req.superAdminContext!, id, dto.status, dto.reason);
  }

  @RequireSuperAdminPermission('schools', AdminPermissionAction.APPROVE)
  @Patch('schools/change-requests/:id')
  reviewChangeRequest(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: 'APPROVED' | 'REJECTED'; remarks?: string },
  ) {
    return this.core.reviewSchoolChangeRequest(
      req.superAdminContext!,
      id,
      body.status,
      body.remarks,
    );
  }

  // ---- Users ----
  @RequireSuperAdminPermission('users', AdminPermissionAction.VIEW)
  @Get('users')
  listUsers(
    @Query('search') search?: string,
    @Query('role') role?: UserRole,
    @Query('status') status?: AccountStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.core.listUsers({
      search,
      role,
      status,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @RequireSuperAdminPermission('users', AdminPermissionAction.VIEW)
  @Get('users/:id')
  getUserDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.core.getUserDetail(id);
  }

  @RequireSuperAdminPermission('users', AdminPermissionAction.CREATE)
  @Post('users')
  createUser(@Req() req: RequestWithSuperAdmin, @Body() dto: CreateUserDto) {
    return this.core.createUser(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('users', AdminPermissionAction.EDIT)
  @Patch('users/:id')
  updateUser(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.core.updateUser(req.superAdminContext!, id, dto);
  }

  // ---- Students, Teachers, Parents, School Admins ----
  @RequireSuperAdminPermission('students', AdminPermissionAction.VIEW)
  @Get('students')
  listStudents(
    @Query('search') search?: string,
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: StudentStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.core.listStudents({
      search,
      schoolId,
      status,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @RequireSuperAdminPermission('students', AdminPermissionAction.VIEW)
  @Get('students/:id')
  @ApiOperation({ summary: 'Get full safe student profile details for Super Admin inspection' })
  getStudentDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.core.getStudentDetail(id);
  }

  @RequireSuperAdminPermission('teachers', AdminPermissionAction.VIEW)
  @Get('teachers')
  listTeachers(
    @Query('search') search?: string,
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: TeacherStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.core.listTeachers({
      search,
      schoolId,
      status,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @RequireSuperAdminPermission('teachers', AdminPermissionAction.APPROVE)
  @Patch('teachers/:id/review')
  reviewTeacher(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: TeacherStatus; reason?: string },
  ) {
    return this.core.reviewTeacher(req.superAdminContext!, id, body.status, body.reason);
  }

  @RequireSuperAdminPermission('parents', AdminPermissionAction.VIEW)
  @Get('parents')
  listParents(
    @Query('search') search?: string,
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: ConsentStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.core.listParents({
      search,
      schoolId,
      status,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @RequireSuperAdminPermission('school_admins', AdminPermissionAction.VIEW)
  @Get('school-admins')
  listSchoolAdmins(
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.core.listSchoolAdmins({
      search,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  @RequireSuperAdminPermission('school_admins', AdminPermissionAction.CREATE)
  @Post('school-admins')
  createSchoolAdmin(@Req() req: RequestWithSuperAdmin, @Body() dto: CreateSchoolAdminDto) {
    return this.core.createSchoolAdmin(req.superAdminContext!, dto);
  }

  // ---- Roles & Permissions ----
  @RequireSuperAdminPermission('roles', AdminPermissionAction.VIEW)
  @Get('roles')
  listRolesAndPermissions() {
    return this.rbac.listRolesAndPermissions();
  }

  @RequireSuperAdminPermission('roles', AdminPermissionAction.MANAGE_PERMISSIONS)
  @Post('roles')
  createRole(@Req() req: RequestWithSuperAdmin, @Body() dto: CreateAdminRoleDto) {
    return this.rbac.createRole(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('roles', AdminPermissionAction.MANAGE_PERMISSIONS)
  @Patch('roles/:id/permissions')
  updateRolePermissions(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRolePermissionsDto,
  ) {
    return this.rbac.updateRolePermissions(req.superAdminContext!, id, dto.permissionIds);
  }

  @RequireSuperAdminPermission('roles', AdminPermissionAction.MANAGE_PERMISSIONS)
  @Post('admins')
  createDelegatedAdmin(@Req() req: RequestWithSuperAdmin, @Body() dto: CreateDelegatedAdminDto) {
    return this.rbac.createDelegatedAdmin(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('roles', AdminPermissionAction.MANAGE_PERMISSIONS)
  @Patch('admins/:userId')
  updateAdminAssignment(
    @Req() req: RequestWithSuperAdmin,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateAdminAssignmentDto,
  ) {
    return this.rbac.updateAdminAssignment(req.superAdminContext!, userId, dto);
  }
}
