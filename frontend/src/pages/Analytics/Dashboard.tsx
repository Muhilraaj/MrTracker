import { useState } from 'react';
import moment from 'moment';
import { Button, Tooltip } from '@mui/material';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import LocalFireDepartmentOutlined from '@mui/icons-material/LocalFireDepartmentOutlined';
import EmojiEventsOutlined from '@mui/icons-material/EmojiEventsOutlined';
import TrackChanges from '@mui/icons-material/TrackChanges';
import StarRounded from '@mui/icons-material/StarRounded';
import type { Completion } from '../../types/types';
import { rate, type Summary, type Counts, type Bucket, type Period } from './analytics';

function formatPercent(value: number) {
  if (value > 0 && value < 1) return '<1%';
  if (value > 99 && value < 100) return '>99%';
  return Math.round(value) + '%';
}
const percent = (counts: Completion) => counts.total ? formatPercent(rate(counts)) : '—';
const fraction = (counts: Counts) => counts.completed + ' / ' + counts.total;
const describe = (label: string, counts: Counts) => counts.total
  ? label + ' · ' + fraction(counts) + ' completed (' + percent(counts) + ')'
  : label + ' · No scheduled actions';

function CompletionTrend({ trend, period, totals }: Pick<Summary, 'trend' | 'totals'> & { period: Period }) {
  // Split the line wherever the schedule has a gap. No data differs from 0% completion.
  const groups: string[][] = [];
  const x = (index: number) => (index + 0.5) * 100 / trend.length;
  trend.forEach((point, i) => {
    if (!point.total) return;
    if (!trend[i - 1]?.total) groups.push([]);
    groups[groups.length - 1].push(x(i) + ',' + (100 - rate(point)));
  });
  const tick = Math.ceil(trend.length / 8);
  return (
    <section>
      <div className="chart-heading">
        <h2>Completion trend</h2>
        <span className="average">Overall {percent(totals)}</span>
      </div>
      <p>{period === 'month' ? 'Daily' : 'Monthly'} completion rate</p>
      <div className="trend">
        {[0, 25, 50, 75, 100].map(value => (
          <div key={value} className="grid-line" style={{ bottom: value + '%' }}><span>{value}%</span></div>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="completion-fill" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".24" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
            </linearGradient>
          </defs>
          {groups.map(points => (
            <g key={points[0]}>
              <polygon points={[points[0].split(',')[0] + ',100', ...points,
                points[points.length - 1].split(',')[0] + ',100'].join(' ')} fill="url(#completion-fill)" />
              <polyline points={points.join(' ')} stroke="currentColor" strokeWidth="2.5"
                fill="none" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </svg>
        <div className="average-line" style={{ bottom: rate(totals) + '%' }} />
        {trend.map((point, i) => {
          const date = moment.utc(point.label, 'YYYY-MM-DD', true);
          const label = period === 'month' ? date.format('MMM D') : point.label;
          const title = describe(label, point);
          return (
            <Tooltip key={point.label} title={title} arrow enterTouchDelay={0}>
              <div tabIndex={0} role="img" aria-label={title} className="trend-column">
                {!!point.total && <i style={{ bottom: rate(point) + '%' }} />}
                {period === 'ytd'
                  ? <span className={i % tick ? 'extra-month' : undefined}>{label}</span>
                  : i % tick === 0 && <span>{date.format('D')}</span>}
              </div>
            </Tooltip>
          );
        })}
      </div>
    </section>
  );
}

const outcomes = [
  ['completed', 'Completed', 'var(--teal)'],
  ['missed', 'Missed', '#f1ad46'],
  ['cancelled', 'Cancelled', '#e57172'],
  ['pending', 'Pending', '#b7c5d7'],
] as const;

function Outcomes({ totals }: { totals: Counts }) {
  let offset = 0;
  const segments = outcomes.map(([key, label, color]) => {
    const start = offset;
    const share = totals[key] / totals.total * 100;
    offset += share;
    return { label, color, count: totals[key], share, start };
  });
  return (
    <section>
      <h2>Action outcomes</h2>
      <p>All scheduled actions</p>
      <div className="outcomes">
        <div className="donut" style={{ background: 'conic-gradient(' +
          segments.map(s => s.color + ' ' + s.start + '% ' + (s.start + s.share) + '%').join(',') + ')' }}>
          <div><strong>{totals.total.toLocaleString()}</strong>Total</div>
        </div>
        <div className="legend">
          {segments.map(({ label, color, count, share }) => (
            <div key={label}>
              <i style={{ background: color }} />{label}
              <b>{count.toLocaleString()}</b><span>{formatPercent(share)}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Weekdays({ weekdays }: { weekdays: Bucket[] }) {
  const best = Math.max(...weekdays.map(rate));
  const leaders = weekdays.filter(day => day.total && rate(day) === best);
  const showLeader = leaders.length === 1 && weekdays.filter(day => day.total).length > 1;
  return (
    <section>
      <h2>Weekday patterns</h2>
      <p>{showLeader
        ? `Highest completion on ${leaders[0].label} · ${fraction(leaders[0])} completed`
        : 'Completion rate by day of the week'}</p>
      <div className="weekdays">
        {weekdays.map(day => {
          const title = describe(day.label, day);
          return (
            <Tooltip key={day.label} title={title} arrow enterTouchDelay={0}>
              <div tabIndex={0} role="img" aria-label={title}>
                <b>{percent(day)}</b>
                <div className="weekday-bar">
                  <i style={{ height: rate(day) + '%', background: rate(day) === best ? 'var(--teal)' : undefined }} />
                </div>
                {day.label}
              </div>
            </Tooltip>
          );
        })}
      </div>
    </section>
  );
}

function ActionRanking({ actions, labels }: Pick<Summary, 'actions'> & { labels: Map<string, string> }) {
  const [lowestFirst, setLowestFirst] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const sorted = lowestFirst ? [...actions].reverse() : actions;
  return (
    <section>
      <div className="chart-heading">
        <h2>Action performance</h2>
        <Button size="small" onClick={() => setLowestFirst(!lowestFirst)}>
          {lowestFirst ? 'Lowest first ↑' : 'Highest first ↓'}
        </Button>
      </div>
      <p>Completed / scheduled</p>
      <div className="action-ranking">
        {(expanded ? sorted : sorted.slice(0, 5)).map(row => (
          <div key={row.action.id}>
            <span>{row.action.priority && <StarRounded titleAccess="Priority" />}
              {labels.get(row.action.id)}</span>
            <div className="action-bar"><i style={{ width: rate(row) + '%' }} /></div>
            <span>{fraction(row)}</span>
            <b>{percent(row)}</b>
          </div>
        ))}
      </div>
      {actions.length > 5 && (
        <Button size="small" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show fewer' : `Show all ${actions.length} actions`}
        </Button>
      )}
    </section>
  );
}

interface DashboardProps {
  summary: Summary;
  period: Period;
  prior?: Completion;
  labels: Map<string, string>;
  comparison: string;
  comparisonError: boolean;
}

export function Dashboard({ summary, period, prior, labels, comparison, comparisonError }: DashboardProps) {
  const { totals, trackedDays, perfectDays, longestStreak } = summary;
  const delta = prior?.total ? Math.round((rate(totals) - rate(prior)) * 10) / 10 : null;
  const change = !prior || delta === null
    ? (comparisonError ? 'Comparison unavailable' : prior ? 'No prior data' : 'Comparing…')
    : <Tooltip title={'Percentage point change vs ' + comparison + ' (' + percent(prior) + ')'} arrow enterTouchDelay={0}>
        <span tabIndex={0}>
          <b className={delta < 0 ? 'negative' : 'positive'}>{delta > 0 ? '+' : ''}{delta} pp</b>
          {period === 'month' ? ' vs prior month' : ' vs prior YTD'}
        </span>
      </Tooltip>;
  const metrics = [
    { label: 'Completion rate', value: percent(totals), detail: change, Icon: TrackChanges },
    { label: 'Completed', value: totals.completed.toLocaleString(),
      detail: 'of ' + totals.total.toLocaleString() + ' scheduled', Icon: CheckCircleOutline },
    { label: 'Perfect days', value: perfectDays, detail: 'of ' + trackedDays + ' days with actions', Icon: EmojiEventsOutlined },
    { label: 'Best streak', value: longestStreak + (longestStreak === 1 ? ' day' : ' days'),
      detail: 'At least one completion daily', Icon: LocalFireDepartmentOutlined },
  ];
  return (
    <>
      <div className="metrics">
        {metrics.map(({ label, value, detail, Icon }) => (
          <section key={label}>
            <div className="metric-title"><h2>{label}</h2><Icon /></div>
            <strong>{value}</strong>
            <p>{detail}</p>
          </section>
        ))}
      </div>
      <div className="charts">
        <CompletionTrend trend={summary.trend} totals={totals} period={period} />
        <Outcomes totals={totals} />
        <ActionRanking actions={summary.actions} labels={labels} />
        <Weekdays weekdays={summary.weekdays} />
      </div>
      <p className="analytics-note">On a perfect day, you complete every scheduled action. Past pending actions count as missed.
        During inactive periods or when deactivation dates are unknown, only recorded completions and cancellations count.</p>
    </>
  );
}
