import { date, entity, int, role, set, text, uuid } from '@microsoft/rayfin-core';

export type CapsuleStatus = 'draft' | 'sealed' | 'opened';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', {
  policy: (claims, item) => claims.sub.eq(item.keeperSub),
})
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.keeperSub),
  exclude: ['keeperSub'],
})
@role('authenticated', 'delete', {
  policy: (claims, item) => claims.sub.eq(item.keeperSub),
})
export class Capsule {
  @uuid()
  id!: string;

  @int()
  year!: number;

  @text({ max: 80 })
  title!: string;

  @date()
  openOn!: Date;

  @date({ optional: true })
  sealedOn?: Date;

  @set('draft', 'sealed', 'opened')
  status!: CapsuleStatus;

  @text({ max: 60 })
  keeperSub!: string;
}
