// A response type before JSON.stringify: a Date is sent as a string.
export type BeforeJson<T> = T extends string
  ? T | Date
  : T extends object
    ? { [K in keyof T]: BeforeJson<T[K]> }
    : T;
