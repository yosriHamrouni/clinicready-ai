import type { FollowUpStatus } from '../../api/types';
import { Badge } from '../../components/ui/badge';
import { strings } from '../../lib/strings';
import { cn } from '../../lib/utils';

const TONES: Record<FollowUpStatus, string> = {
  PROPOSED: 'border-transparent bg-muted text-muted-foreground',
  AWAITING_APPROVAL: 'border-transparent bg-todo-soft text-todo',
  APPROVED: 'border-transparent bg-info-soft text-info',
  REJECTED: 'border-transparent bg-destructive-soft text-destructive',
  DELIVERED: 'border-transparent bg-info-soft text-info',
  RESOLVED: 'border-transparent bg-ready-soft text-ready',
};

/** Colour plus the state's name: never colour alone. */
export function FollowUpStatusBadge({ status }: { status: FollowUpStatus }) {
  return <Badge className={cn(TONES[status])}>{strings.followUps.statuses[status]}</Badge>;
}
