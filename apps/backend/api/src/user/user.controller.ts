import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Body,
  Patch,
  Request,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { CacheTTL } from '@nestjs/cache-manager';
import { UserService } from './user.service';
import { CreateUserDto, UpdateUserDto } from './dto';
import { AuthGuard } from '../auth';
import type {
  PaymentHistoryResponse,
  Tokens,
  UserGameReview,
  UserGamesResponse,
  UserProfileResponse,
} from '@chess/contract';
import type { BeforeJson } from '../infrastructure/http/before-json.types';
import { UserCacheInterceptor } from './interceptors/UserCache.interceptor';
@UseInterceptors(UserCacheInterceptor)
@CacheTTL(60_000)
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post('/signup')
  signUp(@Body() createUserDto: CreateUserDto): Promise<Tokens> {
    return this.userService.create(createUserDto);
  }

  @Get('')
  @UseGuards(AuthGuard)
  findOne(@Request() req): Promise<BeforeJson<UserProfileResponse>> {
    return this.userService.profile(req.user.id);
  }

  @Get('/games')
  @UseGuards(AuthGuard)
  findGames(@Request() req): Promise<BeforeJson<UserGamesResponse>> {
    return this.userService.games(req.user.id);
  }

  @Get('/games/:id')
  @UseGuards(AuthGuard)
  findGame(
    @Request() req,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<BeforeJson<UserGameReview>> {
    return this.userService.game(req.user.id, id);
  }

  @Patch('')
  @UseGuards(AuthGuard)
  update(
    @Request() { user },
    @Body() { name }: UpdateUserDto,
  ): Promise<BeforeJson<UserProfileResponse>> {
    return this.userService.updateUserName(user.id, name);
  }

  @Get('/payment/history')
  @UseGuards(AuthGuard)
  getInvoices(@Request() req): Promise<BeforeJson<PaymentHistoryResponse>> {
    return this.userService.getUserInvoices(req.user.id);
  }
}
