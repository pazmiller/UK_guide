// Builds data/maps/europeMap.ts, the flat 2D map behind the desktop Europa index.
//
// Source: Natural Earth 1:50m Admin 0 countries (public domain), e.g.
//   https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson
// Usage: node scripts/build-europe-map.mjs path/to/ne_50m_admin_0_countries.geojson
//
// To put a new Europa destination on the map, add its slug to PLACES below and run the script again.
import { readFileSync, writeFileSync } from 'node:fs';

const [ sourcePath ] = process.argv.slice( 2 );
if ( !sourcePath )
{
  console.error( 'Usage: node scripts/build-europe-map.mjs <ne_50m_admin_0_countries.geojson>' );
  process.exit( 1 );
}

/** Destination slug → [longitude, latitude] of the pin, and the country to tint. */
const PLACES = {
  iceland: { at: [ -21.94, 64.15 ], country: 'ISL' }, // Reykjavík
  stockholm: { at: [ 18.07, 59.33 ], country: 'SWE' },
  copenhagen: { at: [ 12.57, 55.68 ], country: 'DNK' },
  poland: { at: [ 18.65, 54.35 ], country: 'POL' }, // Gdańsk
  koln: { at: [ 6.96, 50.94 ], country: 'DEU' },
  paris: { at: [ 2.35, 48.86 ], country: 'FRA' },
};
const LONDON = [ -0.13, 51.51 ];

const WIDTH = 1000;
// Geographic frame: Iceland in the north-west to the Baltic in the east, down to the top of Iberia and Italy.
const FRAME = { west: -25, east: 31, south: 41.5, north: 70 };

// Lambert azimuthal equal-area, centred on the frame.
const RAD = Math.PI / 180;
const lon0 = 6 * RAD;
const lat0 = 56 * RAD;
function project( [ lon, lat ] )
{
  const l = lon * RAD - lon0;
  const p = lat * RAD;
  const k = Math.sqrt( 2 / ( 1 + Math.sin( lat0 ) * Math.sin( p ) + Math.cos( lat0 ) * Math.cos( p ) * Math.cos( l ) ) );
  return [ k * Math.cos( p ) * Math.sin( l ), -k * ( Math.cos( lat0 ) * Math.sin( p ) - Math.sin( lat0 ) * Math.cos( p ) * Math.cos( l ) ) ];
}

// Fit the frame's edges to the view box.
const edge = [];
for ( let i = 0; i <= 20; i++ )
{
  const t = i / 20;
  const lon = FRAME.west + ( FRAME.east - FRAME.west ) * t;
  const lat = FRAME.south + ( FRAME.north - FRAME.south ) * t;
  edge.push( project( [ lon, FRAME.south ] ), project( [ lon, FRAME.north ] ), project( [ FRAME.west, lat ] ), project( [ FRAME.east, lat ] ) );
}
const minX = Math.min( ...edge.map( p => p[ 0 ] ) );
const maxX = Math.max( ...edge.map( p => p[ 0 ] ) );
const minY = Math.min( ...edge.map( p => p[ 1 ] ) );
const maxY = Math.max( ...edge.map( p => p[ 1 ] ) );
const scale = WIDTH / ( maxX - minX );
const HEIGHT = Math.round( ( maxY - minY ) * scale );
const toView = point =>
{
  const [ x, y ] = project( point );
  return [ ( x - minX ) * scale, ( y - minY ) * scale ];
};
const round = n => Math.round( n * 10 ) / 10;

// Vertices are clamped to a margin outside the view; anything drawn there is cut off by the SVG anyway.
const MARGIN = 40;
// Relative "dx dy" pairs; a minus sign doubles as the separator.
const relative = ( dx, dy ) => `${dx < 0 ? dx : ` ${dx}`}${dy < 0 ? dy : ` ${dy}`}`;
const clamp = ( n, max ) => Math.min( max + MARGIN, Math.max( -MARGIN, n ) );

function ringPath( ring )
{
  const points = [];
  for ( const coordinate of ring )
  {
    const [ x, y ] = toView( coordinate );
    const point = [ Math.round( clamp( x, WIDTH ) ), Math.round( clamp( y, HEIGHT ) ) ];
    const last = points.at( -1 );
    // Whole units (about a pixel on screen); drop vertices closer than 1.5 units to the previous one.
    if ( last && Math.hypot( point[ 0 ] - last[ 0 ], point[ 1 ] - last[ 1 ] ) < 1.5 ) continue;
    points.push( point );
  }
  if ( points.length < 3 ) return '';
  const xs = points.map( p => p[ 0 ] );
  const ys = points.map( p => p[ 1 ] );
  // Skip rings that sit entirely in the clamped margin.
  if ( Math.max( ...xs ) <= 0 || Math.min( ...xs ) >= WIDTH || Math.max( ...ys ) <= 0 || Math.min( ...ys ) >= HEIGHT ) return '';
  return `M${points[ 0 ].join( ' ' )}l${points.slice( 1 ).map( ( p, i ) => relative( p[ 0 ] - points[ i ][ 0 ], p[ 1 ] - points[ i ][ 1 ] ) ).join( '' ).replace( /^ /, '' )}z`;
}

const source = JSON.parse( readFileSync( sourcePath, 'utf8' ) );
const countries = [];
for ( const feature of source.features )
{
  const code = feature.properties.ADM0_A3;
  const polygons = feature.geometry.type === 'Polygon' ? [ feature.geometry.coordinates ] : feature.geometry.coordinates;
  const d = polygons.flatMap( polygon => polygon.map( ringPath ) ).filter( Boolean ).join( '' );
  if ( d ) countries.push( { code, d } );
}
countries.sort( ( a, b ) => a.code.localeCompare( b.code ) );

// A 5° graticule, for the old-atlas feel.
const graticule = [];
for ( let lon = -40; lon <= 50; lon += 5 )
{
  const line = [];
  for ( let lat = 30; lat <= 80; lat += 1 ) line.push( toView( [ lon, lat ] ).map( round ) );
  graticule.push( `M${line.map( p => p.join( ' ' ) ).join( 'L' )}` );
}
for ( let lat = 35; lat <= 75; lat += 5 )
{
  const line = [];
  for ( let lon = -40; lon <= 50; lon += 1 ) line.push( toView( [ lon, lat ] ).map( round ) );
  graticule.push( `M${line.map( p => p.join( ' ' ) ).join( 'L' )}` );
}

const places = Object.fromEntries( Object.entries( PLACES ).map( ( [ slug, place ] ) => [ slug, { at: toView( place.at ).map( round ), country: place.country } ] ) );

const output = `// Generated by scripts/build-europe-map.mjs from Natural Earth 1:50m countries (public domain). Do not edit by hand.

export type EuropeMapPlace = { at: [ number, number ]; country: string };

export const EUROPE_MAP = {
  width: ${WIDTH},
  height: ${HEIGHT},
  london: ${JSON.stringify( toView( LONDON ).map( round ) )} as [ number, number ],
  places: ${JSON.stringify( places )} as Record<string, EuropeMapPlace>,
  graticule: ${JSON.stringify( graticule.join( '' ) )},
  countries: ${JSON.stringify( countries )},
};
`;
writeFileSync( 'data/maps/europeMap.ts', output );
console.log( `Wrote data/maps/europeMap.ts: ${countries.length} countries, ${WIDTH}×${HEIGHT}, ${( output.length / 1024 ).toFixed( 0 )} KB` );
