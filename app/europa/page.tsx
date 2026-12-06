import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import EditorialRibbon from '@/components/EditorialRibbon';
import EuropaMap, { type EuropaMapItem } from '@/components/EuropaMap';
import styles from '@/components/CityIndex.module.css';
import { countCityRecommendations } from '@/data/cityRegistry';
import { EUROPE_MAP } from '@/data/maps/europeMap';
import { getEuropaDestinations } from '@/lib/server/cities';

const land = EUROPE_MAP.countries.map( country => country.d ).join( '' );
const countryPath = ( code: string ) => EUROPE_MAP.countries.find( country => country.code === code )?.d ?? '';

export default function EuropaPage()
{
  const destinations = getEuropaDestinations();
  const mapped: EuropaMapItem[] = destinations.flatMap( dest =>
  {
    const place = EUROPE_MAP.places[ dest.slug ];
    return place ? [ {
      slug: dest.slug,
      href: `/europa/${dest.slug}`,
      name: dest.name,
      nameEn: dest.nameEn,
      description: dest.description,
      image: dest.heroImage,
      count: countCityRecommendations( dest ),
      at: place.at,
      countryPath: countryPath( place.country ),
    } ] : [];
  } );
  // Destinations not yet placed on the map (see scripts/build-europe-map.mjs) are listed under it.
  const unmapped = destinations.filter( dest => !EUROPE_MAP.places[ dest.slug ] );
  // Unmapped destinations have no country code yet; count each as its own country.
  const countryCount = new Set( destinations.map( dest => EUROPE_MAP.places[ dest.slug ]?.country ?? dest.slug ) ).size;

  return (
    <>
    {/* Desktop: an atlas map with labelled destinations. */}
    <div className={`hidden lg:block ${styles.page}`}>
      <section className={`${styles.intro} ${styles.introCompact}`}>
        <div className={`${styles.container} ${styles.introGrid}`}>
          <div>
            <p className={styles.kicker}>CFFA UK · EUROPA</p>
            <h1 className={styles.heading}><span className={styles.red}>欧洲大陆</span><span lang="en">ACROSS THE CHANNEL<span className={styles.red}>.</span></span></h1>
            <p className={styles.lede}>在欧陆吃吃吃耍耍耍</p>
          </div>
          <p className={styles.tally}>{countryCount}<span>国</span></p>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="europa-map-heading">
        <div className={styles.container}>
          <div className={styles.chapterLine}><span>DEPARTURES FROM LONDON</span><span>{destinations.length} DESTINATIONS</span></div>
          <h2 id="europa-map-heading" className="sr-only">目的地地图</h2>
          <div className="mt-6">
            <EuropaMap
              width={EUROPE_MAP.width}
              height={EUROPE_MAP.height}
              land={land}
              graticule={EUROPE_MAP.graticule}
              london={EUROPE_MAP.london}
              items={mapped}
              countLabel="条"
            />
          </div>
          {unmapped.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              {unmapped.map( dest => (
                <li key={dest.slug}><Link href={`/europa/${dest.slug}`} className="underline underline-offset-4 hover:text-[#c3323a]">{dest.name} {dest.nameEn}</Link></li>
              ) )}
            </ul>
          )}
        </div>
      </section>
    </div>

    {/* Phones and tablets keep the card layout. */}
    <div className="pt-16 bg-[#FBF8F1] lg:hidden">
      {/* Hero */}
      <section className="relative overflow-hidden bg-[#FBF8F1] py-14 md:py-20 border-b border-[#1D3557]/10">
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-[1fr_0.82fr] gap-10 items-center">
            <div className="text-center lg:text-left">
              <h1 className="text-4xl md:text-5xl font-bold text-[#1D3557] mb-4">
                Europa
              </h1>
              <p className="text-xl text-[#1D3557]/70 max-w-2xl mx-auto lg:mx-0">
                探索欧洲大陆的美食与文化
              </p>
            </div>
            <div className="relative h-[260px] md:h-[340px] overflow-hidden rounded-lg border border-[#1D3557]/10 bg-white shadow-sm">
              <div
                className="absolute inset-0 bg-cover bg-center"
                style={{ backgroundImage: `url(${destinations[ 0 ].heroImage})` }}
              />
              <div className="absolute inset-0 bg-[#1D3557]/10" />
              <EditorialRibbon className="absolute -bottom-2 left-0 h-20 w-full" />
            </div>
          </div>
        </div>
      </section>

      {/* Destination Cards */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {destinations.map( ( dest ) => (
              <Link key={dest.slug} href={`/europa/${dest.slug}`} className="group">
                <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-[#1D3557]/10 transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
                  <div
                    className="h-44 bg-cover bg-center transition-transform duration-500 group-hover:scale-105"
                    style={{ backgroundImage: `url(${dest.heroImage})` }}
                  />
                  <div className="p-5">
                    <h3 className="text-2xl font-bold text-[#1D3557] mb-1">{dest.name} {dest.nameEn}</h3>
                    <p className="text-[#1D3557]/60 text-sm mb-3">{dest.description}</p>
                    <span className="inline-flex items-center gap-2 text-[#E63946] font-semibold text-sm group-hover:gap-3 transition-all">
                      {countCityRecommendations( dest )} 家推荐 <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </Link>
            ) )}
          </div>
        </div>
      </section>
    </div>
    </>
  );
}
