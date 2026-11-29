export const deviceId = () => {
  const random =
    Math.random().toString(20).substring(2, 14) +
    Math.random().toString(20).substring(2, 14);
  return `${navigator.userAgent}-${navigator.platform}-${random}`;
};
