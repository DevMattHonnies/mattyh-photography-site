# Handoff: continuing the Matty H Photography site on the Mac

This project is a static rebuild of mattyhphotos.com with booking. Everything is in this repository;
`README.md` explains how it's built and edited. This file is the to-do list for the next session.

## Where things stand

- 37 pages build from `content/site.json`, `content/blog/*.md` and `images/`. Run `node build.mjs` (Node 18+, no installs).
- Preview of the current build: https://claude.ai/artifact/D7953K3SQPuDCP1TKFaYRG (owner-only).
- Booking flow, contact / photo-pass / gift / questionnaire / gallery-lookup forms all post to Netlify Forms once hosted.
- Fonts: Jost + Lato + Source Serif 4 from Google Fonts. Concert section uses the dark theme (`theme-dark` body class).

## Next: add galleries from the exports drive

Exports live at `/Volumes/MattyHPhotos-EDITS` on the Mac. Use the import tool for each show. It resizes
to 500/1000/1500 px, names the files, and registers the gallery in `content/site.json`.

Target: pick the strongest frames first (copy them into a scratch folder, or use `--max`), aiming for
about 20 photos per Britt / AFC show, like the existing concert galleries, and about 25 for Bailey.

```
# Britt Festival 2026 (category: concerts)
node tools/add-gallery.mjs --folder "/Volumes/MattyHPhotos-EDITS/<Bonnie Raitt export folder>" --slug bonnie-raitt --title "Bonnie Raitt" --subtitle "Britt Festival, Jacksonville, Oregon" --cat concerts --max 20
# repeat for: elle-king, kaleo, shakey-graves, modest-mouse, allen-stone, greensky-bluegrass, portugal-the-man, alison-krauss

# Ashland Folk Collective (category: concerts)
node tools/add-gallery.mjs --folder "<Fruition folder>" --slug fruition --title "Fruition" --subtitle "Ashland Folk Collective, Ashland, Oregon" --cat concerts --max 20
# repeat for: marchfourth (MarchFourth), hiss-golden-messenger (Hiss Golden Messenger)

# Bailey Peel (category: seniors)
node tools/add-gallery.mjs --folder "<Bailey folder>" --slug bailey --title "Bailey" --subtitle "Senior 2027" --cat seniors --max 25
```

Then in `content/site.json`:

1. Add the new galleries to the nav: Concerts and Seniors submenus under `nav`.
2. Update `concerts.clients` with the new artists and add "Ashland Folk Collective shows, Ashland" to `concerts.venues`.
3. Optionally reorder `order.concerts` so the biggest names come first.

Run `node build.mjs` and open `dist/index.html` to check.

## Then: blog posts

Two drafts are in `content/blog/drafts/`. Replace each `REPLACE` with image ids (the import tool prints
them, formatted like `bonnie-raitt-001`), fix any detail that isn't true (the descriptions were written
from folder names, not from being at the shows), move the files up into `content/blog/`, rebuild.
A third post about Bailey's senior session is worth writing once the gallery is in.

## Then: go live

1. Push to GitHub (this repo). 2. Netlify: Add new site, Import from Git; `netlify.toml` has the settings.
3. Netlify Forms: enable email notifications. 4. Add `www.mattyhphotos.com` in Netlify Domain management
and point DNS there. Full steps in `README.md`.

## Still to fill in (one-line edits in content/site.json)

- `business.email`, `business.phone`
- `business.giftPaymentLink` (Stripe / Square link) for a Buy button on gift certificates
- `business.clientGalleriesUrl` (Pixieset client gallery address)
- `business.googleReviewUrl` (Google Business Profile review link)
- `booking.availability.weekdays` (currently Mondays off as a placeholder) and blackout dates
- `concerts.upcoming` for the "Shooting next" list
- Instagram: `docs/instagram.md`, `docs/instagram-pinned-posts.md`, `tools/instagram-post.mjs`
