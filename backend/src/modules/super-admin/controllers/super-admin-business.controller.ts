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
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AdminPermissionAction,
  PaymentStatus,
  ReportStatus,
  SupportTicketStatus,
} from '@prisma/client';
import type { Response } from 'express';
import {
  AddModerationNoteDto,
  AddSupportMessageDto,
  AssignSchoolSubscriptionDto,
  CreateSubscriptionPlanDto,
  CreateSupportTicketDto,
  UpdatePaymentNoteDto,
  UpdateReportDto,
  UpdateSubscriptionStatusDto,
  UpdateSupportTicketDto,
  UpsertPlatformSettingDto,
} from '../dto/super-admin.dto';
import { RequireSuperAdminPermission } from '../super-admin.decorators';
import { RequestWithSuperAdmin, SuperAdminGuard } from '../super-admin.guard';
import { SuperAdminBusinessService } from '../services/super-admin-business.service';
import { SuperAdminOpsService } from '../services/super-admin-ops.service';

@ApiTags('Super Admin - Safety, Support & Business')
@ApiBearerAuth()
@UseGuards(SuperAdminGuard)
@Controller('super-admin')
export class SuperAdminBusinessController {
  constructor(
    private readonly ops: SuperAdminOpsService,
    private readonly business: SuperAdminBusinessService,
  ) {}

  // ---- Reports & Moderation ----
  @RequireSuperAdminPermission('reports', AdminPermissionAction.VIEW)
  @Get('reports')
  listReports(
    @Query('status') status?: ReportStatus,
    @Query('priority') priority?: string,
    @Query('page') page?: string,
  ) {
    return this.ops.listReports({ status, priority, page: Number(page) || 1, limit: 20 });
  }

  @RequireSuperAdminPermission('reports', AdminPermissionAction.EDIT)
  @Patch('reports/:id')
  updateReport(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReportDto,
  ) {
    return this.ops.updateReport(req.superAdminContext!, id, dto);
  }

  @RequireSuperAdminPermission('reports', AdminPermissionAction.EDIT)
  @Post('reports/:id/notes')
  addModerationNote(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddModerationNoteDto,
  ) {
    return this.ops.addModerationNote(req.superAdminContext!, id, dto);
  }

  // ---- Safety & Security ----
  @RequireSuperAdminPermission('safety', AdminPermissionAction.VIEW)
  @Get('safety')
  getSecurityOverview(
    @Query('severity') severity?: string,
    @Query('resolved') resolved?: string,
    @Query('page') page?: string,
  ) {
    return this.ops.getSecurityOverview({ severity, resolved, page: Number(page) || 1, limit: 25 });
  }

  @RequireSuperAdminPermission('safety', AdminPermissionAction.EDIT)
  @Patch('safety/events/:id/resolve')
  resolveSecurityEvent(@Req() req: RequestWithSuperAdmin, @Param('id', ParseUUIDPipe) id: string) {
    return this.ops.resolveSecurityEvent(req.superAdminContext!, id);
  }

  @RequireSuperAdminPermission('safety', AdminPermissionAction.SUSPEND)
  @Patch('safety/sessions/:id/revoke')
  revokeSession(@Req() req: RequestWithSuperAdmin, @Param('id', ParseUUIDPipe) id: string) {
    return this.ops.revokeSession(req.superAdminContext!, id);
  }

  // ---- Support Tickets ----
  @RequireSuperAdminPermission('support', AdminPermissionAction.VIEW)
  @Get('support')
  listTickets(
    @Query('status') status?: SupportTicketStatus,
    @Query('priority') priority?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
  ) {
    return this.ops.listTickets({ status, priority, search, page: Number(page) || 1, limit: 20 });
  }

  @RequireSuperAdminPermission('support', AdminPermissionAction.CREATE)
  @Post('support')
  createTicket(@Req() req: RequestWithSuperAdmin, @Body() dto: CreateSupportTicketDto) {
    return this.ops.createTicket(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('support', AdminPermissionAction.EDIT)
  @Patch('support/:id')
  updateTicket(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupportTicketDto,
  ) {
    return this.ops.updateTicket(req.superAdminContext!, id, dto);
  }

  @RequireSuperAdminPermission('support', AdminPermissionAction.EDIT)
  @Post('support/:id/messages')
  addTicketMessage(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddSupportMessageDto,
  ) {
    return this.ops.addTicketMessage(req.superAdminContext!, id, dto);
  }

  // ---- Subscriptions ----
  @RequireSuperAdminPermission('subscriptions', AdminPermissionAction.VIEW)
  @Get('subscriptions')
  listSubscriptions() {
    return this.business.listSubscriptions();
  }

  @RequireSuperAdminPermission('subscriptions', AdminPermissionAction.CREATE)
  @Post('subscriptions/plans')
  createPlan(@Req() req: RequestWithSuperAdmin, @Body() dto: CreateSubscriptionPlanDto) {
    return this.business.createPlan(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('subscriptions', AdminPermissionAction.CREATE)
  @Post('subscriptions/assign')
  assignSubscription(@Req() req: RequestWithSuperAdmin, @Body() dto: AssignSchoolSubscriptionDto) {
    return this.business.assignSubscription(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('subscriptions', AdminPermissionAction.EDIT)
  @Patch('subscriptions/:id/status')
  updateSubscriptionStatus(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubscriptionStatusDto,
  ) {
    return this.business.updateSubscriptionStatus(req.superAdminContext!, id, dto);
  }

  // ---- Payments ----
  @RequireSuperAdminPermission('payments', AdminPermissionAction.VIEW)
  @Get('payments')
  listPayments(
    @Query('status') status?: PaymentStatus,
    @Query('search') search?: string,
    @Query('page') page?: string,
  ) {
    return this.business.listPayments({ status, search, page: Number(page) || 1, limit: 20 });
  }

  @RequireSuperAdminPermission('payments', AdminPermissionAction.EDIT)
  @Patch('payments/:id/note')
  addPaymentNote(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePaymentNoteDto,
  ) {
    return this.business.addPaymentNote(req.superAdminContext!, id, dto);
  }

  // ---- Analytics & Exports ----
  @RequireSuperAdminPermission('analytics', AdminPermissionAction.VIEW)
  @Get('analytics')
  getAnalytics(@Query('category') category = 'overview', @Query('schoolId') schoolId?: string) {
    return this.business.getAnalyticsReport(category, schoolId);
  }

  @RequireSuperAdminPermission('analytics', AdminPermissionAction.EXPORT)
  @Get('analytics/export')
  async exportReport(
    @Req() req: RequestWithSuperAdmin,
    @Res() res: Response,
    @Query('type') type = 'overview',
    @Query('format') format: 'csv' | 'pdf' = 'csv',
  ) {
    const out = await this.business.exportReport(
      req.superAdminContext!,
      type,
      format === 'pdf' ? 'pdf' : 'csv',
    );
    res.setHeader('Content-Type', out.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.send(out.buffer);
  }

  // ---- Platform Settings ----
  @RequireSuperAdminPermission('settings', AdminPermissionAction.VIEW)
  @Get('settings')
  listSettings() {
    return this.business.listSettings();
  }

  @RequireSuperAdminPermission('settings', AdminPermissionAction.EDIT)
  @Post('settings')
  upsertSetting(@Req() req: RequestWithSuperAdmin, @Body() dto: UpsertPlatformSettingDto) {
    return this.business.upsertSetting(req.superAdminContext!, dto);
  }
}
