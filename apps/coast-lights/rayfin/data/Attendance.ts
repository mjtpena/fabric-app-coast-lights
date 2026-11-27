import { boolean, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create')
@role('authenticated', 'update')
@role('authenticated', 'delete')
export class Attendance {
  @uuid()
  id!: string;

  @uuid()
  eventId!: string;

  @text({ max: 40 })
  memberKey!: string;

  @boolean()
  firstSeen!: boolean;
}
