import type { TodayItem } from '@x10/shared/ui';

import { CAPSULE_MAX_ITEMS } from './config';
import type { CoastSnapshot } from './coast';

export type CoastLens = 'attendance' | 'newcomers' | 'format' | 'retention' | 'points';
export type CoastRole = 'keeper' | 'organiser' | 'viewer';

export interface CoastTodayItem extends TodayItem {
  targetLens: CoastLens;
  focusEventId: string | null;
  focusCapsule?: boolean;
}

export function buildTodayItems(
  snapshot: CoastSnapshot,
  role: CoastRole,
): CoastTodayItem[] {
  const items: CoastTodayItem[] = [];

  // 1. Events whose no-show rate exceeds format median by >= 10 points
  const highNoShows = snapshot.eventMetrics
    .filter((m) => m.isHighNoShow)
    .sort((a, b) => b.noShowExcess - a.noShowExcess);

  if (highNoShows.length > 0) {
    const worst = highNoShows[0];
    items.push({
      id: `noshow-${worst.event.id}`,
      severity: 'warn',
      title: `${worst.event.title} no-show ${Math.round(worst.noShowRate * 100)}%`,
      meta: `+${Math.round(worst.noShowExcess * 100)} pts above ${worst.event.format.replace('_', ' ')} median (${highNoShows.length} flagged)`,
      value: `${worst.event.attended}/${worst.event.registered}`,
      lens: 'Format',
      targetLens: 'format',
      focusEventId: worst.event.id,
    });
  }

  // 2. Cohorts too small to report (< 5)
  const smallCohorts = [
    ...snapshot.retention.byFormat,
    ...snapshot.retention.byQuarter,
  ].filter((c) => c.rate === null && c.cohortSize > 0);

  if (smallCohorts.length > 0) {
    const first = smallCohorts[0];
    items.push({
      id: `small-cohort-${first.label}`,
      severity: 'neutral',
      title: `${first.label} cohort too small to report`,
      meta: `${first.cohortSize} first-half newcomers (minimum 5 required for retention %)`,
      value: 'too small',
      lens: 'Retention',
      targetLens: 'retention',
      focusEventId: snapshot.eventMetrics[0]?.event.id ?? null,
    });
  } else {
    items.push({
      id: 'retention-overall',
      severity: 'ok',
      title: `First-half newcomer retention at ${snapshot.retention.overall.display}`,
      meta: `${snapshot.retention.overall.returnedCount} of ${snapshot.retention.overall.cohortSize} returned in H2`,
      value: snapshot.retention.overall.display,
      lens: 'Retention',
      targetLens: 'retention',
      focusEventId: snapshot.eventMetrics[Math.floor(snapshot.eventMetrics.length / 2)]?.event.id ?? null,
    });
  }

  // 3. Contributors not yet asked for consent
  if (snapshot.unconsentedContributors > 0) {
    items.push({
      id: 'consent-pending',
      severity: 'info',
      title: `${snapshot.unconsentedContributors} contributors without named consent`,
      meta: `Shown as "a member" everywhere; ${snapshot.consentedContributors} consented to be named`,
      value: `${snapshot.consentedContributors}/${snapshot.contributors.length}`,
      lens: 'Points',
      targetLens: 'points',
      focusEventId: null,
    });
  }

  // 4. Concentration / bus factor watch
  if (snapshot.concentration.busFactor > 0 && snapshot.concentration.busFactor <= 5) {
    items.push({
      id: 'bus-factor',
      severity: 'warn',
      title: `Bus factor is ${snapshot.concentration.busFactor} contributors`,
      meta: `Top 10% hold ${Math.round(snapshot.concentration.top10Share * 100)}% of weighted points`,
      value: `BF ${snapshot.concentration.busFactor}`,
      lens: 'Points',
      targetLens: 'points',
      focusEventId: null,
    });
  }

  // 5. Capsule slots still empty
  if (snapshot.capsule) {
    const remaining = Math.max(0, CAPSULE_MAX_ITEMS - snapshot.capsuleItems.length);
    const statusLabel =
      snapshot.capsule.status === 'sealed'
        ? `Sealed until ${snapshot.capsule.openOn.slice(0, 10)}`
        : snapshot.capsule.status === 'opened'
          ? 'Capsule opened'
          : `${remaining} capsule slots still open`;
    items.push({
      id: 'capsule-slots',
      severity: snapshot.capsule.status === 'sealed' ? 'ok' : 'info',
      title: statusLabel,
      meta:
        role === 'keeper'
          ? `${snapshot.capsuleItems.length}/${CAPSULE_MAX_ITEMS} highlights placed in Keeper's chest`
          : `${snapshot.capsuleItems.length} highlights chosen for ${snapshot.capsule.year}`,
      value: `${snapshot.capsuleItems.length}/${CAPSULE_MAX_ITEMS}`,
      lens: 'Attendance',
      targetLens: 'attendance',
      focusEventId: null,
      focusCapsule: true,
    });
  }

  return items.slice(0, 5);
}
