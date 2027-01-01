export type Candidate = {
  userId: number;
  name: string;
  games: number;
  whites: number;
  lastOpponentId: number | null;
};

const whiteShare = ({ games, whites }: Candidate) => 2 * whites - games;

// White goes to the player who had it less often.
const withColors = (a: Candidate, b: Candidate): [Candidate, Candidate] =>
  whiteShare(a) <= whiteShare(b) ? [a, b] : [b, a];

// Pairs neighbours of a list sorted by score. The first of each pair plays white.
// Without allowRematch two players who just met wait for somebody else.
export function pairUp(
  candidates: Candidate[],
  allowRematch: boolean,
): [Candidate, Candidate][] {
  const free = [...candidates];
  const pairs: [Candidate, Candidate][] = [];
  while (free.length > 1) {
    const player = free.shift();
    const fresh = free.findIndex((c) => c.userId !== player.lastOpponentId);
    const index = fresh === -1 && allowRematch ? 0 : fresh;
    if (index === -1) continue;
    const [opponent] = free.splice(index, 1);
    pairs.push(withColors(player, opponent));
  }
  return pairs;
}
