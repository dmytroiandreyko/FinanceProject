import 'server-only'
import { db } from './db.ts'

export type ReviewVerdict = 'RECOMMEND' | 'CONDITIONAL' | 'REJECT'

export interface ProjectReview {
  id: string
  authorId: string
  authorName: string
  verdict: ReviewVerdict
  text: string
  /** NPV at the time of writing */
  npv: number
  updatedAt: Date
}

/** Analysts' conclusions on a project, newest first */
export async function loadReviews(projectId: string): Promise<ProjectReview[]> {
  const rows = await db.review.findMany({
    where: { projectId },
    include: { author: { select: { name: true } } },
    orderBy: { updatedAt: 'desc' },
  })
  return rows.map((r) => ({
    id: r.id,
    authorId: r.authorId,
    authorName: r.author.name,
    verdict: r.verdict,
    text: r.text,
    npv: Number(r.npv),
    updatedAt: r.updatedAt,
  }))
}

/**
 * Latest verdict per project for the project cards.
 * authorId limits it to one analyst's own reviews.
 */
export async function latestVerdicts(projectIds: string[], authorId?: string): Promise<Map<string, ReviewVerdict>> {
  const rows = await db.review.findMany({
    where: { projectId: { in: projectIds }, ...(authorId ? { authorId } : {}) },
    orderBy: { updatedAt: 'desc' },
    select: { projectId: true, verdict: true },
  })
  const out = new Map<string, ReviewVerdict>()
  for (const r of rows) if (!out.has(r.projectId)) out.set(r.projectId, r.verdict)
  return out
}
