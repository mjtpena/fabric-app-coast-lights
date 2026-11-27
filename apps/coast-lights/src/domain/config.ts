import type { ContributionKind, EventFormat, EventKind } from '../model';

/** Rule 1: Maximum overbooking multiplier for suggested registration cap. */
export const OVERBOOK_MAX = 1.25;

/** Rule 1 (Today alert): Percentage-point excess over format median no-show rate. */
export const NO_SHOW_ALERT_EXCESS = 0.1;

/** Rule 2: Minimum cohort size required before reporting a retention percentage. */
export const MIN_COHORT = 5;

/** Rule 3: Base contribution weights by kind. */
export const CONTRIBUTION_WEIGHTS: Record<ContributionKind, number> = {
  answer: 1,
  bug_report: 2,
  translation: 2,
  mentoring: 3,
  template: 4,
  blog: 5,
  talk: 8,
};

/** Rule 3: Diminishing multiplier per repeated item of the same kind in a calendar month. */
export const DIMINISHING_FACTOR = 0.8;

/** Rule 3: Share threshold for bus-factor calculation. */
export const BUS_FACTOR_SHARE = 0.5;

/** Rule 3: Top fraction of contributors for top-share concentration. */
export const TOP_CONTRIBUTION_FRACTION = 0.1;

/** Rule 4: Minimum breakdown group size; smaller groups merge into "other". */
export const MIN_GROUP = 3;

/** Rule 4: Anonymous display label for contributors without named consent. */
export const ANONYMOUS_LABEL = 'a member';

/** Rule 5: Maximum items allowed in a time capsule. */
export const CAPSULE_MAX_ITEMS = 24;

/** Rule 5: Maximum share of capsule items allowed for any single kind. */
export const CAPSULE_MAX_KIND_SHARE = 0.4;

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  meetup: 'Meetup',
  workshop: 'Workshop',
  hackathon: 'Hackathon',
  webinar: 'Webinar',
  conference_talk: 'Conference talk',
  office_hours: 'Office hours',
};

export const EVENT_FORMAT_LABELS: Record<EventFormat, string> = {
  in_person: 'In person',
  online: 'Online',
  hybrid: 'Hybrid',
};

export const CONTRIBUTION_KIND_LABELS: Record<ContributionKind, string> = {
  answer: 'Answer',
  bug_report: 'Bug report',
  translation: 'Translation',
  mentoring: 'Mentoring',
  template: 'Template',
  blog: 'Blog post',
  talk: 'Talk',
};
