'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import styles from './EuropaMap.module.css';

type Point = [ number, number ];

export type EuropaMapItem = {
  slug: string;
  href: string;
  name: string;
  nameEn: string;
  description: string;
  image: string;
  count: number;
  /** Pin position in map units. */
  at: Point;
  /** Outline of the destination's country, tinted on the map. */
  countryPath: string;
};

type Props = {
  width: number;
  height: number;
  land: string;
  graticule: string;
  london: Point;
  items: EuropaMapItem[];
  countLabel: string;
};

/** Where each destination's label sits: the map margin it hangs in, and its vertical centre in map units. */
const CALLOUTS: Record<string, { side: 'left' | 'right'; y: number }> = {
  iceland: { side: 'left', y: 300 },
  paris: { side: 'left', y: 640 },
  stockholm: { side: 'right', y: 215 },
  copenhagen: { side: 'right', y: 345 },
  poland: { side: 'right', y: 475 },
  koln: { side: 'right', y: 605 },
};
const FALLBACK_Y = { left: [ 300, 470, 640 ], right: [ 215, 345, 475, 605 ] };

/** Label inset and width, as fractions of the map width (mirrored in EuropaMap.module.css). */
const INSET = 0.015;
const CARD = 0.21;
const KNEE = 28;

/** Unsplash serves any width; a thumbnail does not need the 1920px hero. */
const thumbnail = ( src: string ) => src.includes( 'images.unsplash.com' ) ? src.replace( /([?&])w=\d+/, '$1w=240' ) : src;

export default function EuropaMap( { width, height, land, graticule, london, items, countLabel }: Props )
{
  const router = useRouter();
  const [ active, setActive ] = useState<string | null>( null );
  const used = { left: 0, right: 0 };
  const placed = items.map( item =>
  {
    const callout = CALLOUTS[ item.slug ] ?? ( () =>
    {
      const side = item.at[ 0 ] < width / 2 ? 'left' : 'right';
      return { side, y: FALLBACK_Y[ side ][ used[ side ]++ % FALLBACK_Y[ side ].length ] } as const;
    } )();
    const edge = callout.side === 'left' ? width * ( INSET + CARD ) : width * ( 1 - INSET - CARD );
    const knee = callout.side === 'left' ? edge + KNEE : edge - KNEE;
    return { ...item, ...callout, line: `M${item.at.join( ' ' )}L${knee} ${callout.y}L${edge} ${callout.y}` };
  } );

  return (
    <figure className={styles.figure} data-has-active={active ? '' : undefined} onMouseLeave={() => setActive( null )}>
      <svg className={styles.map} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <path className={styles.graticule} d={graticule} />
        <path className={styles.land} d={land} />
        {placed.map( item => (
          <path key={item.slug} className={styles.country} data-active={active === item.slug || undefined} d={item.countryPath} />
        ) )}
        {placed.map( item => (
          <path key={item.slug} className={styles.route} data-active={active === item.slug || undefined} d={`M${london.join( ' ' )}L${item.at.join( ' ' )}`} />
        ) )}
        {placed.map( item => (
          <path key={item.slug} className={styles.leader} data-active={active === item.slug || undefined} d={item.line} />
        ) )}
        <g className={styles.origin} transform={`translate(${london.join( ' ' )})`}>
          <rect x={-4} y={-4} width={8} height={8} />
          <text x={-10} y={4} textAnchor="end">LONDON</text>
        </g>
        {placed.map( item => (
          <g
            key={item.slug}
            className={styles.pin}
            data-active={active === item.slug || undefined}
            transform={`translate(${item.at.join( ' ' )})`}
            onMouseEnter={() => setActive( item.slug )}
            onClick={() => router.push( item.href )}
          >
            <circle r={14} className={styles.pinTarget} />
            <circle r={5} />
          </g>
        ) )}
      </svg>

      <ul className={styles.callouts}>
        {placed.map( item => (
          <li
            key={item.slug}
            className={styles.callout}
            data-side={item.side}
            style={{ top: `${( item.y / height ) * 100}%` }}
          >
            <Link
              href={item.href}
              className={styles.card}
              data-active={active === item.slug || undefined}
              onMouseEnter={() => setActive( item.slug )}
              onFocus={() => setActive( item.slug )}
              onBlur={() => setActive( null )}
            >
              <span className={styles.thumb} aria-hidden="true">
                <Image src={thumbnail( item.image )} alt="" fill sizes="64px" />
              </span>
              <span className={styles.body}>
                <span className={styles.titleRow}>
                  <strong>{item.name.replace( /\s*[（(].*$/, '' )}</strong>
                  <span className={styles.count}>{item.count}<small>{countLabel}</small></span>
                </span>
                <span className={styles.en} lang="en">{item.nameEn}</span>
                <span className={styles.note}>{item.description}</span>
              </span>
            </Link>
          </li>
        ) )}
      </ul>
    </figure>
  );
}
