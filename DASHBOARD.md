# Moon Zooom desk

Private page at `/dashboard`. It is not linked from the shop, not listed in `sitemap.xml`, and not named in `robots.txt`. The login page and the desk send `noindex, nofollow`.

## Public site

Shop pages, images, CSS, fonts, and `/js/cursor.js` are the same static files as before. Nothing in this dashboard is injected into them.

`middleware.js` runs only for this matcher:

```js
export const config = {
  matcher: [
    '/dashboard',
    '/dashboard/',
    '/dashboard/:path*',
    '/api/dashboard/:path*',
    '/api/auth/:path*',
  ],
};
```

A request for `/`, `/shop.html`, `/css/styles.css`, `/js/cursor.js`, `/fonts/…`, or `/img/…` does not match, so it never enters middleware and never calls a function. The only functions are:

- `api/auth/login.js`
- `api/auth/logout.js`
- `api/dashboard/data.js`

`vercel.json` keeps the existing host redirect, the `/racks.html` redirect, and the font, image, and favicon cache headers. The security headers on public URLs are the same values as before, including the same Content-Security-Policy. That rule’s source skips `/dashboard` and the dashboard API so the desk can allow same-origin `fetch`. Public URLs still match it.

## Sign-in

Set these three in the Vercel project environment. If any one is missing, the desk stays locked and sample numbers are not the reason.

- `DASHBOARD_USER`
- `DASHBOARD_PASS`
- `DASHBOARD_SESSION_SECRET` — a long random string

Do not commit them. `.env` is gitignored. Copy `.env.example` for the names.

The session cookie is `mz_session`, HttpOnly, SameSite=Lax, path `/`, for 7 days. It is marked Secure on HTTPS. Log out clears it. Eight failed attempts from one IP in 15 minutes get a short lockout.

Local preview, from the repo root:

```sh
DASHBOARD_USER=… DASHBOARD_PASS=… DASHBOARD_SESSION_SECRET=… node scripts/dev-server.js
```

Open `http://127.0.0.1:4173/dashboard`. `npm run verify` runs the same checks the preview server uses. The public shop preview is still `python3 -m http.server 4173`, which cannot sign in.

## Data

`/api/dashboard/data` requires the session. A normal response sends:

`Cache-Control: private, s-maxage=3600, stale-while-revalidate=86400`

and `Vary: Cookie`. The function also keeps the payload in memory for an hour. The Refresh button asks for `?refresh=1` and skips that cache. Vercel Hobby cron only runs daily, so there is no cron job. Opening the desk is what refreshes the numbers.

When a source has no credentials, its widgets use the sample catalog and show a **Sample data** badge. Those figures are not the shop. A live source does not wear the badge.

| Source | Live when | Otherwise |
| --- | --- | --- |
| Inventory | `data/inventory.json` with `"sample": false`, or `GOOGLE_SHEET_ID` | Sample catalog |
| eBay | `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, `EBAY_REFRESH_TOKEN` | Sample rows for eBay |
| Depop | `DEPOP_TOKEN` (optional `DEPOP_API_URL`, `DEPOP_USERNAME`) | Sample rows. Depop has no public seller API |
| Etsy | `ETSY_API_KEY` (`keystring:shared_secret`) and `ETSY_SHOP_ID` | Sample rows. `ETSY_ACCESS_TOKEN` adds paid receipts |
| Visitors | `GOATCOUNTER_API_KEY` and `GOATCOUNTER_CODE` or `GOATCOUNTER_API_BASE` | Sample 30-day series |
| Social | `INSTAGRAM_ACCESS_TOKEN` and `INSTAGRAM_USER_ID`, or `data/social.json` with `"sample": false` | Sample follower cards |

If the inventory file or sheet is live, it is the price list. A connected eBay, Depop, or Etsy account then only fills in view counts for matching SKUs or titles. If inventory is still sample and an account is connected, that platform’s rows come from the account.

Optional eBay settings: `EBAY_ENVIRONMENT=sandbox`, `EBAY_MARKETPLACE_ID` (default `EBAY_US`).

Optional sheet settings: `GOOGLE_SHEET_RANGE` (default `Inventory!A:K`), `GOOGLE_SHEET_GID`, `GOOGLE_SHEETS_API_KEY`, or `GOOGLE_SERVICE_ACCOUNT_JSON` (the service-account JSON in one line, sheet shared with that email). With only the sheet id, the tab needs to be readable by anyone with the link so the CSV export works.

`data/inventory.json` and `data/social.json` are gitignored. On this host, a file in the project can also be fetched by its URL, so a private price list is better kept in the Google Sheet.

### Inventory JSON

```json
{
  "sample": false,
  "currency": "USD",
  "items": [
    {
      "id": "sku-1",
      "title": "Pendleton wool board shirt",
      "platform": "ebay",
      "price": 96,
      "quantity": 1,
      "status": "listed",
      "listedAt": "2026-11-18",
      "soldAt": null,
      "views": 188,
      "url": ""
    }
  ]
}
```

`platform` is `ebay`, `depop`, `etsy`, or `in-store`. `status` is `listed` or `sold`. `title` and `price` are required. `"sample": true` keeps the file on the sample side.

### Sheet columns

A header row, then one piece per row. Required headers are `title` and `price`. Also recognized: `platform`, `status`, `id` or `sku`, `quantity`, `listed`, `sold`, `views`, `url`, `currency`.

### GoatCounter

This desk only reads stats. It does not add a count script, tag, or request to the public pages. Leave `GOATCOUNTER_CODE` and `GOATCOUNTER_API_KEY` empty and the visitor widgets stay on sample data. When both are set, the adapter reads `/api/v0/stats/total`, `/hits`, and `/toprefs` for the last 30 days. Counting itself is a separate change to the public HTML, and this repo does not make that change.

### Social file

```json
{
  "sample": false,
  "accounts": [
    {
      "platform": "Instagram",
      "handle": "@moonzooom_sc",
      "url": "https://www.instagram.com/moonzooom_sc/",
      "followers": 0,
      "mediaCount": 0,
      "history": [{ "date": "2026-12-01", "followers": 0 }]
    }
  ]
}
```

An Instagram token replaces the Instagram row. Other rows stay from the file.
