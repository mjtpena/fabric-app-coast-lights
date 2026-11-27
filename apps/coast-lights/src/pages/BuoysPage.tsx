import { useCallback, useState } from 'react';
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
  PageHeader,
  Section,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  TextArea,
  Th,
  Toast,
  Tr,
} from '@x10/shared/ui';

import {
  importContributionsFromCsv,
  loadCoastSnapshot,
  updateMemberConsent,
} from '../domain/coast';
import { CONTRIBUTION_KIND_LABELS } from '../domain/config';
import type { CsvRowError } from '../domain/rules';
import type { Schema } from '../model';

const SAMPLE_CSV = `memberKey,kind,on,title,namedOk
mbr_001,talk,2026-12-10,Coastal Telemetry Patterns,true
mbr_099,answer,2026-12-11,Direct Lake refresh answer,false
mbr_bad,invalid_kind,2026-12-11,Row with bad kind,false`;

export function BuoysPage() {
  const { store, me } = useApp<Schema>();
  const loader = useCallback(() => loadCoastSnapshot(store), [store]);
  const state = useAsync(loader, [loader]);

  const [csv, setCsv] = useState('');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<CsvRowError[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRowErrors([]);
    setImporting(true);
    try {
      const res = await importContributionsFromCsv(store, me, csv);
      setRowErrors(res.errors);
      if (res.imported > 0) {
        setToast(`Imported ${res.imported} contribution${res.imported === 1 ? '' : 's'}.`);
        await state.reload();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const toggleConsent = async (memberKey: string, currentNamedOk: boolean) => {
    setError(null);
    try {
      await updateMemberConsent(store, me, memberKey, !currentNamedOk, null);
      setToast(!currentNamedOk ? 'Named consent granted.' : 'Contributor returned to anonymous.');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update consent.');
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <PageHeader
          title="Buoys"
          subtitle="Import contributions CSV and track diminishing-returns points with consent-aware naming."
        />

        <DataState state={state}>
          {(snapshot) => (
            <>
              <StatStrip>
                <Stat
                  label="Contributions"
                  value={snapshot.contributions.length.toLocaleString()}
                  hint={`${snapshot.contributors.length} contributors across 7 kinds`}
                />
                <Stat
                  label="Bus factor"
                  value={String(snapshot.concentration.busFactor)}
                  hint="Smallest group holding ≥ 50% of points"
                />
                <Stat
                  label="Top 10% share"
                  value={`${Math.round(snapshot.concentration.top10Share * 100)}%`}
                  hint={`Top ${snapshot.concentration.top10Count} of ${snapshot.contributors.length} members`}
                />
                <Stat
                  label="Named consent"
                  value={`${snapshot.consentedContributors}/${snapshot.contributors.length}`}
                  hint="Unconsented members always display as “a member”"
                />
              </StatStrip>

              <div className="grid gap-6 lg:grid-cols-5">
                <Section title="Import contributions CSV" className="lg:col-span-2">
                  <Card>
                    <form onSubmit={handleImport} className="space-y-4">
                      <Field
                        label="CSV rows (memberKey,kind,on,title,namedOk)"
                        htmlFor="csv-input"
                      >
                        <TextArea
                          id="csv-input"
                          rows={6}
                          value={csv}
                          onChange={(e) => setCsv(e.target.value)}
                          placeholder="memberKey,kind,on,title,namedOk"
                          className="font-mono text-xs"
                        />
                      </Field>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setCsv(SAMPLE_CSV)}
                        >
                          Load sample CSV
                        </Button>
                        <Button type="submit" disabled={importing} size="sm">
                          {importing ? 'Importing…' : 'Import rows'}
                        </Button>
                      </div>

                      {error && <InlineError error={error} />}

                      {rowErrors.length > 0 && (
                        <Callout tone="warn" title={`${rowErrors.length} row error${rowErrors.length === 1 ? '' : 's'} skipped`}>
                          <ul className="mt-1 space-y-1 text-xs">
                            {rowErrors.map((re) => (
                              <li key={`${re.line}-${re.message}`} className="font-mono">
                                Line {re.line}: {re.message}
                              </li>
                            ))}
                          </ul>
                        </Callout>
                      )}
                    </form>
                  </Card>
                </Section>

                <Section title="Contributor buoys (consent-aware)" className="lg:col-span-3">
                  <TableWrap>
                    <Table>
                      <thead>
                        <Tr>
                          <Th>Contributor</Th>
                          <Th>Primary kind</Th>
                          <Th numeric>Items</Th>
                          <Th numeric>Weighted pts</Th>
                          <Th>Consent</Th>
                        </Tr>
                      </thead>
                      <tbody>
                        {snapshot.contributors.slice(0, 25).map((c) => (
                          <Tr key={c.memberKey}>
                            <Td>
                              <div className="font-medium text-fg">{c.displayName}</div>
                              <div className="font-mono text-[11px] text-muted">{c.memberKey}</div>
                            </Td>
                            <Td>{CONTRIBUTION_KIND_LABELS[c.topKind]}</Td>
                            <Td numeric>{c.count}</Td>
                            <Td numeric>{c.totalPoints.toFixed(1)}</Td>
                            <Td>
                              <div className="flex items-center gap-2">
                                <Badge tone={c.namedOk ? 'ok' : 'neutral'}>
                                  {c.namedOk ? 'Named' : 'Anonymous'}
                                </Badge>
                                {me.isAdmin && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => toggleConsent(c.memberKey, c.namedOk)}
                                  >
                                    {c.namedOk ? 'Revoke' : 'Approve'}
                                  </Button>
                                )}
                              </div>
                            </Td>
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
