'use client';

import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { members } from '@/lib/memberClient';
import s from './MemberDirectory.module.css';

const presets = ['清纯','好学','责任心','乖巧','聪慧','womanly','manly','下作','femboi','烧货','画触','文触','欠揍','聚聚','猪猪'];
type Draft = { stars:number; tags:string[]; note:string };
type Review = Draft & { id:string; mine:boolean; visible:boolean };
const blank: Draft = {stars:0,tags:[],note:''};

export default function MemberFeedback({target}:{target:string|null}) {
  const [reviews,setReviews] = useState<Review[]>();
  const [draft,setDraft] = useState<Draft>();
  const [custom,setCustom] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [reload,setReload] = useState(0);
  useEffect(() => {
    let active = true;
    void members!.rpc('member_feedback',{target}).then(({data,error})=>{
      if (!active) return;
      if (error) setError('暂时无法读取点评。');
      else setReviews(data);
    });
    return () => { active=false; };
  },[target,reload]);

  const mine = reviews?.find(r=>r.mine);
  async function write(name:string, args:Record<string,unknown>) {
    setBusy(true);
    setError('');
    const {data,error} = await members!.rpc(name,args);
    setBusy(false);
    if (error || (name !== 'save_member_feedback' && !data)) {
      setError('操作未成功，内容可能已更新。请刷新点评后重试。');
      return;
    }
    setDraft(undefined);
    setReviews(undefined);
    setReload(n=>n+1);
  }

  function toggle(tag:string) {
    if (!draft) return;
    const tags = draft.tags.includes(tag) ? draft.tags.filter(t=>t!==tag) : [...draft.tags,tag];
    setDraft({...draft,tags});
  }
  const extra = custom.trim();
  return <section className={s.feedback}>
    {error && <p role="alert">{error} <button onClick={()=>{setError('');setReload(n=>n+1);}}>刷新点评</button></p>}
    {!reviews && !error && <p role="status">读取点评中…</p>}
    {reviews && target && <div className={s.line}>
      <strong>会员点评</strong>
      {!draft && <button className={s.ink} onClick={()=>{setDraft(mine ?? blank);setCustom('');}}>
        {mine ? '修改点评' : '写点评'}</button>}
    </div>}
    {draft && <fieldset disabled={busy}>
      <div className={s.line} role="group" aria-label="评分">
        {[1,2,3,4,5].map(n=><button key={n} aria-label={n+' 星'} aria-pressed={draft.stars===n}
          onClick={()=>setDraft({...draft,stars:n})}>
          <Star size={23} fill={n<=draft.stars?'currentColor':'none'}/>
        </button>)}
      </div>
      <textarea aria-label="点评内容" placeholder="聊聊你们相处的印象（选填）" rows={3} maxLength={300}
        value={draft.note} onChange={e=>setDraft({...draft,note:e.target.value})}/>
      <strong>印象标签 · {draft.tags.length}/5</strong>
      <div className={s.tags}>
        {Array.from(new Set([...presets,...draft.tags])).map(tag=><button key={tag}
          aria-pressed={draft.tags.includes(tag)} disabled={draft.tags.length>=5&&!draft.tags.includes(tag)}
          onClick={()=>toggle(tag)}>{tag}</button>)}
      </div>
      <div className={s.line}>
        <input aria-label="自定义标签" maxLength={12} placeholder="自定义标签，最多 12 字" value={custom}
          onChange={e=>setCustom(e.target.value)}/>
        <button disabled={!extra||draft.tags.includes(extra)||draft.tags.length>=5}
          onClick={()=>{toggle(extra);setCustom('');}}>＋ 添加</button>
      </div>
      <small>点评不署名，默认展示给其他会员。对方可随时隐藏，修改点评不会改变展示状态。</small>
      <div className={s.line}>
        <button onClick={()=>setDraft(undefined)}>取消</button>
        <button className={s.ink} disabled={!draft.stars || !!extra}
          onClick={()=>write('save_member_feedback',{target,stars:draft.stars,tags:draft.tags,note:draft.note.trim()})}>提交点评</button>
      </div>
    </fieldset>}
    {!target && reviews?.length===0 && <p>还没收到点评。</p>}
    {reviews?.map(r=><article key={r.id}>
      <div className={s.line}>
        <strong aria-label={r.stars+' 星'}>{'★'.repeat(r.stars)}</strong>
        {r.mine && <small>我的点评 · {r.visible?'已展示':'未展示'}</small>}
        {!target && <button disabled={busy} onClick={()=>write('show_member_feedback',{review_id:r.id,display:!r.visible})}>
          {r.visible?'停止展示':'展示在我的卡片'}</button>}
        {r.mine && !draft && <button disabled={busy} onClick={()=>write('delete_member_feedback',{review_id:r.id})}>删除点评</button>}
      </div>
      <p>{r.note}</p>
      <div className={s.tags}>{r.tags.map(t=><span key={t}>#{t}</span>)}</div>
    </article>)}
  </section>;
}
