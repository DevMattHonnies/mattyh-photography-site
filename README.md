# Matty H Photography — website

A fast, static rebuild of mattyhphotos.com with a built-in booking flow. No CMS, no monthly platform fee: the only recurring cost is the domain.

## What's here

```
content/site.json     All site text, nav, packages, pricing, availability, booking settings
content/blog/*.md     Blog posts (Markdown with a small front-matter block)
images/               Photos at 500 / 1000 / 1500 px wide, named <id>-<size>.jpg
src/css, src/js       Styles, site behaviour, booking flow
build.mjs             Generates the site into dist/ (plain Node, no dependencies)
netlify.toml          Build + caching settings for Netlify
```

## Build

```
node build.mjs            # production -> dist/
node build.mjs --preview  # smaller clickable preview -> dist-preview/
```

Requires Node 18 or newer. Nothing to install.

## Edit the site

- **Text, prices, packages, nav:** `content/site.json`. Each package has a `priceLabel`, bullet `points`, and a `deposit` (shown in the booking sidebar).
- **Home hero:** `home.hero` in `content/site.json`: a list of `images` that rotate every few seconds, plus a kicker, title, line of text and two buttons that stay put. Add or reorder image ids to change what rotates.
- **Gallery length:** `galleryMax` caps how many photos a gallery page shows (30 by default). The full list stays in the file, so raising the cap brings them back.
- **Concerts page:** `concerts` in `content/site.json` holds the pitch, the three offers (with the 8-hour and 48-hour turnaround lines), venues and the artist list. The photo-pass form posts as the `concert` form.
- **Availability for booking:** `booking.availability` in `content/site.json`:
  - `weekdays`: days you take sessions, 0 = Sunday … 6 = Saturday (Monday is off by default)
  - `slots`: the times of day a client can pick
  - `leadDays`: how many days' notice you need
  - `maxDaysAhead`: how far out people can book
  - `blackout`: dates to block, e.g. `["2027-07-04", "2027-12-25"]`
- **Blog post:** add a `.md` file in `content/blog/` with the same front-matter as the existing posts. `{{gallery: id1, id2}}` on its own line inserts a photo grid.
- **Add a gallery:** drop photos into `images/` as `<id>-500.jpg`, `<id>-1000.jpg`, `<id>-1500.jpg`, then add an entry under `galleries` in `content/site.json` and list the id in `order`.
  Or run `node tools/add-gallery.mjs --folder <jpegs> --slug <slug> --title "Name" --subtitle "Venue" --cat concerts --max 20`, which resizes, names the files and registers the gallery for you. It uses ImageMagick or Pillow if present and falls back to macOS `sips`. Files are taken in filename order, so if the export mixes two camera bodies, copy the picks into a folder with a numeric prefix in capture order first.
- **Email / phone in the footer:** fill `business.email` and `business.phone`.

## Hosting (free) and forms

Recommended: **Netlify**. Free tier covers this site's traffic, builds it from GitHub on every push, and includes form handling.

1. Push this folder to a GitHub repository.
2. In Netlify: *Add new site → Import from Git*. Build command and publish folder are already set in `netlify.toml`.
3. *Forms* in the Netlify dashboard: the `booking` and `contact` forms appear after the first deploy. Turn on email notifications so every booking request lands in your inbox. Free tier allows 100 submissions a month.
4. Domain: in Netlify *Domain management* add `www.mattyhphotos.com`, then at your registrar point the `www` CNAME to the Netlify address it gives you (and the apex record if you use the bare domain). Pixieset stays live until DNS changes, so there is no downtime.

Alternatives: Cloudflare Pages or GitHub Pages also host it free, but they have no form handling. For those, set `booking.formEndpoint` in `content/site.json` to a Formspree endpoint (free tier: 50 submissions a month) and the same forms post there instead.

## Booking modes

**App mode (the shared bookings app).** When the bookings, payments and contracts app (`~/mattyh-bookings-app`) is hosted, set `booking.mode` to `"app"` and `booking.appUrl` to the app's address for this brand, including the brand path, for example `"https://book.mattyhphotos.com/mattyh"`. The booking page then hands the client to the app as soon as they pick a package (the package is preselected there), and the app shows live calendar availability, takes the deposit or full payment through Stripe and sends the contract. Leave `appUrl` empty and the page falls back to request mode.

**Request mode (default, works out of the box).** The client picks a package, a date and a time of day, fills in their details, and the request is emailed to you. You confirm, send your agreement and deposit invoice (Square, Stripe, Venmo, whatever you use today), and the date is held once the deposit is in. Nothing to subscribe to.

**Calendar mode (optional, still free).** If you want clients to see your real availability and pay the deposit on the spot:

1. Create a free Cal.com account, connect Google Calendar, and create one event type per package (e.g. `family-session`, `couples-session`, `senior-session`, `elopement-consult`, `branding-consult`). Add a Stripe payment to each event type for the deposit.
2. In `content/site.json` set `booking.mode` to `"calcom"`, `booking.calcom.username` to your Cal.com username, and match the event slugs under `booking.calcom.events`.
3. Rebuild and deploy. The booking page then embeds your Cal.com calendar after the client chooses a package.

## New pages and where their settings live

- **Gift certificates** (`/gift-certificates/`): options come from `gift` in `content/site.json`. Set `business.giftPaymentLink` to a Stripe Payment Link (or Square, PayPal) and a Buy button appears; without it the page takes requests by form.
- **Locations** (`/locations/`): `locations.places`, each with a name, tag line, text, "best for" and three image ids.
- **Senior questionnaire** (`/senior-questionnaire/`): posts as the `senior-questionnaire` form. Linked from the Senior package and from the booking confirmation for senior sessions.
- **Client galleries** (`/client-galleries/`): set `business.clientGalleriesUrl` to your Pixieset client gallery address to show the Open button; the lookup form works either way.
- **Reviews**: set `business.googleReviewUrl` (from your Google Business Profile, "Get more reviews") and a Leave a review section appears on Testimonials.
- **Shooting next**: add entries to `concerts.upcoming` like `{"date":"2027-07-18","artist":"Band","venue":"Britt Festival, Jacksonville"}`. The section only shows when the list isn't empty.
- **Dark concert theme**: the concerts page and concert galleries use `theme-dark`; colours are at the bottom of `src/css/site.css`.
- **Instagram**: `docs/instagram.md` explains the one-time setup, `tools/instagram-post.mjs` posts a photo or carousel, and `docs/instagram-pinned-posts.md` has the three pinned-post captions.

## Client galleries

This site is the public portfolio and booking front door. Private client gallery delivery (password galleries, proofing, print orders) is a different job. Pixieset's free plan still works for that, or use any gallery service you like and link to it from the confirmation email.

## Notes

- Photos were pulled from the existing Pixieset site at 500, 1000 and 1500 px. For a crisper look on large screens, drop in 2000 px versions from the originals and add `2000` to `SIZES` in `build.mjs`.
- Headings use Jost and body text uses Lato (Google Fonts, free). The Pixieset site used Freight Neo and Freight Text, which are paid Adobe fonts; swap them in if you have an Adobe Fonts subscription.
- A few typos and a leftover "This is a paragraph. Click edit…" placeholder from the old site were cleaned up in the copy.
