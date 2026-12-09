import { CircleCheck, CircleDashed, CircleDot } from 'lucide-react';
import type { AppointmentStatus, ChecklistItemStatus } from '../../api/types';
import { Badge } from '../../components/ui/badge';
import { cn } from '../../lib/utils';
import { strings } from '../../lib/strings';

const APPOINTMENT_TONE: Record<AppointmentStatus, string> = {
  SCHEDULED: 'border-transparent bg-info-soft text-info',
  COMPLETED: 'border-transparent bg-ready-soft text-ready',
  CANCELLED: 'border-transparent bg-muted text-muted-foreground',
  NO_SHOW: 'border-transparent bg-muted text-foreground',
};

export function AppointmentStatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <Badge className={APPOINTMENT_TONE[status]}>{strings.appointments.statuses[status]}</Badge>
  );
}

// Icon + text: status is never conveyed by colour alone.
const ITEM = {
  MISSING: { icon: CircleDashed, tone: 'border-transparent bg-todo-soft text-todo' },
  PROVIDED: { icon: CircleDot, tone: 'border-transparent bg-todo-soft text-todo' },
  CONFIRMED: { icon: CircleCheck, tone: 'border-transparent bg-ready-soft text-ready' },
} as const;

export function ChecklistItemBadge({
  status,
  className,
}: {
  status: ChecklistItemStatus;
  className?: string;
}) {
  const { icon: Icon, tone } = ITEM[status];
  return (
    <Badge className={cn(tone, className)}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {strings.checklist.itemStatus[status]}
    </Badge>
  );
}
