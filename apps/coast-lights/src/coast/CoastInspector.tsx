import { X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, FloatingPanel, IconButton } from '@x10/shared/ui';

import { EVENT_FORMAT_LABELS, EVENT_KIND_LABELS } from '../domain/config';
import type { CoastSnapshot, EventMetrics } from '../domain/coast';

export interface CoastInspectorProps {
  metric: EventMetrics | null;
  capsuleFocused: boolean;
  snapshot: CoastSnapshot;
  onClose(): void;
}

export function CoastInspector({
  metric,
  capsuleFocused,
  snapshot,
  onClose,
}: CoastInspectorProps) {
  if (capsuleFocused && snapshot.capsule) {
    const cap = snapshot.capsule;
    return (
      <FloatingPanel className="w-72 p-3.5 sm:w-80">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
              Quay time capsule
            </p>
            <h3 className="mt-0.5 text-sm font-semibold text-fg">{cap.title}</h3>
          </div>
          <IconButton label="Close inspector" icon={<X size={14} />} size="sm" onClick={onClose} />
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          <Badge tone={cap.status === 'sealed' ? 'ok' : cap.status === 'opened' ? 'brand' : 'warn'}>
            {cap.status}
          </Badge>
          <span className="font-mono text-muted">
            {snapshot.capsuleItems.length}/24 highlights
          </span>
          <span className="font-mono text-muted">Opens {cap.openOn.slice(0, 10)}</span>
        </div>
        <p className="mt-2 text-xs text-muted">
          {cap.status === 'sealed' && !snapshot.capsuleRevealed
            ? 'Captions are hidden by soft lock until the open date.'
            : 'Open Keeper’s chest to review, seal, or add highlights.'}
        </p>
        <div className="mt-3">
          <Link
            to="/chest"
            className="text-xs font-medium text-accent-11 underline-offset-2 hover:underline"
          >
            Open Keeper&apos;s chest →
          </Link>
        </div>
      </FloatingPanel>
    );
  }

  if (!metric) return null;
  const ev = metric.event;

  return (
    <FloatingPanel className="w-72 p-3.5 sm:w-80" data-testid="coast-inspector">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
            {ev.on.slice(0, 10)} · {EVENT_KIND_LABELS[ev.kind]}
          </p>
          <h3 className="mt-0.5 text-sm font-semibold text-fg">{ev.title}</h3>
        </div>
        <IconButton label="Close inspector" icon={<X size={14} />} size="sm" onClick={onClose} />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge tone="brand">{EVENT_FORMAT_LABELS[ev.format]}</Badge>
        {metric.isHighNoShow && <Badge tone="warn">High no-show</Badge>}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        <div className="flex justify-between">
          <dt className="text-muted">Attended</dt>
          <dd className="font-mono font-medium text-fg">
            {ev.attended}/{ev.registered}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">No-show</dt>
          <dd className="font-mono font-medium text-fg">
            {Math.round(metric.noShowRate * 100)}%
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">Newcomers</dt>
          <dd className="font-mono font-medium text-fg">
            {ev.newcomers} ({Math.round(metric.newcomerShare * 100)}%)
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">Suggested cap</dt>
          <dd className="font-mono font-medium text-fg">
            {metric.suggestedCap ?? '—'}
          </dd>
        </div>
      </dl>
    </FloatingPanel>
  );
}
