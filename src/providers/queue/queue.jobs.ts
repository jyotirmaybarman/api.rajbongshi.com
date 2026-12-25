import { Injectable } from '@nestjs/common';
import { env } from 'src/utils/env';
import { WinstonLogger } from 'src/utils/winston-logger/winston-logger';
import { EmailService } from '../email/email.service';


@Injectable()
export class QueueJobs {
  private logger = new WinstonLogger(QueueJobs.name);
  constructor(private readonly emailService: EmailService){}
  
  async sendVerificationEmail(data: { email: string; token: string }) {
    this.emailService.sendEmail({
      from: env.SMTP_USER,
      to: data.email,
      subject: 'Email Verification',
      template: 'verify-email',
      context: {
        link: `${env.CLIENT_URL}/auth/verify-email?token=${data.token}`,
      },
    })
  }

  async sendResetPasswordEmail(data: { email: string; token: string }) {
    this.emailService.sendEmail({
      from: env.SMTP_USER,
      to: data.email,
      subject: 'Reset Password',
      template: 'reset-password',
      context: {
        link: `${env.CLIENT_URL}/auth/reset-password?token=${data.token}`,
      },
    })
  }
}
