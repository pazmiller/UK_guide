import { NextResponse } from 'next/server';
import { contributionColumns, productionReader, syncMemberReview } from '@/lib/server/memberReviewSync';
import { memberClientFor } from '@/lib/server/memberSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET( request: Request )
{
  const member = memberClientFor( request );
  if ( !member ) return NextResponse.json( { error: '请先登录。' }, { status: 401 } );

  // Row-level security limits this to the caller's own records.
  const { data, error } = await member.from( 'member_contributions' )
    .select( contributionColumns )
    .order( 'created_at', { ascending: false } )
    .limit( 30 );
  if ( error ) return NextResponse.json( { error: '暂时无法读取投稿记录。', code: error.code }, { status: 502 } );

  const production = productionReader(request);
  const results = await Promise.all(data.map(row => syncMemberReview(row, production)));
  return NextResponse.json( {
    items: results.map(result => result.item),
    refreshed: results.some(result => result.refreshed),
  }, { headers: { 'Cache-Control': 'private, no-store' } } );
}
