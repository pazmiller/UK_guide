import 'server-only';
import { contributionSubmissionSchema } from '@/lib/contributions/schema';
import { submissionRevision } from '@/lib/contributions/revision';
import { latestProductionEvidence, type ProductionReader } from './contributionPublication';
import { getContributionRepository, getContributionStage, githubRequest, memberReceiptFromIssue, type ContributionStage } from './githubApp';
import { memberWriter } from './memberSupabase';
import { memberReviewSnapshot } from './memberReviewSnapshot';

export const contributionColumns = 'receipt,verified,archived_revision,issue_number,type,intent,name,city,created_at';
type Row = {
  receipt: string; verified: boolean; archived_revision: number | null; issue_number: number | null;
  type: string; intent: string; name: string; city: string; created_at: string;
};

// A successful private Issue POST can outlive a lost response or a failed DB update.
async function recoverIssue(row: Row) {
  const since = encodeURIComponent(new Date(Date.parse(row.created_at) - 60_000).toISOString());
  const repo = getContributionRepository().fullName;
  const issues = await githubRequest<{number: number; body: string | null; pull_request?: unknown}[]>(
    `/repos/${repo}/issues?state=all&sort=created&direction=asc&since=${since}&per_page=100`);
  const found = issues.filter(issue => !issue.pull_request && memberReceiptFromIssue(issue.body) === row.receipt);
  if (found.length !== 1) return null;
  await memberWriter().from('member_contributions').update({issue_number: found[0].number})
    .eq('receipt', row.receipt).is('issue_number', null).throwOnError();
  return found[0].number;
}

export function productionReader(request?: Request): ProductionReader {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (request && process.env.VERCEL_ENV === 'production' && sha && /^[a-f0-9]{40}$/.test(sha)
    && new URL(request.url).hostname === process.env.MEMBER_PRODUCTION_HOST) {
    return async () => ({servingSha: sha});
  }
  let evidence: ReturnType<typeof latestProductionEvidence> | undefined;
  return () => evidence ??= latestProductionEvidence();
}

export async function syncMemberReview(row: Row, production: ProductionReader) {
  const {receipt, verified, archived_revision, ...item} = row;
  let stage: ContributionStage | 'unknown' = 'unknown';
  let refreshed = false;
  try {
    if (verified && !item.issue_number) item.issue_number = await recoverIssue(row);
    const issue = item.issue_number;
    if (archived_revision) stage = 'live';
    else if (issue) {
      stage = await getContributionStage(issue, production, verified ? async (raw, prUrl, issueReceipt) => {
        const submission = contributionSubmissionSchema.parse(raw);
        if (issueReceipt !== receipt || submission.type !== row.type || submission.intent !== row.intent) throw new Error('Receipt mismatch');
        const snapshot = memberReviewSnapshot(submission, issue, prUrl);
        await memberWriter().rpc('archive_member_review', {
          p_issue: issue, p_revision: submissionRevision(submission), ...snapshot,
        }).throwOnError();
        item.name = submission.name;
        item.city = submission.city;
        refreshed = true;
      } : undefined);
    }
  } catch {
    console.warn('[member-review-sync] Could not verify or archive issue', item.issue_number);
  }
  return {item: {...item, stage, receipt}, refreshed};
}

// Rotate through outstanding receipts on deployments. The member page also
// reconciles its own records even when GitHub misses a delivery.
export async function syncDeploymentReviews() {
  const db = memberWriter();
  const { data } = await db.from('member_contributions').select(contributionColumns)
    .eq('verified', true).is('archived_revision', null)
    .order('checked_at', {nullsFirst: true}).limit(20).throwOnError();
  if (!data.length) return;
  const production = productionReader();
  for (let i = 0; i < data.length; i += 4) {
    const batch = data.slice(i, i+4);
    await Promise.all(batch.map(row => syncMemberReview(row, production)));
    await db.from('member_contributions').update({checked_at: new Date().toISOString()})
      .in('receipt', batch.map(row => row.receipt)).throwOnError();
  }
}
