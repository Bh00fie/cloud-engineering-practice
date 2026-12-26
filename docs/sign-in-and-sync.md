# Sign-in and sync

[Back to the README](../README.md)

Sign-in is optional. It uses Firebase Authentication (email and password) and Cloud Firestore. The code is in
`auth.js`, which loads the Firebase JavaScript SDK (version 11.6.0) from Google's CDN.

## How the data moves

```
users/{uid}   { email, updated, data: "<progress as a JSON string>" }
```

- Progress is always written to localStorage first.
- When signed in, `auth.js` also writes the whole store to Firestore. It waits 2.5 seconds after the last change, and
  writes at once when the tab is hidden or closed.
- On sign-in, the cloud copy and any progress on the device are **merged**, then written back. For each question the
  record with more answers wins, and the newer one breaks a tie. Sessions are combined, duplicates dropped, and the
  latest 300 kept.
- On sign-out, the device's copy is cleared. The cloud keeps it.

If `firebase-config.js` still holds placeholders, the app runs in guest mode and hides the account box.

## The web config is not a secret

`firebase-config.js` (apiKey and the rest) only tells Google's SDK which project to use. It is meant to be public.
Protection comes from the security rules and from Authentication.

## The project

Recorded at setup in July 2026. The repo cannot confirm the console settings.

| Item | Value |
| --- | --- |
| Project ID | `ace-practice-91738` |
| Billing | None linked. It runs on the free tier and cannot incur charges |
| Firestore | Native mode, default database, location `europe-west3` (Frankfurt) |
| Auth provider | Email/Password (plain Firebase Auth, not the paid Identity Platform) |
| Authorized domains | `localhost`, `ace-practice-91738.firebaseapp.com`, `ace-practice-91738.web.app`, `gcpcloudengineering.netlify.app`, `cloudaceprep.com` |
| Enabled APIs | `firebase`, `firestore`, `identitytoolkit`, `firebaserules` |
| Web app ID | `1:268816140963:web:26990f0347902dc38d0d16` |

| Console | Address |
| --- | --- |
| Project home | <https://console.firebase.google.com/project/ace-practice-91738> |
| Users | <https://console.firebase.google.com/project/ace-practice-91738/authentication/users> |
| Progress data | <https://console.firebase.google.com/project/ace-practice-91738/firestore> |
| Security rules | <https://console.firebase.google.com/project/ace-practice-91738/firestore/rules> |
| Same project in Google Cloud | <https://console.cloud.google.com/home/dashboard?project=ace-practice-91738> |

## How it was set up (to reproduce or repair it)

Done from the CLI and REST API with `gcloud` credentials. Console steps are in brackets.

1. `gcloud projects create ace-practice-91738` (New project)
2. `gcloud services enable firebase.googleapis.com firestore.googleapis.com identitytoolkit.googleapis.com firebaserules.googleapis.com`
3. `POST https://firebase.googleapis.com/v1beta1/projects/ace-practice-91738:addFirebase` (Add Firebase to GCP
   project). **Gotcha:** it fails with a bare 403 until the Google account has accepted the Firebase Terms of Service
   once at console.firebase.google.com.
4. `gcloud firestore databases create --location=europe-west3`
5. `POST .../projects/ace-practice-91738/webApps` to register the web app, then `GET .../webApps/{appId}/config`.
   Paste the values into `firebase-config.js`.
6. Enable Email/Password **in the console** (Authentication, Get started, Email/Password). **Gotcha:** the API route
   (`identityPlatform:initializeAuth`) turns on the paid Identity Platform and demands billing. The console button
   gives the free tier.
7. Deploy the rules with the Firebase Rules API: create a ruleset from `firestore.rules`, then point the
   `cloud.firestore` release at it.
8. Add the Netlify domain to the authorized domains with
   `PATCH .../admin/v2/projects/ace-practice-91738/config?updateMask=authorizedDomains` (Authentication, Settings,
   Authorized domains).

It was checked end to end with REST calls: sign-up, write and read as the owner, anonymous read denied, read by
another user denied. The test users and document were deleted afterwards.

## Security rules

`firestore.rules` is the copy of the deployed rules. In plain words:

- A signed-in user can read and delete only `users/{their own uid}`.
- Creating or updating it also requires a `data` field that is a string.
- Every other path is denied to everyone.

**To change the rules:** edit `firestore.rules`, paste it into the Rules console and click Publish (or deploy by API
or CLI). **The file in the repo does nothing by itself. Rules take effect only when published.**

## User statistics (project owner only)

```
gcloud auth login
node admin/stats.js
```

It prints one row per user: questions covered, total answers, accuracy, sessions, last score, last five scores and
last active time (UTC). Then a line per user with accuracy by section. An example with made-up data, trimmed:

```
| Email  | Covered (of 745) | Answers | Accuracy | Sessions | Last score | Last 5 scores  | Last active (UTC) |
| ana@.. | 212              | 340     | 78%      | 19       | 84% (mock) | 70% → .. → 84% | 2026-01-01 09:00  |
ana@..  →  Set up: 81% (70) · Plan and implement: 74% (61) · Operate: 77% (90) · Access: 80% (40)
```

It works for the owner and nobody else because it calls the Firestore REST API with the owner's Google identity, which
is authorised by IAM. Security rules apply only to the client SDK that the browser uses. The output holds real email
addresses, so do not paste it anywhere public.

## Routine jobs

- **See who signed up:** Authentication, Users. The menu on each row can disable, delete or reset a password.
- **Look at someone's progress:** Firestore, `users`, their uid. The `data` field is the same JSON that the app's
  Export button produces.
- **Delete a user completely:** delete them in Authentication **and** delete their `users/{uid}` document in
  Firestore. They are two separate stores.
- **Add another domain:** add it under Authentication, Settings, Authorized domains, or sign-in fails there with
  `auth/unauthorized-domain`.
- **Work on accounts locally:** sign-in does not run from a `file://` page. Run `python -m http.server 8000` and use
  <http://localhost:8000>, which is an authorized domain. Guest mode works from `file://`.

## Costs and limits

- No billing account is linked, so the project cannot charge you. If a quota is exceeded, requests fail.
- Free daily Firestore quota: 50k reads, 20k writes, 20k deletes, and 1 GiB stored. A heavy user makes about 100 to
  200 writes a day, so 10 such users a day use well under 5% of the write quota. Authentication is free at this scale
  (tens of thousands of users). These figures were recorded in July 2026; check current pricing.
- Each user's progress is one document (limit about 1 MiB, actual size tens of KB).

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `auth/unauthorized-domain` on sign-in | The domain is not in the authorized domains. Add it. |
| No account box at all | The page was opened from `file://`, or `firebase-config.js` has placeholders, or `auth.js` failed to load. Check the browser console. |
| Sign-in works but progress does not sync | Check the console for Firestore errors. Check that the published rules match `firestore.rules`. |
| No password reset email | Check spam. It comes from `noreply@ace-practice-91738.firebaseapp.com`. |
| `gcloud` fails with `invalid_grant` | The login expired. Run `gcloud auth login`. |
| Firebase REST API returns 403 about a quota project | Add the header `x-goog-user-project: ace-practice-91738`. |
