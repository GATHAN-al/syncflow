'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { getInitials } from '@/lib/workspace-api';
import type { ConnectionStatus, PresenceUser } from '@/types/realtime';

interface BoardPresenceBarProps {
  connectionStatus: ConnectionStatus;
  users: PresenceUser[];
  currentUserId: string;
}

const MAX_VISIBLE_AVATARS = 5;

function statusMeta(status: ConnectionStatus): {
  label: string;
  dotClass: string;
  textClass: string;
} {
  switch (status) {
    case 'connected':
      return {
        label: 'Live',
        dotClass: 'bg-emerald-500',
        textClass: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'connecting':
    case 'reconnecting':
      return {
        label: status === 'connecting' ? 'Connecting' : 'Reconnecting',
        dotClass: 'bg-amber-500 animate-pulse',
        textClass: 'text-amber-700 dark:text-amber-400',
      };
    case 'disconnected':
    default:
      return {
        label: 'Offline',
        dotClass: 'bg-muted-foreground/60',
        textClass: 'text-muted-foreground',
      };
  }
}

export function BoardPresenceBar({
  connectionStatus,
  users,
  currentUserId,
}: BoardPresenceBarProps) {
  const meta = statusMeta(connectionStatus);
  const visibleUsers = users.slice(0, MAX_VISIBLE_AVATARS);
  const overflowCount = Math.max(0, users.length - MAX_VISIBLE_AVATARS);

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <div
        className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-0.5 text-[11px] font-medium"
        title={`Realtime connection: ${meta.label}`}
      >
        <span className={cn('size-2 rounded-full', meta.dotClass)} aria-hidden="true" />
        <span className={meta.textClass}>{meta.label}</span>
      </div>

      {users.length > 0 && (
        <div className="flex items-center gap-2">
          <div className="flex -space-x-2">
            {visibleUsers.map((person) => {
              const isYou = person.id === currentUserId;
              const tooltip = isYou ? `${person.name} (you)` : person.name;
              return (
                <Avatar
                  key={person.id}
                  size="sm"
                  title={tooltip}
                  className={cn(
                    'ring-2 ring-background',
                    isYou && 'ring-primary/50'
                  )}
                >
                  {person.avatarUrl && (
                    <AvatarImage src={person.avatarUrl} alt={person.name} />
                  )}
                  <AvatarFallback className="text-[10px]">
                    {getInitials(person.name)}
                  </AvatarFallback>
                </Avatar>
              );
            })}
            {overflowCount > 0 && (
              <span
                className="flex size-6 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-foreground ring-2 ring-background"
                title={`${overflowCount} more online`}
              >
                +{overflowCount}
              </span>
            )}
          </div>
          <span className="text-xs text-muted-foreground">
            {users.length} online
          </span>
        </div>
      )}
    </div>
  );
}
