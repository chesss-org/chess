import { Test } from '@nestjs/testing';
import { AuthService } from '../../src/auth';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service';
import { UserModel } from '../../src/user/user.model';
import { UserService } from '../../src/user/user.service';
import { generateUserGames } from './utils';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { UserCache } from '../../src/user';

describe('UserService (unit)', () => {
  let service: UserService;
  let games;
  let model;
  let cache: { invalidate: jest.Mock };
  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        UserService,
        UserModel,
        AuthService,
        PrismaService,
        { provide: UserCache, useValue: (cache = { invalidate: jest.fn() }) },
      ],
    })
      .overrideProvider(AuthService)
      .useValue({})
      .compile();
    service = moduleRef.get(UserService);
    model = moduleRef.get(UserModel);
    games = generateUserGames();
  });

  describe('restruct user games', () => {
    it('with winner&looser', () => {
      const exp = games.exp;
      expect(service['restructUserGames'](1, games.stub)).toStrictEqual(exp);
    });
  });
  describe('one game', () => {
    it('should return its moves in the shape of a board update', async () => {
      const move = { side: 'w', figure: 'pawn5', from: 'e2', to: 'e4' };
      const effect = {
        mate: null,
        shah: null,
        strike: null,
        stalemate: false,
        castling: null,
        promotedTo: null,
      };
      model.findUserGame = jest.fn().mockResolvedValue({
        ...games.stub[0],
        moves: [{ ...move, ...effect }],
      });

      await expect(service.game(1, 7)).resolves.toMatchObject({
        sidepick: 'w',
        moves: [
          {
            update: {
              side: 'w',
              figure: 'pawn5',
              prevCell: 'e2',
              cell: 'e4',
            },
            effect,
          },
        ],
      });
    });
    it('should answer 404 to someone who did not play it', async () => {
      model.findUserGame = jest.fn().mockResolvedValue(null);
      await expect(service.game(1, 7)).rejects.toThrow(NotFoundException);
    });
  });
  describe('games method', () => {
    it('should return parsed games, and stats', () => {
      model.findUserGames = jest.fn(() => games.stub);
      service['restructUserGames'] = jest.fn(() => games.exp);

      expect(service.games(1)).resolves.toStrictEqual({
        games: games.exp,
        wins: 5,
        looses: 0,
        draws: 0,
      });
    });
  });
  describe('update user name', () => {
    it('should throw Conflict error if provided name is already taken', async () => {
      jest.spyOn(model, 'findUserByName').mockResolvedValue({ id: 1 });
      await expect(service.updateUserName(1, 'TestName')).rejects.toThrow(
        ConflictException,
      );
    });
    it('should update user', async () => {
      jest.spyOn(model, 'findUserByName').mockResolvedValue(null);
      const spyModel = jest
        .spyOn(model, 'updateUser')
        .mockImplementation(jest.fn());
      await service.updateUserName(1, 'TestName');
      expect(spyModel).toHaveBeenCalledWith(1, 'TestName');
      expect(cache.invalidate).toHaveBeenCalledWith(1);
    });
  });
});
