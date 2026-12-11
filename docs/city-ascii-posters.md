# City detail ASCII posters

Other Cities and Europa **detail** pages use a local photo (`public/locations/<slug>-poster.webp`) and, only when visible with motion enabled, a local silent loop (`<slug>-ascii.mp4`). The indexes keep their static cover images. Newly registered destinations without an export still show their configured photo.

Use [living-ascii](https://github.com/yusen-dev/living-ascii/tree/510bd644e88d37a40a0143e8c926ad989f60da32) at the linked revision in a separate checkout. The photo must be the destination's actual `heroImage` from the merged city registry (Edinburgh: `public/locations/edinburgh.png`). Respect EXIF orientation, center-crop to 864×576, and export both a WebP still (quality 78) and a PNG for the renderer. Place the PNG in `input/<slug>.png`, run `npm ci` and `npm start`, then open, for example:

```text
http://127.0.0.1:5177/?img=input/edinburgh.png&width=624&amp=0.55&loop=6&fps=20&export=ascii
```

Once the tab says “done”, encode the web copy and check its loop in that checkout:

```sh
node_modules/ffmpeg-static/ffmpeg -i out/edinburgh-ascii.mp4 -vf scale=576:384:flags=lanczos -c:v libx264 -preset medium -crf 25 -pix_fmt yuv420p -movflags +faststart out/edinburgh-web.mp4
node scripts/check-loop.mjs out/edinburgh-web.mp4
```

If the encoded cut fails that check, encode from the rendered PNG sequence instead. Blend the final few frames toward frame zero and recheck the **encoded** file:

```sh
node_modules/ffmpeg-static/ffmpeg -framerate 20 -i out/edinburgh-ascii/f_%04d.png \
  -filter_complex "[0:v]scale=576:384:flags=lanczos,split[a][b];[b]trim=end_frame=1,loop=119:1:0,setpts=N/(20*TB)[first];[a][first]blend=all_expr='A*(1-clip((N-115)/5,0,1))+B*clip((N-115)/5,0,1)'" \
  -frames:v 120 -c:v libx264 -preset medium -crf 25 -x264-params ipratio=1:pbratio=1 -pix_fmt yuv420p -movflags +faststart out/edinburgh-smooth.mp4
node scripts/check-loop.mjs out/edinburgh-smooth.mp4
```

York retains its original export (width 720, slow preset, CRF 23). The standard clips are 576×384, 6 seconds at 20 fps. Copy the verified clip and WebP still into `public/locations/`, then add the destination to `POSTER_SLUGS` in `components/CityPage.tsx` and to `e2e/city-ascii.spec.ts`. No renderer or encoder is needed at build time or runtime.

**Desktop posters.** For every destination in `POSTER_SLUGS`, export both versions before enabling the poster. At first visible playback, viewports at least 1024 CSS pixels wide use `<slug>-hd-ascii.mp4` instead of the standard clip. Resizing does not download another version. Reduced-motion visitors see the photo without downloading a video. To reproduce the HD version:

1. Start with the destination’s original hero image (for example, `public/locations/edinburgh.png`), applying EXIF orientation first. Do not upscale the 864×576 intermediate or the mobile video. Render with `width=1280&height=560&focus=0.5,0.5&amp=0.55&loop=6&fps=20&export=ascii`.
2. In the renderer's `src/ascii.js`, keep the original 5×7 glyph atlas, but size the output grid to `ceil(W/8) × ceil(H/11)` and set `uCell` to `(8,11)`. In the reduction shader sample at `(cell * uCell + (vec2(x, y) + 0.5) * uCell / vec2(5.0, 7.0)) / uRes`. This keeps the strokes readable at banner size.
3. Encode from the PNG sequence using the seam-blend command above **without the scale filter**, with the slow preset and CRF 26. Verify the encoded loop before publishing.
