#!/usr/bin/env node
// Publish a photo (or carousel) to Instagram through Meta's Instagram Graph API.
// Needs: an Instagram Business or Creator account linked to a Facebook Page, and a
// long-lived access token with instagram_basic + instagram_content_publish (see docs/instagram.md).
//
// Usage:
//   IG_USER_ID=1784... IG_ACCESS_TOKEN=EAAB... node tools/instagram-post.mjs \
//     --image https://www.mattyhphotos.com/images/xyz-1500.jpg --caption "Caption text" [--image second.jpg ...] [--dry-run]
//
// Images must be public JPEG URLs (your live site works). Up to 10 images make a carousel.
// Pin the post afterwards from the Instagram app (the API has no pin endpoint).

const args = process.argv.slice(2);
const get = (flag, all = false) => { const out = []; for (let i = 0; i < args.length; i++) if (args[i] === flag) out.push(args[++i]); return all ? out : out[0]; };
const images = get('--image', true);
const caption = get('--caption') || '';
const dry = args.includes('--dry-run');
const USER = process.env.IG_USER_ID, TOKEN = process.env.IG_ACCESS_TOKEN;
const API = 'https://graph.facebook.com/v21.0';

if (!images.length) { console.error('Give at least one --image URL'); process.exit(1); }
if (!dry && (!USER || !TOKEN)) { console.error('Set IG_USER_ID and IG_ACCESS_TOKEN (see docs/instagram.md)'); process.exit(1); }

async function post(path, body) {
  if (dry) { console.log('POST', path, body); return { id: 'dry-run' }; }
  const res = await fetch(`${API}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, access_token: TOKEN }) });
  const json = await res.json();
  if (!res.ok || json.error) throw new Error(JSON.stringify(json.error || json));
  return json;
}
async function waitReady(id) {
  if (dry) return;
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${API}/${id}?fields=status_code&access_token=${TOKEN}`).then(r => r.json());
    if (r.status_code === 'FINISHED') return;
    if (r.status_code === 'ERROR') throw new Error('Media container failed: ' + JSON.stringify(r));
    await new Promise(r => setTimeout(r, 3000));
  }
  throw new Error('Timed out waiting for media to process');
}

(async () => {
  let creationId;
  if (images.length === 1) {
    const c = await post(`${USER}/media`, { image_url: images[0], caption });
    creationId = c.id;
  } else {
    const children = [];
    for (const url of images) children.push((await post(`${USER}/media`, { image_url: url, is_carousel_item: true })).id);
    for (const id of children) await waitReady(id);
    creationId = (await post(`${USER}/media`, { media_type: 'CAROUSEL', children, caption })).id;
  }
  await waitReady(creationId);
  const pub = await post(`${USER}/media_publish`, { creation_id: creationId });
  console.log(dry ? 'Dry run complete. Nothing was posted.' : `Posted. Media id: ${pub.id}. Open Instagram to pin it.`);
})().catch(e => { console.error('Failed:', e.message); process.exit(1); });
