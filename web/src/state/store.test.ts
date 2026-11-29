import assert from 'node:assert/strict';
import test from 'node:test';

import { Store } from './store';

test('updates shallow state and notifies subscribers', () => {
  const store = new Store({ count: 0, label: 'a' });
  const seen: string[] = [];
  const unsubscribe = store.subscribe((state, previous) => {
    seen.push(`${previous.count}->${state.count}`);
  });

  store.update({ count: 1 });
  store.update({ label: 'b' });
  assert.deepEqual(store.get(), { count: 1, label: 'b' });
  assert.deepEqual(seen, ['0->1', '1->1']);

  unsubscribe();
  store.update({ count: 2 });
  assert.deepEqual(seen, ['0->1', '1->1']);
});

test('setting the same state object does not notify', () => {
  const initial = { value: 1 };
  const store = new Store(initial);
  let notifications = 0;
  store.subscribe(() => {
    notifications += 1;
  });
  store.set(initial);
  assert.equal(notifications, 0);
});
