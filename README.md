# MOON ZOOOM

Static site for Moon Zooom, the vintage shop at 813 Pacific Avenue in Santa Cruz.

The round seal in `img/emblem.jpg` is the hero frame and the color source: black, cyan `#00A7B7`, yellow `#FDC20A`, and red `#E31C10`. Pink, purple, lime, and electric blue are the extra print colors. See `DESIGN.md` for the blueprint.

## Local preview

```bash
python3 -m http.server 4173
```

Open http://localhost:4173

## Production and design baseline

The canonical site is https://moonzooomsc.com/. Vercel serves the static files directly; no app server, database, or build step is required. `vercel.json` defines the production headers and the legacy Shop redirect. Python's preview server does not apply those headers.

The approved design is at `9c2fa97053b3708b361e436a550fed61f04f3e0a`. Preserve the layout, copy, and artwork when making infrastructure or performance changes. See `.cursor/rules/design.mdc` and `.cursor/rules/copy.mdc`.

The public pages are listed in `sitemap.xml`. Keep their canonical and Open Graph URLs aligned. Night and 404 are intentionally not indexed or listed.

The rendered photos use WebP; the original JPEGs are retained for source artwork, social previews, or existing links. If the homepage seal is ever replaced, update its WebP sizes, `favicon.ico`, and `apple-touch-icon.png` together.

## Pages

- `index.html` — home, seal as the hero frame
- `shop.html` — clothing, jewelry, collectibles, and the online shops (`/racks.html` redirects here)
- `inside.html` — photo gallery
- `story.html` — our story
- `visit.html` — hours, address, phone
- `night.html` — hidden page, linked from the star in the seal
- `404.html` — missing page

## Online

- Instagram: https://www.instagram.com/moonzooom_sc/
- Depop: https://www.depop.com/moonzooomsc/
- eBay: https://www.ebay.com/usr/indigolace1939

Each page carries the same links in its header (Instagram) and footer (all three). Update them everywhere if a handle changes.

Hours, phone, email, and social handles are the public listings for the store. Hours can change; the visit page says so.
