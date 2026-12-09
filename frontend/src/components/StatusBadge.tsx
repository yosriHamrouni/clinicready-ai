/* eslint-disable react-refresh/only-export-components -- exports a helper next to the component */
import { Check, CircleDashed, Clock, Eye, Minus, type LucideIcon } from 'lucide-react';
import { Badge } from './ui/badge';
import { cn } from '../lib/utils';
import { strings } from '../lib/strings';

export type ReadinessStatus = 'PRESENT' | 'MISSING' | 'NEEDS_REVIEW' | 'EXPIRED' | 'NOT_APPLICABLE';

export const READINESS_STATUSES: ReadinessStatus[] = [
  'PRESENT',
  'MISSING',
  'NEEDS_REVIEW',
  'EXPIRED',
  'NOT_APPLICABLE',
];

// Colour + icon + text: status is never conveyed by colour alone. All pairs meet WCAG AA.
const CONFIG: Record<ReadinessStatus, { icon: LucideIcon; className: string }> = {
  PRESENT: { icon: Check, className: 'border-transparent bg-ready-soft text-ready' },
  MISSING: { icon: CircleDashed, className: 'border-transparent bg-todo-soft text-todo' },
  NEEDS_REVIEW: { icon: Eye, className: 'border-transparent bg-todo-soft text-todo' },
  EXPIRED: { icon: Clock, className: 'border-transparent bg-todo-soft text-todo' },
  NOT_APPLICABLE: { icon: Minus, className: 'border-transparent bg-muted text-muted-foreground' },
};

export function StatusBadge({
  status,
  className,
}: {
  status: ReadinessStatus;
  className?: string;
}) {
  const { icon: Icon, className: tone } = CONFIG[status];
  return (
    <Badge className={cn(tone, className)}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {strings.status[status]}
    </Badge>
  );
}
