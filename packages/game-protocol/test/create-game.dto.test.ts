import 'reflect-metadata';
import { validate } from 'class-validator';
import { CreateGameDto } from '../src';

const invalidFields = async (bet: unknown) => {
  const game = { side: 'w', time: 60_000, timeIncrement: 0, bet };
  const errors = await validate(Object.assign(new CreateGameDto(), game));
  return errors.map((error) => error.property);
};

describe('CreateGameDto', () => {
  it.each([0, 100])('should accept the bet %s', async (bet) => {
    expect(await invalidFields(bet)).toEqual([]);
  });

  it.each([-1, 0.5, NaN, '5', undefined])(
    'should refuse the bet %s',
    async (bet) => {
      expect(await invalidFields(bet)).toEqual(['bet']);
    },
  );
});
