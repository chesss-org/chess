import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { TokenService } from './token.service';
import { AuthService } from '../auth.service';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: TokenService,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const authorization = request.headers.authorization;
    try {
      const payload = this.jwtService.parseAuthHeader(authorization);
      request.user = await this.authService.cachedUserSession(
        payload.id,
        payload.deviceId,
      );
      return true;
    } catch (e) {
      if (!(e instanceof HttpException)) throw e;
      throw new UnauthorizedException('Invalid token');
    }
  }
}
