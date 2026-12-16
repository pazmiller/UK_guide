import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { build } from 'esbuild';
import { completeFields } from '../lib/contributions/existing';
import { contributionSubmissionSchema } from '../lib/contributions/schema';

// Exercise the real publication checks, Issue decoder, snapshot and Supabase client.
// No network or persistent database: every outgoing request is intercepted.
const bundle = await build({
  stdin: {resolveDir: process.cwd(), contents: `
    export * from './lib/server/memberReviewSync';
    export * from './lib/server/memberReviewSnapshot';
    export { buildIssueBody } from './lib/server/githubApp';
  `},
  bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external',
  plugins: [{name: 'offline', setup(b) {
    b.onResolve({filter:/^(server-only|@octokit\/auth-app)$/}, args => ({path:args.path,namespace:'mock'}));
    b.onLoad({filter:/.*/,namespace:'mock'}, args => ({contents:args.path === 'server-only' ? '' :
      'export const createAppAuth=()=>async()=>({token:"mock"});'}));
  }}],
});
const mod = {exports:{}};
new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports);
const {syncMemberReview, productionReader, memberReviewSnapshot, buildIssueBody} = mod.exports as
  typeof import('../lib/server/memberReviewSync') & typeof import('../lib/server/memberReviewSnapshot') &
  typeof import('../lib/server/githubApp');

test('receipt recovery, current revision, deployment evidence, private snapshots and untrusted legacy records', async () => {
  const originalFetch = globalThis.fetch;
  const old = {...process.env};
  const sha = 'a'.repeat(40);
  const settings = {GITHUB_APP_ID:'123', GITHUB_APP_INSTALLATION_ID:'12', GITHUB_APP_PRIVATE_KEY:'test',
    PUBLIC_GITHUB_REPOSITORY:'owner/site', CONTRIBUTION_GITHUB_REPOSITORY:'owner/inbox',
    NEXT_PUBLIC_SUPABASE_URL:'https://db.invalid', SUPABASE_SERVICE_ROLE_KEY:'test',
    VERCEL_ENV:'production', VERCEL_GIT_COMMIT_SHA:sha, MEMBER_PRODUCTION_HOST:'site.invalid'};
  Object.assign(process.env,settings);
  const row = {receipt:crypto.randomUUID(), verified:true, archived_revision:null, issue_number:68,
    name:'Before', city:'London', type:'restaurant', intent:'add', created_at:new Date().toISOString()};
  const approved = contributionSubmissionSchema.parse({...row, revision:2, name:'After', details:'Approved text',
    cuisine:'Thai', recommendReason:'Good', imageKeys:['incoming/private.jpg'], imageRightsConfirmed:true});
  const issue = {number:68, body:buildIssueBody(approved,row.receipt), labels:['status:merged'], state:'closed'};
  const pr = {number:72, merged:true, merge_commit_sha:sha, head:{ref:'agent/submission-68-r2',repo:{full_name:'owner/site'}},
    base:{ref:'master',repo:{full_name:'owner/site'}}};
  const archive: Record<string,unknown>[] = [];
  let recovered = false;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname === '/repos/owner/inbox/issues') return Response.json([issue]);
    if (url.pathname === '/repos/owner/inbox/issues/68') return Response.json(issue);
    if (url.pathname === '/repos/owner/site/pulls') return Response.json([pr]);
    if (url.pathname === '/repos/owner/site/pulls/72') return Response.json(pr);
    if (url.pathname === '/repos/owner/site/deployments') return Response.json([]);
    if (url.pathname === '/rest/v1/member_contributions' && init?.method === 'PATCH') {
      recovered = url.searchParams.get('receipt') === 'eq.' + row.receipt;
      return new Response(null, {status:204});
    }
    if (url.pathname === '/rest/v1/rpc/archive_member_review') {
      archive.push(JSON.parse(String(init?.body)));
      return Response.json(true);
    }
    throw new Error('Unexpected request ' + url.pathname);
  };
  try {
    const live = productionReader(new Request('https://site.invalid/member'));
    const preview = productionReader(new Request('https://preview.invalid/member'));
    assert.equal((await syncMemberReview(row,preview)).item.stage,'merged');
    await syncMemberReview({...row,verified:false},live);
    await syncMemberReview({...row,receipt:crypto.randomUUID()},live);
    pr.head.ref = 'agent/submission-68';
    await syncMemberReview(row,live);
    assert.equal(archive.length,0);
    pr.head.ref = 'agent/submission-68-r2';
    const result = await syncMemberReview({...row,issue_number:null},live);
    assert.ok(recovered && result.refreshed);
    assert.equal(result.item.stage,'live');
    assert.equal(archive.length,1);
    assert.equal(archive[0].p_title,'After');
    assert.equal(archive[0].p_revision,2);
    assert.equal(archive[0].p_rating,null);
    assert.deepEqual(archive[0].p_images,['/contributions/68/1.webp']);
    assert.doesNotMatch(JSON.stringify(archive),/incoming|private.jpg/);
    await syncMemberReview({...row,archived_revision:2},live);
    assert.equal(archive.length,1);
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of Object.keys(settings)) {
      if (old[key] === undefined) delete process.env[key];
      else process.env[key] = old[key];
    }
  }
});

test('snapshots distinguish updates, images, universities, attractions, tips and avoid entries', () => {
  const base = contributionSubmissionSchema.parse({type:'tip',intent:'add',city:'London',name:'Test',details:'Notes'});
  const snapshot = (fields: Partial<typeof base>) => memberReviewSnapshot({...base,...fields},68,'https://github.com/owner/site/pull/72');
  assert.equal(memberReviewSnapshot(base,18,'fallback').p_href,'/guide');
  assert.equal(memberReviewSnapshot(base,999999,'fallback').p_href,'fallback');
  assert.equal(snapshot({type:'avoid'}).p_href,'/avoid');
  assert.equal(snapshot({type:'attraction'}).p_body,'Notes');
  assert.equal(snapshot({type:'university', universitySlug:'example',rating:3.5}).p_rating,7);
  assert.equal(snapshot({intent:'image',imageKeys:['incoming/file.jpg']}).p_body,'补充了 1 张图片');
  const target = {city:'london',region:'uk',category:'restaurant',id:'lon-r4',name:'Test',section:'London',sourcePath:'data/london/restaurants.ts'} as const;
  const update = snapshot({type:'restaurant',intent:'update',existingEdit:{target,before:completeFields({}),changes:[{field:'summary',after:'New'}]}});
  assert.equal(update.p_body,'简介：New');
  assert.match(update.p_href,/restaurant=nings-fresh-beef-hotpot/);
});
