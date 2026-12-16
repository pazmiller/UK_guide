import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { dispatchContributionWorkflow, getContributionRepository, githubRequest, parseSubmissionFromIssue } from '@/lib/server/githubApp';
import { invalidateManualReview } from '@/lib/server/manualContributionReview';
import { parseSubmissionBranch, submissionRevision } from '@/lib/contributions/revision';
import { syncDeploymentReviews } from '@/lib/server/memberReviewSync';

export const runtime = 'nodejs';

type PullRequestWebhook = {
  deployment?: { production_environment?: boolean; transient_environment?: boolean };
  deployment_status?: { state?: string };
  action?: string;
  repository?: { full_name?: string };
  pull_request?: {
    number?: number;
    merged?: boolean;
    head?: { ref?: string; sha?: string };
  };
};

function validSignature( body: string, signature: string | null )
{
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if ( !secret || !signature?.startsWith( 'sha256=' ) ) return false;
  const expected = `sha256=${createHmac( 'sha256', secret ).update( body ).digest( 'hex' )}`;
  const actualBuffer = Buffer.from( signature );
  const expectedBuffer = Buffer.from( expected );
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual( actualBuffer, expectedBuffer );
}

export async function POST( request: Request )
{
  const body = await request.text();
  if ( !validSignature( body, request.headers.get( 'x-hub-signature-256' ) ) )
  {
    return NextResponse.json( { error: 'Invalid webhook signature.' }, { status: 401 } );
  }

  const event = request.headers.get('x-github-event');
  if ( event !== 'pull_request' && event !== 'deployment_status' )
  {
    return NextResponse.json( { ignored: true } );
  }

  let payload: PullRequestWebhook;
  try
  {
    payload = JSON.parse( body ) as PullRequestWebhook;
  } catch
  {
    return NextResponse.json( { error: 'Invalid webhook payload.' }, { status: 400 } );
  }

  if (event === 'deployment_status') {
    if (!process.env.PUBLIC_GITHUB_REPOSITORY || payload.repository?.full_name !== process.env.PUBLIC_GITHUB_REPOSITORY ||
      !payload.deployment?.production_environment || payload.deployment.transient_environment ||
      payload.deployment_status?.state !== 'success') return NextResponse.json({ignored: true});
    try {
      await syncDeploymentReviews();
      return NextResponse.json({accepted: true});
    } catch {
      return NextResponse.json({error: 'Member sync unavailable.'}, {status: 503});
    }
  }
  const allowedActions = new Set( [ 'synchronize', 'reopened', 'closed' ] );
  const branch = payload.pull_request?.head?.ref ?? '';
  const branchMatch = parseSubmissionBranch( branch );
  if (
    !allowedActions.has( payload.action ?? '' )
    || payload.repository?.full_name !== process.env.PUBLIC_GITHUB_REPOSITORY
    || !branchMatch
  )
  {
    return NextResponse.json( { ignored: true } );
  }

  try
  {
    const issue = await githubRequest<{ body: string }>( `/repos/${getContributionRepository().fullName}/issues/${branchMatch.issueNumber}` );
    if ( submissionRevision( parseSubmissionFromIssue( issue.body ) ) !== branchMatch.revision ) return NextResponse.json( { ignored: true } );
    if ( payload.action === 'synchronize' || payload.action === 'reopened' ) {
      await invalidateManualReview( branchMatch.issueNumber, Number( payload.pull_request?.number ) );
    }
    await dispatchContributionWorkflow( payload.action === 'closed' ? 'content-pr-closed' : 'content-pr-updated', {
      issueNumber: branchMatch.issueNumber,
      submissionRevision: branchMatch.revision,
      branchName: branch,
      pullRequestNumber: payload.pull_request?.number,
      headSha: payload.pull_request?.head?.sha,
      merged: payload.pull_request?.merged === true,
    } );
    return NextResponse.json( { accepted: true } );
  } catch ( error )
  {
    console.error( '[api/github/webhook] Failed to dispatch private workflow.', error );
    return NextResponse.json( { error: 'Workflow dispatch failed.' }, { status: 503 } );
  }
}
