import { NextResponse } from 'next/server';
import { getContributionStage } from '@/lib/server/githubApp';
import { memberClientFor } from '@/lib/server/memberSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET( request: Request )
{
  const member = memberClientFor( request );
  if ( !member ) return NextResponse.json( { error: '请先登录。' }, { status: 401 } );

  // Row-level security limits this to the caller's own records.
  const { data, error } = await member.from( 'member_contributions' )
    .select( 'issue_number,type,intent,name,city,created_at' )
    .order( 'created_at', { ascending: false } )
    .limit( 30 );
  if ( error ) return NextResponse.json( { error: '暂时无法读取投稿记录。', code: error.code }, { status: 502 } );

  const items = await Promise.all( data.map( async row => ( {
    ...row,
    stage: await getContributionStage( row.issue_number ).catch( () => 'unknown' as const ),
  } ) ) );
  return NextResponse.json( { items }, { headers: { 'Cache-Control': 'private, no-store' } } );
}
