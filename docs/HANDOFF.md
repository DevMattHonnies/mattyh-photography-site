# Handoff: continuing the Matty H Photography site on the Mac

This project is a static rebuild of mattyhphotos.com with booking. Everything is in this repository;
`README.md` explains how it's built and edited. This file is the to-do list for the next session.

## Where things stand (updated 2026-12-25)

- 52 pages build from `content/site.json`, `content/blog/*.md` and `images/`. Run `node build.mjs` (Node 18+, no installs).
- Preview of the current build: https://claude.ai/artifact/D7953K3SQPuDCP1TKFaYRG (owner-only).
- Booking flow, contact / photo-pass / gift / questionnaire / gallery-lookup forms all post to Netlify Forms once hosted.
- Fonts: Jost + Lato + Source Serif 4 from Google Fonts. Concert section uses the dark theme (`theme-dark` body class).
- Galleries added 2026-12-25 from `/Volumes/MattyHPhotos-EDITS` (20 frames each, Bailey 25): Elle King, KALEO,
  Shakey Graves, Modest Mouse, Allen Stone, Greensky Bluegrass, Portugal. The Man, Alison Krauss & Union Station,
  Fruition, MarchFourth, Hiss Golden Messenger, and Bailey (Senior 2027). They are in the nav, `order`, the
  concerts client and venue lists, and the Seniors/Concerts page descriptions.
- Blog posts published: "A Summer on the Hill - Britt Festival 2026", "Three Evenings with the Ashland Folk
  Collective", "Bailey, Class of 2027 - A November Senior Session". `content/blog/drafts/` is empty.
- The Britt post also shows the openers: 26 frames named `<headliner>-opener-NNN` in `images/`, used only by the
  post (no gallery registered; `build.mjs` copies any image a page references). KALEO's opener Vincent Lima has
  no export, so that section has no opener grid.
- Nav dropdowns (Portraits, Seniors, Weddings, Concerts) are alphabetical, ignoring a leading "The"; the
  category pages still follow `order.*` (biggest names first). The Info menu keeps its hand order.
- Ashland Folk Collective is listed as a client (they hire Matty for the Free Concert Series in Lithia Park and
  other events); Hiss Golden Messenger is tagged Fry Family Farm, the last Fry show of the 2026 season.
- `tools/add-gallery.mjs` now falls back to macOS `sips` when neither ImageMagick nor Pillow is installed, so it
  runs on this Mac with nothing to install. Frames from two camera bodies interleave in time, so sort picks by
  capture time (exiftool `-DateTimeOriginal`) and copy them with a numeric prefix before importing; the tool orders
  by filename.

## Review before going live

- **Bonnie Raitt (June 3) has no gallery.** The export folder, and the RAW folder behind it, stop at 19:57,
  before her set: it is festival-grounds coverage only (gates, lawn, beer garden, the Enfield side stage). The
  Britt blog post says so in one line; delete that line if you'd rather not mention it.
- **Alison Krauss** was shot from the seats and lawn with a long lens, not the pit. The 20 frames hold up, but
  check you're happy with that gallery being public. The blog post says it was shot from the house.
- **Opener names in the Britt post**: Matty confirmed 3 Men and a Baby (Modest Mouse side stage), Danielle Kelly
  Soul Project (Allen Stone side stage), Jimmy Fretwell (Greensky side stage) and Johnny Franco with his brother
  Dom (Portugal. The Man main-stage opener). The rest came from the frames or listings: Grayson Jenkins (kick
  drum, Elle King), Vincent Lima (listings, KALEO), DUG (case lettering) and Adam Gabriel (merch sign, Shakey
  Graves), Sun Atoms (kick drum, Modest Mouse), The Dip (listings, Allen Stone), Danger Kitty (backdrop,
  Portugal. The Man), Theo Lawrence (tour listings, Alison Krauss). The Elle King side-stage act is unnamed.
  Band members are described, never named, except the headliners.
- **Bailey post** names no park, bookstore or school. Add them if she's happy with that.
- Gallery covers were chosen to survive both the 4:5 Seniors/Concerts cards and the 3:2 concerts-page cards;
  change `cover` in `content/site.json` to any image id in the gallery if you prefer another.

## Then: go live

1. Push to GitHub (this repo; ~800 new image files, about 240 MB). 2. Netlify: Add new site, Import from Git;
`netlify.toml` has the settings. 3. Netlify Forms: enable email notifications. 4. Add `www.mattyhphotos.com`
in Netlify Domain management and point DNS there. Full steps in `README.md`.

## Still to fill in (one-line edits in content/site.json)

- `business.email`, `business.phone`
- `business.giftPaymentLink` (Stripe / Square link) for a Buy button on gift certificates
- `business.clientGalleriesUrl` (Pixieset client gallery address)
- `business.googleReviewUrl` (Google Business Profile review link)
- `booking.availability.weekdays` (currently Mondays off as a placeholder) and blackout dates
- `concerts.upcoming` for the "Shooting next" list
- Instagram: `docs/instagram.md`, `docs/instagram-pinned-posts.md`, `tools/instagram-post.mjs`

## More galleries worth adding later (exports on the drive, not yet imported)

Britt 2025 season (Tash Sultana, Lime Cordiale, Mat Kearney, Kelsea Ballerini, Miko Marks, Rainbow Kitten
Surprise 8-10-25), Molly Tuttle (Holly Theatre, 10-18-25), Glitterfox (AFC, 6-23-25), the Flipturn 2025 export,
and the portrait/wedding folders (Alejandra and Damen, Alyssa and Danny weekend, Nova, Lunar Eclipse). Same
import tool; see `README.md`.
