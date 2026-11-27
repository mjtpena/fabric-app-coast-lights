import type {
  Attendance,
  Capsule,
  CapsuleItem,
  CapsuleItemKind,
  CommunityEvent,
  Contribution,
  ContributionKind,
  EventFormat,
} from '../model';
import { CONTRIBUTION_KINDS } from '../model';
import {
  ANONYMOUS_LABEL,
  BUS_FACTOR_SHARE,
  CAPSULE_MAX_ITEMS,
  CAPSULE_MAX_KIND_SHARE,
  CONTRIBUTION_WEIGHTS,
  DIMINISHING_FACTOR,
  MIN_COHORT,
  MIN_GROUP,
  OVERBOOK_MAX,
  TOP_CONTRIBUTION_FRACTION,
} from './config';

// ── Date helpers ─────────────────────────────────────────────────────────────

export function isoDay(iso: string): string {
  return iso.slice(0, 10);
}

export function yearMonth(iso: string): string {
  return iso.slice(0, 7);
}

export function monthIndex(iso: string): number {
  return Number(iso.slice(5, 7)) - 1; // 0..11
}

export function quarterOf(iso: string): 1 | 2 | 3 | 4 {
  const m = monthIndex(iso);
  if (m < 3) return 1;
  if (m < 6) return 2;
  if (m < 9) return 3;
  return 4;
}

export function daysBetween(aIso: string, bIso: string): number {
  const a = Date.parse(isoDay(aIso) + 'T00:00:00Z');
  const b = Date.parse(isoDay(bIso) + 'T00:00:00Z');
  return Math.round((b - a) / 86_400_000);
}

// ── Rule 1: No-show planning ─────────────────────────────────────────────────

export function noShowRate(registered: number, attended: number): number {
  if (registered <= 0) return 0;
  const raw = 1 - attended / registered;
  return Math.max(0, Math.min(1, raw));
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function formatMedianNoShow(
  events: CommunityEvent[],
  format: EventFormat,
): number {
  const rates = events
    .filter((e) => e.format === format && e.registered > 0)
    .map((e) => noShowRate(e.registered, e.attended));
  return median(rates);
}

/**
 * Rule 1: suggested registration cap = capacity / (1 - medianNoShow),
 * capped at OVERBOOK_MAX (1.25) * capacity.
 */
export function suggestedRegistrationCap(
  capacity: number,
  medianNoShowRate: number,
): number {
  if (capacity <= 0) return 0;
  const clampedNoShow = Math.max(0, Math.min(0.95, medianNoShowRate));
  const raw = capacity / (1 - clampedNoShow);
  return Math.min(capacity * OVERBOOK_MAX, raw);
}

export interface FormatNoShowSummary {
  format: EventFormat;
  eventCount: number;
  medianNoShow: number;
  sampleCap100: number;
}

export function summarizeNoShowsByFormat(events: CommunityEvent[]): FormatNoShowSummary[] {
  const formats: EventFormat[] = ['in_person', 'online', 'hybrid'];
  return formats.map((format) => {
    const subset = events.filter((e) => e.format === format);
    const med = formatMedianNoShow(events, format);
    return {
      format,
      eventCount: subset.length,
      medianNoShow: med,
      sampleCap100: Math.round(suggestedRegistrationCap(100, med)),
    };
  });
}

// ── Rule 2: Retention ────────────────────────────────────────────────────────

export interface RetentionCohortResult {
  label: string;
  cohortSize: number;
  returnedCount: number;
  rate: number | null; // null when cohortSize < MIN_COHORT
  display: string; // e.g. "44%" or "too small"
}

export function formatRetentionCohort(
  label: string,
  cohortSize: number,
  returnedCount: number,
): RetentionCohortResult {
  if (cohortSize < MIN_COHORT) {
    return {
      label,
      cohortSize,
      returnedCount,
      rate: null,
      display: 'too small',
    };
  }
  const rate = returnedCount / cohortSize;
  return {
    label,
    cohortSize,
    returnedCount,
    rate,
    display: `${Math.round(rate * 100)}%`,
  };
}

/**
 * Rule 2: of members first seen in the first half (months 0..5),
 * the share who attend or contribute again in the second half (months 6..11).
 */
export function computeRetention(
  events: CommunityEvent[],
  attendance: Attendance[],
  contributions: Contribution[],
): {
  overall: RetentionCohortResult;
  byFormat: RetentionCohortResult[];
  byQuarter: RetentionCohortResult[];
} {
  const eventById = new Map(events.map((e) => [e.id, e]));

  const firstHalfNewcomers = new Set<string>();
  const firstHalfFormatByMember = new Map<string, EventFormat>();
  const firstHalfQuarterByMember = new Map<string, 1 | 2>();
  const secondHalfActive = new Set<string>();

  for (const a of attendance) {
    const ev = eventById.get(a.eventId);
    if (!ev) continue;
    const m = monthIndex(ev.on);
    if (m < 6 && a.firstSeen) {
      firstHalfNewcomers.add(a.memberKey);
      if (!firstHalfFormatByMember.has(a.memberKey)) {
        firstHalfFormatByMember.set(a.memberKey, ev.format);
        firstHalfQuarterByMember.set(a.memberKey, m < 3 ? 1 : 2);
      }
    }
    if (m >= 6) {
      secondHalfActive.add(a.memberKey);
    }
  }

  for (const c of contributions) {
    if (monthIndex(c.on) >= 6) {
      secondHalfActive.add(c.memberKey);
    }
  }

  let overallReturned = 0;
  for (const key of firstHalfNewcomers) {
    if (secondHalfActive.has(key)) overallReturned++;
  }

  const overall = formatRetentionCohort(
    'First-half newcomers',
    firstHalfNewcomers.size,
    overallReturned,
  );

  const byFormat: RetentionCohortResult[] = (['in_person', 'online', 'hybrid'] as EventFormat[]).map(
    (fmt) => {
      let cohort = 0;
      let returned = 0;
      for (const key of firstHalfNewcomers) {
        if (firstHalfFormatByMember.get(key) === fmt) {
          cohort++;
          if (secondHalfActive.has(key)) returned++;
        }
      }
      const label = fmt === 'in_person' ? 'In person' : fmt === 'online' ? 'Online' : 'Hybrid';
      return formatRetentionCohort(label, cohort, returned);
    },
  );

  const byQuarter: RetentionCohortResult[] = ([1, 2] as const).map((q) => {
    let cohort = 0;
    let returned = 0;
    for (const key of firstHalfNewcomers) {
      if (firstHalfQuarterByMember.get(key) === q) {
        cohort++;
        if (secondHalfActive.has(key)) returned++;
      }
    }
    return formatRetentionCohort(`Q${q} newcomers`, cohort, returned);
  });

  return { overall, byFormat, byQuarter };
}

// ── Rule 3: Contribution points & concentration ──────────────────────────────

export interface ScoredContribution {
  contribution: Contribution;
  nthInMonth: number;
  points: number;
}

export interface ContributorSummary {
  memberKey: string;
  displayName: string;
  namedOk: boolean;
  totalPoints: number;
  count: number;
  topKind: ContributionKind;
  kinds: Partial<Record<ContributionKind, number>>;
}

export interface ConcentrationMetrics {
  totalPoints: number;
  contributorCount: number;
  busFactor: number;
  top10Count: number;
  top10Share: number;
}

/**
 * Rule 3: weight(kind) * 0.8^(n-1) for a member's nth item of that kind in a calendar month.
 */
export function scoreContributions(contributions: Contribution[]): {
  scored: ScoredContribution[];
  members: ContributorSummary[];
  concentration: ConcentrationMetrics;
} {
  // Sort deterministically by date then id so nthInMonth is stable
  const sorted = [...contributions].sort(
    (a, b) => a.on.localeCompare(b.on) || a.id.localeCompare(b.id),
  );

  const monthKindCounts = new Map<string, number>();
  const scored: ScoredContribution[] = [];

  const memberAcc = new Map<
    string,
    {
      memberKey: string;
      memberName: string | null;
      namedOk: boolean;
      totalPoints: number;
      count: number;
      kinds: Partial<Record<ContributionKind, number>>;
    }
  >();

  for (const c of sorted) {
    const bucketKey = `${c.memberKey}|${c.kind}|${yearMonth(c.on)}`;
    const n = (monthKindCounts.get(bucketKey) ?? 0) + 1;
    monthKindCounts.set(bucketKey, n);

    const base = CONTRIBUTION_WEIGHTS[c.kind];
    const points = base * Math.pow(DIMINISHING_FACTOR, n - 1);
    scored.push({ contribution: c, nthInMonth: n, points });

    const existing = memberAcc.get(c.memberKey);
    if (!existing) {
      memberAcc.set(c.memberKey, {
        memberKey: c.memberKey,
        memberName: c.namedOk ? c.memberName : null,
        namedOk: c.namedOk,
        totalPoints: points,
        count: 1,
        kinds: { [c.kind]: 1 },
      });
    } else {
      existing.totalPoints += points;
      existing.count += 1;
      existing.kinds[c.kind] = (existing.kinds[c.kind] ?? 0) + 1;
      if (c.namedOk && c.memberName) {
        existing.namedOk = true;
        existing.memberName = c.memberName;
      }
    }
  }

  const members: ContributorSummary[] = Array.from(memberAcc.values())
    .map((m) => {
      let topKind: ContributionKind = 'answer';
      let topCount = -1;
      for (const k of CONTRIBUTION_KINDS) {
        const cnt = m.kinds[k] ?? 0;
        if (cnt > topCount) {
          topCount = cnt;
          topKind = k;
        }
      }
      return {
        memberKey: m.memberKey,
        displayName: displayContributorName(m.memberName, m.namedOk),
        namedOk: m.namedOk,
        totalPoints: m.totalPoints,
        count: m.count,
        topKind,
        kinds: m.kinds,
      };
    })
    .sort((a, b) => b.totalPoints - a.totalPoints || a.memberKey.localeCompare(b.memberKey));

  const totalPoints = members.reduce((acc, m) => acc + m.totalPoints, 0);
  let cumulative = 0;
  let busFactor = 0;
  if (totalPoints > 0) {
    for (const m of members) {
      busFactor++;
      cumulative += m.totalPoints;
      if (cumulative >= totalPoints * BUS_FACTOR_SHARE) break;
    }
  }

  const top10Count =
    members.length === 0 ? 0 : Math.max(1, Math.ceil(members.length * TOP_CONTRIBUTION_FRACTION));
  const top10Points = members.slice(0, top10Count).reduce((acc, m) => acc + m.totalPoints, 0);
  const top10Share = totalPoints > 0 ? top10Points / totalPoints : 0;

  return {
    scored,
    members,
    concentration: {
      totalPoints,
      contributorCount: members.length,
      busFactor,
      top10Count,
      top10Share,
    },
  };
}

// ── Rule 4: Consent & small-group merging ────────────────────────────────────

export function displayContributorName(
  memberName: string | null | undefined,
  namedOk: boolean,
): string {
  if (namedOk && memberName && memberName.trim().length > 0) {
    return memberName.trim();
  }
  return ANONYMOUS_LABEL;
}

export interface BreakdownGroup {
  key: string;
  label: string;
  count: number;
  merged?: boolean;
}

/**
 * Rule 4: any breakdown group under MIN_GROUP (3) is merged into "other".
 */
export function mergeSmallGroups(
  groups: BreakdownGroup[],
  minGroup: number = MIN_GROUP,
): BreakdownGroup[] {
  const kept: BreakdownGroup[] = [];
  let otherCount = 0;

  for (const g of groups) {
    if (g.count <= 0) continue;
    if (g.count < minGroup) {
      otherCount += g.count;
    } else {
      kept.push({ ...g });
    }
  }

  if (otherCount > 0) {
    const existingOther = kept.find((g) => g.key === 'other');
    if (existingOther) {
      existingOther.count += otherCount;
      existingOther.merged = true;
    } else {
      kept.push({ key: 'other', label: 'Other', count: otherCount, merged: true });
    }
  }

  return kept.sort((a, b) => {
    if (a.key === 'other') return 1;
    if (b.key === 'other') return -1;
    return b.count - a.count || a.label.localeCompare(b.label);
  });
}

// ── Rule 5: Capsule validation & soft lock ───────────────────────────────────

export interface CapsuleValidation {
  ok: boolean;
  reasons: string[];
  quartersCovered: (1 | 2 | 3 | 4)[];
  missingQuarters: (1 | 2 | 3 | 4)[];
  kindShares: Record<CapsuleItemKind, number>;
}

export function isCapsuleLocked(capsule: Capsule): boolean {
  return capsule.status === 'sealed' || capsule.sealedOn !== null;
}

export function isCapsuleRevealed(capsule: Capsule, nowIso: string): boolean {
  if (capsule.status === 'draft') return true;
  if (capsule.status === 'opened') return true;
  return isoDay(nowIso) >= isoDay(capsule.openOn);
}

export function visibleCapsuleCaption(
  capsule: Capsule,
  item: CapsuleItem,
  nowIso: string,
): string | null {
  if (!isCapsuleRevealed(capsule, nowIso)) {
    return null;
  }
  return item.caption;
}

export function itemQuarterForCapsule(
  item: CapsuleItem,
  eventById: Map<string, CommunityEvent>,
  contributionById: Map<string, Contribution>,
): 1 | 2 | 3 | 4 | null {
  if (item.kind === 'event' && item.refId) {
    const ev = eventById.get(item.refId);
    return ev ? quarterOf(ev.on) : null;
  }
  if (item.kind === 'contribution' && item.refId) {
    const c = contributionById.get(item.refId);
    return c ? quarterOf(c.on) : null;
  }
  // Check if caption explicitly mentions Q1..Q4
  const match = /\bQ([1-4])\b/i.exec(item.caption);
  if (match) return Number(match[1]) as 1 | 2 | 3 | 4;
  return null;
}

export function validateCapsuleForSeal(
  items: CapsuleItem[],
  events: CommunityEvent[],
  contributions: Contribution[],
): CapsuleValidation {
  const eventById = new Map(events.map((e) => [e.id, e]));
  const contributionById = new Map(contributions.map((c) => [c.id, c]));
  const reasons: string[] = [];

  if (items.length === 0) {
    reasons.push('Add at least 4 highlights (one from each quarter) before sealing.');
  }
  if (items.length > CAPSULE_MAX_ITEMS) {
    reasons.push(`Capsule holds at most ${CAPSULE_MAX_ITEMS} items (currently ${items.length}).`);
  }

  const quartersSet = new Set<1 | 2 | 3 | 4>();
  const kindCounts: Record<CapsuleItemKind, number> = {
    event: 0,
    contribution: 0,
    quote: 0,
    number: 0,
  };

  for (const it of items) {
    kindCounts[it.kind] += 1;
    const q = itemQuarterForCapsule(it, eventById, contributionById);
    if (q) quartersSet.add(q);

    if (it.kind === 'contribution' && it.refId) {
      const c = contributionById.get(it.refId);
      if (c && !c.namedOk) {
        reasons.push(`Item #${it.position} references a contributor without named consent.`);
      }
    }
  }

  const allQuarters: (1 | 2 | 3 | 4)[] = [1, 2, 3, 4];
  const quartersCovered = allQuarters.filter((q) => quartersSet.has(q));
  const missingQuarters = allQuarters.filter((q) => !quartersSet.has(q));

  if (missingQuarters.length > 0) {
    reasons.push(
      `Include at least one highlight from each quarter (missing ${missingQuarters.map((q) => `Q${q}`).join(', ')}).`,
    );
  }

  const total = items.length || 1;
  const kindShares: Record<CapsuleItemKind, number> = {
    event: kindCounts.event / total,
    contribution: kindCounts.contribution / total,
    quote: kindCounts.quote / total,
    number: kindCounts.number / total,
  };

  if (items.length > 0) {
    for (const [kind, share] of Object.entries(kindShares) as [CapsuleItemKind, number][]) {
      if (share > CAPSULE_MAX_KIND_SHARE + 1e-9) {
        reasons.push(
          `Kind "${kind}" is ${Math.round(share * 100)}% of the capsule (max ${Math.round(CAPSULE_MAX_KIND_SHARE * 100)}%).`,
        );
      }
    }
  }

  return {
    ok: reasons.length === 0,
    reasons,
    quartersCovered,
    missingQuarters,
    kindShares,
  };
}

// ── Coastline visual metrics: overlap sight-lines & fog months ───────────────

export interface EventOverlapLink {
  fromEventId: string;
  toEventId: string;
  sharedCount: number;
}

export function computeEventOverlaps(
  events: CommunityEvent[],
  attendance: Attendance[],
): EventOverlapLink[] {
  const ordered = [...events].sort((a, b) => a.on.localeCompare(b.on));
  const membersByEvent = new Map<string, Set<string>>();
  for (const ev of ordered) membersByEvent.set(ev.id, new Set());
  for (const a of attendance) {
    membersByEvent.get(a.eventId)?.add(a.memberKey);
  }

  const links: EventOverlapLink[] = [];
  // Connect adjacent and near-adjacent events (within 2 steps) that share >= 3 attendees
  for (let i = 0; i < ordered.length; i++) {
    const setA = membersByEvent.get(ordered[i].id)!;
    for (let j = i + 1; j < Math.min(ordered.length, i + 3); j++) {
      const setB = membersByEvent.get(ordered[j].id)!;
      let shared = 0;
      for (const m of setA) {
        if (setB.has(m)) shared++;
      }
      if (shared >= 3) {
        links.push({
          fromEventId: ordered[i].id,
          toEventId: ordered[j].id,
          sharedCount: shared,
        });
      }
    }
  }
  return links;
}

export function computeFogMonths(events: CommunityEvent[]): number[] {
  const active = new Set(events.map((e) => monthIndex(e.on)));
  const fog: number[] = [];
  for (let m = 0; m < 12; m++) {
    if (!active.has(m)) fog.push(m);
  }
  return fog;
}

// ── Contributions CSV parser (Buoys tool) ────────────────────────────────────

export interface CsvContributionRow {
  line: number;
  memberKey: string;
  kind: ContributionKind;
  on: string;
  title: string | null;
  namedOk: boolean;
  memberName: string | null;
}

export interface CsvRowError {
  line: number;
  message: string;
  raw: string;
}

export function parseContributionsCsv(text: string): {
  rows: CsvContributionRow[];
  errors: CsvRowError[];
} {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return { rows: [], errors: [] };

  const headerCols = lines[0].split(',').map((c) => c.trim().toLowerCase());
  const hasHeader = headerCols.includes('memberkey') && headerCols.includes('kind');
  const startIdx = hasHeader ? 1 : 0;

  const rows: CsvContributionRow[] = [];
  const errors: CsvRowError[] = [];
  const validKinds = new Set<string>(CONTRIBUTION_KINDS);

  for (let i = startIdx; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];
    const parts = raw.split(',').map((p) => p.trim());
    if (parts.length < 5) {
      errors.push({
        line: lineNum,
        message: 'Expected 5 columns: memberKey,kind,on,title,namedOk',
        raw,
      });
      continue;
    }

    const [memberKey, kindRaw, onRaw, titleRaw, namedOkRaw, memberNameRaw] = parts;
    if (!memberKey || memberKey.length > 40) {
      errors.push({ line: lineNum, message: 'memberKey must be 1–40 characters', raw });
      continue;
    }
    if (!validKinds.has(kindRaw)) {
      errors.push({
        line: lineNum,
        message: `Unknown kind "${kindRaw}" (expected ${CONTRIBUTION_KINDS.join(', ')})`,
        raw,
      });
      continue;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(onRaw) || Number.isNaN(Date.parse(onRaw + 'T00:00:00Z'))) {
      errors.push({ line: lineNum, message: `Invalid date "${onRaw}" (use YYYY-MM-DD)`, raw });
      continue;
    }
    const namedLower = namedOkRaw.toLowerCase();
    if (!['true', 'false', '1', '0', 'yes', 'no'].includes(namedLower)) {
      errors.push({
        line: lineNum,
        message: `Invalid namedOk "${namedOkRaw}" (use true or false)`,
        raw,
      });
      continue;
    }
    if (titleRaw.length > 100) {
      errors.push({ line: lineNum, message: 'title exceeds 100 characters', raw });
      continue;
    }

    const namedOk = namedLower === 'true' || namedLower === '1' || namedLower === 'yes';
    rows.push({
      line: lineNum,
      memberKey,
      kind: kindRaw as ContributionKind,
      on: `${onRaw}T12:00:00.000Z`,
      title: titleRaw || null,
      namedOk,
      memberName: memberNameRaw?.trim() || null,
    });
  }

  return { rows, errors };
}
