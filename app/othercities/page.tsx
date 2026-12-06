import ClickableRestaurantGrid from '@/components/ClickableRestaurantGrid';
import CityIndexBoard, { type CityIndexItem } from '@/components/CityIndexBoard';
import styles from '@/components/CityIndex.module.css';
import { countCityRecommendations } from '@/data/cityRegistry';
import { ukRecommendedChains } from '@/data/uk-budget';
import { getUkCities } from '@/lib/server/cities';

const cities: CityIndexItem[] = getUkCities().map( ( city, index ) => ( {
  href: `/othercities/${city.slug}`,
  marker: String( index + 1 ).padStart( 2, '0' ),
  name: city.name,
  nameEn: city.nameEn,
  description: city.description,
  image: city.heroImage,
  count: countCityRecommendations( city ),
} ) );
const totalPicks = cities.reduce( ( total, city ) => total + city.count, 0 );

export default function OtherCitiesPage()
{
  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div className={`${styles.container} ${styles.introGrid}`}>
          <div>
            <p className={styles.kicker}>CFFA UK · BEYOND LONDON</p>
            <h1 className={styles.heading}>其他城市<span lang="en">BEYOND LONDON<span className={styles.redDot}>.</span></span></h1>
            <p className={styles.lede}>伦敦之外，群员在英国各地吃过、走过、记下来的地方。挑一站，进去看餐厅、景点和当地小贴士。</p>
          </div>
          <dl className={styles.stats}>
            <div><dt>座城市 · CITIES</dt><dd>{cities.length}</dd></div>
            <div><dt>条推荐 · PICKS</dt><dd>{totalPicks}</dd></div>
          </dl>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="departures-heading">
        <div className={styles.container}>
          <div className={styles.chapterLine}><span>DEPARTURES FROM LONDON</span><span>{cities.length} DESTINATIONS</span></div>
          <h2 id="departures-heading" className="sr-only">城市目录</h2>
          <CityIndexBoard items={cities} countLabel="条" />
        </div>
      </section>

      <section className={styles.section} aria-labelledby="chains-heading">
        <div className={styles.container}>
          <div className={styles.chapterLine}><span>ON THE WAY</span><span>UK CHAINS</span></div>
          <div className={styles.sectionHead}>
            <h2 id="chains-heading">路上随便吃：UK 还不错的快餐</h2>
            <p>连锁品控稳定，哪座城市都找得到。</p>
          </div>
          <ClickableRestaurantGrid restaurants={ukRecommendedChains} locationHint="UK" variant="editorial" />
        </div>
      </section>
    </div>
  );
}
