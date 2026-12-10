import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { categoryDescendants } from '@/modules/site/domain/categories'
import { categoryMembership } from '@/modules/site/server/categories'
import { publicationChecklist } from '@/modules/site/server/publication-checklist'
import { JOURNAL_HEALTH, postIssues } from '@/modules/journal/domain/journal'
import { editorialDayBounds, editorialDays, type EditorialScheduleFilter } from '@/modules/journal/domain/editorial-schedule'
import { tehranDay } from '@/shared/time/day'
import { reportCsv } from '@/shared/text/report-csv'

const LIMIT = 50

export async function editorialSchedule(now: Date, filter: EditorialScheduleFilter = { days: 14, page: 1 }) {
  const days = editorialDays(now, filter.days)
  const last = editorialDayBounds(days.at(-1)!).end
  const window = { status: 'PUBLISHED', publishedAt: { gt: now, lt: last } } satisfies Prisma.PostWhereInput
  const categories = await db.postCategory.findMany({ select: { id: true, parentId: true, name: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }] })
  const category = filter.category ? categoryMembership(categoryDescendants(categories, filter.category)) : undefined
  const where: Prisma.PostWhereInput = { AND: [window, { authorId: filter.author }, ...(category ? [category] : [])] }
  const forDay = (day: string): Prisma.PostWhereInput => {
    const bounds = editorialDayBounds(day)
    return { AND: [where, { publishedAt: { gte: bounds.start, lt: bounds.end } }] }
  }
  const [rows, dayCounts, authors] = await Promise.all([
    db.post.findMany({ where: filter.day ? forDay(filter.day) : where, orderBy: [{ publishedAt: 'asc' }, { id: 'asc' }],
      skip: (filter.page - 1) * LIMIT, take: LIMIT + 1,
      select: { id: true, slug: true, title: true, cover: true, excerpt: true, content: true, publishedAt: true, categoryId: true,
        _count: { select: { categories: true } }, author: { select: { name: true } } },
    }),
    Promise.all(days.map(day => db.post.count({ where: forDay(day) }))),
    db.post.groupBy({ where: { ...window, authorId: { not: null } }, by: ['authorId'], orderBy: { authorId: 'asc' }, take: 200 }),
  ])
  const authorIds = authors.flatMap(row => row.authorId ? [row.authorId] : [])
  if (filter.author && !authorIds.includes(filter.author)) authorIds.push(filter.author)
  const people = authorIds.length ? await db.user.findMany({ where: { id: { in: authorIds }, erasedAt: null },
    select: { id: true, name: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }] }) : []
  const selected = rows.slice(0, LIMIT)
  const checks = await publicationChecklist(selected.map(post => ({ ...post, path: `/blog/${post.slug}`, kind: 'post' })))
  const posts = selected.map(post => ({
    id: post.id, title: post.title, cover: post.cover, at: post.publishedAt.toISOString(), author: post.author?.name || '',
    day: tehranDay(post.publishedAt),
    issues: [...postIssues({ cover: post.cover, excerpt: post.excerpt, content: post.content, categories: post._count.categories + Number(!!post.categoryId) })
      .map(key => ({ key, label: JOURNAL_HEALTH[key] })), ...(checks.get(post.id) ?? [])],
  }))
  const byDay = new Map(days.map((day, index) => [day, { day, count: dayCounts[index], posts: [] as typeof posts }]))
  for (const post of posts) byDay.get(post.day)?.posts.push(post)
  const scheduledCount = filter.day ? byDay.get(filter.day)?.count ?? 0 : dayCounts.reduce((sum, count) => sum + count, 0)
  return { days: [...byDay.values()], scheduledCount, checkedCount: posts.length, limit: LIMIT,
    hasMore: rows.length > LIMIT, page: filter.page, categories: categories.map(({ id, name }) => ({ id, name })), authors: people,
    quality: posts.filter(post => post.issues.length).map(({ id, title, at, issues }) => ({ id, title, at, issues })),
  }
}

export function editorialScheduleCsv(report: Awaited<ReturnType<typeof editorialSchedule>>) {
  return reportCsv(['post_id', 'title', 'publish_at_utc', 'tehran_day', 'author', 'finding_count'],
    report.days.flatMap(day => day.posts.map(post => [post.id, post.title, post.at, day.day, post.author, post.issues.length])))
}
