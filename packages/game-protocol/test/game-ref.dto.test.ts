import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { GameRefBody } from '../src';

describe('GameRefBody', () => {
  const pipe = new ValidationPipe();
  const meta = { type: 'body', metatype: GameRefBody } as const;

  it('accepts an integer gameId', async () => {
    await expect(pipe.transform({ gameId: 3 }, meta)).resolves.toEqual({
      gameId: 3,
    });
  });

  it.each([{ gameId: '3' }, { gameId: 1.5 }, {}, null])(
    'rejects %p',
    async (body) => {
      await expect(pipe.transform(body, meta)).rejects.toThrow(
        BadRequestException,
      );
    },
  );
});
