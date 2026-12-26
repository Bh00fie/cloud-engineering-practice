# GCP Associate Cloud Engineer practice

A free practice exam for Google Cloud's Associate Cloud Engineer certification, with 745 questions.
Every answer comes with an explanation. You do not need an account.

**Live site: <https://cloudaceprep.com>**

Plain HTML, CSS and JavaScript. No framework and no build step for the app. Hosted on Netlify, with optional
sign-in through Firebase.

![The home screen with example progress: a cloud of puffs, one per question, with the sun behind and rain below](docs/home-day.png)

## What makes it different

| | Typical | Here |
| --- | --- | --- |
| Paid practice sets (Udemy and similar) | Roughly 100 to 350 questions, bought per course | 745 questions, free |
| Free question pages (blogs, training sites) | 20 to 100 or so questions on one long page, or more once you register | All 745 without an account |
| "Exam dump" sites | Claimed real exam questions, which break the certification's rules | Written for this app from public documentation |
| Progress | A score per test | One picture of every question: seen, cleared or still wrong |

- **You can see what is left.** Every question is a puff in one cloud. A right answer clears it.
- **Wrong answers do not slip away.** They rain until you get them right. One button brings them back, 30 at a time.
- **Every answer is explained**, including why the tempting wrong ones are wrong.
- **It follows Google's current exam guide**, the one for exams taken in English from 30 June 2026.

What others do better:

- **No Google-certified person has reviewed these questions.** Paid sets often say who wrote theirs.

## How it works

```mermaid
flowchart LR
    data[("Question bank: data/*.js")]
    subgraph browser["Browser"]
        app["app.js: quiz and progress"]
        sky["sky.js: draws the cloud"]
        local[("localStorage")]
        auth["auth.js: sign-in and sync"]
    end
    build["tools/build-pages.mjs, run by hand"]
    pages["Static study pages"]
    netlify["Netlify hosting"]
    fireauth["Firebase Authentication"]
    store[("Cloud Firestore: one document per user")]

    netlify -->|"serves files"| browser
    data --> app
    data --> build
    build --> pages
    pages --> netlify
    app --> sky
    app <--> local
    app <--> auth
    auth -->|"email and password"| fireauth
    auth <-->|"only your own document"| store
```

The diagram leaves out the parts around the quiz: [analytics and ads](docs/ads-and-analytics.md), which load only
after the visitor accepts, and a [chat helper](docs/chat.md), which is switched off.

Decisions worth knowing about:

- **No dependencies to install.** The browser runs the files as they are written. The charts are hand-written SVG.
  Firebase is the one library the app imports, from Google's CDN.
- **Progress is saved in the browser first.** Guests lose nothing by not signing in. Signing in merges the device's
  progress with the cloud copy: for each question, the record with more answers wins.
- **No server holds the progress logic.** The browser talks to Firebase directly. The
  [security rules](firestore.rules) let a user read and write only their own document. The web config in
  `firebase-config.js` is public by design. It names the project and grants nothing by itself.
- **Question ids never change**, because saved progress is stored by id. Sections can be renamed or merged without
  losing anyone's history.
- **`sky.js` only draws.** It is given the questions and the saved answers, and changes neither.
- **Search engines get real pages.** The quiz is built in the browser, so a script writes a study guide, domain pages
  and topic pages as plain HTML, with a small sample of questions.
- **Questions are picked, not drawn at random.** Unseen ones come first, then ones you last got wrong, then the ones
  you got right longest ago.

## The questions

| Section of the exam guide | Weight | Questions | In a mock exam |
| --- | --- | --- | --- |
| 1. Setting up a cloud solution environment | about 20% | 130 | 10 |
| 2. Planning and implementing a cloud solution | about 30% | 230 | 15 |
| 3. Ensuring successful operation | about 30% | 271 | 15 |
| 4. Configuring access and security | about 20% | 114 | 10 |

The questions are original. They are not exam dumps: nothing here copies real or leaked exam questions.

How they were checked, in December 2026:

- AI agents re-read all 658 existing questions against Google's docs. 65 had something corrected: a wrong or unclear
  answer, outdated advice, or the old name of a product.
- All of them were moved from the older guide to Google's current four sections.
- 87 new questions were added. Each was written with the source page open, and links to it once you answer.
- Separate AI agents then answered all 745 without the answer key. Every answer matched it. They also flagged unclear
  wording, which was fixed afterwards.
- **No Google-certified person has reviewed any of them.**

Cloud products change. If a question and Google's docs disagree, trust the docs.

## Run it

Open `index.html` in a browser. Practice works like that, but sign-in and the links to the study pages need a web
server:

```
python -m http.server 8000
```

Then open <http://localhost:8000>. Other devices on your network can use it too. If you use uv, run `uv sync` and then `uv run python -m http.server 8000`.

The chat endpoint is a Netlify function, so it only runs under `netlify dev` or on Netlify.

## Test it

```
node --test "tests/**/*.test.mjs"
```

Needs Node 21 or newer and no install. The tests cover:

- the question bank: ids, answer indexes, options, objectives and the count in the page title
- quiz selection, resuming a quiz and merging two devices' progress
- the chat function: who may call it, the rate limit, input caps, and that the key and upstream errors stay private

## Add a question

1. Append an object to the file in `data/` for its objective:

```js
{id:"n27-001",domain:2,obj:"2.1",topic:"My topic",
q:"The question text?",
o:["Correct answer written first",
"Wrong but plausible",
"Wrong",
"Wrong"],
a:0,                       // or [0,1] for multiple select
x:"Why the answer is right and the others are wrong.",
src:"https://docs.cloud.google.com/..."},
```

2. Run `node tools/build-pages.mjs`. It updates the question count on the site and the generated pages.
3. Run the tests.
4. Update the counts in this README by hand.

Rules the tests enforce:

- The `id` is new and looks like `n27-001`. Never change or reuse an old one.
- `domain` is 1 to 4 and matches the first digit of `obj`.
- There are four or five different options, and every index in `a` points at one.
- The explanation `x` is at least 40 characters, and the question is not already in the bank.

`src` is optional. The app shuffles the options, so writing the correct one first is safe. Multiple select questions
have an array in `a`.

A new file in `data/` also needs its own `<script>` tag in `index.html`. Without it the tests and the build count the
questions but the app does not show them.

The cloud has a fixed number of puff positions per section: 288, 384, 432 and 264. Before a section grows past that,
make its slice bigger in `SLICES` in `sky.js`.

## Where things live

| Path | What it is |
| --- | --- |
| `index.html` | The app's page |
| `app.js` | Quiz, progress, score chart |
| `sky.js` | The cloud, the forecast by section, the results picture |
| `auth.js`, `firebase-config.js`, `firestore.rules` | Sign-in and sync |
| `data/` | The questions, one file per objective |
| `styles/`, `fonts/`, `icons/` | Look, self-hosted fonts and their licences, app icons |
| `manifest.webmanifest` | Lets phones add the site to the home screen |
| `analytics*.js`, `ads*.js`, `ads.txt` | Analytics and ads |
| `netlify.toml`, `netlify/functions/chat.mjs` | Hosting settings, chat function |
| `admin/stats.js` | Per-user statistics, for the project owner only |
| `tools/build-pages.mjs`, `seo.config.mjs` | Page generator and the site's address |
| `study-guide/`, `domains/`, `topics/`, `about/`, `privacy/`, `contact/` | Generated pages. Edit the script, not these |
| `sitemap.xml`, `robots.txt` | Also generated |
| `tests/` | Tests |
| `pyproject.toml` | Only so that `uv` works |

## Still to fix

- The contact page shows a placeholder email address (`TODO-owner-email@example.com`). Set a real one in
  `tools/build-pages.mjs` and regenerate.
- The privacy page says visitors in the EEA and UK get no personalised ads. Nothing in the code enforces that. See
  [Analytics, ads and consent](docs/ads-and-analytics.md).
- Analytics and ads each show their own consent banner, in the same place. They should become one.

## More detail

- [Using the app](docs/using-the-app.md): study modes, saved progress, installing on a phone
- [Design: clear the cloud](docs/design.md)
- [Sign-in and sync](docs/sign-in-and-sync.md): Firebase setup, rules, user statistics, costs, troubleshooting
- [Deploying](docs/deploying.md): Netlify, domains, consoles
- [Study pages and search](docs/study-pages.md): the generator, changing the site's address, exam facts
- [Analytics, ads and consent](docs/ads-and-analytics.md)
- [Chat helper](docs/chat.md)
