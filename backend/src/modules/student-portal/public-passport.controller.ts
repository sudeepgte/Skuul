import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { StudentProfileService } from './services/student-profile.service';

@ApiTags('Public Talent Passport')
@Controller('public/passport')
export class PublicPassportController {
  constructor(private readonly profileService: StudentProfileService) {}

  @Public()
  @Get(':token')
  @ApiOperation({ summary: 'View a student shareable Talent Passport (public, privacy-safe)' })
  async getByToken(@Param('token') token: string) {
    return this.profileService.getPublicPassportByToken(token);
  }
}
