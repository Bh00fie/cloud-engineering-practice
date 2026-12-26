# Chat helper

[Back to the README](../README.md)

A box under each question for asking what a Google Cloud term means. **It is switched off:** the panel in
`index.html` has the `hidden` attribute. The comment there says `GEMINI_API_KEY` was removed from Netlify.

`netlify/functions/chat.mjs` still deploys and answers at `/api/chat`. It adds the API key on the server, so the key
never reaches the browser. It reads `GEMINI_API_KEY`, or `GOOGLE_API_KEY` if that is missing. **With either one set in
Netlify, the endpoint works and can cost money, even with the panel hidden.**

It uses `gemini-2.5-flash` and is told never to reveal or hint at the answer. Limits:

- only requests whose Origin or Referer is an allowed host (these headers can be faked),
- 15 requests per IP per minute, counted per running instance, so not a strict cap,
- the last 10 messages, 1000 characters each.

The real backstop is a billing budget alert on the project that holds the key.

## Turning it on

1. Set `GEMINI_API_KEY` in Netlify (Site configuration, Environment variables) and redeploy.
2. Remove `hidden` from the `chat-card` element in `index.html`.
3. Check that the privacy page still describes it.

To try it locally, put the key in `.env` (which git ignores) and run `netlify dev`.
