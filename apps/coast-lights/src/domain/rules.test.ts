import { describe, expect, it } from 'vitest';

import type { Attendance, Capsule, CapsuleItem, CommunityEvent, Contribution } from '../model';
import { ANONYMOUS_LABEL, CONTRIBUTION_WEIGHTS, OVERBOOK_MAX } from './config';
import {
  computeEventOverlaps,
  computeFogMonths,
  computeRetention,
  displayContributorName,
  formatMedianNoShow,
  formatRetentionCohort,
  mergeSmallGroups,
  noShowRate,
  parseContributionsCsv,
  scoreContributions,
  suggestedRegistrationCap,
  validateCapsuleForSeal,
  visibleCapsuleCaption,
} from './rules';

describe('Rule 1: No-show planning', () => {
  it('computes no-show rate and format median accurately', () => {
    const events: CommunityEvent[] = [
      { id: 'e1', title: 'Meetup 1', on: '2026-01-15T18:00:00Z', kind: 'meetup', format: 'in_person', capacity: 80, registered: 100, attended: 80, newcomers: 20, organiserSub: 'u1' },
      { id: 'e2', title: 'Meetup 2', on: '2026-02-15T18:00:00Z', kind: 'meetup', format: 'in_person', capacity: 80, registered: 100, attended: 90, newcomers: 15, organiserSub: 'u1' },
      { id: 'e3', title: 'Meetup 3', on: '2026-03-15T18:00:00Z', kind: 'meetup', format: 'in_person', capacity: 80, registered: 100, attended: 70, newcomers: 25, organiserSub: 'u1' },
      { id: 'e4', title: 'Webinar 1', on: '2026-04-15T18:00:00Z', kind: 'webinar', format: 'online', capacity: 200, registered: 200, attended: 100, newcomers: 40, organiserSub: 'u1' },
    ];
    expect(noShowRate(100, 80)).toBeCloseTo(0.2, 6);
    expect(noShowRate(0, 0)).toBe(0);
    // in_person rates: 0.1, 0.2, 0.3 -> median 0.2
    expect(formatMedianNoShow(events, 'in_person')).toBeCloseTo(0.2, 6);
    // online rate: 0.5
    expect(formatMedianNoShow(events, 'online')).toBeCloseTo(0.5, 6);
  });

  it('AC1: suggested registration cap equals capacity / (1 - median no-show) and never exceeds 1.25x capacity', () => {
    // 10% no-show -> 100 / 0.9 = 111.111... (< 125)
    expect(suggestedRegistrationCap(100, 0.1)).toBeCloseTo(100 / 0.9, 6);
    // 20% no-show -> 100 / 0.8 = 125 (exact boundary)
    expect(suggestedRegistrationCap(100, 0.2)).toBeCloseTo(125, 6);
    // 45% no-show -> raw 181.8, capped at 1.25 * 100 = 125
    expect(suggestedRegistrationCap(100, 0.45)).toBe(100 * OVERBOOK_MAX);
    expect(suggestedRegistrationCap(80, 0.5)).toBe(100);
  });
});

describe('Rule 2: Retention', () => {
  it('AC2: a cohort of 4 shows "too small"; a cohort of 5 shows a percentage', () => {
    const four = formatRetentionCohort('Hybrid', 4, 2);
    expect(four.rate).toBeNull();
    expect(four.display).toBe('too small');

    const five = formatRetentionCohort('Hybrid', 5, 3);
    expect(five.rate).toBeCloseTo(0.6, 6);
    expect(five.display).toBe('60%');
  });

  it('counts first-half newcomers who attend or contribute in the second half', () => {
    const events: CommunityEvent[] = [
      { id: 'e1', title: 'Spring Meetup', on: '2026-02-10T18:00:00Z', kind: 'meetup', format: 'in_person', capacity: 50, registered: 50, attended: 40, newcomers: 5, organiserSub: 'u1' },
      { id: 'e2', title: 'Autumn Meetup', on: '2026-09-10T18:00:00Z', kind: 'meetup', format: 'in_person', capacity: 50, registered: 50, attended: 40, newcomers: 2, organiserSub: 'u1' },
    ];
    const attendance: Attendance[] = [
      { id: 'a1', eventId: 'e1', memberKey: 'm1', firstSeen: true },
      { id: 'a2', eventId: 'e1', memberKey: 'm2', firstSeen: true },
      { id: 'a3', eventId: 'e1', memberKey: 'm3', firstSeen: true },
      { id: 'a4', eventId: 'e1', memberKey: 'm4', firstSeen: true },
      { id: 'a5', eventId: 'e1', memberKey: 'm5', firstSeen: true },
      { id: 'a6', eventId: 'e2', memberKey: 'm1', firstSeen: false },
      { id: 'a7', eventId: 'e2', memberKey: 'm2', firstSeen: false },
    ];
    const contributions: Contribution[] = [
      { id: 'c1', memberKey: 'm3', memberName: null, namedOk: false, kind: 'answer', on: '2026-10-02T12:00:00Z', title: 'Help', importedBySub: 'u1' },
    ];
    const res = computeRetention(events, attendance, contributions);
    // 3 of 5 returned (m1, m2 via attendance, m3 via contribution)
    expect(res.overall.cohortSize).toBe(5);
    expect(res.overall.returnedCount).toBe(3);
    expect(res.overall.display).toBe('60%');
  });
});

describe('Rule 3: Contribution points & concentration', () => {
  it('AC3: a member 4th answer in a month earns 0.8^3 of the base weight', () => {
    const contributions: Contribution[] = [1, 2, 3, 4].map((day) => ({
      id: `c${day}`,
      memberKey: 'm1',
      memberName: 'Ada',
      namedOk: true,
      kind: 'answer',
      on: `2026-05-0${day}T12:00:00Z`,
      title: `Answer ${day}`,
      importedBySub: 'u1',
    }));
    const { scored } = scoreContributions(contributions);
    expect(scored[0].points).toBeCloseTo(CONTRIBUTION_WEIGHTS.answer * 1, 6);
    expect(scored[1].points).toBeCloseTo(CONTRIBUTION_WEIGHTS.answer * 0.8, 6);
    expect(scored[2].points).toBeCloseTo(CONTRIBUTION_WEIGHTS.answer * 0.64, 6);
    expect(scored[3].nthInMonth).toBe(4);
    expect(scored[3].points).toBeCloseTo(CONTRIBUTION_WEIGHTS.answer * Math.pow(0.8, 3), 6);
  });

  it('resets diminishing factor in a new calendar month and computes bus factor', () => {
    const contributions: Contribution[] = [
      { id: 'c1', memberKey: 'm1', memberName: 'A', namedOk: true, kind: 'talk', on: '2026-01-10T12:00:00Z', title: 'T1', importedBySub: 'u1' },
      { id: 'c2', memberKey: 'm1', memberName: 'A', namedOk: true, kind: 'talk', on: '2026-02-10T12:00:00Z', title: 'T2', importedBySub: 'u1' },
      { id: 'c3', memberKey: 'm2', memberName: 'B', namedOk: true, kind: 'blog', on: '2026-01-15T12:00:00Z', title: 'B1', importedBySub: 'u1' },
      { id: 'c4', memberKey: 'm3', memberName: null, namedOk: false, kind: 'answer', on: '2026-01-20T12:00:00Z', title: 'Q1', importedBySub: 'u1' },
    ];
    const { scored, concentration } = scoreContributions(contributions);
    // Both talks in different months get full weight 8
    expect(scored[0].points).toBe(8);
    expect(scored[3].points).toBe(8);
    // m1 has 16 / 22 (72.7%) -> bus factor = 1
    expect(concentration.busFactor).toBe(1);
    expect(concentration.top10Share).toBeCloseTo(16 / 22, 4);
  });
});

describe('Rule 4: Consent & small group merging', () => {
  it('AC4: masks contributor names when namedOk is false', () => {
    expect(displayContributorName('Jordan Lee', false)).toBe(ANONYMOUS_LABEL);
    expect(displayContributorName('Jordan Lee', true)).toBe('Jordan Lee');
    expect(displayContributorName(null, true)).toBe(ANONYMOUS_LABEL);
  });

  it('merges breakdown groups below MIN_GROUP (3) into "other"', () => {
    const merged = mergeSmallGroups([
      { key: 'meetup', label: 'Meetup', count: 10 },
      { key: 'hackathon', label: 'Hackathon', count: 2 },
      { key: 'office_hours', label: 'Office hours', count: 1 },
    ]);
    expect(merged.map((g) => [g.key, g.count])).toEqual([
      ['meetup', 10],
      ['other', 3],
    ]);
  });
});

describe('Rule 5: Capsule rules & soft lock', () => {
  const events: CommunityEvent[] = [
    { id: 'e1', title: 'Q1 Meetup', on: '2026-02-10T18:00:00Z', kind: 'meetup', format: 'in_person', capacity: 60, registered: 60, attended: 50, newcomers: 10, organiserSub: 'u1' },
    { id: 'e2', title: 'Q2 Workshop', on: '2026-05-10T18:00:00Z', kind: 'workshop', format: 'hybrid', capacity: 40, registered: 40, attended: 35, newcomers: 8, organiserSub: 'u1' },
    { id: 'e3', title: 'Q3 Talk', on: '2026-08-10T18:00:00Z', kind: 'conference_talk', format: 'online', capacity: 120, registered: 100, attended: 70, newcomers: 20, organiserSub: 'u1' },
    { id: 'e4', title: 'Q4 Hack', on: '2026-11-10T18:00:00Z', kind: 'hackathon', format: 'in_person', capacity: 50, registered: 50, attended: 45, newcomers: 12, organiserSub: 'u1' },
  ];
  const contributions: Contribution[] = [
    { id: 'c1', memberKey: 'm1', memberName: 'Nora', namedOk: true, kind: 'talk', on: '2026-05-15T12:00:00Z', title: 'Great talk', importedBySub: 'u1' },
    { id: 'c2', memberKey: 'm2', memberName: 'Secret', namedOk: false, kind: 'blog', on: '2026-08-15T12:00:00Z', title: 'Unconsented', importedBySub: 'u1' },
  ];

  it('validates quarter coverage, 40% kind cap, and consent', () => {
    const goodItems: CapsuleItem[] = [
      { id: 'i1', capsuleId: 'cap1', kind: 'event', refId: 'e1', caption: 'Q1 kickoff', position: 1, keeperSub: 'k1' },
      { id: 'i2', capsuleId: 'cap1', kind: 'contribution', refId: 'c1', caption: 'Nora talk', position: 2, keeperSub: 'k1' },
      { id: 'i3', capsuleId: 'cap1', kind: 'quote', refId: null, caption: 'Q3 member quote', position: 3, keeperSub: 'k1' },
      { id: 'i4', capsuleId: 'cap1', kind: 'number', refId: null, caption: 'Q4 record attendance', position: 4, keeperSub: 'k1' },
      { id: 'i5', capsuleId: 'cap1', kind: 'event', refId: 'e4', caption: 'Q4 hackathon finish', position: 5, keeperSub: 'k1' },
    ];
    expect(validateCapsuleForSeal(goodItems, events, contributions).ok).toBe(true);

    // Reject unconsented contribution
    const badConsent = [
      ...goodItems,
      { id: 'i6', capsuleId: 'cap1', kind: 'contribution' as const, refId: 'c2', caption: 'Unconsented', position: 6, keeperSub: 'k1' },
    ];
    const check = validateCapsuleForSeal(badConsent, events, contributions);
    expect(check.ok).toBe(false);
    expect(check.reasons.some((r) => r.includes('named consent'))).toBe(true);
  });

  it('AC5: hides captions of a sealed capsule before openOn and reveals them on/after openOn', () => {
    const sealed: Capsule = {
      id: 'cap1',
      year: 2026,
      title: '2026 Coast Lights Capsule',
      openOn: '2027-12-01T00:00:00.000Z',
      sealedOn: '2026-12-01T00:00:00.000Z',
      status: 'sealed',
      keeperSub: 'k1',
    };
    const item: CapsuleItem = {
      id: 'i1',
      capsuleId: 'cap1',
      kind: 'quote',
      refId: null,
      caption: 'Our quietest month taught us the most.',
      position: 1,
      keeperSub: 'k1',
    };
    expect(visibleCapsuleCaption(sealed, item, '2026-12-15T00:00:00.000Z')).toBeNull();
    expect(visibleCapsuleCaption(sealed, item, '2027-12-01T00:00:00.000Z')).toBe(item.caption);
  });
});

describe('CSV parser & coastline helpers', () => {
  it('parses valid CSV rows and flags row errors', () => {
    const csv = [
      'memberKey,kind,on,title,namedOk',
      'hash_a1,talk,2026-06-12,Fabric Lakehouse Patterns,true',
      'hash_b2,unknown_kind,2026-06-12,Bad Row,false',
      'hash_c3,answer,bad-date,Bad Date,true',
    ].join('\n');
    const res = parseContributionsCsv(csv);
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].kind).toBe('talk');
    expect(res.errors).toHaveLength(2);
  });

  it('computes overlap sight-lines and fog months', () => {
    const events: CommunityEvent[] = [
      { id: 'e1', title: 'Jan', on: '2026-01-10T18:00:00Z', kind: 'meetup', format: 'in_person', capacity: 50, registered: 40, attended: 35, newcomers: 10, organiserSub: 'u1' },
      { id: 'e2', title: 'Mar', on: '2026-03-10T18:00:00Z', kind: 'meetup', format: 'in_person', capacity: 50, registered: 40, attended: 35, newcomers: 10, organiserSub: 'u1' },
    ];
    const attendance: Attendance[] = [
      { id: '1', eventId: 'e1', memberKey: 'm1', firstSeen: true },
      { id: '2', eventId: 'e1', memberKey: 'm2', firstSeen: true },
      { id: '3', eventId: 'e1', memberKey: 'm3', firstSeen: true },
      { id: '4', eventId: 'e2', memberKey: 'm1', firstSeen: false },
      { id: '5', eventId: 'e2', memberKey: 'm2', firstSeen: false },
      { id: '6', eventId: 'e2', memberKey: 'm3', firstSeen: false },
    ];
    const links = computeEventOverlaps(events, attendance);
    expect(links).toEqual([{ fromEventId: 'e1', toEventId: 'e2', sharedCount: 3 }]);
    const fog = computeFogMonths(events);
    expect(fog).toContain(1); // February has no event
    expect(fog).not.toContain(0);
  });
});
