export const room = (id: number) => `game:${id}`;

export const watchRoom = (id: number) => `watch:${id}`;
export const isWatchRoom = (name: string) => name.startsWith('watch:');

export const lobbyRoom = 'lobby';

export const userRoom = (userId: number) => `user:${userId}`;
