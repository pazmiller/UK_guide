'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import styles from './CityIndex.module.css';

export type CityIndexItem = {
  href: string;
  /** Left-hand marker: a running number, or a country code on Europa. */
  marker: string;
  name: string;
  nameEn: string;
  description: string;
  image: string;
  count: number;
};

/** A timetable-style index of destinations; on wide screens the hovered row's photo shows in a sticky frame. */
export default function CityIndexBoard( { items, countLabel }: { items: CityIndexItem[]; countLabel: string } )
{
  const [ active, setActive ] = useState( 0 );
  const current = items[ active ];

  return (
    <div className={styles.board}>
      <ol className={styles.rows}>
        <li className={styles.headRow} aria-hidden="true">
          <span>NO.</span><span>DESTINATION</span><span>NOTES</span><span>PICKS</span>
        </li>
        {items.map( ( item, index ) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className={styles.row}
              data-active={index === active || undefined}
              onMouseEnter={() => setActive( index )}
              onFocus={() => setActive( index )}
            >
              <span className={styles.marker}>{item.marker}</span>
              <span className={styles.thumb} aria-hidden="true">
                <Image src={item.image} alt="" fill sizes="64px" />
              </span>
              <span className={styles.place}>
                {item.name !== item.nameEn && <strong>{item.name}</strong>}
                <span lang="en">{item.nameEn}</span>
              </span>
              <span className={styles.note}>{item.description}</span>
              <span className={styles.count}>
                <strong>{item.count}</strong>
                <small>{countLabel}</small>
              </span>
              <ArrowUpRight className={styles.arrow} aria-hidden="true" />
            </Link>
          </li>
        ) )}
      </ol>

      <figure className={styles.preview} aria-hidden="true">
        <div className={styles.previewFrame}>
          {items.map( ( item, index ) => (
            <Image key={item.href} src={item.image} alt="" fill sizes="340px" data-active={index === active || undefined} />
          ) )}
        </div>
        <figcaption>
          <span lang="en">{current.nameEn}</span>
          <span>{current.count} {countLabel}</span>
        </figcaption>
      </figure>
    </div>
  );
}
