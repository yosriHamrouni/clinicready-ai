import { CircleCheck, CircleDashed, CircleHelp, Eye, type LucideIcon } from 'lucide-react';
import type { AggregateStatus } from '../api/types';
import { Badge } from './ui/badge';
import { strings } from '../lib/strings';

type Shown = AggregateStatus | 'NOT_EVALUATED';

// Colour + icon + text, like StatusBadge.
const CONFIG: Record<Shown, { icon: LucideIcon; className: string }> = {
  READY: { icon: CircleCheck, className: 'border-transparent bg-ready-soft text-ready' },
  // A task, not an alarm: red is kept for failures.
  INCOMPLETE: { icon: CircleDashed, className: 'border-transparent bg-todo-soft text-todo' },
  NEEDS_REVIEW: { icon: Eye, className: 'border-transparent bg-todo-soft text-todo' },
  NOT_EVALUATED: {
    icon: CircleHelp,
    className: 'border-transparent bg-muted text-muted-foreground',
  },
};

/** Readiness of a whole appointment; null = no check has run yet. */
export function AggregateBadge({ status }: { status: AggregateStatus | null }) {
  const shown: Shown = status ?? 'NOT_EVALUATED';
  const { icon: Icon, className } = CONFIG[shown];
  return (
    <Badge className={className}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {strings.aggregate[shown]}
    </Badge>
  );
}
