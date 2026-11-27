import { date, entity, int, role, set, text, uuid } from '@microsoft/rayfin-core';

export type EventKind =
  | 'meetup'
  | 'workshop'
  | 'hackathon'
  | 'webinar'
  | 'conference_talk'
  | 'office_hours';

export type EventFormat = 'in_person' | 'online' | 'hybrid';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', {
  policy: (claims, item) => claims.sub.eq(item.organiserSub),
})
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.organiserSub),
  exclude: ['organiserSub'],
})
@role('authenticated', 'delete', {
  policy: (claims, item) => claims.sub.eq(item.organiserSub),
})
export class CommunityEvent {
  @uuid()
  id!: string;

  @text({ min: 3, max: 100 })
  title!: string;

  @date()
  on!: Date;

  @set('meetup', 'workshop', 'hackathon', 'webinar', 'conference_talk', 'office_hours')
  kind!: EventKind;

  @set('in_person', 'online', 'hybrid')
  format!: EventFormat;

  @int({ optional: true })
  capacity?: number;

  @int()
  registered!: number;

  @int()
  attended!: number;

  @int()
  newcomers!: number;

  @text({ max: 60 })
  organiserSub!: string;
}
