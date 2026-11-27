import { AppMarker } from './AppMarker.js';
import { Attendance } from './Attendance.js';
import { Capsule } from './Capsule.js';
import { CapsuleItem } from './CapsuleItem.js';
import { CommunityEvent } from './CommunityEvent.js';
import { Contribution } from './Contribution.js';
import { Person } from './Person.js';

export type AppSchema = {
  Person: Person;
  AppMarker: AppMarker;
  CommunityEvent: CommunityEvent;
  Contribution: Contribution;
  Attendance: Attendance;
  Capsule: Capsule;
  CapsuleItem: CapsuleItem;
};

export const schema = [
  Person,
  AppMarker,
  CommunityEvent,
  Contribution,
  Attendance,
  Capsule,
  CapsuleItem,
];
