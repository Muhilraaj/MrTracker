import moment from 'moment';
import type { Action, ActionOutcomes, Completion, Event } from '../../types/types';
import { ACTION_NOT_APPLICABLE_STATUS } from '../../utils/actionDate.ts';
import { buildMonthlyGrid } from '../../utils/monthlyGrid.ts';

export type Period = 'month' | 'ytd';

export function actionLabels(actions: Action[]) {
  const names = new Map<string, number>();
  for (const { name, prompt } of actions) {
    const label = name || prompt;
    names.set(label, (names.get(label) ?? 0) + 1);
  }
  const labels = new Map<string, string>();
  const used = new Set<string>();
  for (const { id, name, prompt } of actions) {
    const base = name || prompt;
    const label = names.get(base) === 1 || base === prompt ? base : base + ' — ' + prompt;
    labels.set(id, used.has(label) ? label + ' (' + id + ')' : label);
    used.add(label);
  }
  return labels;
}

type CalendarEvents = Record<string, Pick<Event, 'actionId' | 'status'>[]>;

export function calendarEvents(outcomes: ActionOutcomes): CalendarEvents {
  const events: CalendarEvents = {};
  for (const [actionId, { completed, cancelled }] of Object.entries(outcomes)) {
    for (const date of completed) (events[date] ??= []).push({ actionId, status: 30 });
    for (const date of cancelled) (events[date] ??= []).push({ actionId, status: 10 });
  }
  return events;
}

export function sumCompletion(actions: Action[], byAction: Record<string, Completion>): Completion {
  let completed = 0;
  let total = 0;
  for (const { id } of actions) {
    completed += byAction[id]?.completed ?? 0;
    total += byAction[id]?.total ?? 0;
  }
  return { completed, total };
}

export function getPeriods(month: string, period: Period, today: string) {
  const unit = period === 'month' ? 'month' : 'year';
  const start = moment.utc(month, 'YYYY-MM').startOf(unit);
  const monthEnd = moment.utc(month, 'YYYY-MM').endOf('month');
  const end = moment.min(monthEnd, moment.utc(today).endOf('day'));
  // Compare completed months in full, and partial months through the same day.
  const priorEnd = end.clone().subtract(1, unit);
  if (end.isSame(monthEnd)) priorEnd.endOf('month');
  return {
    current: { startDate: start.toISOString(), endDate: end.toISOString() },
    previous: { startDate: start.clone().subtract(1, unit).toISOString(), endDate: priorEnd.toISOString() },
  };
}

const counts = () => ({ completed: 0, missed: 0, cancelled: 0, pending: 0, total: 0 });
export type Counts = ReturnType<typeof counts>;
export const rate = ({ completed, total }: Completion) => total ? completed / total * 100 : 0;

const bucket = (label: string) => ({ label, ...counts() });
export type Bucket = ReturnType<typeof bucket>;
export type ActionSummary = Counts & { action: Action };

export function summarize(
  actions: Action[], events: CalendarEvents,
  range: { startDate: string; endDate: string }, today: string, period: Period,
) {
  const totals = counts();
  const byAction = new Map<string, ActionSummary>();
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(bucket);
  const trend: Bucket[] = [];
  let trackedDays = 0;
  let perfectDays = 0;
  let streak = 0;
  let longestStreak = 0;

  const end = moment.utc(range.endDate);
  const cursor = moment.utc(range.startDate);
  while (cursor.isSameOrBefore(end, 'day')) {
    const month = bucket(cursor.format('MMM'));
    const dates: string[] = [];
    do {
      dates.push(cursor.format('YYYY-MM-DD'));
      cursor.add(1, 'day');
    } while (cursor.date() !== 1 && cursor.isSameOrBefore(end, 'day'));

    const rows = buildMonthlyGrid(actions, events, dates);
    for (const date of dates) {
      const day = bucket(date);
      const weekday = weekdays[moment.utc(date).isoWeekday() - 1];
      for (const { action, cells } of rows) {
        const status = cells[date];
        if (status === ACTION_NOT_APPLICABLE_STATUS) continue;
        const outcome = status === 30 ? 'completed' : status === 10 ? 'cancelled'
          : date < today ? 'missed' : 'pending';
        let summary = byAction.get(action.id);
        if (!summary) {
          summary = { action, ...counts() };
          byAction.set(action.id, summary);
        }
        for (const group of [totals, month, day, weekday, summary]) {
          group[outcome]++;
          group.total++;
        }
      }
      if (period === 'month') trend.push(day);
      if (day.total) trackedDays++;
      if (day.total && day.completed === day.total) perfectDays++;
      streak = day.completed ? streak + 1 : 0;
      longestStreak = Math.max(streak, longestStreak);
    }
    if (period === 'ytd') trend.push(month);
  }

  return {
    totals, trackedDays, perfectDays, longestStreak, trend, weekdays,
    actions: [...byAction.values()].sort((a, b) => rate(b) - rate(a) || b.completed - a.completed),
  };
}

export type Summary = ReturnType<typeof summarize>;
