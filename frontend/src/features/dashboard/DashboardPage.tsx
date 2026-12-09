import { useId, useState, type ReactNode } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarX, SlidersHorizontal } from 'lucide-react';
import { appointmentsApi } from '../../api/endpoints/appointments';
import { followUpsApi } from '../../api/endpoints/followUps';
import { readinessApi, readinessKey } from '../../api/endpoints/readiness';
import {
  PENDING_FOLLOW_UP_STATUSES,
  type AggregateStatus,
  type Appointment,
  type Readiness,
} from '../../api/types';
import { AggregateBadge } from '../../components/AggregateBadge';
import { EmptyState } from '../../components/EmptyState';
import { LoadingSkeleton } from '../../components/LoadingSkeleton';
import { PageHeader } from '../../components/PageHeader';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Skeleton } from '../../components/ui/skeleton';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { addDays, formatTime, parseDateInput, toDateInput } from '../../lib/dates';
import { strings } from '../../lib/strings';
import { cn } from '../../lib/utils';
import { openItems } from '../appointments/checkLabel';
import { selectClass } from '../appointments/styles';

const t = strings.dashboard;
const RANGES = [1, 7, 14, 30];
/** Rows (and readiness requests) per step; a month of a busy clinic froze the page unbounded. */
const PAGE = 50;
type ReadinessFilter = AggregateStatus | 'NOT_EVALUATED';
const READINESS_FILTERS: ReadinessFilter[] = [
  'READY',
  'INCOMPLETE',
  'NEEDS_REVIEW',
  'NOT_EVALUATED',
];

export function DashboardPage() {
  const id = useId();
  const [params, setParams] = useSearchParams();
  const [limit, setLimit] = useState(PAGE);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const from = parseDateInput(params.get('from'));
  const days = RANGES.includes(Number(params.get('days'))) ? Number(params.get('days')) : 7;
  const practitionerId = params.get('practitioner') ?? '';
  const readinessFilter = (params.get('readiness') ?? '') as ReadinessFilter | '';
  const activeFilters = [params.get('days'), practitionerId, readinessFilter].filter(
    Boolean,
  ).length;

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const query = {
    from: from.toISOString(),
    to: addDays(from, days).toISOString(),
    practitionerId: practitionerId || undefined,
    status: 'SCHEDULED' as const,
  };
  const appointments = useQuery({
    queryKey: ['appointments', query],
    queryFn: () => appointmentsApi.list(query),
  });
  const practitioners = useQuery({
    queryKey: ['practitioners'],
    queryFn: appointmentsApi.practitioners,
  });
  const followUps = useQuery({
    queryKey: ['follow-ups', PENDING_FOLLOW_UP_STATUSES],
    queryFn: () => followUpsApi.list(PENDING_FOLLOW_UP_STATUSES),
  });
  const all = appointments.data ?? [];
  const visible = all.slice(0, limit);
  // shortcut: one readiness request per visible appointment; add a batch endpoint to drop PAGE.
  const readiness = useQueries({
    queries: visible.map((a) => ({
      queryKey: readinessKey(a.id),
      queryFn: () => readinessApi.latest(a.id),
    })),
  });

  const rows: Row[] = visible.map((a, i) => ({
    appointment: a,
    readiness: readiness[i]?.data,
    failed: !!readiness[i]?.isError,
    retry: () => void readiness[i]?.refetch(),
  }));
  const shown = rows.filter(
    (r) =>
      !readinessFilter ||
      (readinessFilter === 'NOT_EVALUATED'
        ? r.readiness === null
        : r.readiness?.status === readinessFilter),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          all.length > 0 && (
            <Button asChild className="w-full sm:w-auto">
              <Link to="/agent?prepare=1">{t.cta}</Link>
            </Button>
          )
        }
      />

      {appointments.isSuccess && (
        <Summary
          total={all.length}
          rows={readiness.some((q) => q.isPending) ? undefined : rows}
          pendingFollowUps={followUps.data?.length}
        />
      )}

      <div>
        {/* On phones the filters fold away so the appointments come first. */}
        <Button
          variant="outline"
          className="md:hidden"
          aria-expanded={filtersOpen}
          aria-controls={`${id}-filters`}
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          {t.filters}
          {activeFilters > 0 && ` (${activeFilters})`}
        </Button>
        <Card
          id={`${id}-filters`}
          className={cn('mt-3 md:mt-0 md:block', !filtersOpen && 'hidden')}
        >
          <CardContent className="grid gap-4 pt-4 sm:grid-cols-2 md:pt-6 lg:grid-cols-4 lg:items-end">
            <Field id={`${id}-from`} label={t.from}>
              <Input
                id={`${id}-from`}
                type="date"
                value={toDateInput(from)}
                onChange={(e) => setParam('from', e.target.value)}
              />
            </Field>
            <Field id={`${id}-days`} label={t.days}>
              <select
                id={`${id}-days`}
                className={selectClass}
                value={days}
                onChange={(e) => setParam('days', e.target.value)}
              >
                {RANGES.map((n) => (
                  <option key={n} value={n}>
                    {t.dayCount(n)}
                  </option>
                ))}
              </select>
            </Field>
            <Field id={`${id}-practitioner`} label={strings.appointments.practitioner}>
              <select
                id={`${id}-practitioner`}
                className={selectClass}
                value={practitionerId}
                onChange={(e) => setParam('practitioner', e.target.value)}
              >
                <option value="">{strings.appointments.allPractitioners}</option>
                {practitioners.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </select>
            </Field>
            <Field id={`${id}-readiness`} label={t.readiness}>
              <select
                id={`${id}-readiness`}
                className={selectClass}
                value={readinessFilter}
                onChange={(e) => setParam('readiness', e.target.value)}
              >
                <option value="">{t.allReadiness}</option>
                {READINESS_FILTERS.map((s) => (
                  <option key={s} value={s}>
                    {strings.aggregate[s]}
                  </option>
                ))}
              </select>
            </Field>
          </CardContent>
        </Card>
      </div>

      {appointments.isPending ? (
        <LoadingSkeleton />
      ) : appointments.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t.loadError}
        </p>
      ) : all.length === 0 ? null : shown.length === 0 ? (
        <EmptyState icon={CalendarX} title={t.empty} description={t.emptyHint} />
      ) : (
        <>
          <Group
            title={t.groups.todo}
            rows={shown.filter((r) => r.readiness?.status !== 'READY')}
          />
          <Group
            title={t.groups.ready}
            rows={shown.filter((r) => r.readiness?.status === 'READY')}
          />
        </>
      )}
      {all.length > limit && (
        <Button variant="outline" onClick={() => setLimit((n) => n + PAGE)}>
          {t.showMore(Math.min(PAGE, all.length - limit))}
        </Button>
      )}
    </div>
  );
}

type Row = {
  appointment: Appointment;
  readiness: Readiness | null | undefined;
  failed: boolean;
  retry: () => void;
};

/** One calm sentence instead of KPI cards: what is ready, what is left. */
function Summary({
  total,
  rows,
  pendingFollowUps,
}: {
  total: number;
  rows?: Row[];
  pendingFollowUps?: number;
}) {
  if (total === 0)
    return (
      <section aria-label={t.summaryLabel}>
        <p className="text-lg">
          {t.summary.none}
          {!!pendingFollowUps && (
            <>
              {' · '}
              <Link to="/follow-ups" className="font-semibold text-primary hover:underline">
                {t.summary.followUps(pendingFollowUps)}
              </Link>
            </>
          )}
        </p>
        <p className="text-sm text-muted-foreground">{t.summary.noneHint}</p>
      </section>
    );
  if (!rows) return <Skeleton className="h-6 w-72 max-w-full" />;
  const failed = rows.filter((r) => r.failed).length;
  const checked = rows.length - failed;
  const ready = rows.filter((r) => r.readiness?.status === 'READY').length;
  const left = checked - ready;
  return (
    <section aria-label={t.summaryLabel} className="space-y-3">
      <p className="text-lg">
        {left === 0 && failed === 0
          ? t.summary.allReady(checked)
          : t.summary.some(rows.length, ready, left)}
        {rows.length < total && t.summary.partial(total)}
        {failed > 0 && ` · ${t.summary.failed(failed)}`}
        {!!pendingFollowUps && (
          <>
            {' · '}
            <Link to="/follow-ups" className="font-semibold text-primary hover:underline">
              {t.summary.followUps(pendingFollowUps)}
            </Link>
          </>
        )}
      </p>
      <div className="flex h-1.5 max-w-lg overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className="bg-ready" style={{ width: `${(ready / rows.length) * 100}%` }} />
        <span className="bg-todo/50" style={{ width: `${(left / rows.length) * 100}%` }} />
      </div>
    </section>
  );
}

function Group({ title, rows }: { title: string; rows: Row[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="flex gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title} <span>{rows.length}</span>
      </h2>
      <ul className="overflow-hidden rounded-lg border border-border bg-card">
        {rows.map(({ appointment: a, readiness: r, failed, retry }) => {
          const items = r ? openItems(r.checks) : [];
          return (
            <li
              key={a.id}
              className="relative grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 border-b border-border px-4 py-3 last:border-0 focus-within:ring-2 focus-within:ring-inset focus-within:ring-ring hover:bg-muted/50 md:grid-cols-[5.5rem_minmax(0,1.3fr)_minmax(0,2fr)_auto]"
            >
              <span className="font-semibold tabular-nums">
                {formatTime(a.startsAt)}
                <span className="block text-xs font-normal text-muted-foreground">
                  {formatShortDay(a.startsAt)}
                </span>
              </span>
              <span className="min-w-0">
                {/* The link covers the whole row; the ring on the row shows focus. */}
                <Link
                  to={`/appointments/${a.id}`}
                  className="font-semibold [overflow-wrap:anywhere] after:absolute after:inset-0 focus-visible:ring-0 focus-visible:ring-offset-0"
                >
                  {a.patient.fullName}
                </Link>
                <span className="block text-xs text-muted-foreground">
                  {a.appointmentType.label} · {a.practitioner.fullName} ·{' '}
                  <span className="whitespace-nowrap">{a.patient.patientRef}</span>
                </span>
              </span>
              <span className="col-start-2 min-w-0 text-sm text-muted-foreground md:col-start-auto">
                {items.length > 0 ? (
                  <ul className="space-y-0.5">
                    {items.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                ) : r?.status === 'READY' ? (
                  t.allDocumentsHere
                ) : null}
              </span>
              <span className="col-start-2 flex items-center gap-2 justify-self-start md:col-start-auto">
                {failed ? (
                  <>
                    <Badge className="border-transparent bg-destructive-soft text-destructive">
                      {t.notLoaded}
                    </Badge>
                    {/* Above the row link so the click retries instead of opening the row. */}
                    <Button variant="outline" className="relative z-10" onClick={retry}>
                      {t.retry}
                    </Button>
                  </>
                ) : r === undefined ? (
                  <Skeleton className="h-6 w-20" />
                ) : (
                  <AggregateBadge status={r?.status ?? null} />
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const formatShortDay = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
