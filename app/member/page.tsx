import type { Metadata } from 'next';
import MemberWorkspace, { type RestaurantIndex } from '@/components/MemberWorkspace';
import { getLocationHint } from '@/components/CityPage';
import { londonCafes } from '@/data/london/cafes';
import { londonAttractions } from '@/data/london/attractions';
import { allAvoids, avoidReviewKey } from '@/data/avoids';
import { attractionReviewKey } from '@/lib/attractionReviewKey';
import { londonRestaurants } from '@/data/london/restaurants';
import { ukBudgetChains } from '@/data/uk-budget';
import { getEuropaDestinations, getUkCities } from '@/lib/server/cities';

export const metadata: Metadata = { title: '我的档案 | CFFA UK' };

// Mirrors the review key built in DetailModal: encoded location hint + ':' + restaurant slug.
const reviewKey = ( locationHint: string, slug: string ) => `${encodeURIComponent( locationHint.toLowerCase() )}:${slug}`;

function buildRestaurantIndex(): RestaurantIndex
{
  const index: RestaurantIndex = {};
  for (const item of allAvoids) {
    const key = avoidReviewKey(item.city, item.name);
    index[key] = {name: item.name, place: `${item.city} · 避雷`, href: `/avoid?review=${encodeURIComponent(key)}`};
  }
  function addAttractions(items: typeof londonAttractions, hint: string, city: string, href: string) {
    for (const item of items) {
      index[attractionReviewKey(hint, item.slug)] = {
        name: item.name, place: `${city} · 景点`, href: `${href}?attraction=${encodeURIComponent(item.slug)}`,
      };
    }
  }
  addAttractions(londonAttractions, 'London UK', 'London', '/london/attractions');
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
    addAttractions(city.attractions ?? [], getLocationHint(city), city.nameEn, href);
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
