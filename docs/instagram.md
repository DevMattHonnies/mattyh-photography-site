# Posting to Instagram from this project

Instagram only allows automated posting through Meta's Instagram Graph API, and only for a
**Business or Creator** account that is linked to a **Facebook Page**. There is no way around
that; personal accounts cannot post by API. Pinning a post is also not available by API, so pin
from the app after it's published.

One-time setup (about 20 minutes):

1. In the Instagram app: Settings → Account type → switch to Creator (free). Then link the account
   to a Facebook Page (create one named Matty H Photography if you don't have one).
2. Go to developers.facebook.com, create an app (type: Business), and add the **Instagram Graph API**
   product.
3. In the app's Graph API Explorer, pick your app, add the permissions `instagram_basic`,
   `instagram_content_publish` and `pages_show_list`, and generate a user token. Exchange it for a
   long-lived token (Meta's docs: "Get a long-lived access token"). It lasts about 60 days; the
   script will tell you when it has expired.
4. Find your Instagram user id: call `GET /me/accounts` for your Page id, then
   `GET /{page-id}?fields=instagram_business_account`.

Then post with:

```
IG_USER_ID=... IG_ACCESS_TOKEN=... node tools/instagram-post.mjs \
  --image https://www.mattyhphotos.com/images/<id>-1500.jpg \
  --caption "$(cat docs/instagram-pinned-posts.md | sed -n '/^## Post 1/,/^## Post 2/p')"
```

Add `--dry-run` to see what would be sent without posting. Images have to be public URLs, which is
why this works best once the site is live. Keep the token out of the repository: put it in your shell
or a local `.env` you don't commit.

Ready-to-paste captions for the three pinned posts are in `docs/instagram-pinned-posts.md`.
