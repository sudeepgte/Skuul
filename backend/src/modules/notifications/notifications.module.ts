import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { InboxService } from './inbox.service';
import { NotificationGateway } from './notification.gateway';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationGateway, InboxService],
  exports: [NotificationsService, NotificationGateway, InboxService],
})
export class NotificationsModule {}
