import type { PuzzleProgress } from '../data/puzzle.store.ts';
import type { Profile } from './profile.model.ts';

export type Achievement = {
  kind: 'wins' | 'rating' | 'puzzles';
  title: string;
  task: string;
  value: number;
  goal: number;
};

export const isEarned = ({ value, goal }: Achievement) => value >= goal;

// Progress saved before `best` existed has only the last streak.
export const bestStreak = (progress: PuzzleProgress | null) =>
  Math.max(progress?.best ?? 0, progress?.streak ?? 0);

// The highest rating ever, so a badge stays after a loss. Goes back from today's rating, game by game.
export const peakRating = ({ rating, games }: Profile) => {
  if (rating === null) return 0;
  let current = rating;
  let peak = rating;
  for (const { ratingChange } of games.toReversed()) {
    current -= ratingChange ?? 0;
    peak = Math.max(peak, current);
  }
  return peak;
};

// Computed from the profile, so nothing is stored and old games count too.
// Only the player sees them: the puzzle streak lives in the browser and is easy to fake.
export const achievements = (
  profile: Profile,
  puzzles: PuzzleProgress | null,
): Achievement[] => {
  const wins = { kind: 'wins', value: profile.wins } as const;
  const rating = { kind: 'rating', value: peakRating(profile) } as const;
  const streak = { kind: 'puzzles', value: bestStreak(puzzles) } as const;
  return [
    { ...wins, goal: 1, title: 'First win', task: 'Win a game' },
    { ...wins, goal: 10, title: 'Regular', task: 'Win 10 games' },
    { ...wins, goal: 50, title: 'Veteran', task: 'Win 50 games' },
    { ...rating, goal: 1300, title: 'Climber', task: 'Reach 1300 rating' },
    { ...rating, goal: 1400, title: 'Contender', task: 'Reach 1400 rating' },
    { ...rating, goal: 1600, title: 'Mastermind', task: 'Reach 1600 rating' },
    {
      ...streak,
      goal: 3,
      title: 'Warmed up',
      task: 'Solve 3 daily puzzles in a row',
    },
    {
      ...streak,
      goal: 7,
      title: 'Full week',
      task: 'Solve 7 daily puzzles in a row',
    },
    {
      ...streak,
      goal: 30,
      title: 'Full month',
      task: 'Solve 30 daily puzzles in a row',
    },
  ];
};
