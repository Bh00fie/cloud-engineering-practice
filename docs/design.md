# Design: clear the cloud

[Back to the README](../README.md)

The question bank is drawn as one cloud with a puff for every question. Get a question right and its puff clears, so
the sun behind shows through. Get it wrong and the puff goes dark and rains until you get it right. The picture is
never decoration: it is your saved progress. Its four slices line up with the four sections of the exam.

- **`sky.js` only draws.** It is handed the questions and the saved attempts, and changes neither.
- **One weather scale** is used everywhere (`WEATHER` in `sky.js`):

| Score | Weather |
| --- | --- |
| 90% and up | Clear skies |
| 80% and up | Sunny |
| 65% and up | Bright spells |
| 50% and up | Cloudy |
| 30% and up | Rain |
| Below 30% | Storms |

- **Colours live in `styles/base.css` only.** Dark mode is the same sky at night. The sky brightens from
  `--sky-start` to `--sky-clear` as the cloud goes.
- **Right and wrong are never told by colour alone.** The answer is always given in words too.
- Everything holds still for visitors who ask for reduced motion.
- `icons/og-cloud.png` is the link preview, a 1200 x 630 picture of the first screen.
- The look before this one (August to December 2026) is kept on the `old-look` branch.

## At night and on a phone

Both show example progress.

![The home screen in dark mode](home-night.png)

<img src="phone.png" alt="The home screen on a phone" width="320">
