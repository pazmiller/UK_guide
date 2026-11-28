import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buildKnowledgeBase } from './build-rag-kb.mjs';
import { findGeneratedCity, parseGeneratedCities } from '../data/generatedCityData';
import { countCityRecommendations, mergeCityRegistry } from '../data/cityRegistry';
import { colchesterData } from '../data/colchester';
import { edinburghData } from '../data/edinburgh';
import { glasgowData } from '../data/glasgow';
import { nottinghamData } from '../data/nottingham';
import { southamptonData } from '../data/southampton';
import { swanseaData } from '../data/swansea';
import { yorkData } from '../data/york';
import { mergeAvoidEntries } from '../data/avoids';
import { copenhagenData } from '../data/europa/copenhagen';
import { icelandData } from '../data/europa/iceland';
import { kolnData } from '../data/europa/koln';
import { parisData } from '../data/europa/paris';
import { polandData } from '../data/europa/poland';
import { stockholmData } from '../data/europa/stockholm';

const generatedContent = JSON.parse( await readFile( 'src/DATA.json', 'utf8' ) );
const cities = parseGeneratedCities( generatedContent );

test( 'city reader preserves generated avoid photos and accepts legacy avoids without photos', () => {
  const generated = buildKnowledgeBase( `Bath｜Bath（避雷）
城市标识： bath
城市描述： Bath
城市封面： /locations/bath.webp
国家： uk
导航顺序： 40
Sanremo （意大利餐厅）
避雷原因： 四季披萨太咸
图片： /contributions/36/1.webp` );
  const [bath] = parseGeneratedCities( generated );
  assert.deepEqual( bath.avoids[0].images, ['/contributions/36/1.webp'] );
  const legacy = { name: 'Older entry', reason: '旧投稿' };
  const read = ( entry: unknown ) => parseGeneratedCities( { ...generated, cities: [{ ...bath, avoids: [entry] }] } );
  assert.deepEqual( read( legacy )[0].avoids, [legacy] );
  assert.throws( () => read( { ...legacy, images: [''] } ) );
  assert.throws( () => read( { ...legacy, unexpected: true } ) );
} );

test( 'York maps from generated content into the city page data shape', () =>
{
  const york = findGeneratedCity( cities, 'york' );

  assert.ok( york );
  assert.equal( york.name, '约克' );
  assert.equal( york.nameEn, 'York' );
  assert.equal( york.heroImage, '/locations/york.png' );
  assert.equal( york.restaurants.length, 12 );
  assert.equal( york.restaurants[ 0 ].name, 'Bettys Café Tea Rooms' );
  assert.equal( york.restaurants[ 0 ].cuisine, 'British' );
  assert.equal( york.restaurants[ 0 ].images[ 0 ], "/Betty's Tea.png" );
  assert.deepEqual(
    york.restaurants.find( restaurant => restaurant.slug === 'corner-grill-house' )?.mustTry,
    [ '20oz T骨牛排（£59/份，适合2人）' ],
  );
  assert.equal(
    york.restaurants.find( restaurant => restaurant.name === '一品香' )?.slug,
    'yi-pin-xiang',
  );
} );

test( 'unknown city slugs do not map to a city page', () =>
{
  assert.equal( findGeneratedCity( cities, 'not-a-real-city' ), undefined );
} );

test( 'the dynamic registry resolves every existing Other Cities slug', () =>
{
  const registry = mergeCityRegistry( cities, [
    yorkData,
    glasgowData,
    southamptonData,
    swanseaData,
    colchesterData,
    nottinghamData,
    edinburghData,
  ] );

  assert.deepEqual(
    registry.map( city => city.slug ).sort(),
    [...new Set( ['colchester', 'edinburgh', 'glasgow', 'nottingham', 'southampton', 'swansea', 'wiltshire', 'york',
      ...cities.filter( city => city.country === 'uk' ).map( city => city.slug )] )].sort(),
  );
  assert.equal( registry.find( city => city.slug === 'york' )?.restaurants[ 0 ].id, 'york-restaurant-bettys-cafe-tea-rooms' );
  assert.equal( registry.find( city => city.slug === 'nottingham' )?.restaurants.length, 8 );
  assert.equal( countCityRecommendations( registry.find( city => city.slug === 'nottingham' )! ), 8 );
  assert.equal( countCityRecommendations( registry.find( city => city.slug === 'swansea' )! ), 9 );
} );

test( 'avoid directory keeps separate cities, merges legacy duplicates and preserves images', () => {
  const entry = { name: 'Sanremo （意大利餐厅）', city: 'Bath', reason: '投稿原文', category: 'Bath｜Bath（避雷）', images: ['/contributions/36/1.webp'] };
  const items = mergeAvoidEntries( [{ ...entry, city: 'London', type: 'restaurant' }], [entry, entry, {...entry, city: 'London'}] );
  assert.equal( items.length, 2 );
  assert.deepEqual( items.find( item => item.city === 'Bath' ), {...entry, type: 'restaurant'} );
} );

test( 'the dynamic registry resolves every existing Europa slug', () =>
{
  const registry = mergeCityRegistry(
    cities.filter( city => city.country === 'europa' ),
    [ icelandData, polandData, stockholmData, copenhagenData, parisData, kolnData ],
  );

  assert.deepEqual(
    registry.map( destination => destination.slug ),
    [ 'iceland', 'poland', 'stockholm', 'copenhagen', 'paris', 'koln' ],
  );
  assert.equal( countCityRecommendations( registry.find( destination => destination.slug === 'iceland' )! ), 4 );
  assert.equal( countCityRecommendations( registry.find( destination => destination.slug === 'copenhagen' )! ), 2 );
  assert.equal( countCityRecommendations( registry.find( destination => destination.slug === 'koln' )! ), 1 );
} );
