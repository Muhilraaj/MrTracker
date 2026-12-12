import { useMemo, useState } from 'react';
import moment from 'moment';
import {
  Alert, Button, CircularProgress, CssBaseline, IconButton, ListSubheader,
  MenuItem, Select, ThemeProvider, ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import FilterList from '@mui/icons-material/FilterList';
import theme from '../../assets/theme';
import { TrackerAppBar } from '../../components/TrackerAppBar';
import { useGetActionsQuery } from '../../stores/api/action';
import { useGetCompletionQuery, useGetOutcomesQuery } from '../../stores/api/event';
import { useUtcToday } from '../../hooks/useUtcToday';
import { actionLabels, calendarEvents, getPeriods, sumCompletion, summarize, type Period } from './analytics';
import { Dashboard } from './Dashboard';
import './analytics.css';

export function AnalyticsPage() {
  const today = useUtcToday();
  const currentMonth = today.slice(0, 7);
  const [historicalMonth, setHistoricalMonth] = useState<string | null>(null);
  const month = historicalMonth ?? currentMonth;
  const setMonth = (next: string) => setHistoricalMonth(next < currentMonth ? next : null);
  const [period, setPeriod] = useState<Period>('month');
  const [filter, setFilter] = useState('all');
  const selected = moment(month, 'YYYY-MM');
  const { current, previous } = useMemo(() => getPeriods(month, period, today), [month, period, today]);
  const actions = useGetActionsQuery();
  const events = useGetOutcomesQuery(current);
  const priorEvents = useGetCompletionQuery(previous);
  const labels = useMemo(() => actionLabels(actions.data ?? []), [actions.data]);
  const filtered = useMemo(() => actions.data?.filter(action => {
    if (filter === 'all') return true;
    if (filter === 'priority') return action.priority;
    if (filter === 'standard') return !action.priority;
    return filter === action.id;
  }), [actions.data, filter]);

  const calendar = useMemo(() => events.currentData && calendarEvents(events.currentData), [events.currentData]);
  const summary = useMemo(() => filtered && calendar && summarize(filtered, calendar, current, today, period),
    [filtered, calendar, current, today, period]);
  const prior = useMemo(() => filtered && priorEvents.currentData &&
    sumCompletion(filtered, priorEvents.currentData), [filtered, priorEvents.currentData]);

  const error = actions.error || events.error;
  const unauthorized = error && 'status' in error && error.status === 401;
  const retry = () => {
    actions.refetch();
    events.refetch();
    priorEvents.refetch();
  };

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <div className="analytics">
        <TrackerAppBar title="Analytics" />
        <main>
          <div className="analytics-heading">
            <div>
              <h1>Performance overview</h1>
              <p>{moment.utc(current.startDate).format('MMM D')} – {moment.utc(current.endDate).format('MMM D, YYYY')} · UTC</p>
            </div>
            <div className="analytics-filters">
              <ToggleButtonGroup
                value={period} exclusive size="small" aria-label="Reporting period"
                onChange={(_, value) => { if (value) setPeriod(value); }}
              >
                <ToggleButton value="month">Monthly</ToggleButton>
                <ToggleButton value="ytd" aria-label="Year to date">YTD</ToggleButton>
              </ToggleButtonGroup>
              <div className="month-control">
                <IconButton aria-label="Previous month" size="small"
                  onClick={() => setMonth(selected.clone().subtract(1, 'month').format('YYYY-MM'))}>
                  <ChevronLeft />
                </IconButton>
                <DatePicker
                  views={['year', 'month']} openTo="month" format="MMM yyyy"
                  value={selected.toDate()} maxDate={moment(currentMonth, 'YYYY-MM').toDate()}
                  onChange={date => {
                    if (date && moment(date).isValid()) {
                      const next = moment(date).format('YYYY-MM');
                      if (next <= currentMonth) setMonth(next);
                    }
                  }}
                  slotProps={{ textField: { size: 'small' }, field: { readOnly: true } }}
                />
                <IconButton aria-label="Next month" size="small" disabled={month === currentMonth}
                  onClick={() => setMonth(selected.clone().add(1, 'month').format('YYYY-MM'))}>
                  <ChevronRight />
                </IconButton>
              </div>
              <Select
                size="small" value={filter} onChange={e => setFilter(e.target.value)}
                inputProps={{ 'aria-label': 'Filter actions' }}
                startAdornment={<FilterList fontSize="small" />}
              >
                <MenuItem value="all">All actions</MenuItem>
                <MenuItem value="priority">Priority only</MenuItem>
                <MenuItem value="standard">Non-priority only</MenuItem>
                <ListSubheader>Individual actions</ListSubheader>
                {actions.data?.map(action => (
                  <MenuItem key={action.id} value={action.id} sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                    {labels.get(action.id)}
                  </MenuItem>
                ))}
              </Select>
            </div>
          </div>
          {error ? (
            <Alert severity="error" action={unauthorized
              ? <Button href="/page/login" color="inherit">Sign in</Button>
              : <Button color="inherit" onClick={retry}>Retry</Button>}>
              {unauthorized ? 'Sign in to see your analytics.' : 'Could not load analytics.'}
            </Alert>
          ) : !summary ? (
            <div className="analytics-empty"><CircularProgress aria-label="Loading analytics" /></div>
          ) : !summary.totals.total ? (
            <section className="analytics-empty" role="status">
              <h2>No actions in this period</h2>
              <p>Choose another month or change the action filter.</p>
              <Button onClick={() => { setMonth(currentMonth); setFilter('all'); setPeriod('month'); }}>
                Reset filters
              </Button>
            </section>
          ) : (
            <Dashboard summary={summary} period={period} prior={prior} labels={labels}
              comparison={moment.utc(previous.startDate).format('MMM D') + ' – ' +
                moment.utc(previous.endDate).format('MMM D, YYYY')}
              comparisonError={priorEvents.isError} />
          )}
        </main>
      </div>
    </ThemeProvider>
  );
}
