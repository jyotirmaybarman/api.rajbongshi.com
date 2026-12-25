import { env } from '@/utils/env';
import { Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import hbs from 'nodemailer-express-handlebars';
import { resolve } from 'node:path';
import { WinstonLogger } from '@/utils/winston-logger/winston-logger';

export type TemplateOptions = {
  template: 'verify-email' | 'reset-password';
  context: {
    link: string;
  };
}

@Injectable()
export class EmailService {
  private transporter: nodemailer.Transporter;
  private logger = new WinstonLogger(EmailService.name);
  private init = false
  constructor() {
    if (!env.SMTP_HOST || !env.SMTP_PORT || !env.SMTP_USER || !env.SMTP_PASSWORD) {
      this.logger.warn('SMTP configuration is not set. Email service will not work.');
      return;
    }
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASSWORD,
      },
    });
    this.transporter.use('compile', hbs({
      viewEngine:{
        extname: '.hbs',
        partialsDir: resolve('./templates/'),
        defaultLayout: false,
      },
      viewPath: resolve('./templates/'),
      extName: '.hbs',
    }));
    this.init = true;
    this.logger.log('Email service initialized');
  }

  async sendEmail(data: (nodemailer.SendMailOptions) & TemplateOptions): Promise<nodemailer.SentMessageInfo> {
    if(!this.init) {
      this.logger.error('Email service is not initialized. Please check SMTP configuration.');
      this.logger.log({
        message: JSON.stringify(data),
      })
      return;
    };
    try {
      const info = await this.transporter.sendMail(data);
      return info;
    } catch (error) {
      throw new Error(`Failed to send email: ${error.message}`);
    }
  }

  
}
