# Analytics, ads and consent

[Back to the README](../README.md)

**Both are switched on in the code.** Each has a config file with public ids, a loader, and its own consent banner.
Nothing is requested from Google until the visitor clicks **Accept** on the matching banner.

## Known problems

- **A new visitor gets two banners in the same place**, one on top of the other. They should be merged into one.
- **Only the results screen ever asks for an ad.** An empty slot is hidden by `.ad-slot:empty { display: none }`, and
  `activateVisibleSlots()` in `ads.js` skips hidden elements, so the `home` and `contentPage` slots are never filled.
  The results slot works because `reveal()` fills it directly. Fixing this puts ads on the home screen and every study
  page, so it is the owner's call.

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

### No personalised ads

Since 26 December 2026 every ad request asks Google for **non-personalised ads, for every visitor**. `ads.js` sets
`requestNonPersonalizedAds = 1` before it loads Google's script
([Google's instructions](https://support.google.com/adsense/answer/7670312)). To check it on the live site, accept ads,
open the browser's network panel and look for `npa=1` in the ad request.

They usually earn less. They still use cookies, to limit repeats and to report on ads in total, so the consent banner
stays ([what Google says](https://support.google.com/adsense/answer/9007336)).

### Consent: what is still open

The banner is a simple accept or decline gate. **It is not a Google-certified Consent Management Platform (CMP).**
Personalised ads in the EEA, the UK and Switzerland need a certified one. For non-personalised ads Google's own pages
differ: [one](https://support.google.com/adsense/answer/13554116) says traffic without a certified CMP may still get
them, [another](https://www.google.com/about/company/user-consent-policy-help.html) asks for a certified CMP whenever
ads are served there. The safe choice is to add one. AdSense has its own, under **Privacy & messaging**.

Never remove the setting above without a certified CMP, and change the privacy page first.

### Adding a placement

1. Create the ad unit in AdSense.
2. Paste its id into `SLOTS`.
3. Run `node tools/build-pages.mjs` and redeploy.

Starting again with a new account: apply with the live site, set `ADSENSE_CLIENT` once approved, then follow the
steps above and settle the consent question.
