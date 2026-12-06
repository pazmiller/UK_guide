// Fails when a city added to the generated registry has digits in its slug.
// Digits there almost always mean a postcode was typed into the contribution's
// city field (e.g. "Bath BA1 1TP" became a separate city "bath-ba1-1tp").
//
// Usage: node scripts/check-city-slugs.mjs [base DATA.json] [head DATA.json]
// Without a base file every city counts as new.
import { readFileSync } from 'node:fs';

const [ basePath, headPath = 'src/DATA.json' ] = process.argv.slice( 2 );
const slugsIn = file => new Set( ( JSON.parse( readFileSync( file, 'utf8' ) ).cities ?? [] ).map( city => city.slug ) );

const base = basePath ? slugsIn( basePath ) : new Set();
const added = [ ...slugsIn( headPath ) ].filter( slug => !base.has( slug ) );
const invalid = added.filter( slug => /\d/.test( slug ) );

if ( invalid.length )
{
  console.error( `New city slug(s) contain digits: ${invalid.join( ', ' )}` );
  console.error( 'A postcode was probably typed into the city field. Move the entry under the existing city in src/DATA.md, then run npm run build:rag.' );
  process.exit( 1 );
}

console.log( `City slugs OK (${added.length} new).` );
