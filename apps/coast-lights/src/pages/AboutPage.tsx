import { AppShell } from '@x10/shared/runtime';
import { Callout, Card, PageHeader, Section, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import {
  CAPSULE_MAX_ITEMS,
  CAPSULE_MAX_KIND_SHARE,
  CONTRIBUTION_KIND_LABELS,
  CONTRIBUTION_WEIGHTS,
  DIMINISHING_FACTOR,
  MIN_COHORT,
  MIN_GROUP,
  OVERBOOK_MAX,
} from '../domain/config';

export function AboutPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        <PageHeader
          title="About Coast Lights"
          subtitle="Honest community year-in-review: attendance maths, diminishing-returns points, retention, consent, and a sealed highlights capsule."
        />

        <Section title="How it works">
          <Card className="space-y-3 text-sm text-muted">
            <p>
              Coast Lights replaces vanity event counts with an interactive dusk coastline. Each
              event stands as a lighthouse from west (January) to east (December): tower height
              reflects attendance, beam brightness shows newcomer share, and fine sight-lines join
              sessions that shared attendees. Quiet months sit in coastal fog, offshore buoys mark
              weighted contributions, and the Keeper&apos;s chest on the quay holds the year&apos;s
              time capsule.
            </p>
            <p>
              Use <strong className="text-fg">Lamp room</strong> to log events and size registration
              caps, <strong className="text-fg">Buoys</strong> to import contributions CSV with
              consent-aware naming, <strong className="text-fg">Keeper&apos;s chest</strong> to
              compose and seal the capsule, and <strong className="text-fg">Chart room</strong> to
              print the annual summary.
            </p>
          </Card>
        </Section>

        <Section title="Rules and thresholds">
          <TableWrap>
            <Table>
              <thead>
                <Tr>
                  <Th>Rule</Th>
                  <Th>Threshold / Formula</Th>
                </Tr>
              </thead>
              <tbody>
                <Tr>
                  <Td className="font-medium text-fg">1. No-show planning</Td>
                  <Td>
                    <code className="font-mono text-xs">
                      cap = min({OVERBOOK_MAX} × capacity, capacity / (1 − median no-show))
                    </code>{' '}
                    per format.
                  </Td>
                </Tr>
                <Tr>
                  <Td className="font-medium text-fg">2. Retention cohort</Td>
                  <Td>
                    First-half newcomers active again in H2. Cohorts below{' '}
                    <span className="font-mono">{MIN_COHORT}</span> show &ldquo;too small&rdquo;.
                  </Td>
                </Tr>
                <Tr>
                  <Td className="font-medium text-fg">3. Contribution points</Td>
                  <Td>
                    Weights ({Object.entries(CONTRIBUTION_WEIGHTS)
                      .map(([k, v]) => `${CONTRIBUTION_KIND_LABELS[k as keyof typeof CONTRIBUTION_KIND_LABELS]} ${v}`)
                      .join(', ')}) ×{' '}
                    <code className="font-mono text-xs">{DIMINISHING_FACTOR}^(n−1)</code> per month.
                  </Td>
                </Tr>
                <Tr>
                  <Td className="font-medium text-fg">4. Consent &amp; privacy</Td>
                  <Td>
                    Members are named only when <code className="font-mono text-xs">namedOk = true</code>;
                    otherwise &ldquo;a member&rdquo;. Breakdown groups below{' '}
                    <span className="font-mono">{MIN_GROUP}</span> merge into &ldquo;Other&rdquo;.
                  </Td>
                </Tr>
                <Tr>
                  <Td className="font-medium text-fg">5. Time capsule</Td>
                  <Td>
                    Max <span className="font-mono">{CAPSULE_MAX_ITEMS}</span> items, all 4 quarters
                    represented, max <span className="font-mono">{Math.round(CAPSULE_MAX_KIND_SHARE * 100)}%</span>{' '}
                    per kind, consented contributors only. Soft-locked after sealing until open date.
                  </Td>
                </Tr>
              </tbody>
            </Table>
          </TableWrap>
        </Section>

        <Callout tone="neutral" title="Advisory note">
          Coast Lights supports community reporting and consent-aware stewardship; it is not legal,
          privacy, or compliance advice. The time capsule seal is a domain-level soft lock, not
          cryptographic encryption.
        </Callout>
      </div>
    </AppShell>
  );
}
