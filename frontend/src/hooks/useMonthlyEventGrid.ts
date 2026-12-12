import { useMemo, useState } from 'react';
import moment from 'moment';
import { useGetActionsQuery } from '../stores/api/action';
import { useGetEventsQuery } from '../stores/api/event';
import { buildMonthlyGrid } from '../utils/monthlyGrid';

export interface MonthlyRow {
  actionId: string;
  prompt: string;
  sequence: number;
  priority: boolean;
  active: boolean;
  cells: Record<string, number>;
}

export const useMonthlyEventGrid = () => {
  const [selectedMonth, setSelectedMonth] = useState<Date | null>(new Date());

  const monthKey = moment(selectedMonth ?? new Date()).format('YYYY-MM');

  const monthStart = moment.utc(monthKey, 'YYYY-MM').startOf('month');

  const monthEnd = monthStart.clone().endOf('month');

  const dateKeys = useMemo(() => {
    const start = moment.utc(monthKey, 'YYYY-MM').startOf('month');
    return Array.from({ length: start.daysInMonth() }, (_, i) =>
      start.clone().add(i, 'days').format('YYYY-MM-DD')
    );
  }, [monthKey]);

  const { data: actions, isLoading: isLoadingActions } = useGetActionsQuery();
  const { currentData: events, isFetching: isFetchingEvents } = useGetEventsQuery({
    startDate: monthStart.toISOString(),
    endDate: monthEnd.toISOString(),
  });

  const rows = useMemo<MonthlyRow[]>(() =>
    buildMonthlyGrid(actions ?? [], events ?? {}, dateKeys)
      .map(({ action, cells }) => ({
        actionId: action.id,
        prompt: action.prompt,
        sequence: action.sequence,
        priority: action.priority ?? false,
        active: action.active ?? true,
        cells,
      }))
      .sort((a, b) => Number(b.priority) - Number(a.priority) || a.sequence - b.sequence),
    [actions, events, dateKeys]
  );

  const goToPreviousMonth = () => {
    setSelectedMonth(monthStart.clone().subtract(1, 'month').toDate());
  };

  const goToNextMonth = () => {
    setSelectedMonth(monthStart.clone().add(1, 'month').toDate());
  };

  return {
    selectedMonth,
    setSelectedMonth,
    monthStart,
    monthEnd,
    dateKeys,
    rows,
    isLoading: isLoadingActions || (isFetchingEvents && !events),
    canUpdateEvents: Boolean(actions && events) && !isFetchingEvents,
    goToPreviousMonth,
    goToNextMonth,
  };
};
