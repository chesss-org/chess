// Anonymous players share one name and have negative ids, so their avatar comes from the id.
export const playerSeed = ({
  userId,
  name,
}: {
  userId: number;
  name: string;
}) => (userId > 0 ? name : userId);
