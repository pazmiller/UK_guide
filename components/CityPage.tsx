import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import RestaurantFilteredGrid from './RestaurantFilteredGrid';
import ClickableAttractionGrid from './ClickableAttractionGrid';
import AvoidSection from './AvoidSection';
import TipsSection from './TipsSection';
import CityAsciiPoster from './CityAsciiPoster';
import styles from './CityBanner.module.css';
import { CityData } from '@/data/types';

interface CityPageProps {
  data: CityData;
  backLink: string;
  backLabel: string;
}

const COUNTRY_LABELS: Record<string, string> = {
  Iceland: 'Iceland',
  Poland: 'Poland',
  Stockholm: 'Stockholm Sweden',
  København: 'Copenhagen Denmark',
  Paris: 'Paris France',
  Köln: 'Köln Germany',
};

// Newly submitted destinations keep their photo until their clip is exported.
const POSTER_SLUGS = {
  uk: new Set(['bath', 'colchester', 'edinburgh', 'glasgow', 'middlesbrough', 'nottingham',
    'oxford', 'southampton', 'swansea', 'wiltshire', 'york']),
  europa: new Set(['copenhagen', 'iceland', 'koln', 'paris', 'poland', 'stockholm']),
};

export function getLocationHint(data: CityData): string {
  if (data.country === 'europa') {
    return COUNTRY_LABELS[data.nameEn] ?? `${data.nameEn}`;
  }
  // UK cities
  return `${data.nameEn} UK`;
}

export default function CityPage({ data, backLink, backLabel }: CityPageProps) {
  const locationHint = getLocationHint(data);
  const posterBase = POSTER_SLUGS[data.country].has(data.slug) ? `/locations/${data.slug}` : null;
  return (
    <div className="pt-16 bg-[#FBF8F1]">
      <section className={styles.banner} aria-labelledby="city-title">
        <div className={styles.frame}>
          <div className={styles.photo}
            style={{ backgroundImage: `url(${posterBase ? posterBase + '-poster.webp' : data.heroImage})` }}
          />
          {posterBase && <CityAsciiPoster key={posterBase} src={`${posterBase}-ascii.mp4`}
            desktopSrc={`${posterBase}-hd-ascii.mp4`}
            name={data.name} />}
          <div className={styles.shade} />
          <Link href={backLink} className={styles.back}>
            <ArrowLeft size={16} aria-hidden /> {backLabel}
          </Link>
          <h1 id="city-title" className={styles.title}>
            <span>{data.name}</span>{' '}
            <span className={styles.placeName}>{data.nameEn}</span>
          </h1>
        </div>
        {data.description && (
          <div className={styles.caption}>
            <p>{data.description}</p>
          </div>
        )}
      </section>

      {/* Restaurants */}
      {data.restaurants.length > 0 && (
        <section className="py-16 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-3xl font-bold text-[#1D3557]">
                推荐餐厅
              </h2>
            </div>
            <RestaurantFilteredGrid restaurants={data.restaurants} locationHint={locationHint} />
          </div>
        </section>
      )}

      {/* Cafes */}
      {data.cafes && data.cafes.length > 0 && (
        <section className="py-16 bg-[#FBF8F1]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-3xl font-bold text-[#1D3557] mb-8">
              甜品 / 咖啡 / 饮品
            </h2>
            <RestaurantFilteredGrid restaurants={data.cafes} locationHint={locationHint} queryScope="cafe" />
          </div>
        </section>
      )}

      {/* Attractions */}
      {data.attractions && data.attractions.length > 0 && (
        <section className="py-16 bg-[#FBF8F1]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-3xl font-bold text-[#1D3557] mb-8">
              景点推荐
            </h2>
            <ClickableAttractionGrid attractions={data.attractions} locationHint={locationHint} />
          </div>
        </section>
      )}

      {/* Avoid */}
      {data.avoids && data.avoids.length > 0 && (
        <AvoidSection items={data.avoids} city={data.nameEn} />
      )}

      {/* Tips */}
      {data.tips && data.tips.length > 0 && (
        <TipsSection tips={data.tips} />
      )}
    </div>
  );
}
