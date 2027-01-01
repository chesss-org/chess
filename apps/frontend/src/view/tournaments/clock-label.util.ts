type Clock = { time: number; timeIncrement: number };

export const clockLabel = ({ time, timeIncrement }: Clock) =>
  `${time / 60_000}+${timeIncrement / 1000}`;
