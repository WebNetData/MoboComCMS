// Minimal GitHub Git Data API client used to apply code packages as a single
// commit. `fetch` is injected so the flow is testable without the network.

export interface GitTarget { token: string; repo: string; branch: string; apiBase?: string }
export interface GitFile { path: string; data: Buffer }
export type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string> }>
import type { GitApplyPlan } from './apply-operation'

export class GitApplyError extends Error {}
export class GitApplyBaseConflict extends GitApplyError {}

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const BRANCH = /^[A-Za-z0-9._/-]{1,100}$/

export function validGitTarget(target: Partial<GitTarget>): target is GitTarget {
  return !!target.token && !!target.repo && REPO.test(target.repo) && !!target.branch && BRANCH.test(target.branch) && !target.branch.includes('..')
}

function client(target: GitTarget, fetcher: FetchLike) {
  const base = (target.apiBase || 'https://api.github.com').replace(/\/+$/, '')
  return async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await fetcher(`${base}/repos/${target.repo}${path}`, {
      method,
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${target.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', 'User-Agent': 'MoboComCMS-packages' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new GitApplyError(`GitHub ${method} ${path.split('?')[0]} failed (${response.status})${detail ? `: ${detail.slice(0, 200)}` : ''}`)
    }
    return response.json() as Promise<T>
  }
}

/** Files currently under `directory` on the branch (used to import sources and to delete removed files). */
export async function listDirectory(target: GitTarget, directory: string, fetcher: FetchLike, expectedHead?: string) {
  const call = client(target, fetcher)
  const ref = await call<{ object: { sha: string } }>('GET', `/git/ref/heads/${target.branch}`)
  if (expectedHead && ref.object.sha !== expectedHead) throw new GitApplyBaseConflict('شاخه پس از ساخت ایزوله تغییر کرده است. ساخت را روی نسخهٔ تازه تکرار کنید.')
  const commit = await call<{ tree: { sha: string } }>('GET', `/git/commits/${ref.object.sha}`)
  const tree = await call<{ tree: { path: string; type: string; sha: string }[]; truncated?: boolean }>('GET', `/git/trees/${commit.tree.sha}?recursive=1`)
  if (tree.truncated) throw new GitApplyError('the repository tree is too large to list')
  const prefix = directory.replace(/\/?$/, '/')
  return { headSha: ref.object.sha, baseTree: commit.tree.sha, files: tree.tree.filter(item => item.type === 'blob' && item.path.startsWith(prefix)).map(item => ({ path: item.path, sha: item.sha })) }
}

export async function readBlob(target: GitTarget, sha: string, fetcher: FetchLike): Promise<Buffer> {
  const blob = await client(target, fetcher)<{ content: string; encoding: string }>('GET', `/git/blobs/${sha}`)
  return Buffer.from(blob.content, blob.encoding === 'base64' ? 'base64' : 'utf8')
}

/**
 * Replace everything under `directory` with `files` in one commit on the
 * branch. Files that exist there but are not in the package are deleted.
 * The ref update is a fast-forward, so a concurrent push makes it fail
 * instead of silently discarding someone else's work.
 */
export async function prepareDirectoryCommit(target: GitTarget, directory: string, files: GitFile[], message: string, fetcher: FetchLike, expectedHead?: string): Promise<GitApplyPlan> {
  const call = client(target, fetcher)
  const { headSha, baseTree, files: existing } = await listDirectory(target, directory, fetcher, expectedHead)
  const prefix = directory.replace(/\/?$/, '/')
  const wanted = new Set(files.map(file => prefix + file.path))
  const entries: { path: string; mode: '100644'; type: 'blob'; sha: string | null }[] = []
  for (const file of files) {
    const blob = await call<{ sha: string }>('POST', '/git/blobs', { content: file.data.toString('base64'), encoding: 'base64' })
    entries.push({ path: prefix + file.path, mode: '100644', type: 'blob', sha: blob.sha })
  }
  for (const file of existing) if (!wanted.has(file.path)) entries.push({ path: file.path, mode: '100644', type: 'blob', sha: null })
  const tree = await call<{ sha: string }>('POST', '/git/trees', { base_tree: baseTree, tree: entries })
  if (tree.sha === baseTree) return { head: headSha, commit: headSha, changed: false }
  const commit = await call<{ sha: string; html_url?: string }>('POST', '/git/commits', { message, tree: tree.sha, parents: [headSha] })
  return { head: headSha, commit: commit.sha, url: commit.html_url || `https://github.com/${target.repo}/commit/${commit.sha}`, changed: true }
}

/** Reconcile the recorded commit before retrying an uncertain branch update.
 * Never create a replacement commit or force over a concurrent push. */
export async function publishDirectoryCommit(target: GitTarget, plan: GitApplyPlan, fetcher: FetchLike) {
  const call = client(target, fetcher)
  const ref = await call<{ object: { sha: string } }>('GET', `/git/ref/heads/${target.branch}`)
  if (ref.object.sha === plan.commit) return
  if (ref.object.sha !== plan.head) {
    const comparison = await call<{ status: string }>('GET', `/compare/${plan.commit}...${ref.object.sha}`)
    if (comparison.status === 'ahead' || comparison.status === 'identical') return
    throw new GitApplyError('the branch changed concurrently; the recorded apply commit is not on this branch')
  }
  await call('PATCH', `/git/refs/heads/${target.branch}`, { sha: plan.commit, force: false })
}

/** A diverged ref cannot fast-forward to the old plan even if an old request
 * eventually arrives. At the old head, a lost update remains ambiguous. */
export async function assertGitPlanCancellable(target: GitTarget, plan: GitApplyPlan | undefined, fetcher: FetchLike) {
  if (!plan || !plan.changed) return
  const call = client(target, fetcher)
  const ref = await call<{ object: { sha: string } }>('GET', `/git/ref/heads/${target.branch}`)
  if (ref.object.sha === plan.commit) throw new GitApplyError('این commit ثبت شده است؛ عملیات را ادامه دهید. لغو، commit منتشرشده را برنمی‌گرداند')
  if (ref.object.sha !== plan.head) {
    const comparison = await call<{ status: string }>('GET', `/compare/${plan.commit}...${ref.object.sha}`)
    if (comparison.status === 'diverged') return
  }
  throw new GitApplyError('نتیجهٔ اعمال گیت برای لغو قطعی نیست؛ ابتدا وضعیت شاخه و commit ثبت‌شده را بررسی کنید')
}

export async function commitDirectory(target: GitTarget, directory: string, files: GitFile[], message: string, fetcher: FetchLike) {
  const plan = await prepareDirectoryCommit(target, directory, files, message, fetcher)
  // Existing one-shot API keeps its original call sequence for trusted callers.
  if (plan.changed) await client(target, fetcher)('PATCH', `/git/refs/heads/${target.branch}`, { sha: plan.commit, force: false })
  return { commit: plan.commit, url: plan.url, changed: plan.changed }
}
