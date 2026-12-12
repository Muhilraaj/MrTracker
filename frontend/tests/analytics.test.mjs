import test from 'node:test';
import assert from 'node:assert/strict';
import {
  actionLabels, calendarEvents, getPeriods, rate, sumCompletion, summarize,
} from '../src/pages/Analytics/analytics.ts';

const action = { id: 'a', active: true, activeFromDate: '2024-01-01' };
const done = { actionId: 'a', status: 30 };

test('deactivation preserves actual outcomes without inventing missed days', () => {
  const today = '2024-01-12';
  const { current } = getPeriods('2024-01', 'month', today);
  const events = calendarEvents({ a: { completed: ['2024-01-01'], cancelled: [] } });
  for (const inactivePeriods of [undefined, [{ start: '2024-01-01T00:00:00Z', end: null }]]) {
    const summary = summarize([{ ...action, active: false, inactivePeriods }], events, current, today, 'month');
    assert.deepEqual(summary.totals, { completed: 1, pending: 0, missed: 0, cancelled: 0, total: 1 });
    assert.equal(rate(summary.totals), 100);
    assert.equal(summary.perfectDays, 1);
  }
});

test('inactive gaps across months break streaks and retain scheduled misses', () => {
  const today = '2024-02-03';
  const { current } = getPeriods('2024-02', 'ytd', today);
  const paused = { ...action, activeFromDate: '2024-01-28', inactivePeriods: [
    { start: '2024-01-30T00:00:00Z', end: '2024-02-02T00:00:00Z' },
  ] };
  const events = calendarEvents({ a: { completed: ['2024-01-29', '2024-02-02'], cancelled: [] } });
  const summary = summarize([paused], events, current, today, 'ytd');
  assert.deepEqual(summary.totals, { completed: 2, missed: 1, pending: 1, cancelled: 0, total: 4 });
  assert.equal(summary.longestStreak, 1);
  assert.deepEqual(summary.trend.map(b => b.total), [2, 2]);
});

test('comparison counts use the same filtered actions as the charts', () => {
  const totals = { a: { completed: 2, total: 4 }, b: { completed: 3, total: 10 } };
  assert.deepEqual(sumCompletion([action], totals), { completed: 2, total: 4 });
  assert.deepEqual(sumCompletion([action, { id: 'b' }, { id: 'other' }], totals), { completed: 5, total: 14 });
});

test('duplicate names include their prompt and identical prompts remain distinguishable', () => {
  const labels = actionLabels([
    { id: 'a', name: 'Walk', prompt: 'Before work' },
    { id: 'b', name: 'Walk', prompt: 'After work' },
    { id: 'c', name: 'Walk', prompt: 'After work' },
    { id: 'd', name: 'Read', prompt: 'Read a book' },
  ]);
  assert.equal(labels.get('a'), 'Walk — Before work');
  assert.equal(labels.get('b'), 'Walk — After work');
  assert.notEqual(labels.get('b'), labels.get('c'));
  assert.equal(labels.get('d'), 'Read');
});

test('comparisons match elapsed days and account for leap years and full months', () => {
  const feb = getPeriods('2024-02', 'month', '2024-02-11');
  assert.equal(feb.current.endDate, '2024-02-11T23:59:59.999Z');
  assert.equal(feb.previous.endDate, '2024-01-11T23:59:59.999Z');
  assert.equal(getPeriods('2024-02', 'month', '2024-03-02').previous.endDate, '2024-01-31T23:59:59.999Z');
  const ytd = getPeriods('2024-02', 'ytd', '2024-02-29');
  assert.equal(ytd.current.startDate, '2024-01-01T00:00:00.000Z');
  assert.equal(ytd.previous.endDate, '2023-02-28T23:59:59.999Z');
});

test('only eligible dates count, with past missed and today pending kept separate', () => {
  const today = '2024-01-06';
  const { current } = getPeriods('2024-01', 'month', today);
  const summary = summarize([{ ...action, activeFromDate: '2024-01-02' }], {
    '2024-01-01': [done],
    '2024-01-02': [done, done],
    '2024-01-03': [done],
    '2024-01-04': [{ actionId: 'a', status: 10 }],
    '2024-01-05': [{ actionId: 'a', status: 20 }],
    '2024-01-07': [done],
  }, current, today, 'month');
  assert.deepEqual(summary.totals, { total: 5, completed: 2, missed: 1, cancelled: 1, pending: 1 });
  assert.equal(summary.trackedDays, 5);
  assert.equal(summary.perfectDays, 2);
  assert.equal(summary.longestStreak, 2);
  assert.equal(summary.trend.length, 6);
  assert.equal(summary.trend[0].total, 0);
  assert.equal(summary.weekdays[1].completed, 1);
  assert.equal(rate(summary.totals), 40);
});

test('YTD weights by scheduled actions, preserves streaks across months and scopes inactive actions', () => {
  const today = '2024-02-01';
  const { current } = getPeriods('2024-02', 'ytd', today);
  const summary = summarize([action, { ...action, id: 'b', active: false }], {
    '2024-01-31': [done],
    '2024-02-01': [done, { actionId: 'b', status: 30 }],
  }, current, today, 'ytd');
  assert.deepEqual(summary.trend.map(b => [b.label, b.total]), [['Jan', 31], ['Feb', 2]]);
  assert.equal(summary.longestStreak, 2);
  assert.equal(summary.perfectDays, 2);
  assert.equal(summary.actions[0].action.id, 'b');
  assert.equal(rate(summary.totals), 3 / 33 * 100);
});

test('empty filters and absent events do not create false completions', () => {
  const today = '2024-01-01';
  const { current } = getPeriods('2024-01', 'month', today);
  assert.equal(summarize([], {}, current, today, 'month').totals.total, 0);
  const { totals } = summarize([action], {}, current, today, 'month');
  assert.equal(totals.pending, 1);
  assert.equal(rate(totals), 0);
});
