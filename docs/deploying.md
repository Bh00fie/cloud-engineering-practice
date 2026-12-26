# Deploying

[Back to the README](../README.md)

Netlify serves the repo as it is. `netlify.toml` sets the publish directory to `.`, so there is no build step. It
also sets three security headers, the functions folder, and 301 redirects from the two old domain study pages.

**Because the whole repo is published, everything committed is reachable on the live site**, including this folder,
`admin/`, `tools/` and `tests/`. `robots.txt` only asks crawlers to skip some of them. Never commit a secret.
`.gitignore` keeps out `.env` files, `.netlify/`, `node_modules/` and `.claude/`.

## Deploy a change

Edit, commit and push to `main`. Netlify redeploys in about 30 seconds. Nothing needs doing on the Google Cloud side,
unless you changed `firestore.rules` (see [Sign-in and sync](sign-in-and-sync.md)).

## Where things are

| What | Where |
| --- | --- |
| Live site | <https://cloudaceprep.com> |
| Repository (deploy source) | <https://github.com/Bh00fie/cloud-engineering-practice> |
| Netlify dashboard | <https://app.netlify.com> (site: gcpcloudengineering) |
| Firebase consoles | Listed in [Sign-in and sync](sign-in-and-sync.md) |

## Domains

- The site is served from `cloudaceprep.com`, registered at names.co.uk, with DNS delegated to Netlify.
- `www.cloudaceprep.com` redirects (301) to the bare domain. Netlify does this; it is not in `netlify.toml`.
- The old address `gcpcloudengineering.netlify.app` has no redirect in `netlify.toml`, so it should keep serving the
  site. Every page's canonical tag points at `cloudaceprep.com`, so search engines treat them as one and old links
  keep working.

For a hard redirect from the old address, add to `netlify.toml`:

```toml
[[redirects]]
  from = "https://gcpcloudengineering.netlify.app/*"
  to = "https://cloudaceprep.com/:splat"
  status = 301
  force = true
```

To change the site's address, see [Study pages and search](study-pages.md#changing-the-sites-address).

## Environment variables

`GEMINI_API_KEY`, only for the [chat helper](chat.md). Set it in Netlify, never in the repo.
