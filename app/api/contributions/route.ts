import { NextRequest, NextResponse } from 'next/server';
import { contributionRequestSchema, contributionSubmissionSchema } from '@/lib/contributions/schema';
import { createContributionIssue } from '@/lib/server/githubApp';
import { getContributionEntries } from '@/lib/server/contributionEntries';
import { validateExistingEdit } from '@/lib/contributions/existing';
import { memberClientFor, memberWriter } from '@/lib/server/memberSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_REQUESTS = 5;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

function getClientId( request: NextRequest )
{
  return request.headers.get( 'x-forwarded-for' )?.split( ',' )[ 0 ]?.trim()
    || request.headers.get( 'x-real-ip' )?.trim()
    || request.headers.get( 'cf-connecting-ip' )?.trim()
    || 'anonymous';
}

function checkRateLimit( clientId: string )
{
  const now = Date.now();
  const existing = rateLimitStore.get( clientId );
  if ( !existing || existing.resetAt <= now )
  {
    rateLimitStore.set( clientId, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS } );
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if ( existing.count >= MAX_REQUESTS )
  {
    return { allowed: false, retryAfterSeconds: Math.ceil( ( existing.resetAt - now ) / 1000 ) };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export async function POST( request: NextRequest )
{
  const rateLimit = checkRateLimit( getClientId( request ) );
  if ( !rateLimit.allowed )
  {
    return NextResponse.json(
      { error: '投稿太频繁，请稍后再试。' },
      { status: 429, headers: { 'Retry-After': String( rateLimit.retryAfterSeconds ) } },
    );
  }

  let body: unknown;
  try
  {
    body = await request.json();
  } catch
  {
    return NextResponse.json( { error: '投稿格式不正确，请重新提交。' }, { status: 400 } );
  }

  const honeypot = typeof body === 'object' && body && 'website' in body ? String( body.website ?? '' ) : '';
  if ( honeypot.trim() ) return NextResponse.json( { message: '已进入待审核队列。' }, { status: 202 } );

  const parsed = contributionRequestSchema.safeParse( body );
  if ( !parsed.success )
  {
    return NextResponse.json( { error: parsed.error.issues[ 0 ]?.message ?? '请检查投稿内容。' }, { status: 400 } );
  }

  if ( ['restaurant', 'attraction'].includes( parsed.data.type ) && ['update', 'image'].includes( parsed.data.intent ) ) {
    try {
      const edit = parsed.data.existingEdit;
      if ( !edit ) throw new Error( '请先选择要修改的现有条目。' );
      const entry = ( await getContributionEntries() ).find( item => JSON.stringify( item.target ) === JSON.stringify( edit.target ) );
      if ( !entry ) throw new Error( '条目已变化或暂不支持自动编辑，请重新选择。' );
      validateExistingEdit( edit, entry, parsed.data.intent, parsed.data.type, parsed.data.region, parsed.data.name, parsed.data.city, parsed.data.imageKeys.length );
    } catch ( error ) {
      return NextResponse.json( { error: error instanceof Error ? error.message : '无法核对原资料，请稍后重试。' }, { status: 409 } );
    }
  } else if ( parsed.data.existingEdit ) return NextResponse.json( { error: '此操作不能包含条目修改。' }, { status: 400 } );

  const submission = contributionSubmissionSchema.parse( {
    ...parsed.data,
    revision: 1,
    submitterName: parsed.data.type === 'university' && !parsed.data.discloseSubmitterName
      ? ''
      : parsed.data.submitterName,
    studyYear: parsed.data.type === 'university'
      ? `${parsed.data.studyStartYear}–${parsed.data.studyEndYear}`
      : '',
    imageCaptions: parsed.data.type === 'university' ? parsed.data.imageCaptions : [],
    customCuisine: parsed.data.type === 'restaurant' && parsed.data.cuisine === 'Other'
      ? parsed.data.customCuisine
      : '',
    ...( parsed.data.type === 'restaurant' ? {} : {
      cuisine: '',
      price: '',
      recommendReason: '',
      recommendSignatures: '',
    } ),
    ...( parsed.data.type === 'university' ? {} : {
      universitySlug: '',
      studyYear: '',
      studyStartYear: '',
      studyEndYear: '',
      studyStage: '',
      studyProgram: '',
      universityPros: '',
      universityCons: '',
      rating: null,
      discloseSubmitterName: false,
    } ),
  } );
  let receipt: string | undefined;
  if ( request.headers.has('authorization') ) {
    try {
      const member = memberClientFor(request);
      const user = (await member?.auth.getUser())?.data.user;
      if (!user) return NextResponse.json({ error: '登录已失效，请重新登录后投稿。' }, { status: 401 });
      const { data, error } = await memberWriter().from('member_contributions').insert({
        author: user.id, verified: true, type: submission.type, intent: submission.intent,
        name: submission.name, city: submission.city,
      }).select('receipt').single();
      if (error || !data?.receipt) throw new Error('Could not reserve contribution');
      receipt = data.receipt;
    } catch {
      return NextResponse.json({ error: '暂时无法关联会员账号，尚未提交，请稍后重试。' }, { status: 503 });
    }
  }
  try
  {
    const issue = await createContributionIssue( submission, receipt );
    if (receipt) {
      try {
        await memberWriter().from('member_contributions').update({issue_number: issue.number})
          .eq('receipt', receipt).is('issue_number', null).throwOnError();
      } catch {
        return NextResponse.json({message: '已进入审核队列，账号关联将在访问会员主页时重试，请勿重复投稿。'}, {status: 201});
      }
    }
    return NextResponse.json( { message: '已进入待审核队列，谢谢你出的一份力！' }, { status: 201 } );
  } catch ( error )
  {
    console.error( '[api/contributions] Failed to create private GitHub issue.', error );
    if (receipt) return NextResponse.json({error:'暂时无法确认送达，请先到「我的投稿」核实，避免重复提交。'}, {status:503});
    return NextResponse.json( { error: '投稿暂时没有送达，请稍后再试。' }, { status: 503 } );
  }
}
