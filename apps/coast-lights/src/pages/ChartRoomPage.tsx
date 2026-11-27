import { useCallback, useMemo } from 'react';
import { Printer } from 'lucide-react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync } from '@x10/shared/lib';
import { SimpleBarChart } from '@x10/shared/charts';
import {
  Badge,
  Button,
  Card,
  DataState,
  PageHeader,
  Section,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { loadCoastSnapshot } from '../domain/coast';
import {
  CONTRIBUTION_KIND_LABELS,
  EVENT_FORMAT_LABELS,
  EVENT_KIND_LABELS,
  MIN_GROUP,
} from '../domain/config';
import { mergeSmallGroups } from '../domain/rules';
import type { Schema } from '../model';

export function ChartRoomPage() {
  const { store } = useApp<Schema>();
  const loader = useCallback(() => loadCoastSnapshot(store), [store]);
  const state = useAsync(loader, [loader]);
  const snapshot = state.data ?? null;

  const eventKindBreakdown = useMemo(() => {
    if (!snapshot) return [];
    const counts = new Map<string, number>();
    for (const ev of snapshot.events) {
      counts.set(ev.kind, (counts.get(ev.kind) ?? 0) + 1);
    }
    return mergeSmallGroups(
      Array.from(counts.entries()).map(([key, count]) => ({
        key,
        label: EVENT_KIND_LABELS[key as keyof typeof EVENT_KIND_LABELS] ?? key,
        count,
      })),
      MIN_GROUP,
    );
  }, [snapshot]);

  const contribKindBreakdown = useMemo(() => {
    if (!snapshot) return [];
    const counts = new Map<string, number>();
    for (const c of snapshot.contributions) {
      counts.set(c.kind, (counts.get(c.kind) ?? 0) + 1);
    }
    return mergeSmallGroups(
      Array.from(counts.entries()).map(([key, count]) => ({
        key,
        label: CONTRIBUTION_KIND_LABELS[key as keyof typeof CONTRIBUTION_KIND_LABELS] ?? key,
        count,
      })),
      MIN_GROUP,
    );
  }, [snapshot]);

  const consentedNames = useMemo(
    () => (snapshot ? snapshot.contributors.filter((c) => c.namedOk) : []),
    [snapshot],
  );

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <PageHeader
          title="Chart room"
          subtitle="Printable annual community summary with honest retention, concentration, and consent."
          actions={
            <Button
              variant="secondary"
              icon={<Printer size={15} />}
              onClick={() => window.print()}
            >
              Print summary
            </Button>
          }
        />

        <DataState state={state}>
          {(snapshot) => (
            <>
              <StatStrip>
                <Stat
                  label="Events held"
                  value={String(snapshot.events.length)}
                  hint={`${snapshot.totalAttended.toLocaleString()} total attendances`}
                />
                <Stat
                  label="Unique attendees"
                  value={snapshot.uniqueAttendees.toLocaleString()}
                  hint={`${snapshot.totalNewcomers} first-time visits`}
                />
                <Stat
                  label="H1 → H2 retention"
                  value={snapshot.retention.overall.display}
                  hint={`${snapshot.retention.overall.returnedCount} of ${snapshot.retention.overall.cohortSize} newcomers returned`}
                />
                <Stat
                  label="Bus factor"
                  value={String(snapshot.concentration.busFactor)}
                  hint={`Top 10% hold ${Math.round(snapshot.concentration.top10Share * 100)}% of points`}
                />
              </StatStrip>

              <div className="grid gap-6 lg:grid-cols-2">
                <Section title="Retention cohorts (min 5)">
                  <TableWrap>
                    <Table>
                      <thead>
                        <Tr>
                          <Th>Cohort</Th>
                          <Th numeric>First-half newcomers</Th>
                          <Th numeric>Returned in H2</Th>
                          <Th numeric>Retention</Th>
                        </Tr>
                      </thead>
                      <tbody>
                        {[snapshot.retention.overall, ...snapshot.retention.byFormat, ...snapshot.retention.byQuarter].map(
                          (row) => (
                            <Tr key={row.label}>
                              <Td className="font-medium text-fg">{row.label}</Td>
                              <Td numeric>{row.cohortSize}</Td>
                              <Td numeric>{row.returnedCount}</Td>
                              <Td numeric>
                                <Badge tone={row.rate === null ? 'neutral' : 'brand'}>
                                  {row.display}
                                </Badge>
                              </Td>
                            </Tr>
                          ),
                        )}
                      </tbody>
                    </Table>
                  </TableWrap>
                </Section>

                <Section title="No-show planning by format">
                  <TableWrap>
                    <Table>
                      <thead>
                        <Tr>
                          <Th>Format</Th>
                          <Th numeric>Events</Th>
                          <Th numeric>Median no-show</Th>
                          <Th numeric>Cap per 100 seats</Th>
                        </Tr>
                      </thead>
                      <tbody>
                        {snapshot.formatSummaries.map((f) => (
                          <Tr key={f.format}>
                            <Td className="font-medium text-fg">{EVENT_FORMAT_LABELS[f.format]}</Td>
                            <Td numeric>{f.eventCount}</Td>
                            <Td numeric>{Math.round(f.medianNoShow * 100)}%</Td>
                            <Td numeric>{f.sampleCap100}</Td>
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                  </TableWrap>
                </Section>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Section title={`Event kinds (groups < ${MIN_GROUP} merged into Other)`}>
                  <Card>
                    <SimpleBarChart
                      title="Events by kind"
                      summary="Event counts grouped by kind with small groups merged into Other"
                      data={eventKindBreakdown.map((g) => ({ name: g.label, value: g.count }))}
                      xKey="name"
                      series={[{ key: 'value', label: 'Events' }]}
                      height={220}
                    />
                  </Card>
                </Section>

                <Section title={`Contribution kinds (groups < ${MIN_GROUP} merged into Other)`}>
                  <Card>
                    <SimpleBarChart
                      title="Contributions by kind"
                      summary="Contribution counts grouped by kind with small groups merged into Other"
                      data={contribKindBreakdown.map((g) => ({ name: g.label, value: g.count }))}
                      xKey="name"
                      series={[{ key: 'value', label: 'Contributions' }]}
                      height={220}
                    />
                  </Card>
                </Section>
              </div>

              <Section title="Consented acknowledgements">
                <Card>
                  <div className="flex flex-wrap gap-2">
                    {consentedNames.map((c) => (
                      <Badge key={c.memberKey} tone="brand">
                        {c.displayName} ({c.totalPoints.toFixed(1)} pts)
                      </Badge>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-muted">
                    Plus {snapshot.unconsentedContributors} community members who contributed without
                    named consent and are credited collectively as &ldquo;a member&rdquo;.
                  </p>
                </Card>
              </Section>
            </>
          )}
        </DataState>
      </div>
    </AppShell>
  );
}
