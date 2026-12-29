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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminPermissionAction } from '@prisma/client';
import { RequireSuperAdminPermission } from '../../super-admin/super-admin.decorators';
import { RequestWithSuperAdmin, SuperAdminGuard } from '../../super-admin/super-admin.guard';
import {
  PublishCompetitionAwardDto,
  ResolveDisputeDto,
  UpdateVerificationRuleDto,
  UpsertBadgeDefinitionDto,
  UpsertRecognisedSourceDto,
  UpsertSkillCatalogItemDto,
  UpsertSkillfolioCategoryDto,
} from '../dto/skillfolio.dto';
import { SkillfolioAdminService } from '../services/skillfolio-admin.service';
import { SkillfolioTaxonomyService } from '../services/skillfolio-taxonomy.service';

@ApiTags('Skillfolio - Super Admin')
@ApiBearerAuth()
@UseGuards(SuperAdminGuard)
@Controller('skillfolio/admin')
export class SkillfolioAdminController {
  constructor(
    private readonly service: SkillfolioAdminService,
    private readonly taxonomy: SkillfolioTaxonomyService,
  ) {}

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.VIEW)
  @Get('overview')
  getAnalytics() {
    return this.service.getAnalytics();
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.VIEW)
  @Get('portfolios')
  listPortfolios(
    @Query('schoolId') schoolId?: string,
    @Query('studentClass') studentClass?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
  ) {
    return this.service.listPortfolios({
      schoolId,
      studentClass,
      status,
      search,
      page: Number(page) || 1,
      limit: 20,
    });
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.VIEW)
  @Get('taxonomy')
  getFullTaxonomy() {
    return this.taxonomy.getPublicTaxonomy(true);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.CREATE)
  @Post('categories')
  createCategory(@Req() req: RequestWithSuperAdmin, @Body() dto: UpsertSkillfolioCategoryDto) {
    return this.taxonomy.upsertCategory(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.EDIT)
  @Patch('categories/:id')
  updateCategory(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertSkillfolioCategoryDto,
  ) {
    return this.taxonomy.upsertCategory(req.superAdminContext!, dto, id);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.EDIT)
  @Patch('categories/:id/toggle')
  toggleCategory(@Req() req: RequestWithSuperAdmin, @Param('id', ParseUUIDPipe) id: string) {
    return this.taxonomy.deleteCategory(req.superAdminContext!, id);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.CREATE)
  @Post('skills-catalog')
  createSkillCatalogItem(
    @Req() req: RequestWithSuperAdmin,
    @Body() dto: UpsertSkillCatalogItemDto,
  ) {
    return this.taxonomy.upsertSkillCatalogItem(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.EDIT)
  @Patch('skills-catalog/:id')
  updateSkillCatalogItem(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertSkillCatalogItemDto,
  ) {
    return this.taxonomy.upsertSkillCatalogItem(req.superAdminContext!, dto, id);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.CREATE)
  @Post('recognised-sources')
  createRecognisedSource(
    @Req() req: RequestWithSuperAdmin,
    @Body() dto: UpsertRecognisedSourceDto,
  ) {
    return this.taxonomy.upsertRecognisedSource(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.EDIT)
  @Patch('recognised-sources/:id')
  updateRecognisedSource(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertRecognisedSourceDto,
  ) {
    return this.taxonomy.upsertRecognisedSource(req.superAdminContext!, dto, id);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.CREATE)
  @Post('badges')
  createBadge(@Req() req: RequestWithSuperAdmin, @Body() dto: UpsertBadgeDefinitionDto) {
    return this.taxonomy.upsertBadgeDefinition(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.EDIT)
  @Patch('badges/:id')
  updateBadge(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertBadgeDefinitionDto,
  ) {
    return this.taxonomy.upsertBadgeDefinition(req.superAdminContext!, dto, id);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.EDIT)
  @Patch('verification-rules/:id')
  updateVerificationRule(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVerificationRuleDto,
  ) {
    return this.taxonomy.updateVerificationRule(req.superAdminContext!, id, dto);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.VIEW)
  @Get('escalations')
  listEscalations(
    @Query('section')
    section: 'PENDING' | 'ESCALATED' | 'FRAUD' | 'VERIFIED' | 'REJECTED' = 'ESCALATED',
  ) {
    return this.service.listEscalationsAndVerifications(section);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.APPROVE)
  @Post('escalations/:id/resolve')
  resolveDispute(
    @Req() req: RequestWithSuperAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveDisputeDto,
  ) {
    return this.service.resolveDispute(req.superAdminContext!, id, dto);
  }

  @RequireSuperAdminPermission('competitions', AdminPermissionAction.PUBLISH)
  @Post('competition-awards')
  publishCompetitionAward(
    @Req() req: RequestWithSuperAdmin,
    @Body() dto: PublishCompetitionAwardDto,
  ) {
    return this.service.publishOfficialCompetitionAward(req.superAdminContext!, dto);
  }

  @RequireSuperAdminPermission('talent_passport', AdminPermissionAction.VIEW)
  @Get('audit-logs')
  listAuditLogs() {
    return this.service.listAuditLogs();
  }
}
