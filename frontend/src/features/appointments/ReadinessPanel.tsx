import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { readinessApi, readinessKey } from '../../api/endpoints/readiness';
import type { ReadinessCheck } from '../../api/types';
import { AggregateBadge } from '../../components/AggregateBadge';
import { StatusBadge } from '../../components/StatusBadge';
import { frenchReason } from '../../lib/reasons';
import { checkLabel } from './checkLabel';
import { Button, buttonVariants } from '../../components/ui/button';
import { cn } from '../../lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { formatDateTime } from '../../lib/dates';
import { strings } from '../../lib/strings';

const r = strings.readiness;

/** Checklist of one appointment with each requirement's reason and evidence. */
export function ReadinessPanel({
  appointmentId,
  patientId,
  canRun,
}: {
  appointmentId: string;
  patientId: string;
  canRun: boolean;
}) {
  const queryClient = useQueryClient();
  const readiness = useQuery({
    queryKey: readinessKey(appointmentId),
    queryFn: () => readinessApi.latest(appointmentId),
  });
  const run = useMutation({
    mutationFn: () => readinessApi.run(appointmentId),
    onSuccess: (data) => queryClient.setQueryData(readinessKey(appointmentId), data),
  });

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle>{r.title}</CardTitle>
        <div className="flex items-center gap-2">
          {readiness.isSuccess && <AggregateBadge status={readiness.data?.status ?? null} />}
          {canRun && (
            <Button variant="outline" disabled={run.isPending} onClick={() => run.mutate()}>
              {run.isPending ? r.running : r.run}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {run.isError && (
          <p role="alert" className="text-sm text-destructive">
            {r.runError}
          </p>
        )}
        {readiness.isPending ? (
          <p className="text-sm text-muted-foreground">{strings.a11y.loading}</p>
        ) : readiness.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {r.loadError}
          </p>
        ) : readiness.data === null ? (
          <p className="text-sm text-muted-foreground">{r.notEvaluated}</p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              {frenchReason(readiness.data.notice)} ·{' '}
              {r.evaluatedAt(formatDateTime(readiness.data.evaluatedAt))}
            </p>
            <ul className="divide-y divide-border">
              {readiness.data.checks.map((check, i) => (
                <CheckRow
                  key={check.ruleId ?? `${check.requirement}-${i}`}
                  check={check}
                  patientId={patientId}
                  canAct={canRun}
                />
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function CheckRow({
  check,
  patientId,
  canAct,
}: {
  check: ReadinessCheck;
  patientId: string;
  canAct: boolean;
}) {
  const label = checkLabel(check);
  // Latest version per category; older versions stay reachable from the patient's documents.
  const latest = [
    ...new Map(
      [...check.documents].sort((a, b) => a.version - b.version).map((d) => [d.category, d]),
    ).values(),
  ];
  const older = check.documents.length - latest.length;
  // One clear next step: upload what is missing or expired, open what waits for review.
  const action =
    !canAct || check.requirement !== 'DOCUMENT'
      ? null
      : check.status === 'MISSING' || check.status === 'EXPIRED'
        ? {
            to: `/patients/${patientId}?upload=${check.documentCategories[0]}`,
            text: r.uploadAction,
          }
        : check.status === 'NEEDS_REVIEW' && latest.length > 0
          ? {
              to: `/patients/${patientId}?document=${latest[latest.length - 1].documentId}`,
              text: r.reviewAction,
            }
          : null;
  return (
    <li className="space-y-1 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-muted-foreground">
          {check.mandatory ? r.mandatory : r.optional}
        </span>
        <StatusBadge status={check.status} />
      </div>
      <p className="text-sm">{frenchReason(check.reason)}</p>
      {check.remainingAction && (
        <p className="text-sm text-muted-foreground">
          {r.nextStep} : {frenchReason(check.remainingAction)}
        </p>
      )}
      {check.requirement === 'DOCUMENT' && (
        <p className="text-sm">
          {r.evidence} :{' '}
          {check.documents.length === 0
            ? r.noEvidence
            : latest.map((d, i) => (
                <span key={d.documentId}>
                  {i > 0 && ', '}
                  <Link
                    to={`/patients/${patientId}?document=${d.documentId}`}
                    className="text-primary hover:underline"
                  >
                    {strings.documentCategories[d.category]} v{d.version}
                  </Link>
                </span>
              ))}
          {older > 0 && <span className="text-muted-foreground"> {r.olderVersions(older)}</span>}
        </p>
      )}
      {action && (
        <Link to={action.to} className={cn(buttonVariants({ variant: 'outline' }), 'mt-1')}>
          {action.text}
        </Link>
      )}
      {check.confirmations.map((c) => (
        <p key={c.type} className="text-xs text-muted-foreground">
          {r.confirmedBy(c.confirmedByName ?? c.confirmedBy, formatDateTime(c.confirmedAt))}
        </p>
      ))}
    </li>
  );
}
