import { PermissionError, RuleError, type DataStore } from '@x10/shared/data';
import type { Person } from '@x10/shared/identity';

import type {
  Attendance,
  Capsule,
  CapsuleItem,
  CapsuleItemKind,
  CommunityEvent,
  Contribution,
  EventFormat,
  EventKind,
  Schema,
} from '../model';
import { limits } from '../model';
import { CAPSULE_MAX_ITEMS, NO_SHOW_ALERT_EXCESS } from './config';
import {
  computeEventOverlaps,
  computeFogMonths,
  computeRetention,
  daysBetween,
  formatMedianNoShow,
  isCapsuleLocked,
  isCapsuleRevealed,
  noShowRate,
  parseContributionsCsv,
  scoreContributions,
  suggestedRegistrationCap,
  summarizeNoShowsByFormat,
  validateCapsuleForSeal,
  visibleCapsuleCaption,
  type CapsuleValidation,
  type ConcentrationMetrics,
  type ContributorSummary,
  type CsvRowError,
  type EventOverlapLink,
  type FormatNoShowSummary,
  type RetentionCohortResult,
} from './rules';

export interface EventMetrics {
  event: CommunityEvent;
  index: number; // chronological west-to-east index
  noShowRate: number;
  formatMedianNoShow: number;
  noShowExcess: number; // positive when worse than format median
  isHighNoShow: boolean;
  newcomerShare: number;
  gapDaysFromPrev: number;
  suggestedCap: number | null;
}

export interface CapsuleItemView {
  item: CapsuleItem;
  revealed: boolean;
  visibleCaption: string | null;
}

export interface CoastSnapshot {
  nowIso: string;
  events: CommunityEvent[];
  eventMetrics: EventMetrics[];
  attendance: Attendance[];
  contributions: Contribution[];
  contributors: ContributorSummary[];
  concentration: ConcentrationMetrics;
  formatSummaries: FormatNoShowSummary[];
  retention: {
    overall: RetentionCohortResult;
    byFormat: RetentionCohortResult[];
    byQuarter: RetentionCohortResult[];
  };
  overlaps: EventOverlapLink[];
  fogMonths: number[];
  capsule: Capsule | null;
  capsuleItems: CapsuleItemView[];
  capsuleValidation: CapsuleValidation;
  capsuleLocked: boolean;
  capsuleRevealed: boolean;
  totalAttended: number;
  totalNewcomers: number;
  uniqueAttendees: number;
  consentedContributors: number;
  unconsentedContributors: number;
}

export async function loadCoastSnapshot(
  store: DataStore<Schema>,
  nowIso: string = new Date().toISOString(),
): Promise<CoastSnapshot> {
  const [eventsRaw, attendance, contributions, capsules, capsuleItemsRaw] = await Promise.all([
    store.repo('CommunityEvent').list({ orderBy: { field: 'on', dir: 'asc' } }),
    store.repo('Attendance').list({ limit: 2000 }),
    store.repo('Contribution').list({ orderBy: { field: 'on', dir: 'asc' }, limit: 2000 }),
    store.repo('Capsule').list({ orderBy: { field: 'year', dir: 'desc' } }),
    store.repo('CapsuleItem').list({ orderBy: { field: 'position', dir: 'asc' } }),
  ]);

  const events = [...eventsRaw].sort((a, b) => a.on.localeCompare(b.on));
  const formatSummaries = summarizeNoShowsByFormat(events);
  const medianByFormat = new Map<EventFormat, number>(
    formatSummaries.map((s) => [s.format, s.medianNoShow]),
  );

  const eventMetrics: EventMetrics[] = events.map((ev, idx) => {
    const rate = noShowRate(ev.registered, ev.attended);
    const med = medianByFormat.get(ev.format) ?? 0;
    const excess = rate - med;
    const newcomerShare = ev.attended > 0 ? ev.newcomers / ev.attended : 0;
    const gapDaysFromPrev = idx === 0 ? 14 : Math.max(1, daysBetween(events[idx - 1].on, ev.on));
    const suggestedCap =
      ev.capacity != null && ev.capacity > 0
        ? Math.round(suggestedRegistrationCap(ev.capacity, med))
        : null;

    return {
      event: ev,
      index: idx,
      noShowRate: rate,
      formatMedianNoShow: med,
      noShowExcess: excess,
      isHighNoShow: excess >= NO_SHOW_ALERT_EXCESS - 1e-9,
      newcomerShare,
      gapDaysFromPrev,
      suggestedCap,
    };
  });

  const { members: contributors, concentration } = scoreContributions(contributions);
  const retention = computeRetention(events, attendance, contributions);
  const overlaps = computeEventOverlaps(events, attendance);
  const fogMonths = computeFogMonths(events);

  const capsule = capsules[0] ?? null;
  const rawItems = capsule
    ? capsuleItemsRaw
        .filter((i) => i.capsuleId === capsule.id)
        .sort((a, b) => a.position - b.position)
    : [];

  const capsuleLocked = capsule ? isCapsuleLocked(capsule) : false;
  const capsuleRevealed = capsule ? isCapsuleRevealed(capsule, nowIso) : true;
  const capsuleItems: CapsuleItemView[] = rawItems.map((item) => ({
    item,
    revealed: capsuleRevealed,
    visibleCaption: capsule ? visibleCapsuleCaption(capsule, item, nowIso) : item.caption,
  }));

  const capsuleValidation = validateCapsuleForSeal(rawItems, events, contributions);

  const totalAttended = events.reduce((s, e) => s + e.attended, 0);
  const totalNewcomers = events.reduce((s, e) => s + e.newcomers, 0);
  const uniqueAttendees = new Set(attendance.map((a) => a.memberKey)).size;
  const consentedContributors = contributors.filter((c) => c.namedOk).length;
  const unconsentedContributors = contributors.length - consentedContributors;

  return {
    nowIso,
    events,
    eventMetrics,
    attendance,
    contributions,
    contributors,
    concentration,
    formatSummaries,
    retention,
    overlaps,
    fogMonths,
    capsule,
    capsuleItems,
    capsuleValidation,
    capsuleLocked,
    capsuleRevealed,
    totalAttended,
    totalNewcomers,
    uniqueAttendees,
    consentedContributors,
    unconsentedContributors,
  };
}

// ── Mutations ────────────────────────────────────────────────────────────────

export interface LogEventInput {
  title: string;
  on: string; // YYYY-MM-DD or ISO
  kind: EventKind;
  format: EventFormat;
  capacity: number | null;
  registered: number;
  attended: number;
  newcomers: number;
}

export async function logCommunityEvent(
  store: DataStore<Schema>,
  actor: Person,
  input: LogEventInput,
): Promise<CommunityEvent> {
  const title = input.title.trim();
  if (title.length < limits.eventTitle.min || title.length > limits.eventTitle.max) {
    throw new RuleError(
      `Event title must be ${limits.eventTitle.min}–${limits.eventTitle.max} characters.`,
    );
  }
  if (input.registered < 0 || input.attended < 0 || input.newcomers < 0) {
    throw new RuleError('Attendance numbers cannot be negative.');
  }
  if (input.attended > input.registered && input.registered > 0) {
    throw new RuleError('Attended count cannot exceed registered count.');
  }
  if (input.newcomers > input.attended) {
    throw new RuleError('Newcomers cannot exceed attended count.');
  }
  if (input.capacity !== null && input.capacity <= 0) {
    throw new RuleError('Capacity must be positive when provided.');
  }

  const onIso = input.on.includes('T') ? input.on : `${input.on}T18:00:00.000Z`;
  return store.repo('CommunityEvent').create({
    title,
    on: onIso,
    kind: input.kind,
    format: input.format,
    capacity: input.capacity,
    registered: input.registered,
    attended: input.attended,
    newcomers: input.newcomers,
    organiserSub: actor.sub,
  });
}

export async function importContributionsFromCsv(
  store: DataStore<Schema>,
  actor: Person,
  csvText: string,
): Promise<{ imported: number; errors: CsvRowError[] }> {
  const { rows, errors } = parseContributionsCsv(csvText);
  if (rows.length === 0 && errors.length === 0) {
    throw new RuleError('Paste at least one CSV row to import.');
  }
  const repo = store.repo('Contribution');
  for (const r of rows) {
    await repo.create({
      memberKey: r.memberKey,
      memberName: r.memberName,
      namedOk: r.namedOk,
      kind: r.kind,
      on: r.on,
      title: r.title,
      importedBySub: actor.sub,
    });
  }
  return { imported: rows.length, errors };
}

export async function updateMemberConsent(
  store: DataStore<Schema>,
  actor: Person,
  memberKey: string,
  namedOk: boolean,
  memberName: string | null,
): Promise<void> {
  if (!actor.isAdmin) {
    throw new PermissionError('Only the Keeper (admin) can update contributor consent records.');
  }
  const repo = store.repo('Contribution');
  const rows = await repo.list({ where: { memberKey } });
  const cleanName = memberName?.trim() || null;
  for (const row of rows) {
    await repo.update(row.id, {
      namedOk,
      memberName: namedOk ? cleanName ?? row.memberName : row.memberName,
    });
  }
}

export interface AddCapsuleItemInput {
  capsuleId: string;
  kind: CapsuleItemKind;
  refId: string | null;
  caption: string;
}

export async function addCapsuleItem(
  store: DataStore<Schema>,
  actor: Person,
  input: AddCapsuleItemInput,
): Promise<CapsuleItem> {
  if (!actor.isAdmin) {
    throw new PermissionError('Only the Keeper (admin) can edit the time capsule.');
  }
  const capsule = await store.repo('Capsule').get(input.capsuleId);
  if (!capsule) throw new RuleError('Capsule not found.');
  if (isCapsuleLocked(capsule)) {
    throw new RuleError('This capsule is sealed and its items are read-only.');
  }

  const existing = await store.repo('CapsuleItem').list({ where: { capsuleId: capsule.id } });
  if (existing.length >= CAPSULE_MAX_ITEMS) {
    throw new RuleError(`A capsule can hold at most ${CAPSULE_MAX_ITEMS} items.`);
  }

  const caption = input.caption.trim();
  if (caption.length < limits.capsuleCaption.min || caption.length > limits.capsuleCaption.max) {
    throw new RuleError(
      `Caption must be ${limits.capsuleCaption.min}–${limits.capsuleCaption.max} characters.`,
    );
  }

  if (input.kind === 'contribution' && input.refId) {
    const contrib = await store.repo('Contribution').get(input.refId);
    if (contrib && !contrib.namedOk) {
      throw new RuleError(
        'Cannot feature a contributor without named consent (namedOk must be true).',
      );
    }
  }

  const maxPos = existing.reduce((m, it) => Math.max(m, it.position), 0);
  return store.repo('CapsuleItem').create({
    capsuleId: capsule.id,
    kind: input.kind,
    refId: input.refId,
    caption,
    position: maxPos + 1,
    keeperSub: actor.sub,
  });
}

export async function removeCapsuleItem(
  store: DataStore<Schema>,
  actor: Person,
  capsuleId: string,
  itemId: string,
): Promise<void> {
  if (!actor.isAdmin) {
    throw new PermissionError('Only the Keeper (admin) can edit the time capsule.');
  }
  const capsule = await store.repo('Capsule').get(capsuleId);
  if (!capsule) throw new RuleError('Capsule not found.');
  if (isCapsuleLocked(capsule)) {
    throw new RuleError('This capsule is sealed and its items cannot be removed.');
  }
  await store.repo('CapsuleItem').remove(itemId);
}

export async function sealCapsule(
  store: DataStore<Schema>,
  actor: Person,
  capsuleId: string,
  nowIso: string = new Date().toISOString(),
): Promise<Capsule> {
  if (!actor.isAdmin) {
    throw new PermissionError('Only the Keeper (admin) can seal the time capsule.');
  }
  const capsule = await store.repo('Capsule').get(capsuleId);
  if (!capsule) throw new RuleError('Capsule not found.');
  if (isCapsuleLocked(capsule)) {
    throw new RuleError('This capsule is already sealed.');
  }

  const [items, events, contributions] = await Promise.all([
    store.repo('CapsuleItem').list({ where: { capsuleId: capsule.id } }),
    store.repo('CommunityEvent').list(),
    store.repo('Contribution').list({ limit: 2000 }),
  ]);

  const check = validateCapsuleForSeal(items, events, contributions);
  if (!check.ok) {
    throw new RuleError(check.reasons[0]);
  }

  return store.repo('Capsule').update(capsule.id, {
    status: 'sealed',
    sealedOn: nowIso,
  });
}

export async function openCapsule(
  store: DataStore<Schema>,
  actor: Person,
  capsuleId: string,
  nowIso: string = new Date().toISOString(),
): Promise<Capsule> {
  if (!actor.isAdmin) {
    throw new PermissionError('Only the Keeper (admin) can open the time capsule.');
  }
  const capsule = await store.repo('Capsule').get(capsuleId);
  if (!capsule) throw new RuleError('Capsule not found.');
  if (capsule.status !== 'sealed') {
    throw new RuleError('Only a sealed capsule can be opened.');
  }
  if (!isCapsuleRevealed(capsule, nowIso)) {
    throw new RuleError(
      `This capsule stays sealed until ${capsule.openOn.slice(0, 10)}.`,
    );
  }
  return store.repo('Capsule').update(capsule.id, { status: 'opened' });
}

export function previewRegistrationCap(
  events: CommunityEvent[],
  format: EventFormat,
  capacity: number,
): { medianNoShow: number; suggestedCap: number; cappedByLimit: boolean } {
  const med = formatMedianNoShow(events, format);
  const raw = capacity > 0 ? capacity / Math.max(0.05, 1 - med) : 0;
  const cap = suggestedRegistrationCap(capacity, med);
  return {
    medianNoShow: med,
    suggestedCap: Math.round(cap),
    cappedByLimit: raw > cap + 0.01,
  };
}
