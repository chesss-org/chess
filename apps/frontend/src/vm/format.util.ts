const pad = (n: number) => String(n).padStart(2, '0');

export const clock = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
};

export const money = (cents: number) =>
  `${Math.floor(cents / 100)}.${pad(cents % 100)}$`;

export const dollars = (cents: number) => `${cents / 100} $`;

const parse = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const dateTime = (iso?: string) => {
  const d = iso ? parse(iso) : null;
  if (!d) return '';
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const longDateTime = (iso: string) => {
  const d = parse(iso);
  return d
    ? d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
      })
    : '';
};

export const hoursMinutes = (iso: string) => {
  const d = parse(iso) ?? new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
];

export const fromNow = (iso: string, now = Date.now()) => {
  const d = parse(iso);
  if (!d) return '';
  const seconds = (d.getTime() - now) / 1000;
  const [unit, size] =
    UNITS.find(([, s]) => Math.abs(seconds) >= s) ?? UNITS[UNITS.length - 1];
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(
    Math.round(seconds / size),
    unit,
  );
};
