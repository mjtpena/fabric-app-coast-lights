import type { DataStore } from '@x10/shared/data';
import type { SeedContext } from '@x10/shared/runtime';

import type { Contribution, ContributionKind, EventFormat, EventKind, Schema } from './model';

/** Deterministic PRNG (Mulberry32) so seed is reproducible across runs and screenshots. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isoDate(year: number, month1: number, day: number, hour = 18): string {
  const m = String(month1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  const h = String(hour).padStart(2, '0');
  return `${year}-${m}-${d}T${h}:00:00.000Z`;
}

interface EventSpec {
  title: string;
  month: number; // 1..12 (July intentionally empty for fog bank)
  day: number;
  kind: EventKind;
  format: EventFormat;
  capacity: number;
  registered: number;
  attended: number;
  newcomers: number;
}

/**
 * 22 events across 3 formats:
 * - 12 in_person (incl. 2 hackathons), 5 online, 5 hybrid
 * - Total attended = 1,100 (matches 1,100 attendance rows!)
 * - July (month 7) has 0 events so the coastline displays a real fog bank.
 * - First-half (Jan–Jun) newcomers sum to 90 (first-half cohort = 90; hybrid H1 cohort = 4 -> "too small"!).
 */
const EVENT_SPECS: EventSpec[] = [
  { title: 'Winter Harbour Kickoff', month: 1, day: 14, kind: 'meetup', format: 'in_person', capacity: 60, registered: 66, attended: 54, newcomers: 14 },
  { title: 'Lakehouse Schema Clinic', month: 1, day: 29, kind: 'office_hours', format: 'online', capacity: 80, registered: 74, attended: 46, newcomers: 10 },
  { title: 'Semantic Model Tuning', month: 2, day: 11, kind: 'workshop', format: 'in_person', capacity: 55, registered: 58, attended: 48, newcomers: 9 },
  { title: 'DAX Patterns Live Q&A', month: 2, day: 25, kind: 'webinar', format: 'online', capacity: 110, registered: 102, attended: 64, newcomers: 11 },
  { title: 'Spring Coastal Hackathon', month: 3, day: 14, kind: 'hackathon', format: 'in_person', capacity: 70, registered: 76, attended: 64, newcomers: 10 },
  { title: 'Notebook CI/CD Walkthrough', month: 3, day: 27, kind: 'meetup', format: 'in_person', capacity: 50, registered: 52, attended: 42, newcomers: 6 },
  { title: 'Direct Lake Deep Dive', month: 4, day: 9, kind: 'workshop', format: 'in_person', capacity: 60, registered: 68, attended: 52, newcomers: 8 },
  { title: 'Real-Time KQL Studio', month: 4, day: 23, kind: 'webinar', format: 'online', capacity: 90, registered: 88, attended: 40, newcomers: 7 }, // high no-show (55% vs ~38% online median)
  { title: 'Hybrid Lightning Talks', month: 5, day: 12, kind: 'conference_talk', format: 'hybrid', capacity: 50, registered: 48, attended: 36, newcomers: 4 }, // H1 hybrid cohort = 4 -> "too small"!
  { title: 'Data Pipelines Roundtable', month: 5, day: 28, kind: 'meetup', format: 'in_person', capacity: 55, registered: 62, attended: 48, newcomers: 6 },
  { title: 'Midyear Governance Clinic', month: 6, day: 17, kind: 'office_hours', format: 'online', capacity: 80, registered: 76, attended: 46, newcomers: 5 },
  // July (month 7) intentionally empty -> coastal fog bank!
  { title: 'Late Summer Harbour Meetup', month: 8, day: 13, kind: 'meetup', format: 'in_person', capacity: 60, registered: 65, attended: 52, newcomers: 8 },
  { title: 'Warehouse Indexing Lab', month: 8, day: 27, kind: 'workshop', format: 'hybrid', capacity: 60, registered: 64, attended: 46, newcomers: 7 },
  { title: 'RLS & Security Review', month: 9, day: 10, kind: 'meetup', format: 'in_person', capacity: 55, registered: 72, attended: 44, newcomers: 6 }, // high no-show (39% vs ~19% in-person median)
  { title: 'Fabric Apps Architecture', month: 9, day: 24, kind: 'conference_talk', format: 'hybrid', capacity: 70, registered: 70, attended: 54, newcomers: 9 },
  { title: 'Eventhouse Telemetry Lab', month: 10, day: 8, kind: 'workshop', format: 'in_person', capacity: 55, registered: 58, attended: 48, newcomers: 7 },
  { title: 'Autumn Migration Webinar', month: 10, day: 22, kind: 'webinar', format: 'online', capacity: 100, registered: 94, attended: 58, newcomers: 9 },
  { title: 'Data Activator & Alerts', month: 11, day: 5, kind: 'meetup', format: 'hybrid', capacity: 60, registered: 60, attended: 46, newcomers: 6 },
  { title: 'Autumn Beacon Hackathon', month: 11, day: 15, kind: 'hackathon', format: 'in_person', capacity: 75, registered: 80, attended: 68, newcomers: 11 },
  { title: 'Query Folding Masterclass', month: 11, day: 26, kind: 'workshop', format: 'in_person', capacity: 55, registered: 58, attended: 48, newcomers: 5 },
  { title: 'Year-End Show & Tell', month: 12, day: 4, kind: 'conference_talk', format: 'hybrid', capacity: 65, registered: 66, attended: 50, newcomers: 6 },
  { title: 'Solstice Harbour Finale', month: 12, day: 12, kind: 'meetup', format: 'in_person', capacity: 60, registered: 56, attended: 46, newcomers: 4 },
];
// Sum of attended: 54+46+48+64+64+42+52+40+36+48+46 + 52+46+44+54+48+58+46+68+48+50+46 = 1100!
// Sum of H1 newcomers (events 0..10): 14+10+9+11+10+6+8+7+4+6+5 = 90!

const CONSENTED_MEMBERS: { key: string; name: string }[] = [
  { key: 'mbr_001', name: 'Nora Lindholm' },
  { key: 'mbr_002', name: 'Devon Patel' },
  { key: 'mbr_003', name: 'Mei-Ling Zhou' },
  { key: 'mbr_004', name: 'Tomasz Kowalski' },
  { key: 'mbr_005', name: 'Amara Mensah' },
  { key: 'mbr_006', name: 'Henrik Solberg' },
  { key: 'mbr_007', name: 'Sofia Castellanos' },
  { key: 'mbr_008', name: 'Priya Nair' },
  { key: 'mbr_009', name: 'Callum MacLeod' },
];

const CONTRIBUTION_TITLES: Record<ContributionKind, string[]> = {
  talk: ['Direct Lake at Scale', 'Zero-Downtime Migrations', 'Partitioning Playbook', 'Eventhouse Live Demo'],
  blog: ['Notes on Semantic Link', 'Delta Table Compaction', 'Cost Guardrails Guide', 'RLS Testing Checklist'],
  template: ['Starter Lakehouse Repo', 'DAB Policy Template', 'KQL Alert Pack', 'CI Workflow Blueprint'],
  mentoring: ['Newcomer Pairing Session', 'Hackathon Table Mentor', 'Office Hours Follow-up'],
  translation: ['Spanish Docs Glossary', 'Nordic Quickstart Notes', 'French Workshop Deck'],
  bug_report: ['Cursor Paging Edge Case', 'Schema Drift Repro', 'Gateway Timeout Trace'],
  answer: ['DAX Context Question', 'Pipeline Trigger Fix', 'Notebook Env Answer', 'SQL Endpoint Tip'],
};

/** Fictional, generic seed data. Dates are computed from ctx.now. Runs once (runSeed checks a marker row). */
export async function seed(store: DataStore<Schema>, ctx: SeedContext): Promise<void> {
  const keeper = ctx.people[0];
  const organiser = ctx.people[1] ?? keeper;
  const rng = mulberry32(20261210);

  const nowDate = new Date(ctx.now);
  const year = nowDate.getUTCFullYear();

  const eventRepo = store.repo('CommunityEvent');
  const attendanceRepo = store.repo('Attendance');
  const contribRepo = store.repo('Contribution');
  const capsuleRepo = store.repo('Capsule');
  const capsuleItemRepo = store.repo('CapsuleItem');

  // 1. Create 22 events
  const createdEvents = [];
  for (let i = 0; i < EVENT_SPECS.length; i++) {
    const spec = EVENT_SPECS[i];
    const ev = await eventRepo.create({
      title: spec.title,
      on: isoDate(year, spec.month, spec.day),
      kind: spec.kind,
      format: spec.format,
      capacity: spec.capacity,
      registered: spec.registered,
      attended: spec.attended,
      newcomers: spec.newcomers,
      organiserSub: i % 3 === 0 ? keeper.sub : organiser.sub,
    });
    createdEvents.push(ev);
  }

  // 2. Create 1,100 attendance rows over 380 unique members (mbr_001 .. mbr_380)
  // - mbr_001 .. mbr_216 are returning regulars (seen prior year)
  // - mbr_217 .. mbr_306 (90 members) are first-half newcomers (firstSeen = true in H1)
  // - mbr_307 .. mbr_380 (74 members) are second-half newcomers (firstSeen = true in H2)
  // About 46% of H1 newcomers return in H2 so retention is realistic and sight-lines are rich.
  const memberKey = (n: number) => `mbr_${String(n).padStart(3, '0')}`;

  let h1NewCursor = 217;
  let h2NewCursor = 307;
  const h1NewcomersList: string[] = [];

  for (let ei = 0; ei < createdEvents.length; ei++) {
    const ev = createdEvents[ei];
    const spec = EVENT_SPECS[ei];
    const isH1 = spec.month <= 6;
    const picked = new Set<string>();

    // Add newcomers for this event
    for (let k = 0; k < spec.newcomers; k++) {
      let key: string;
      if (isH1) {
        key = memberKey(h1NewCursor++);
        h1NewcomersList.push(key);
      } else {
        key = memberKey(h2NewCursor++);
      }
      picked.add(key);
      await attendanceRepo.create({
        eventId: ev.id,
        memberKey: key,
        firstSeen: true,
      });
    }

    // Fill remaining attendees from returning regulars + returning H1 newcomers
    const remaining = spec.attended - spec.newcomers;
    for (let k = 0; k < remaining; k++) {
      let candidate = '';
      for (let tries = 0; tries < 25; tries++) {
        if (!isH1 && k < Math.floor(remaining * 0.22) && h1NewcomersList.length > 0) {
          // Pick from first 42 H1 newcomers so ~45% retain in H2
          const idx = Math.floor(rng() * Math.min(42, h1NewcomersList.length));
          candidate = h1NewcomersList[idx];
        } else {
          // Bias slightly toward active core (mbr_001..mbr_090) so adjacent events share strong sight-lines
          const pool = rng() < 0.55 ? 90 : 216;
          const idx = 1 + Math.floor(rng() * pool);
          candidate = memberKey(idx);
        }
        if (!picked.has(candidate)) break;
      }
      if (picked.has(candidate)) {
        for (let fallback = 1; fallback <= 216; fallback++) {
          const fk = memberKey(fallback);
          if (!picked.has(fk)) {
            candidate = fk;
            break;
          }
        }
      }
      picked.add(candidate);
      await attendanceRepo.create({
        eventId: ev.id,
        memberKey: candidate,
        firstSeen: false,
      });
    }
  }

  // 3. Create 310 contributions in all 7 kinds from 70 members (mbr_001..mbr_070),
  //    9 named-consent (mbr_001..mbr_009), with a concentration pattern where
  //    4 core members (mbr_001..mbr_004) hold ~51% of weighted points (bus factor = 4).
  const consentedByKey = new Map(CONSENTED_MEMBERS.map((m) => [m.key, m.name]));
  const createdContribs: Contribution[] = [];

  const createContrib = async (
    mIdx: number,
    kind: ContributionKind,
    month: number,
    day: number,
  ) => {
    const key = memberKey(mIdx);
    const namedOk = consentedByKey.has(key);
    const titles = CONTRIBUTION_TITLES[kind];
    const title = titles[(mIdx + month + day) % titles.length];
    const c = await contribRepo.create({
      memberKey: key,
      memberName: namedOk ? consentedByKey.get(key)! : `Member ${mIdx}`,
      namedOk,
      kind,
      on: isoDate(year, month, day, 12),
      title,
      importedBySub: organiser.sub,
    });
    createdContribs.push(c);
  };

  // Core 4 members (mbr_001..mbr_004): high-weight contributions spread across months -> ~51% of total points
  const coreSchedule: ContributionKind[] = [
    'talk', 'blog', 'template', 'mentoring', 'talk', 'blog', 'template', 'mentoring',
    'talk', 'blog', 'template', 'mentoring', 'answer', 'bug_report', 'translation',
  ];
  for (let mIdx = 1; mIdx <= 4; mIdx++) {
    for (let j = 0; j < 25; j++) {
      const kind = coreSchedule[j % coreSchedule.length];
      const month = (j % 12) + 1;
      const day = 3 + ((j * 5 + mIdx * 3) % 24);
      await createContrib(mIdx, kind, month, day);
    }
  }
  // That's 100 contributions from the top 4 (~400 pts total)

  // Remaining 66 members (mbr_005..mbr_070): 210 contributions across all 7 kinds (mostly answers, bug_reports, translations, some mentoring/templates/blogs)
  const tailKinds: ContributionKind[] = [
    'answer', 'answer', 'answer', 'answer',
    'bug_report', 'bug_report', 'translation',
    'mentoring', 'template', 'blog',
  ];
  // Guarantee every one of mbr_005..mbr_070 has at least 2 contributions (132), plus 78 more = 210 total
  for (let mIdx = 5; mIdx <= 70; mIdx++) {
    for (let k = 0; k < 2; k++) {
      const kind = tailKinds[(mIdx * 3 + k * 5) % tailKinds.length];
      const month = ((mIdx + k * 4) % 12) + 1;
      const day = 4 + ((mIdx * 7 + k * 11) % 22);
      await createContrib(mIdx, kind, month, day);
    }
  }
  for (let extra = 0; extra < 78; extra++) {
    const mIdx = 5 + (extra % 66);
    const kind = extra < 4 ? 'talk' : tailKinds[(extra * 3) % tailKinds.length];
    const month = (extra % 12) + 1;
    const day = 2 + ((extra * 9) % 25);
    await createContrib(mIdx, kind, month, day);
  }
  // Total contributions = 100 + 132 + 78 = 310!

  // 4. Draft time capsule opening in 12 months, pre-populated with 6 highlights across all 4 quarters
  const openDate = new Date(nowDate.getTime());
  openDate.setUTCFullYear(openDate.getUTCFullYear() + 1);
  const capsule = await capsuleRepo.create({
    year,
    title: `${year} Coast Lights Capsule`,
    openOn: openDate.toISOString(),
    sealedOn: null,
    status: 'draft',
    keeperSub: keeper.sub,
  });

  const q1Event = createdEvents[4]; // Spring Coastal Hackathon (Mar, Q1)
  const q2Contrib = createdContribs.find((c) => c.namedOk && Number(c.on.slice(5, 7)) >= 4 && Number(c.on.slice(5, 7)) <= 6) ?? createdContribs[0];
  const q3Contrib = createdContribs.find((c) => c.namedOk && Number(c.on.slice(5, 7)) >= 7 && Number(c.on.slice(5, 7)) <= 9) ?? createdContribs[1];
  const q4Event = createdEvents[18]; // Autumn Beacon Hackathon (Nov, Q4)

  const seedItems: { kind: 'event' | 'contribution' | 'quote' | 'number'; refId: string | null; caption: string }[] = [
    { kind: 'event', refId: q1Event.id, caption: 'Q1 highlight: 64 builders shipped live lakehouses at the Spring Coastal Hackathon.' },
    { kind: 'contribution', refId: q2Contrib.id, caption: `Q2 highlight: ${q2Contrib.memberName} shared "${q2Contrib.title}".` },
    { kind: 'contribution', refId: q3Contrib.id, caption: `Q3 highlight: ${q3Contrib.memberName} published "${q3Contrib.title}".` },
    { kind: 'quote', refId: null, caption: 'Q3 member note: "The quiet July break gave our organisers breathing room for autumn."' },
    { kind: 'number', refId: null, caption: 'Q4 milestone: 1,100 total attendances across 22 sessions and 380 unique community members.' },
    { kind: 'event', refId: q4Event.id, caption: 'Q4 highlight: Autumn Beacon Hackathon closed the season with 68 attendees.' },
  ];

  for (let i = 0; i < seedItems.length; i++) {
    await capsuleItemRepo.create({
      capsuleId: capsule.id,
      kind: seedItems[i].kind,
      refId: seedItems[i].refId,
      caption: seedItems[i].caption,
      position: i + 1,
      keeperSub: keeper.sub,
    });
  }
}
