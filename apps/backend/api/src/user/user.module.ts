import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { UserModel } from './user.model';
import { UserCache } from './user.cache';
import { PrismaService } from '../infrastructure/prisma/prisma.service';

@Module({
  controllers: [UserController],
  providers: [UserService, UserModel, UserCache, PrismaService],
  exports: [UserService, UserCache],
})
export class UserModule {}
