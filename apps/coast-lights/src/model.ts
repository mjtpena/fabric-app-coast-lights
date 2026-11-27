/**
 * App data types and runtime entity definitions. Keep these in step with rayfin/data/*.ts:
 * every field listed here must exist on the entity class with the matching decorator.
 * Dates are ISO strings in the app; optional fields are `| null`.
 */
import type { EntityDefs } from '@x10/shared/data';
import { AppMarkerDef, PersonDef, type AppMarker, type Person } from '@x10/shared/identity';

export type EventKind =
  | 'meetup'
  | 'workshop'
  | 'hackathon'
  | 'webinar'
  | 'conference_talk'
  | 'office_hours';

export type EventFormat = 'in_person' | 'online' | 'hybrid';

export type ContributionKind =
  | 'answer'
  | 'blog'
  | 'talk'
  | 'template'
  | 'bug_report'
  | 'translation'
  | 'mentoring';

export type CapsuleStatus = 'draft' | 'sealed' | 'opened';

export type CapsuleItemKind = 'event' | 'contribution' | 'quote' | 'number';

export const EVENT_KINDS: EventKind[] = [
  'meetup',
  'workshop',
  'hackathon',
  'webinar',
  'conference_talk',
  'office_hours',
];

export const EVENT_FORMATS: EventFormat[] = ['in_person', 'online', 'hybrid'];

export const CONTRIBUTION_KINDS: ContributionKind[] = [
  'answer',
  'bug_report',
  'translation',
  'mentoring',
  'template',
  'blog',
  'talk',
];

export const CAPSULE_ITEM_KINDS: CapsuleItemKind[] = [
  'event',
  'contribution',
  'quote',
  'number',
];

export const limits = {
  eventTitle: { min: 3, max: 100 },
  memberKey: { min: 1, max: 40 },
  memberName: { max: 100 },
  contributionTitle: { max: 100 },
  capsuleTitle: { min: 3, max: 80 },
  capsuleCaption: { min: 3, max: 200 },
} as const;

export interface CommunityEvent {
  id: string;
  title: string;
  on: string;
  kind: EventKind;
  format: EventFormat;
  capacity: number | null;
  registered: number;
  attended: number;
  newcomers: number;
  organiserSub: string;
}

export interface Contribution {
  id: string;
  memberKey: string;
  memberName: string | null;
  namedOk: boolean;
  kind: ContributionKind;
  on: string;
  title: string | null;
  importedBySub: string;
}

export interface Attendance {
  id: string;
  eventId: string;
  memberKey: string;
  firstSeen: boolean;
}

export interface Capsule {
  id: string;
  year: number;
  title: string;
  openOn: string;
  sealedOn: string | null;
  status: CapsuleStatus;
  keeperSub: string;
}

export interface CapsuleItem {
  id: string;
  capsuleId: string;
  kind: CapsuleItemKind;
  refId: string | null;
  caption: string;
  position: number;
  keeperSub: string;
}

export type Schema = {
  Person: Person;
  AppMarker: AppMarker;
  CommunityEvent: CommunityEvent;
  Contribution: Contribution;
  Attendance: Attendance;
  Capsule: Capsule;
  CapsuleItem: CapsuleItem;
};

export const defs: EntityDefs<Schema> = {
  Person: PersonDef,
  AppMarker: AppMarkerDef,
  CommunityEvent: {
    name: 'CommunityEvent',
    fields: {
      id: 'uuid',
      title: 'text',
      on: 'date',
      kind: 'set',
      format: 'set',
      capacity: 'int',
      registered: 'int',
      attended: 'int',
      newcomers: 'int',
      organiserSub: 'text',
    },
  },
  Contribution: {
    name: 'Contribution',
    fields: {
      id: 'uuid',
      memberKey: 'text',
      memberName: 'text',
      namedOk: 'bool',
      kind: 'set',
      on: 'date',
      title: 'text',
      importedBySub: 'text',
    },
  },
  Attendance: {
    name: 'Attendance',
    fields: {
      id: 'uuid',
      eventId: 'uuid',
      memberKey: 'text',
      firstSeen: 'bool',
    },
  },
  Capsule: {
    name: 'Capsule',
    fields: {
      id: 'uuid',
      year: 'int',
      title: 'text',
      openOn: 'date',
      sealedOn: 'date',
      status: 'set',
      keeperSub: 'text',
    },
  },
  CapsuleItem: {
    name: 'CapsuleItem',
    fields: {
      id: 'uuid',
      capsuleId: 'uuid',
      kind: 'set',
      refId: 'uuid',
      caption: 'text',
      position: 'int',
      keeperSub: 'text',
    },
  },
};
