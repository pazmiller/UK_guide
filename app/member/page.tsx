import type { Metadata } from 'next';
import MemberWorkspace, { type RestaurantIndex } from '@/components/MemberWorkspace';
import { getLocationHint } from '@/components/CityPage';
import { londonCafes } from '@/data/london/cafes';
import { londonRestaurants } from '@/data/london/restaurants';
import { ukBudgetChains } from '@/data/uk-budget';
import { getEuropaDestinations, getUkCities } from '@/lib/server/cities';

export const metadata: Metadata = { title: '我的档案 | CFFA UK' };

// Mirrors the review key built in DetailModal: encoded location hint + ':' + restaurant slug.
const reviewKey = ( locationHint: string, slug: string ) => `${encodeURIComponent( locationHint.toLowerCase() )}:${slug}`;

function buildRestaurantIndex(): RestaurantIndex
{
  const index: RestaurantIndex = {};
  for ( const place of [ ...londonRestaurants, ...londonCafes ] )
  {
    index[ reviewKey( 'London UK', place.slug ) ] = { name: place.name, place: 'London', href: `/london/restaurants?restaurant=${place.slug}` };
  }
  for ( const place of ukBudgetChains )
  {
    index[ reviewKey( 'UK', place.slug ) ] = { name: place.name, place: 'UK', href: '/london/restaurants' };
  }
  for ( const city of [ ...getUkCities(), ...getEuropaDestinations() ] )
  {
    const href = `/${city.country === 'europa' ? 'europa' : 'othercities'}/${city.slug}`;
    for ( const place of [ ...city.restaurants, ...( city.cafes ?? [] ) ] )
    {
      index[ reviewKey( getLocationHint( city ), place.slug ) ] = { name: place.name, place: city.nameEn, href };
    }
  }
  return index;
}

export default function MemberPage()
{
  return <MemberWorkspace restaurants={buildRestaurantIndex()} />;
}
