import {
  Controller,
  Post,
  Body,
  Request,
  UseGuards,
  Put,
  Delete,
  Patch,
  Get,
} from '@nestjs/common';
import {
  EmailLoginDto,
  NameLoginDto,
  UseRefreshDto,
  VerifyEmail,
  SendVerificationMail,
  GoogleCode,
} from './dto';
import { AuthGuard, AuthService } from './';
import { LoggerService } from '@chess/backend-kit/logger';
import type {
  GoogleOauthLinkResponse,
  GoogleOauthResponse,
  OkResponse,
  SendVerificationMailResponse,
  Tokens,
} from '@chess/contract';

@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private logger: LoggerService,
  ) {}

  @Post('login/email')
  emailLogin(@Body() loginData: EmailLoginDto): Promise<Tokens> {
    return this.authService.login(loginData);
  }
  @Post('login/name')
  nameLogin(@Body() loginData: NameLoginDto): Promise<Tokens> {
    return this.authService.login(loginData);
  }

  @Put('use-refresh')
  useRefresh(@Body() { refreshToken }: UseRefreshDto): Promise<Tokens> {
    return this.authService.useRefresh(refreshToken);
  }

  @Delete('logout')
  @UseGuards(AuthGuard)
  async logout(@Request() req): Promise<OkResponse> {
    await this.authService.logout(req.user.id, req.user.deviceId);
    return { message: 'ok' };
  }

  @Post('send-verification-mail')
  sendVerificationMail(
    @Body() { email }: SendVerificationMail,
  ): Promise<SendVerificationMailResponse> {
    this.logger.log('Send verification email', 'AuthController');
    return this.authService.sendVerificationMail(email);
  }
  @Patch('verify-email')
  sendVerificationCode(
    @Body() { code, email }: VerifyEmail,
  ): Promise<OkResponse> {
    this.logger.log('Verify email by code', 'AuthController');
    return this.authService.verifyEmail(code, email);
  }

  @Get('/google/oauth/link')
  async getGoogleOauthLink(): Promise<GoogleOauthLinkResponse> {
    return { link: await this.authService.getGoogleOauthLink() };
  }

  @Post('/google/oauth')
  googleOAuth(@Body() { code }: GoogleCode): Promise<GoogleOauthResponse> {
    return this.authService.googleOAuth(code);
  }
}
