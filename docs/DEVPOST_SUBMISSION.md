# Devpost submission text

**Project name:** Telegraphic
**Tagline:** Helping people say what they mean.
**Platform:** Web (Chrome) with Gemini Nano via Firebase AI Logic
**Live app:** https://telegraphic-6c88b.web.app (Chrome desktop)
**Repo:** https://github.com/rajatrao/Telegraphic

---

## Inspiration

After a stroke or brain injury, many people live with aphasia. They often know exactly what they want to say, but the words or the sentence won't come. What they can type is "telegraphic": a few key words like *coffee Sarah tomorrow*. Telegraphic turns those fragments into complete sentences they can choose, edit and speak, without putting words in their mouth.

## What it does

- **Speak.** Type a few words. Gemini Nano, running inside Chrome, offers three short sentences in about 1.5 seconds. Each card shows where it actually ran (`ON_DEVICE` / `IN_CLOUD`, read from the SDK response) and the measured time. You select, edit, and press Speak to have your browser say it. A "Keep my original words" option is always there, and nothing is ever spoken automatically.
- **Meaning preservation.** Every suggestion is checked on the device. It is hidden if it drops one of your words, or adds a feeling, number, promise or medical advice.
- **Privacy Shield.** Names, phone numbers, emails, addresses, dates of birth and ID numbers are detected locally and replaced with placeholders like `[PERSON_1]` before anything may reach the cloud. You see exactly what will be sent and approve it. Names are restored only on your device.
- **Prepare.** "The cloud prepares. The device performs." Gemini Cloud drafts a phrase board for an upcoming conversation (for example a doctor's appointment). You edit and approve it, and it is saved for offline use and synced to your private Firestore space.
- **My Words.** People, places, preferred style and phrases, kept on the device, plus optional cloud suggestions that you approve one at a time.
- **Diagnostics.** Real tests for on-device, cloud and hybrid inference, Privacy Shield and App Check.

## How we built it: Firebase AI Logic hybrid inference

- `getGenerativeModel(ai, { mode, onDeviceParams, inCloudParams })` from `firebase/ai` (v13.4), with Gemini Nano through Chrome's Prompt API on the device and `gemini-3.5-flash-lite` through the Gemini Developer API in the cloud.
- Structured JSON on both paths: `responseConstraint` on the device, `responseSchema` in the cloud.
- **Privacy-aware routing.** We read the SDK source and found that `PREFER_ON_DEVICE` forwards the *same* request to the cloud when Nano isn't available, with no hook in between. So Telegraphic chooses the mode itself, after local PII detection:
  - Nothing sensitive: `PREFER_ON_DEVICE`, real hybrid with SDK fallback.
  - Sensitive and Nano ready: `ONLY_ON_DEVICE`, so no cloud path exists.
  - Sensitive and Nano not ready: redact, the user approves, then `ONLY_IN_CLOUD`.
  - Prepare and personalization: `ONLY_IN_CLOUD` with opt-in consent.
- `response.inferenceSource` drives every badge. Nothing is hardcoded.
- **App Check** (reCAPTCHA Enterprise in production, debug provider in development), **Anonymous Auth**, **Firestore** with per-user rules, **Hosting**, IndexedDB plus a service worker for offline use, and the Web Speech API for voice.

## Challenges

- Making sure automatic cloud fallback could never carry personal details. We verified this on the real network path: for `tell Sarah Johnson call 512-555-0198` (fictional), the request body contained only `tell [PERSON_1] call [PHONE_1]`.
- Gemini Nano sometimes drops a keyword or adds a feeling, so a local validator filters suggestions before you see them.
- A cold Nano start took about 20 s. A warm-up on fixed text brings the first suggestion down to about 1.6 s.

## What we learned

On-device AI is fast and private enough for live conversation. The cloud is best used ahead of time, for preparation, with consent. Hybrid only earns trust if the app is honest about where each answer came from.

## What's next

Co-design with people with aphasia and speech-language professionals, more languages as Gemini Nano adds them, symbol and picture support, and caregiver-shared phrase boards.

## Honest limits

- Telegraphic is a communication aid, not a medical device, and makes no clinical claims.
- PII detection is best-effort and does not guarantee anonymity. Known gaps are documented in `docs/PII_REDACTION.md`.
- Gemini Nano needs supported Chrome desktop hardware. Without it, Speak can use the cloud only with consent.

## Built with

firebase-ai-logic, gemini-nano, gemini, chrome-prompt-api, firebase-app-check, firebase-auth, cloud-firestore, firebase-hosting, react, typescript, vite, tailwindcss, indexeddb, web-speech-api, compromise

## Testing instructions for judges

1. Open https://telegraphic-6c88b.web.app in **Chrome desktop** (139+).
2. Go to **Diagnostics → Download Gemini Nano** if the header says it is not downloaded. The first download takes a few minutes.
3. On **Speak**, type `coffee Sarah tomorrow`. The suggestions should show `ON_DEVICE`.
4. In **Privacy Shield**, turn on "Speak may use Gemini Cloud" and "Prepare may use Gemini Cloud". Try the sample under "Try it".
5. On **Prepare**, make a board for "Doctor's appointment", approve it, then go offline and reopen it.
6. On a device without Gemini Nano, Speak falls back to Gemini Cloud (with approval when personal details are detected), and the badge shows `IN_CLOUD`.
