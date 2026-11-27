import { useCallback, useMemo, useState } from 'react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync } from '@x10/shared/lib';
import {
  Badge,
  Button,
  Callout,
  Card,
  DataState,
  Field,
  InlineError,
  Input,
  PageHeader,
  Section,
  Select,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Toast,
  Tr,
} from '@x10/shared/ui';

import {
  loadCoastSnapshot,
  logCommunityEvent,
  previewRegistrationCap,
} from '../domain/coast';
import {
  EVENT_FORMAT_LABELS,
  EVENT_KIND_LABELS,
  OVERBOOK_MAX,
} from '../domain/config';
import {
  EVENT_FORMATS,
  EVENT_KINDS,
  type EventFormat,
  type EventKind,
  type Schema,
} from '../model';

export function LampRoomPage() {
  const { store, me } = useApp<Schema>();
  const loader = useCallback(() => loadCoastSnapshot(store), [store]);
  const state = useAsync(loader, [loader]);
  const snapshot = state.data ?? null;

  const [title, setTitle] = useState('');
  const [on, setOn] = useState(new Date().toISOString().slice(0, 10));
  const [kind, setKind] = useState<EventKind>('meetup');
  const [format, setFormat] = useState<EventFormat>('in_person');
  const [capacity, setCapacity] = useState('60');
  const [registered, setRegistered] = useState('68');
  const [attended, setAttended] = useState('54');
  const [newcomers, setNewcomers] = useState('12');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const capPreview = useMemo(() => {
    if (!snapshot) return null;
    const capNum = Number(capacity) || 0;
    return previewRegistrationCap(snapshot.events, format, capNum);
  }, [snapshot, format, capacity]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await logCommunityEvent(store, me, {
        title,
        on,
        kind,
        format,
        capacity: capacity.trim() ? Number(capacity) : null,
        registered: Number(registered) || 0,
        attended: Number(attended) || 0,
        newcomers: Number(newcomers) || 0,
      });
      setTitle('');
      setToast('Event logged and lighthouse added to the coastline.');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log event.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <PageHeader
          title="Lamp room"
          subtitle="Log events and size registration caps from each format's median no-show rate."
        />

        <DataState state={state}>
          {(snapshot) => (
            <>
              <StatStrip>
                {snapshot.formatSummaries.map((s) => (
                  <Stat
                    key={s.format}
                    label={`${EVENT_FORMAT_LABELS[s.format]} median no-show`}
                    value={`${Math.round(s.medianNoShow * 100)}%`}
                    hint={`${s.eventCount} events · cap ${s.sampleCap100} per 100 seats`}
                  />
                ))}
                <Stat
                  label="Overbook ceiling"
                  value={`${Math.round(OVERBOOK_MAX * 100)}%`}
                  hint="Rule 1 hard limit on venue capacity"
                />
              </StatStrip>

              <div className="grid gap-6 lg:grid-cols-5">
                <Section title="Log an event" className="lg:col-span-2">
                  <Card>
                    <form onSubmit={handleSubmit} className="space-y-4">
                      <Field label="Event title" htmlFor="ev-title">
                        <Input
                          id="ev-title"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="e.g. Winter Semantic Model Clinic"
                          required
                        />
                      </Field>

                      <div className="grid grid-cols-2 gap-3">
                        <Field label="Date" htmlFor="ev-on">
                          <Input
                            id="ev-on"
                            type="date"
                            value={on}
                            onChange={(e) => setOn(e.target.value)}
                            required
                          />
                        </Field>
                        <Field label="Kind" htmlFor="ev-kind">
                          <Select
                            id="ev-kind"
                            value={kind}
                            onChange={(e) => setKind(e.target.value as EventKind)}
                          >
                            {EVENT_KINDS.map((k) => (
                              <option key={k} value={k}>
                                {EVENT_KIND_LABELS[k]}
                              </option>
                            ))}
                          </Select>
                        </Field>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <Field label="Format" htmlFor="ev-format">
                          <Select
                            id="ev-format"
                            value={format}
                            onChange={(e) => setFormat(e.target.value as EventFormat)}
                          >
                            {EVENT_FORMATS.map((f) => (
                              <option key={f} value={f}>
                                {EVENT_FORMAT_LABELS[f]}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Venue capacity" htmlFor="ev-cap">
                          <Input
                            id="ev-cap"
                            type="number"
                            min={1}
                            value={capacity}
                            onChange={(e) => setCapacity(e.target.value)}
                          />
                        </Field>
                      </div>

                      {capPreview && Number(capacity) > 0 && (
                        <Callout tone="brand" title={`Suggested registration cap: ${capPreview.suggestedCap}`}>
                          Based on {Math.round(capPreview.medianNoShow * 100)}% median no-show for{' '}
                          {EVENT_FORMAT_LABELS[format].toLowerCase()} events
                          {capPreview.cappedByLimit ? ` (capped at ${OVERBOOK_MAX}× venue capacity).` : '.'}
                        </Callout>
                      )}

                      <div className="grid grid-cols-3 gap-3">
                        <Field label="Registered" htmlFor="ev-reg">
                          <Input
                            id="ev-reg"
                            type="number"
                            min={0}
                            value={registered}
                            onChange={(e) => setRegistered(e.target.value)}
                            required
                          />
                        </Field>
                        <Field label="Attended" htmlFor="ev-att">
                          <Input
                            id="ev-att"
                            type="number"
                            min={0}
                            value={attended}
                            onChange={(e) => setAttended(e.target.value)}
                            required
                          />
                        </Field>
                        <Field label="Newcomers" htmlFor="ev-new">
                          <Input
                            id="ev-new"
                            type="number"
                            min={0}
                            value={newcomers}
                            onChange={(e) => setNewcomers(e.target.value)}
                            required
                          />
                        </Field>
                      </div>

                      {error && <InlineError error={error} />}

                      <Button type="submit" disabled={submitting} className="w-full">
                        {submitting ? 'Logging…' : 'Log event'}
                      </Button>
                    </form>
                  </Card>
                </Section>

                <Section title="Logged events" className="lg:col-span-3">
                  <TableWrap>
                    <Table>
                      <thead>
                        <Tr>
                          <Th>Date</Th>
                          <Th>Event</Th>
                          <Th>Format</Th>
                          <Th numeric>Reg</Th>
                          <Th numeric>Att</Th>
                          <Th numeric>No-show</Th>
                          <Th numeric>Cap</Th>
                        </Tr>
                      </thead>
                      <tbody>
                        {[...snapshot.eventMetrics].reverse().map((m) => (
                          <Tr key={m.event.id}>
                            <Td className="whitespace-nowrap font-mono text-xs text-muted">
                              {m.event.on.slice(0, 10)}
                            </Td>
                            <Td>
                              <div className="font-medium text-fg">{m.event.title}</div>
                              <div className="text-xs text-muted">{EVENT_KIND_LABELS[m.event.kind]}</div>
                            </Td>
                            <Td>
                              <Badge tone={m.isHighNoShow ? 'warn' : 'neutral'}>
                                {EVENT_FORMAT_LABELS[m.event.format]}
                              </Badge>
                            </Td>
                            <Td numeric>{m.event.registered}</Td>
                            <Td numeric>{m.event.attended}</Td>
                            <Td numeric>{Math.round(m.noShowRate * 100)}%</Td>
                            <Td numeric>{m.suggestedCap ?? '—'}</Td>
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                  </TableWrap>
                </Section>
              </div>
            </>
          )}
        </DataState>
      </div>
      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
    </AppShell>
  );
}
