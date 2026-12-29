import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { SocialFeedController } from './social-feed.controller';

@Module({
  imports: [DatabaseModule],
  controllers: [SocialFeedController],
})
export class SocialFeedModule {}
