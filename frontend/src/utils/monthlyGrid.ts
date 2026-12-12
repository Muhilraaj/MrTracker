import type { Action, Event } from '../types/types';
import { ACTION_NOT_APPLICABLE_STATUS, getActionActiveFromDateKey, isActionScheduled } from './actionDate.ts';

/** The tracker and analytics share the same schedule for a single UTC month. */
export function buildMonthlyGrid(actions: Action[], events: Record<string, Pick<Event, 'actionId' | 'status'>[]>, dates: string[]) {
  if (!dates.length) return [];

  const byDate = dates.map(date => {
    const statuses = new Map<string, number>();
    for (const { actionId, status } of events[date] ?? []) {
      if (!statuses.has(actionId)) statuses.set(actionId, status);
    }
    return statuses;
  });

  return actions.flatMap(action => {
    const start = getActionActiveFromDateKey(action);
    if (start > dates[dates.length - 1]) return [];

    const cells: Record<string, number> = {};
    dates.forEach((date, index) => {
      const status = byDate[index].get(action.id);
      // Keep actual outcomes on the day of deactivation and for legacy inactive actions.
      const eligible = date >= start && (status === 30 || status === 10 || isActionScheduled(action, date));
      cells[date] = eligible ? status ?? 20 : ACTION_NOT_APPLICABLE_STATUS;
    });
    return dates.some(date => cells[date] !== ACTION_NOT_APPLICABLE_STATUS) ? [{ action, cells }] : [];
  });
}
