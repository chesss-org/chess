import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Settings } from '../data/settings.store.ts';
import { SettingsVm } from './settings.vm.ts';

const fakeStore = () => {
  let saved: Partial<Settings> = {};
  return {
    get: () => saved,
    save: (settings: Settings) => void (saved = settings),
  };
};

test('starts with the arcade board and sound on', () => {
  const vm = new SettingsVm(fakeStore());
  assert.equal(vm.theme.value, 'arcade');
  assert.equal(vm.sound.value, true);
});

test('keeps the choice for the next visit', () => {
  const store = fakeStore();
  const vm = new SettingsVm(store);
  vm.setTheme('wood');
  vm.toggleSound();
  const next = new SettingsVm(store);
  assert.equal(next.theme.value, 'wood');
  assert.equal(next.sound.value, false);
});
