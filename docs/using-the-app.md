# Using the app

[Back to the README](../README.md)

## Study modes

| Mode | What it does |
| --- | --- |
| Quick quiz | 10 questions from all sections. Good for a daily go. |
| Mock exam | 50 questions mixed by the exam guide's weights (10, 15, 15, 10), with a 120 minute countdown. It submits itself at zero. Google does not publish the pass mark. Aim for well over 70%. |
| One domain | 20 questions from the section you pick. |
| Stop the rain | Every question you last answered wrongly, up to 30 at a time. |

## Answering a question

1. Read the question and click an answer. Multiple select questions say "Select every answer that applies, then
   check." There are 37 of them.
2. Click **Check answer** or press Enter. Keys 1 to 9 pick options.
3. You see whether you were right, which option was correct, and an explanation. Newer questions also link to the
   page in Google's docs.
4. **Next** moves on. **End quiz** records what you have answered so far and leaves.

If you close the tab during a quiz, the home screen offers to pick it up again. A mock exam's clock keeps running
while you are away. If it ran out, the mock is recorded as ended early.

## How questions are chosen

Not at random:

1. Unseen questions first, so you cover the bank quickly.
2. Then questions you last got wrong.
3. Then questions you got right, the oldest first.

The chosen questions are then shuffled. "Stop the rain" takes only questions you last got wrong.

## What the home screen shows

- **The cloud.** One puff per question.
- **A summary:** questions cleared, questions raining, quizzes taken and the share of answers you got right.
- **A forecast per section:** accuracy over all your answers, how many of its questions you have seen, and a
  Practice button. The weakest one is the one to drill.
- **Your scores:** a chart of your last 20 quizzes, which you can filter by mode, and a list of the six most recent.
  Hover a point for its date, mode and score.

## Keeping and moving your progress

As a guest, progress is kept in this browser's localStorage, under the key `gcp-ace-progress-v1`. Signed in, it
also syncs to the cloud. See [Sign-in and sync](sign-in-and-sync.md).

- **Export progress** downloads a JSON file. Use it as a backup or to move to another browser.
- **Import progress** restores such a file. It replaces the current progress. It does not merge.
- **Reset progress** wipes everything, after asking. Signed in, it wipes the cloud copy too.
- Clearing the browser's site data also erases guest progress. Export first if in doubt.

## On a phone

Open <https://cloudaceprep.com>. Sign in if you want your progress to follow you between devices.

To add it to the home screen:

- **Android (Chrome):** open the site, then the three-dot menu, then **Add to Home screen** or **Install app**.
- **iPhone (Safari):** open the site, then the Share button, then **Add to Home Screen**.

It then opens full screen with its own icon (`manifest.webmanifest` and `icons/`), without browser bars.

For small screens the CSS has: tap targets of 44px or more for answers and the Check and Next buttons, full width
action buttons, hover styles only on devices that can hover, 16px inputs so that iOS does not zoom into the sign-in
fields, and safe area padding for notched phones.
