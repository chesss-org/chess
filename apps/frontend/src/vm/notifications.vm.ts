import { signal, type ReadonlySignal } from '@preact/signals-core';

export type NoticeType = 'error' | 'info';
export type Notice = { id: number; type: NoticeType; message: string };

const TTL_MS = 3000;

export class NotificationsVm {
  #items = signal<Notice[]>([]);
  #next = 0;
  readonly items: ReadonlySignal<Notice[]> = this.#items;

  push(type: NoticeType, message: string) {
    const id = ++this.#next;
    this.#items.value = [...this.#items.value, { id, type, message }];
    setTimeout(() => {
      this.#items.value = this.#items.value.filter((n) => n.id !== id);
    }, TTL_MS);
  }
}
