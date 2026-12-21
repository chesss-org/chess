import type { ChessInput } from '@chess/ui';

export const inputValue = (e: Event) => (e.target as ChessInput).value;
