import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import ClickableRestaurantGrid from '@/components/ClickableRestaurantGrid';
import RestaurantFilteredGrid from '@/components/RestaurantFilteredGrid';
import AvoidSection from '@/components/AvoidSection';
import EditorialRibbon from '@/components/EditorialRibbon';
import { londonRestaurants, londonRestaurantAvoids } from '@/data/london/restaurants';
import { londonCafes } from '@/data/london/cafes';
import { ukBudgetChains } from '@/data/uk-budget';

const CAFE_CUISINE = '喝的和小甜甜';
const drinkCafeSlugs = new Set([
  'truedan',
  'tiraffe',
  'nostos-coffee',
  'fairshot-cafe',
]);

const londonFoodPlaces = [
  ...londonRestaurants,
  ...londonCafes.map( cafe => ( {
    ...cafe,
    cuisine: CAFE_CUISINE,
    tags: [ drinkCafeSlugs.has( cafe.slug ) ? 'Drinks' : 'Desert' ],
  } ) ),
];

export default async function LondonRestaurantsPage( { searchParams }: { searchParams: Promise<{ restaurant?: string }> } ) {
  const { restaurant } = await searchParams;
  return (
    <div className="pt-16 bg-[#FBF8F1]">
      {/* Hero */}
      <section className="relative overflow-hidden bg-[#FBF8F1] py-14 md:py-20 border-b border-[#1D3557]/10">
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-[1fr_0.82fr] gap-10 items-center">
            <div className="text-center lg:text-left">
              <div className="mb-4">
                <Link
                  href="/london"
                  className="inline-flex items-center gap-2 text-[#1D3557]/55 hover:text-[#1D3557] text-sm transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" /> London
                </Link>
              </div>
              <h1 className="text-4xl md:text-5xl font-bold text-[#1D3557] mb-4">
                London Restaurants
              </h1>
              <p className="text-xl text-[#1D3557]/70 max-w-2xl mx-auto lg:mx-0">
                从潮汕火锅到波斯菜，再到咖啡甜品，伦敦最值得探索的吃喝推荐
              </p>
            </div>
            <div className="relative h-[260px] md:h-[340px] overflow-hidden rounded-lg border border-[#1D3557]/10 bg-white shadow-sm">
              <div
                className="absolute inset-0 bg-cover bg-center"
                style={{ backgroundImage: 'url(/BAO.jpg)' }}
              />
              <div className="absolute inset-0 bg-[#1D3557]/10" />
              <EditorialRibbon className="absolute -bottom-2 left-0 h-20 w-full" />
            </div>
          </div>
        </div>
      </section>

      {/* Restaurants Grid */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RestaurantFilteredGrid key={restaurant ?? 'all'} restaurants={londonFoodPlaces} locationHint="London UK" initialSlug={restaurant} />
        </div>
      </section>

      {/* UK Budget Chains */}
      <section className="py-16 bg-[#FBF8F1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-[#1D3557] mb-2">UK 性价比快餐</h2>
          <p className="text-gray-600 mb-8">维持生命用 — 全英连锁</p>
          <ClickableRestaurantGrid restaurants={ukBudgetChains} locationHint="UK" variant="editorial" />
        </div>
      </section>

      {/* Restaurant Avoids */}
      <AvoidSection items={londonRestaurantAvoids} city="London" title="伦敦餐厅避雷" />
    </div>
  );
}
