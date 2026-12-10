import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../assets/js/store.js', import.meta.url), 'utf8');
const ordered = [
  { id: '2', title: 'Tool 2', section: 'done', date: '2026-12-10', sortOrder: 0 },
  { id: '10', title: 'Tool 10', section: 'done', date: '2026-12-10', sortOrder: 10 },
  { id: '3', title: 'Alpha', section: 'done', date: '2026-12-08', sortOrder: 30 },
  { id: '4', title: 'Beta', section: 'done', date: '', sortOrder: 5 }
];
const window = { HomepageLocalApi: {
  getProfile: () => ({}), listSections: () => [], listEntries: () => ordered.toReversed()
} };
runInNewContext(source, { window });
const store = window.HomepageStore;
const ids = rows => Array.from(rows, ({ id }) => id);

test('same-day creates append without negative order or touching existing records', () => {
  assert.equal(store.nextSortOrder([ordered[0]], 'done', '2026-12-10'), 10);
  assert.equal(store.nextSortOrder(ordered, 'done', '2026-12-10'), 20);
  assert.equal(store.nextSortOrder(ordered, 'want', '2026-12-10'), 0);
  assert.equal(store.nextSortOrder(ordered, 'done', '2026-12-11'), 0);
  assert.equal(ordered[0].sortOrder, 0);
});

test('default order unchanged; oldest and name are non-mutating views', async () => {
  const { entries } = await store.loadPageData();
  assert.deepEqual(ids(store.sortForDisplay(entries, 'oldest')), ['3', '2', '10', '4']);
  assert.deepEqual(ids(store.sortForDisplay(entries, 'title')), ['3', '4', '2', '10']);
  assert.deepEqual(ids(store.sortForDisplay(entries, 'default')), ['2', '10', '3', '4']);
});
