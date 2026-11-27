import { useCallback, useMemo, useState } from 'react';
import { Lock, LockOpen, Trash2 } from 'lucide-react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync } from '@x10/shared/lib';
import {
  Badge,
  Button,
  Callout,
  Card,
  DataState,
  Field,
  IconButton,
  InlineError,
  PageHeader,
  Section,
  Select,
  Stat,
  StatStrip,
  TextArea,
  Toast,
} from '@x10/shared/ui';

import {
  addCapsuleItem,
  loadCoastSnapshot,
  openCapsule,
  removeCapsuleItem,
  sealCapsule,
} from '../domain/coast';
import { CAPSULE_MAX_ITEMS, CAPSULE_MAX_KIND_SHARE } from '../domain/config';
import { CAPSULE_ITEM_KINDS, type CapsuleItemKind, type Schema } from '../model';

export function KeepersChestPage() {
  const { store, me } = useApp<Schema>();
  const loader = useCallback(() => loadCoastSnapshot(store), [store]);
  const state = useAsync(loader, [loader]);
  const snapshot = state.data ?? null;

  const [kind, setKind] = useState<CapsuleItemKind>('quote');
  const [refId, setRefId] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Only consented contributions may be referenced in the capsule (Rule 4 & Rule 5)
  const consentedContribs = useMemo(
    () => (snapshot ? snapshot.contributions.filter((c) => c.namedOk).slice(0, 30) : []),
    [snapshot],
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapshot?.capsule) return;
    setError(null);
    setBusy(true);
    try {
      await addCapsuleItem(store, me, {
        capsuleId: snapshot.capsule.id,
        kind,
        refId: kind === 'event' || kind === 'contribution' ? refId || null : null,
        caption,
      });
      setCaption('');
      setToast('Highlight placed in Keeper’s chest.');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add item.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (itemId: string) => {
    if (!snapshot?.capsule) return;
    setError(null);
    try {
      await removeCapsuleItem(store, me, snapshot.capsule.id, itemId);
      setToast('Highlight removed.');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove item.');
    }
  };

  const handleSeal = async () => {
    if (!snapshot?.capsule) return;
    setError(null);
    setBusy(true);
    try {
      await sealCapsule(store, me, snapshot.capsule.id);
      setToast('Capsule sealed. Captions are now hidden until the open date.');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to seal capsule.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpen = async () => {
    if (!snapshot?.capsule) return;
    setError(null);
    setBusy(true);
    try {
      await openCapsule(store, me, snapshot.capsule.id);
      setToast('Capsule opened.');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open capsule.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <PageHeader
          title="Keeper's chest"
          subtitle="Compose, validate, and seal the community highlights capsule until next year."
          actions={
            snapshot?.capsule && me.isAdmin ? (
              <div className="flex items-center gap-2">
                {snapshot.capsule.status === 'draft' && (
                  <Button
                    onClick={handleSeal}
                    disabled={busy || !snapshot.capsuleValidation.ok}
                    icon={<Lock size={15} />}
                  >
                    Seal capsule
                  </Button>
                )}
                {snapshot.capsule.status === 'sealed' && (
                  <Button
                    variant="secondary"
                    onClick={handleOpen}
                    disabled={busy || !snapshot.capsuleRevealed}
                    icon={<LockOpen size={15} />}
                  >
                    Open capsule
                  </Button>
                )}
              </div>
            ) : undefined
          }
        />

        <DataState state={state}>
          {(snapshot) =>
            snapshot.capsule ? (
            <>
              <StatStrip>
                <Stat
                  label="Status"
                  value={snapshot.capsule.status.toUpperCase()}
                  hint={
                    snapshot.capsule.sealedOn
                      ? `Sealed ${snapshot.capsule.sealedOn.slice(0, 10)}`
                      : 'Open for Keeper edits'
                  }
                />
                <Stat
                  label="Slots filled"
                  value={`${snapshot.capsuleItems.length} / ${CAPSULE_MAX_ITEMS}`}
                  hint={`Max ${Math.round(CAPSULE_MAX_KIND_SHARE * 100)}% of any one kind`}
                />
                <Stat
                  label="Quarters covered"
                  value={`${snapshot.capsuleValidation.quartersCovered.length} / 4`}
                  hint={
                    snapshot.capsuleValidation.missingQuarters.length === 0
                      ? 'All 4 quarters represented'
                      : `Missing ${snapshot.capsuleValidation.missingQuarters.map((q) => `Q${q}`).join(', ')}`
                  }
                />
                <Stat
                  label="Opens on"
                  value={snapshot.capsule.openOn.slice(0, 10)}
                  hint="Soft lock enforced in domain layer"
                />
              </StatStrip>

              <Callout
                tone={snapshot.capsuleLocked && !snapshot.capsuleRevealed ? 'brand' : 'neutral'}
                title={
                  snapshot.capsuleLocked && !snapshot.capsuleRevealed
                    ? `Sealed until ${snapshot.capsule.openOn.slice(0, 10)}`
                    : 'Soft lock notice'
                }
              >
                Sealing locks items against edits and hides captions in the UI until the open date.
                This is a domain-level soft lock, not cryptographic encryption.
              </Callout>

              {!snapshot.capsuleValidation.ok && snapshot.capsule.status === 'draft' && (
                <Callout tone="warn" title="Checklist before sealing">
                  <ul className="list-disc pl-4 text-xs">
                    {snapshot.capsuleValidation.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </Callout>
              )}

              {error && <InlineError error={error} />}

              <div className="grid gap-6 lg:grid-cols-5">
                {me.isAdmin && !snapshot.capsuleLocked && (
                  <Section title="Add highlight" className="lg:col-span-2">
                    <Card>
                      <form onSubmit={handleAdd} className="space-y-4">
                        <Field label="Highlight kind" htmlFor="cap-kind">
                          <Select
                            id="cap-kind"
                            value={kind}
                            onChange={(e) => {
                              setKind(e.target.value as CapsuleItemKind);
                              setRefId('');
                            }}
                          >
                            {CAPSULE_ITEM_KINDS.map((k) => (
                              <option key={k} value={k}>
                                {k}
                              </option>
                            ))}
                          </Select>
                        </Field>

                        {kind === 'event' && (
                          <Field label="Event" htmlFor="cap-event">
                            <Select
                              id="cap-event"
                              value={refId}
                              onChange={(e) => setRefId(e.target.value)}
                            >
                              <option value="">Choose an event…</option>
                              {snapshot.events.map((ev) => (
                                <option key={ev.id} value={ev.id}>
                                  {ev.on.slice(0, 10)} · {ev.title}
                                </option>
                              ))}
                            </Select>
                          </Field>
                        )}

                        {kind === 'contribution' && (
                          <Field label="Consented contribution" htmlFor="cap-contrib">
                            <Select
                              id="cap-contrib"
                              value={refId}
                              onChange={(e) => setRefId(e.target.value)}
                            >
                              <option value="">Choose a consented contribution…</option>
                              {consentedContribs.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.memberName} · {c.title ?? c.kind}
                                </option>
                              ))}
                            </Select>
                          </Field>
                        )}

                        <Field label="Caption (include Q1–Q4 for quotes/numbers)" htmlFor="cap-caption">
                          <TextArea
                            id="cap-caption"
                            rows={3}
                            value={caption}
                            onChange={(e) => setCaption(e.target.value)}
                            placeholder="Write a highlight caption…"
                            required
                          />
                        </Field>

                        <Button type="submit" disabled={busy} className="w-full">
                          Add to chest
                        </Button>
                      </form>
                    </Card>
                  </Section>
                )}

                <Section
                  title={`Capsule contents (${snapshot.capsuleItems.length})`}
                  className={me.isAdmin && !snapshot.capsuleLocked ? 'lg:col-span-3' : 'lg:col-span-5'}
                >
                  <div className="space-y-3" data-testid="capsule-items-list">
                    {snapshot.capsuleItems.map(({ item, revealed, visibleCaption }) => (
                      <Card key={item.id}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs text-muted">#{item.position}</span>
                              <Badge tone="brand">{item.kind}</Badge>
                            </div>
                            {revealed && visibleCaption ? (
                              <p className="text-sm text-fg">{visibleCaption}</p>
                            ) : (
                              <p
                                className="flex items-center gap-1.5 text-sm italic text-muted"
                                data-testid="sealed-caption"
                              >
                                <Lock size={13} /> Sealed until {snapshot.capsule!.openOn.slice(0, 10)}
                              </p>
                            )}
                          </div>
                          {me.isAdmin && !snapshot.capsuleLocked && (
                            <IconButton
                              label={`Remove item ${item.position}`}
                              icon={<Trash2 size={14} />}
                              size="sm"
                              onClick={() => handleRemove(item.id)}
                            />
                          )}
                        </div>
                      </Card>
                    ))}
                  </div>
                </Section>
              </div>
            </>
            ) : null
          }
        </DataState>
      </div>
      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
    </AppShell>
  );
}
