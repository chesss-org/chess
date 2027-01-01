import { Injectable } from '@nestjs/common';
import { Confirmation, Payment, Prisma } from '@prisma/client';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import { CreateUserDto } from './dto';
import { prismaSelectUserProfile, UserGames, UserProfile } from './entities';

const prismaSelectUserGame = {
  id: true,
  maxTime: true,
  timeIncrement: true,
  sideSelecting: true,
  isDraw: true,
  bet: true,
  createdAt: true,
  players: {
    select: {
      userId: true,
      side: true,
      isWinner: true,
      ratingChange: true,
      user: { select: { id: true, name: true } },
    },
  },
};

@Injectable()
export class UserModel {
  constructor(private readonly prisma: PrismaService) {}

  public createUser(
    confirmationId: number,
    user: CreateUserDto,
  ): Promise<UserProfile> {
    return this.prisma.user.create({
      select: prismaSelectUserProfile,
      data: {
        name: user.name,
        email: user.email,
        password: user.password,
        confirmationId,
      },
    });
  }

  public findConfirmation(email: string): Promise<Confirmation> {
    return this.prisma.confirmation.findUnique({ where: { email } });
  }

  public findProfile(id: number): Promise<UserProfile> {
    return this.prisma.user.findUnique({
      select: prismaSelectUserProfile,
      where: { id },
    });
  }
  public findUserByName(name: string): Promise<{ id: number }> {
    return this.prisma.user.findUnique({
      select: { id: true },
      where: { name },
    });
  }
  public findProfileByEmail(email: string): Promise<UserProfile> {
    return this.prisma.user.findUnique({
      select: prismaSelectUserProfile,
      where: { email },
    });
  }

  public updateUser(id: number, name: string): Promise<UserProfile> {
    return this.prisma.user.update({
      select: prismaSelectUserProfile,
      where: { id },
      data: { name },
    });
  }
  // Returns false when this Stripe session is already credited.
  public async topUpBalance(
    id: number,
    increment: number,
    stripeSessionId: string,
  ): Promise<boolean> {
    const updateUser = this.prisma.user.update({
      where: { id },
      data: {
        balance: {
          increment,
        },
      },
    });
    const addInvoice = this.prisma.payment.create({
      data: {
        topUpAmount: increment,
        userId: id,
        stripeSessionId,
      },
    });
    try {
      await this.prisma.$transaction([updateUser, addInvoice]);
      return true;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        return false;
      }
      throw e;
    }
  }

  public findUserGames(id: number): Promise<UserGames[]> {
    return this.prisma.game.findMany({
      select: prismaSelectUserGame,
      where: { players: { some: { userId: id } } },
      orderBy: { id: 'asc' },
    });
  }

  public findUserGame(userId: number, id: number): Promise<UserGames | null> {
    return this.prisma.game.findFirst({
      select: { ...prismaSelectUserGame, moves: true },
      where: { id, players: { some: { userId } } },
    });
  }

  public getUserInvoices(userId: number): Promise<Payment[]> {
    return this.prisma.payment.findMany({
      orderBy: {
        date: 'desc',
      },
      where: { userId },
    });
  }
}
