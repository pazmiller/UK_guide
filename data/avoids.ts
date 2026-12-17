import { createHash } from 'node:crypto';
import { londonAvoids } from './london/attractions';
import { londonRestaurantAvoids } from './london/restaurants';
import { swanseaData } from './swansea';
import generated from '../src/DATA.json';

export interface AvoidEntry {
  name: string;
  reason: string;
  city: string;
  type: 'restaurant' | 'attraction' | 'other';
  images?: string[];
}

// London attraction avoids
const londonAttractionAvoids: AvoidEntry[] = londonAvoids.map( ( a ) => ( {
  ...a,
  city: 'London',
  type: 'attraction' as const,
} ) );

// London restaurant avoids
const londonRestAvoids: AvoidEntry[] = londonRestaurantAvoids.map( ( a ) => ( {
  ...a,
  city: 'London',
  type: 'restaurant' as const,
} ) );

// Swansea avoids (mix of restaurants and attractions)
const swanseaAttractionNames = ['Swansea Castle'];
const swanseaAvoids: AvoidEntry[] = ( swanseaData.avoids ?? [] ).map( ( a ) => ( {
  ...a,
  city: 'Swansea',
  type: swanseaAttractionNames.includes( a.name ) ? 'attraction' as const : 'restaurant' as const,
} ) );

const legacyAvoids: AvoidEntry[] = [
  ...londonAttractionAvoids,
  ...londonRestAvoids,
  ...swanseaAvoids,
];

type GeneratedAvoid = { city: string; name: string; reason: string; category: string; images: string[] };

// Avoid entries have no slug. Match the directory's city/name identity and
// keep multilingual names within the review table's 250-character key limit.
export function avoidReviewKey(city: string, name: string) {
  const identity = [city, name].map(s => s.normalize('NFKC').trim().toLowerCase()).join('\n');
  return 'avoid:' + createHash('sha256').update(identity).digest('hex');
}

export function mergeAvoidEntries( legacy: AvoidEntry[], entries: GeneratedAvoid[] ): AvoidEntry[] {
  const key = ( entry: Pick<AvoidEntry, 'city' | 'name'> ) => [entry.city, entry.name].map( s => s.normalize( 'NFKC' ).trim().toLowerCase() ).join( '\n' );
  const result = new Map( legacy.map( entry => [key( entry ), entry] ) );
  for ( const entry of entries ) {
    const id = key( entry );
    const type = result.get( id )?.type ?? (/餐厅/.test( entry.category + entry.name ) ? 'restaurant'
      : /景点/.test( entry.category + entry.name ) ? 'attraction' : 'other');
    result.set( id, { ...entry, type } );
  }
  return [...result.values()];
}

export const allAvoids = mergeAvoidEntries( legacyAvoids, (generated as { avoidEntries?: GeneratedAvoid[] }).avoidEntries ?? [] );
