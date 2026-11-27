import { boolean, date, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

export type ContributionKind =
  | 'answer'
  | 'blog'
  | 'talk'
  | 'template'
  | 'bug_report'
  | 'translation'
  | 'mentoring';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', {
  policy: (claims, item) => claims.sub.eq(item.importedBySub),
})
@role('authenticated', 'update')
@role('authenticated', 'delete')
export class Contribution {
  @uuid()
  id!: string;

  @text({ max: 40 })
  memberKey!: string;

  @text({ max: 100, optional: true })
  memberName?: string;

  @boolean()
  namedOk!: boolean;

  @set('answer', 'blog', 'talk', 'template', 'bug_report', 'translation', 'mentoring')
  kind!: ContributionKind;

  @date()
  on!: Date;

  @text({ max: 100, optional: true })
  title?: string;

  @text({ max: 60 })
  importedBySub!: string;
}
