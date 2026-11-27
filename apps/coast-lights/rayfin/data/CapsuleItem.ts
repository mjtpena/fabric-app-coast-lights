import { entity, int, role, set, text, uuid } from '@microsoft/rayfin-core';

export type CapsuleItemKind = 'event' | 'contribution' | 'quote' | 'number';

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
export class CapsuleItem {
  @uuid()
  id!: string;

  @uuid()
  capsuleId!: string;

  @set('event', 'contribution', 'quote', 'number')
  kind!: CapsuleItemKind;

  @uuid({ optional: true })
  refId?: string;

  @text({ max: 200 })
  caption!: string;

  @int()
  position!: number;

  @text({ max: 60 })
  keeperSub!: string;
}
