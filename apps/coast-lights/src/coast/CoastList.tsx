import { Badge, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import { EVENT_FORMAT_LABELS, EVENT_KIND_LABELS } from '../domain/config';
import type { EventMetrics } from '../domain/coast';

export interface CoastListProps {
  metrics: EventMetrics[];
  focusEventId: string | null;
  onSelect(eventId: string): void;
}

export function CoastList({ metrics, focusEventId, onSelect }: CoastListProps) {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-24 sm:px-6">
      <TableWrap>
        <Table>
          <thead>
            <Tr>
              <Th>Date</Th>
              <Th>Event</Th>
              <Th>Format</Th>
              <Th numeric>Registered</Th>
              <Th numeric>Attended</Th>
              <Th numeric>No-show</Th>
              <Th numeric>Newcomers</Th>
              <Th numeric>Suggested cap</Th>
            </Tr>
          </thead>
          <tbody>
            {metrics.map((m) => {
              const selected = m.event.id === focusEventId;
              return (
                <Tr
                  key={m.event.id}
                  className={selected ? 'bg-accent-3/60' : undefined}
                  onClick={() => onSelect(m.event.id)}
                >
                  <Td className="whitespace-nowrap font-mono text-xs text-muted">
                    {m.event.on.slice(0, 10)}
                  </Td>
                  <Td>
                    <button
                      type="button"
                      className="text-left font-medium text-fg hover:text-accent-11 focus:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(m.event.id);
                      }}
                    >
                      {m.event.title}
                    </button>
                    <div className="text-xs text-muted">{EVENT_KIND_LABELS[m.event.kind]}</div>
                  </Td>
                  <Td>
                    <Badge tone={m.isHighNoShow ? 'warn' : 'neutral'}>
                      {EVENT_FORMAT_LABELS[m.event.format]}
                    </Badge>
                  </Td>
                  <Td numeric>{m.event.registered}</Td>
                  <Td numeric>{m.event.attended}</Td>
                  <Td numeric>
                    <span className={m.isHighNoShow ? 'font-medium text-warn-11' : undefined}>
                      {Math.round(m.noShowRate * 100)}%
                    </span>
                  </Td>
                  <Td numeric>{m.event.newcomers}</Td>
                  <Td numeric>{m.suggestedCap ?? '—'}</Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      </TableWrap>
    </div>
  );
}
