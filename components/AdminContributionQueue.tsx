'use client';

import { useState, useTransition } from 'react';
import { ExternalLink, FileImage, ListFilter, LoaderCircle, Play, RefreshCw, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { ContributionSubmission, TipRouting } from '@/lib/contributions/schema';
import { contributionIntentLabels, contributionRegionLabels, contributionTypeLabels, requiresApprovedChange } from '@/lib/contributions/schema';
import ContributionScoreReview from './ContributionScoreReview';
import ContributionChangeApproval from './ContributionChangeApproval';
import type { ManualReview } from '@/lib/server/manualContributionReview';
import AdminContributionEditor from './AdminContributionEditor';
import { editableSubmissionStatuses } from '@/lib/contributions/admin-edit';
import { submissionRevision } from '@/lib/contributions/revision';
import { contributionProgress, type Publication } from '@/lib/contributions/progress';

export type AdminContributionIssue = {
  number: number;
  title: string;
  url: string;
  createdAt: string;
  labels: string[];
  submission: ContributionSubmission | null;
  review?: ManualReview | null;
  readyPrUrl?: string | null;
  submissionHash?: string;
  publication?: Publication | null;
};

const statusLabels: Record<string, string> = {
  'status:submitted': '待处理',
  'status:accepted': '等待 Agent',
  'status:agent-running': 'Agent 处理中',
  'status:draft-pr': 'Draft PR',
  'status:ready': '等待 PR 审核',
  'status:failed': '处理失败',
  'status:manual-review': 'AI 疑点或评分未达标 · 待人工审核',
  'status:manual-ready': '已人工放行 · 等待 PR 审核',
  'status:merged': '已合并',
  'status:closed': '已关闭',
};

function issueStatus( labels: string[] )
{
  return labels.find( label => label.startsWith( 'status:' ) ) ?? 'status:submitted';
}

export default function AdminContributionQueue( { issues }: { issues: AdminContributionIssue[] } )
{
  const router = useRouter();
  const [ activeAction, setActiveAction ] = useState( '' );
  const [ routingIssueNumber, setRoutingIssueNumber ] = useState<number | null>( null );
  const [ tipRouting, setTipRouting ] = useState<TipRouting | ''>( '' );
  const [ error, setError ] = useState( '' );
  const [ editingIssueNumber, setEditingIssueNumber ] = useState<number | null>( null );
  const [ savedMessage, setSavedMessage ] = useState( '' );
  const [ refreshing, startRefresh ] = useTransition();
  const busy = Boolean( activeAction ) || editingIssueNumber !== null || refreshing;

  async function updateIssue( issueNumber: number, action: 'accept' | 'close' | 'manual-approve' | 'reevaluate', routing?: TipRouting, approval?: { headSha: string; reason: string } )
  {
    const actionId = `${issueNumber}:${action}`;
    setActiveAction( actionId );
    setError( '' );
    setSavedMessage( '' );
    try
    {
      const response = await fetch( `/api/admin/contributions/${issueNumber}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify( { action, ...( routing ? { tipRouting: routing } : {} ), ...approval } ),
      } );
      const result = await response.json() as { error?: string };
      if ( !response.ok ) throw new Error( result.error ?? '操作没有完成。' );
      setRoutingIssueNumber( null );
      setTipRouting( '' );
      if ( action === 'manual-approve' ) setSavedMessage( '已人工放行当前 PR，原 AI 评分已保留。请到 GitHub 审核并合并；本操作没有自动上线。' );
      if ( action === 'accept' ) setSavedMessage( '已交给 Agent 重新处理，请等待新版评估结果。' );
      if ( action === 'reevaluate' ) setSavedMessage( '已请求重新审核现有 PR；没有修改投稿内容。' );
      startRefresh( () => router.refresh() );
    } catch ( caught )
    {
      setError( caught instanceof Error ? caught.message : '操作没有完成。' );
    } finally
    {
      setActiveAction( '' );
    }
  }

  function startAgentStep( issue: AdminContributionIssue )
  {
    if ( issue.submission?.type !== 'tip' )
    {
      void updateIssue( issue.number, 'accept' );
      return;
    }

    setRoutingIssueNumber( issue.number );
    setTipRouting( '' );
    setError( '' );
  }

  if ( issues.length === 0 )
  {
    return <p className="border-y border-[#1D3557]/14 py-10 text-center font-bold text-[#1D3557]/60">审核队列目前是空的。</p>;
  }

  return (
    <div>
      {error && <p role="alert" className="mb-4 border-l-4 border-[#C92935] bg-[#C92935]/6 px-4 py-3 text-sm font-bold text-[#A51F2B]">{error}</p>}
      {savedMessage && <p role="status" className="mb-4 border-l-4 border-[#0F766E] bg-[#0F766E]/6 px-4 py-3 text-sm leading-6 text-[#1D3557]">{savedMessage}</p>}
      <div className="border-t border-[#1D3557]/14">
        {issues.map( issue => {
          const submission = issue.submission;
          const status = issueStatus( issue.labels );
          const progress = contributionProgress( status, issue.review?.report, issue.publication, issue.review?.eligible );
          const needsFieldApproval = submission && requiresApprovedChange( submission );
          const canStart = submission && !needsFieldApproval && ['status:submitted', 'status:failed'].includes( status );
          const merged = status === 'status:merged' || ['merged', 'live', 'deployment-failed'].includes( issue.publication?.state ?? '' );
          const closed = status === 'status:closed' || merged;
          const editing = !closed && editingIssueNumber === issue.number;

          return (
            <article key={issue.number} className="border-b border-[#1D3557]/14 py-7">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-black uppercase tracking-wide">
                    <span className="text-[#E63946]">Submission #{issue.number}</span>
                    {submissionRevision( submission ) > 1 && <span className="text-[#1D3557]/55">第 {submissionRevision( submission )} 版</span>}
                    <span title={merged ? progress.next : statusLabels[ status ] ?? status} className="border border-[#1D3557]/16 px-2 py-1 text-[#1D3557]/68">{progress.label}</span>
                    {submission && <span className="text-[#0F766E]">{contributionTypeLabels[ submission.type ]} · {contributionIntentLabels[ submission.intent ]}</span>}
                  </div>
                  <h2 className="mt-3 text-2xl font-black text-[#1D3557]">{submission?.name ?? issue.title}</h2>
                  <section aria-label="投稿进度与下一步" className={`mt-4 border-l-4 p-4 text-sm leading-6 ${progress.tone === 'error' ? 'border-[#C92935] bg-[#FFF1ED]' : 'border-[#315BEA] bg-[#EDF2FC]'}`}>
                    <h3 className="font-bold">下一步</h3>
                    <p>{progress.next}</p>
                    <p className="mt-2 text-xs text-[#1D3557]/65">程序检查 → AI 审核 → PR 合并 → 生产部署。每一步单独确认。</p>
                    {issue.publication?.prUrl && <a href={issue.publication.prUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center font-bold underline underline-offset-4">查看网站 PR ↗</a>}
                    {issue.publication?.deploymentUrl && <a href={issue.publication.deploymentUrl} target="_blank" rel="noreferrer" className="ml-4 inline-flex min-h-11 items-center font-bold underline underline-offset-4">查看已核实的生产部署 ↗</a>}
                    {['status:failed', 'status:manual-review', 'status:agent-running', 'status:draft-pr'].includes( status ) && <a href={`${issue.url.replace( /\/issues\/\d+$/, '' )}/actions${issue.review?.report ? `/runs/${issue.review.report.runId}` : ''}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center font-bold underline underline-offset-4">{issue.review?.report ? '查看本次 Agent 运行 ↗' : '查看 Agent 运行列表 ↗'}</a>}
                  </section>
                  {editing && submission && issue.submissionHash && <AdminContributionEditor
                    key={`${issue.number}:${issue.submissionHash}`} issueNumber={issue.number} submission={submission} submissionHash={issue.submissionHash}
                    onCancel={() => setEditingIssueNumber( null )}
                    onSaved={message => { setEditingIssueNumber( null ); setSavedMessage( message ); startRefresh( () => router.refresh() ); }}
                  />}
                  {!closed && !busy && submission && needsFieldApproval && ['status:submitted', 'status:failed', 'status:manual-review'].includes( status ) && <ContributionChangeApproval issueNumber={issue.number} submission={submission} />}
                  {merged && issue.review && <details className="mt-4 text-sm">
                    <summary className="cursor-pointer font-bold">上次 Agent 运行（历史记录）</summary>
                    <p className="mt-2 whitespace-pre-wrap break-words">{issue.review.message}</p>
                  </details>}
                  {!merged && !editing && issue.review && <ContributionScoreReview
                    review={issue.review}
                    canApprove={status === 'status:manual-review'}
                    showOverride={status === 'status:manual-review' && issue.review.eligible}
                    canReevaluate={['status:failed', 'status:manual-review', 'status:manual-ready'].includes( status )}
                    busy={busy}
                    onApprove={( headSha, reason ) => void updateIssue( issue.number, 'manual-approve', undefined, { headSha, reason } )}
                    onReevaluate={() => void updateIssue( issue.number, 'reevaluate' )}
                  />}
                  {submission ? (
                    <>
                      <p className="mt-1 text-sm font-bold text-[#1D3557]/55">
                        {submission.type === 'university'
                          ? `${submission.studyYear} · ${submission.studyStage} · ${submission.studyProgram} · ${submission.rating?.toFixed( 1 ) ?? '—'} / 5`
                          : `${submission.city} · ${contributionRegionLabels[ submission.region ] ?? '英国 / UK'}`}
                        {' · '}{new Date( issue.createdAt ).toLocaleString( 'zh-CN' )}
                      </p>
                      {submission.type === 'restaurant' && (
                        <dl className="mt-4 grid border-y border-[#1D3557]/12 bg-[#F6F8FC] sm:grid-cols-2">
                          {[
                            [ '菜系', submission.cuisine === 'Other' ? submission.customCuisine : submission.cuisine ],
                            [ '价位', submission.price ],
                            [ '推荐理由', submission.recommendReason ],
                            [ '推荐招牌菜', submission.recommendSignatures ],
                          ].map( ( [ label, value ] ) => (
                            <div key={label} className="border-b border-[#1D3557]/10 px-4 py-3 last:border-b-0 sm:odd:border-r">
                              <dt className="text-xs font-black uppercase tracking-wide text-[#1D3557]/48">{label}</dt>
                              <dd className="mt-1 whitespace-pre-wrap text-sm font-bold leading-6 text-[#1D3557]">{value || '未填写'}</dd>
                            </div>
                          ) )}
                        </dl>
                      )}
                      {submission.type === 'university' && (
                        <dl className="mt-4 grid border-y border-[#1D3557]/12 bg-[#F6F8FC] sm:grid-cols-2">
                          {[
                            [ '学校 ID', submission.universitySlug ],
                            [ '就读年份', submission.studyYear ],
                            [ '身份 / 阶段', submission.studyStage ],
                            [ '专业', submission.studyProgram ],
                            [ '评分', `${submission.rating?.toFixed( 1 ) ?? '—'} / 5` ],
                            [ '署名', submission.discloseSubmitterName ? submission.submitterName : '匿名' ],
                          ].map( ( [ label, value ] ) => (
                            <div key={label} className="border-b border-[#1D3557]/10 px-4 py-3 last:border-b-0 sm:odd:border-r">
                              <dt className="text-xs font-black uppercase tracking-wide text-[#1D3557]/48">{label}</dt>
                              <dd className="mt-1 whitespace-pre-wrap text-sm font-bold leading-6 text-[#1D3557]">{value || '未填写'}</dd>
                            </div>
                          ) )}
                        </dl>
                      )}
                      {submission.type === 'university' ? (
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          {[
                            [ '特别好之处', submission.universityPros ],
                            [ '特别坏之处', submission.universityCons ],
                            [ '整体评价', submission.details ],
                          ].map( ( [ label, value ], index ) => (
                            <section key={label} className={`border-l-4 border-[#1D3557]/16 bg-white px-4 py-3 ${index === 2 ? 'sm:col-span-2' : ''}`}>
                              <h3 className="text-xs font-black text-[#1D3557]/48">{label}</h3>
                              <p className="mt-1 whitespace-pre-wrap text-sm font-medium leading-6 text-[#1D3557]/76">{value || '未填写'}</p>
                            </section>
                          ) )}
                        </div>
                      ) : (
                        <p className="mt-4 whitespace-pre-wrap text-base leading-7 text-[#1D3557]/76">{submission.details}</p>
                      )}
                      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold">
                        {submission.sourceUrl && <a href={submission.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#0F766E] underline decoration-[#0F766E]/35 underline-offset-4 hover:decoration-[#0F766E]"><ExternalLink className="h-3.5 w-3.5" />查看投稿链接</a>}
                        <a href={issue.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#1D3557]/65 underline decoration-[#1D3557]/25 underline-offset-4 hover:text-[#1D3557]"><ExternalLink className="h-3.5 w-3.5" />打开私人 Issue</a>
                      </div>
                      {submission.imageKeys.length > 0 && (
                        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                          {submission.imageKeys.map( ( key, index ) => {
                            const caption = submission.imageCaptions?.[ index ] ?? '';
                            return (
                              <figure key={key} className="border border-[#1D3557]/14 bg-white">
                                <a href={`/api/admin/contributions/images?key=${encodeURIComponent( key )}`} target="_blank" rel="noreferrer" className="group relative block aspect-[4/3] overflow-hidden bg-[#EDF1F7]">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={`/api/admin/contributions/images?key=${encodeURIComponent( key )}`} alt={caption || `投稿图片 ${index + 1}`} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                                  <FileImage className="absolute bottom-2 right-2 h-4 w-4 text-white drop-shadow" />
                                </a>
                                {( caption || submission.type === 'university' ) && <figcaption className="min-h-12 px-3 py-2 text-xs font-bold leading-5 text-[#1D3557]/68">{caption || '未填写照片说明'}</figcaption>}
                              </figure>
                            );
                          } )}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="mt-3 text-sm font-bold text-[#C92935]">无法读取这条 Issue 的结构化投稿数据。</p>
                  )}
                </div>

                {!closed && submission && (
                  <div className="flex shrink-0 flex-col gap-2 lg:w-80">
                    {status === 'status:manual-review' && issue.review?.eligible && <div className="border-l-4 border-[#1D3557]/25 bg-[#F6F8FC] p-4 text-sm leading-6 text-[#1D3557]">
                      <h3 className="font-bold">修改内容，或人工判断</h3>
                      <p className="mt-2">投稿有误：编辑并保存，再重新交给 AI。认可当前 PR：查看评分面板中的强制通过选项。</p>
                      <p className="mt-2 text-xs text-[#1D3557]/65">编辑后的新内容不能沿用旧评分放行。程序检查未通过时，请先修正问题。</p>
                    </div>}
                    {issue.submissionHash && editableSubmissionStatuses.includes( status ) && <button type="button" disabled={busy} onClick={() => { setEditingIssueNumber( issue.number ); setSavedMessage( '' ); setError( '' ); }} className="inline-flex min-h-11 items-center justify-center border border-[#1D3557]/25 px-4 text-sm font-bold text-[#1D3557] hover:border-[#0F766E] disabled:opacity-40">编辑投稿内容</button>}
                    {!editing && ['status:ready', 'status:manual-ready'].includes( status ) && (
                      <div className="border-l-4 border-[#0F766E] bg-[#0F766E]/6 p-4 text-[#1D3557]">
                        {issue.readyPrUrl ? <>
                          <p className="text-sm font-bold text-[#0F766E]">{status === 'status:ready' ? 'Agent 审核已通过 · 请核对 PR 合并条件' : '已人工放行 · 请核对 PR 合并条件'}</p>
                          <p className="mt-2 text-xs leading-5 text-[#1D3557]/65">{status === 'status:ready' ? '前往公开网站仓库查看修改，确认无误后点击 Merge pull request。' : '人工放行不代表 AI 评分通过。前往公开网站仓库核对修改后，再决定是否合并。'}</p>
                          <a href={issue.readyPrUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 bg-[#0F766E] px-3 text-sm font-bold text-white transition-colors hover:bg-[#0B625C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]">
                            打开网站 PR，审核并合并 <ExternalLink className="h-4 w-4 shrink-0" />
                          </a>
                        </> : <p className="text-sm leading-6">暂未找到可审核的 Ready PR，请刷新后重试。</p>}
                      </div>
                    )}
                    {canStart && (
                      routingIssueNumber === issue.number && submission.type === 'tip' ? (
                        <div className="border-l-4 border-[#D9B46F] bg-[#FFF8E8] p-4 shadow-[0_12px_30px_rgba(29,53,87,0.10)]" role="group" aria-labelledby={`routing-title-${issue.number}`}>
                          <div className="flex items-start gap-2">
                            <ListFilter className="mt-0.5 h-4 w-4 shrink-0 text-[#B06B16]" />
                            <div>
                              <h3 id={`routing-title-${issue.number}`} className="text-sm font-black text-[#1D3557]">先决定这条线索去哪里</h3>
                              <p className="mt-1 text-xs font-semibold leading-5 text-[#1D3557]/58">确认后才会启动 Agent。</p>
                            </div>
                          </div>
                          <label className="mt-4 grid gap-1.5 text-xs font-black text-[#1D3557]">
                            内容去向
                            <select value={tipRouting} onChange={event => setTipRouting( event.target.value as TipRouting | '' )} className="min-h-11 border border-[#1D3557]/18 bg-white px-3 text-sm font-bold outline-none focus:border-[#0F766E] focus-visible:ring-2 focus-visible:ring-[#0F766E]/20">
                              <option value="">请选择去向</option>
                              <option value="guide">Guide — 追加到现有指南下方</option>
                              <option value="agent">其他 — 由 Agent 判断位置</option>
                            </select>
                          </label>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <button type="button" onClick={() => {
                              setRoutingIssueNumber( null );
                              setTipRouting( '' );
                            }} disabled={busy} className="min-h-10 border border-[#1D3557]/18 px-3 text-xs font-black text-[#1D3557] hover:border-[#1D3557] disabled:opacity-50">
                              返回
                            </button>
                            <button type="button" onClick={() => tipRouting && updateIssue( issue.number, 'accept', tipRouting )} disabled={!tipRouting || busy} className="inline-flex min-h-10 items-center justify-center gap-2 bg-[#0F766E] px-3 text-xs font-black text-white hover:bg-[#0B625C] disabled:cursor-not-allowed disabled:opacity-40">
                              {activeAction === `${issue.number}:accept` && <LoaderCircle className="h-4 w-4 animate-spin" />}
                              确认并启动
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" onClick={() => startAgentStep( issue )} disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 bg-[#0F766E] px-4 text-sm font-black text-white hover:bg-[#0B625C] disabled:opacity-50">
                          {activeAction === `${issue.number}:accept` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : status === 'status:failed' ? <RefreshCw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                          {status === 'status:failed' ? '重新处理' : submissionRevision( submission ) > 1 ? '重新 AI 审核' : '交给 Agent 处理'}
                        </button>
                      )
                    )}
                    <button type="button" onClick={() => updateIssue( issue.number, 'close' )} disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#C92935]/30 px-4 text-sm font-black text-[#A51F2B] hover:border-[#C92935] disabled:opacity-50">
                      {activeAction === `${issue.number}:close` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
                      关闭投稿
                    </button>
                  </div>
                )}
              </div>
            </article>
          );
        } )}
      </div>
    </div>
  );
}
