'use client';

import { useState } from 'react';
import Image from 'next/image';
import { BookOpen, ChevronDown, Landmark, MapPin, Utensils } from 'lucide-react';
import type { AvoidEntry } from '@/data/avoids';
import AvoidReviews from '@/components/AvoidReviews';
import styles from './AvoidDirectory.module.css';

const categories = {
  all: { label: '全部', icon: BookOpen },
  restaurant: { label: '餐厅', icon: Utensils },
  attraction: { label: '景点', icon: Landmark },
  other: { label: '避雷', icon: MapPin },
};
const filters = ['all', 'restaurant', 'attraction'] as const;
type Filters = { type: typeof filters[number]; city: string };

type ReviewableEntry = AvoidEntry & { reviewKey: string };

function AvoidCard( { item, number }: { item: ReviewableEntry; number: number } ) {
  const { label, icon: Icon } = categories[item.type];
  return (
    <article className={styles.card} data-kind={item.type}>
      <div className={styles.meta}>
        <span className={styles.number}>{String(number).padStart(2, '0')}</span>
        <span className={styles.kind}><Icon size={15} aria-hidden="true" />{label}</span>
        <span className={styles.city}>{item.city}</span>
      </div>
      <h2>{item.name}</h2>
      {item.images?.length ? <div className={styles.photos}>
        {item.images.map((src, i) => <a key={src} href={src}>
          <Image unoptimized src={src} width={100} height={80} alt={`${item.name} 投稿图片 ${i + 1}`} />
        </a>)}
      </div> : null}
      <p>{item.reason}</p>
      <AvoidReviews reviewKey={item.reviewKey} name={item.name} />
    </article>
  );
}

export default function AvoidDirectory( { allAvoids }: { allAvoids: ReviewableEntry[] } ) {
  const [selection, setSelection] = useState<Filters | null>(null);
  const { type, city } = selection ?? { type: 'all', city: 'all' };
  const cities = Array.from(new Set(allAvoids.map(item => item.city)));
  const entries = allAvoids
    .map((item, index) => ({ item, number: index + 1 }))
    .filter(({ item }) => (type === 'all' || item.type === type) && (city === 'all' || item.city === city));

  return (
    <div className={styles.page}>
      <div className={styles.sheet}>
        <div className={styles.running}><span>CFFA UK　/　城市指南</span><span>社区投稿　/　FIELD NOTES</span></div>
        <header className={styles.hero}>
          <div>
            <span className={styles.kicker}>CFFA · FIELD GUIDE</span>
            <h1>踩雷区</h1>
            <span className={styles.kicker} lang="en">CHANMEI ZONE</span>
          </div>
        </header>
        <div className={styles.tools}>
          <div role="group" aria-label="条目类型" className={styles.tabs}>
            {filters.map(key => {
              const { label, icon: Icon } = categories[key];
              return <button key={key} type="button" data-kind={key} aria-pressed={type === key}
                onClick={() => { if (type !== key) setSelection({ type: key, city }); }}>
                <Icon size={17} aria-hidden="true" />{label}
              </button>;
            })}
          </div>
          <label className={styles.select}>
            <span className="sr-only">筛选城市</span>
            <select value={city} onChange={event => setSelection({ type, city: event.target.value })}>
              <option value="all">所有城市</option>
              {cities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <ChevronDown size={14} aria-hidden="true" />
          </label>
          <span className={styles.count} role="status">{entries.length} 条记录</span>
        </div>
        <div key={`${type}:${city}`} className={selection ? styles.changed : undefined}>
          {entries.length ? <div className={styles.grid}>
            {entries.map(({ item, number }) => <AvoidCard key={`${item.city}-${item.name}`} item={item} number={number} />)}
          </div> : <p className={styles.empty}>没有找到匹配的避雷项目。试试其他城市或类型。</p>}
        </div>
        <p className={styles.note}>以上避雷内容均来自 UKCFFA 群友的真实体验与主观感受，仅供参考。
          每个人的口味和偏好不同，欢迎自行体验后得出自己的结论。</p>
      </div>
    </div>
  );
}
