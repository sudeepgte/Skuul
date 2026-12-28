import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types/auth.types';
import { JudgeService } from './judge.service';

@ApiTags('Judge')
@ApiBearerAuth()
@Controller('judge')
export class JudgeController {
  constructor(private readonly judgeService: JudgeService) {}

  @Get('dashboard')
  getDashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.judgeService.getDashboard(user.id);
  }

  @Get('competitions')
  listCompetitions(@CurrentUser() user: AuthenticatedUser) {
    return this.judgeService.listCompetitions(user.id);
  }

  @Get('competitions/:competitionId/submissions')
  listCompetitionSubmissions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('competitionId', ParseUUIDPipe) competitionId: string,
  ) {
    return this.judgeService.listCompetitionSubmissions(user.id, competitionId);
  }

  @Get('submissions/:submissionId')
  getSubmissionDetails(
    @CurrentUser() user: AuthenticatedUser,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
  ) {
    return this.judgeService.getSubmissionDetails(user.id, submissionId);
  }
}
