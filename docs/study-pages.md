# Study pages and search

[Back to the README](../README.md)

The app builds its questions in the browser, so they never become pages a search engine can index. A script writes a
set of plain HTML pages beside the app:

| Page | What is on it |
| --- | --- |
| `/study-guide/` | The exam: format, cost, pass mark, what is new, the four sections, common questions |
| `/domains/<slug>/` | 4 pages, one per section: what it covers, the traps, and 8 sample questions with explanations |
| `/topics/` and `/topics/<slug>/` | A list page and 16 topic pages, each with 6 sample questions |
| `/about/`, `/privacy/`, `/contact/` | What the site is, what it stores, how to get in touch |

The questions on these pages are plain HTML, so people without JavaScript and crawlers see them. They are a small
sample on purpose, so the pages are a study resource and not a copy of the whole bank. The home screen links to them
under "Read up first".

## Regenerating

```
node tools/build-pages.mjs
```

The pages are generated and committed. Netlify does not run the script. Do not edit the pages by hand.

It reads `data/*.js` (and never changes it), and `ads-config.js`. It writes all the pages in the table, `sitemap.xml`,
`robots.txt` and `ads.txt`. In `index.html` it changes two things: the block between `<!-- SEO:START -->` and
`<!-- SEO:END -->` (title, description, canonical, social tags, structured data), and the question count in elements
marked `data-bank-count`.

The sample questions are picked the same way every run, one topic at a time. The `lastmod` dates in the sitemap are
set to the day you run it.

Run it when:

- you add or change questions,
- you edit the page text or the FAQ inside `tools/build-pages.mjs`,
- you change `ads-config.js`,
- the site's address changes.

The "last updated" date on the privacy page is `PRIVACY_UPDATED` in the script. Change it only when the policy's
wording changes.

A topic page finds its questions by their `topic` text (`matchTopics` in the script). If a page matches no questions,
the script stops with an error.

## Changing the site's address

The base address is `SITE_URL` in `seo.config.mjs`. Canonical tags, social tags, structured data, the sitemap and
`robots.txt` come from it.

1. Add the domain in Netlify (Site configuration, Domain management) and point DNS at it.
2. Edit `SITE_URL`.
3. Run the script and commit the result.

A domain change also needs, outside the script: the Firebase
[authorized domains](sign-in-and-sync.md#routine-jobs), and the allowed hosts in `netlify/functions/chat.mjs`.

## Exam facts (as the site states them, 2026)

- 50 to 60 questions in 120 minutes, multiple choice and multiple select.
- Costs $125 USD plus tax where it applies. Retakes cost the same.
- Valid for 3 years. A shorter renewal exam opens 180 days before expiry.
- Google does not publish the pass mark. About 70% is the commonly quoted figure. Aim for a steady 80% or more on
  mock exams here before booking.
- Sections: setting up a cloud solution environment (about 20%), planning and implementing (about 30%), ensuring
  successful operation (about 30%), configuring access and security (about 20%).
- Google recommends 6 months or more of hands-on experience. Pair this app with the free tier or Google Skills labs.
  The exam rewards having typed `gcloud` commands.

Check these against Google before booking:
[certification page](https://cloud.google.com/learn/certification/cloud-engineer) and
[exam guide (PDF)](https://services.google.com/fh/files/misc/associate_cloud_engineer_exam_guide_english.pdf).
