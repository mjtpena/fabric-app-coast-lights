# Coast Lights

A community year-in-review for user groups: events with real attendance maths, contribution points that resist farming, newcomer retention cohorts, consent-aware naming, and a time capsule of chosen highlights sealed until next year.

![Screenshot](apps/coast-lights/docs/screenshot.png)


## This repository

```text
apps/coast-lights/   the app: React + Vite frontend, Rayfin data model (rayfin/), tests, demo walkthrough
shared/         shared package (@x10/shared): data store, sign-in runtime, UI kit, charts
tools/          deploy, seed, SQL and secrets-check scripts
```

Quick start (no Fabric tenant needed, runs in demo mode with sample data):

```bash
npm install
npm run dev
```

## The problem

A user group's year-end post usually stops at "we had 22 events!". It cannot say whether newcomers came back, how many no-shows the venue should plan for, or whether four people carried half the load—and naming contributors without explicit consent creates real privacy risk.

Coast Lights enforces five transparent community reporting rules:
1. **No-show planning:** `cap = min(1.25 × capacity, capacity / (1 − median no-show))` per format.
2. **Retention:** share of first-half newcomers active again in the second half; cohorts below 5 display `"too small"`.
3. **Contribution points:** weighted by kind (`answer` 1, `bug_report` 2, `translation` 2, `mentoring` 3, `template` 4, `blog` 5, `talk` 8) × `0.8^(n−1)` per member per kind per month, plus bus factor and top-10% share.
4. **Consent & privacy:** a person is named only when `namedOk` is true (otherwise `"a member"`); breakdown groups under 3 merge into `"Other"`.
5. **Time capsule:** max 24 items, all 4 quarters represented, max 40% of any one kind, consented contributors only; soft-locked after sealing until `openOn`.

## What it looks like

The home screen is **the lit coastline**—a low-angle dusk sea view rendered in lazy-loaded Three.js (with a full interactive SVG coastline fallback via `?nowebgl` and reduced-motion support). Events stand as lighthouses from west to east whose tower height encodes attendance, beam brightness encodes newcomer share, sweep period encodes event cadence, and overhead sight-lines show attendee overlap across sessions; quiet months rest under coastal fog, offshore buoys show weighted contributions, and the Keeper's chest sits on the stone quay.

- **Lenses (`1`–`5`):** Attendance, Newcomers, Format, Retention, Points.
- **View as (`V`):** Keeper (admin), Organiser, Viewer.
- **Tools:** **Lamp room** (event logger + live registration cap), **Buoys** (CSV contribution import + consent-aware leaderboard), **Keeper's chest** (compose, validate, seal & open the time capsule), **Chart room** (printable annual summary), **About**.
- **Fallback:** `ViewToggle` switches to an accessible events table; `?nowebgl` renders the complete SVG coastline.

## Prerequisites

- Microsoft Fabric workspace on a capacity with the Fabric Apps workload enabled and Edit permission.
- Node.js 20+ (monorepo root dependencies installed).
- Optional guest accounts if external community co-organisers will sign in.

## Run locally

From the monorepo root:

```bash
npm install
npm --workspace @x10/coast-lights run dev
```

`npm run dev` starts demo mode on port `5352` with deterministic seed data and the persona switcher. To run against a live Fabric backend:

```bash
npm --workspace @x10/coast-lights run dev:fabric
```

## Deploy to Microsoft Fabric

```bash
cd apps/coast-lights
npx rayfin up --workspace-id <your-workspace-id>
```

## Seed and making an admin

After deploying:

```bash
npm --workspace @x10/coast-lights run seed:fabric -- --admin-email you@org.com
```

The user passed to `--admin-email` receives `isAdmin: true` in `Person` (the Keeper role).

## How it works

### Entities

| Entity | Purpose | Row-level security (Rayfin `@role`) |
| --- | --- | --- |
| `CommunityEvent` | Logged events with format, capacity, registered, attended, newcomers | Read: authenticated; Create/Update/Delete: `claims.sub.eq(item.organiserSub)` (`organiserSub` excluded on update) |
| `Contribution` | Imported member contributions with `namedOk` consent flag | Read: authenticated; Create: `claims.sub.eq(item.importedBySub)`; Update/Delete: Keeper (admin) in domain |
| `Attendance` | Salted `memberKey` attendance rows (`firstSeen`) | Read/Create: authenticated; Update/Delete: Keeper (admin) in domain |
| `Capsule` | Annual time capsule (`draft`, `sealed`, `opened`, `openOn`, `sealedOn`) | Read: authenticated; Create/Update/Delete: `claims.sub.eq(item.keeperSub)` |
| `CapsuleItem` | Highlights placed in a capsule (`event`, `contribution`, `quote`, `number`) | Read: authenticated; Create/Update/Delete: `claims.sub.eq(item.keeperSub)` |

### Enforced in domain (`src/domain/`)

- Admin-only actions (`sealCapsule`, `openCapsule`, `addCapsuleItem`, `removeCapsuleItem`, `updateMemberConsent`) throw `PermissionError` for non-admin actors.
- Sealed-capsule caption hiding and read-only lock before `openOn` are enforced in `src/domain/rules.ts` and `src/domain/coast.ts`.
- Consent masking (`displayContributorName`) ensures unconsented contributors never appear by name in the UI, printout, or capsule.

## Known limits

- The time capsule seal is a domain-level soft lock, not cryptographic encryption; a Keeper with direct database access could inspect raw `CapsuleItem` rows before `openOn`.
- Rayfin `@role` policies enforce row ownership (`organiserSub`, `keeperSub`, `importedBySub`); admin-only update/delete restrictions on `Contribution` and `Attendance` are enforced in the domain layer.
- `memberKey` hashes are assumed to be salted prior to or during import; the salt is never stored by the app.

## Later

- Optional export of the Chart room summary as Markdown for community newsletters.
- Multi-year coastline comparison slider to inspect retention trends across consecutive years.

## Gallery

- **Title:** `12 Days of Fabric Apps: Day 12.10 – Coast Lights`
- **Blurb:** Built for AI at Work, Coast Lights turns a user group's year-end recap from a vanity event count into an honest coastal chart. Every event stands as a lighthouse sized by attendance, with overhead sight-lines showing returning attendees, offshore buoys tracking diminishing-returns contribution points, and coastal fog marking quiet months. Organisers size venue caps from median no-shows, hide cohorts under five as too small, never name contributors without consent, and seal a four-quarter time capsule until next year.
- **Tags:** `Partner | 12 Days of Fabric Apps`

## License

MIT. See [LICENSE](LICENSE).
