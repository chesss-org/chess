import { IsEmail } from 'class-validator';
import type { EmailLoginRequest } from '@chess/contract';
import { LoginBase } from './login-base.dto';

export class EmailLoginDto extends LoginBase implements EmailLoginRequest {
  @IsEmail()
  email: string;
}
