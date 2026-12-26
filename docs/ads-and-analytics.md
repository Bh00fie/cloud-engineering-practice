# Analytics, ads and consent

[Back to the README](../README.md)

**Both are switched on in the code.** Each has a config file with public ids, a loader, and its own consent banner.
Nothing is requested from Google until the visitor clicks **Accept** on the matching banner.

## Known problems

- **A new visitor gets two banners in the same place**, one on top of the other. They should be merged into one.

## Analytics (GA4)

- `analytics-config.js` holds `GA4_MEASUREMENT_ID`. It is set. An empty string turns analytics off: no script, no
  cookie, no banner.
- `analytics.js` is loaded on every page. It loads `gtag.js` only after consent, with Google Signals off and IP
  anonymising on. The choice is stored in localStorage.
- Events go through `window.trackEvent(name, params)`, which is safe to call at any time: `quiz_start` and
  `quiz_complete` in `app.js`, `signup` in `auth.js`.

To use another property: create it at <https://analytics.google.com>, put its id in `analytics-config.js` and
redeploy.

## Ads (AdSense)

The publisher id and three ad unit ids are in the repo. The repo does not show whether Google has approved the site
or whether ads are being served.

- `ads-config.js`: `ADSENSE_CLIENT` (the `ca-pub-` id) and one id per placement in `SLOTS`. These are public ids, not
  secrets. An empty `ADSENSE_CLIENT` turns everything off. A placement with an empty id stays empty.
- `ads.js`: the loader and consent gate. It does nothing without a publisher id and consent, and shows no ads when the
  site runs as an installed app.
- `ads.txt`: written by `tools/build-pages.mjs` from `ads-config.js`. Do not edit it.
  With an id set it holds `google.com, pub-<id>, DIRECT, f08c47fec0942fa0`.
- `about/`, `privacy/` and `contact/`: the pages AdSense reviewers look for. About also states that the questions are
  original.

### Placements

| Slot name | Where | State |
| --- | --- | --- |
| `home` | Home screen, below "Read up first" and above the export and reset buttons | On |
| `quizFeedback` | Below the Check and Next buttons, outside the question card | Off (empty id) |
| `results` | Results screen (`#results-promo-slot`), filled when a quiz ends | On |
| `contentPage` | One per study guide, domain and topic page | On |

Never put an ad above the first practice button, among the mode cards, or next to the answer options.

**Before turning on `quizFeedback`:** as the code stands, `renderQuestion()` shows that slot for the whole question,
not only after an answer is checked. Decide whether that is what you want.

Empty slots take no space. A filled one reserves at least 250px once AdSense reports it filled. An unfilled one is
hidden.

### Consent: what is missing

The banner is a simple accept or decline gate. **It is not a Google-certified Consent Management Platform (CMP).**
Google requires a certified, IAB-registered CMP to serve personalised ads to visitors in the EEA and UK. Nothing in
the code limits personalisation by region, although the privacy page says it is not enabled for them. Check the
AdSense settings, and pick one:

1. Add a certified CMP with its script tag. Several have free tiers.
2. Serve only non-personalised ads to the EEA and UK, with disclosure and a working opt-out. No certified CMP is
   needed, but revenue is much lower.
3. Do not serve ads in the EEA and UK.

Update the privacy page to match whichever you choose.

### Adding a placement

1. Create the ad unit in AdSense.
2. Paste its id into `SLOTS`.
3. Run `node tools/build-pages.mjs` and redeploy.

Starting again with a new account: apply with the live site, set `ADSENSE_CLIENT` once approved, then follow the
steps above and settle the consent question.
