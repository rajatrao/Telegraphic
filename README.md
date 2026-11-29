<div align="center">

<img src="public/favicon.svg" width="72" alt="" />

# Telegraphic

**Helping people say what they mean.**

A hybrid-AI communication companion for people with aphasia and word-finding difficulties.<br/>
Gemini Nano on the device · Gemini in the cloud · a Privacy Shield in between.<br/>
English and Español.

[**Live app**](https://telegraphic-6c88b.web.app) · [**Demo video**](https://youtu.be/M5EP3OJRnOI) · [Privacy](docs/PRIVACY.md) · [PII redaction](docs/PII_REDACTION.md)

![Firebase AI Logic](https://img.shields.io/badge/Firebase_AI_Logic-hybrid_inference-1f4d3a)
![Gemini Nano](https://img.shields.io/badge/Gemini_Nano-on--device-8fab92)
![Gemini](https://img.shields.io/badge/Gemini-cloud-a8650f)
![Languages](https://img.shields.io/badge/languages-English_%7C_Espa%C3%B1ol-4d5c53)
![License](https://img.shields.io/badge/license-Apache--2.0-1b2a22)

<img width="880" alt="Speak screen: the words 'coffee Sarah tomorrow' become three suggested sentences, each badged ON_DEVICE with its measured time" src="https://github.com/user-attachments/assets/52ff64c4-81ab-4dd8-85df-de8ab732e95e" />

</div>

---

## The problem

After a stroke or brain injury, many people live with **aphasia**. They often know exactly what they want to say, but the words or the sentence won't come. What they *can* produce is "telegraphic": a few key words, like `coffee Sarah tomorrow`.

Telegraphic turns those words into complete sentences they can choose, edit and speak. It never puts words in their mouth, and it never sends their personal details anywhere they haven't approved.

> *The device gives them speed. The cloud gives them their own voice. Privacy Shield keeps their personal information in their hands.*

Telegraphic is a communication aid. It is not a medical device or a therapy, and it makes no clinical claims.

## What it does

| | |
|---|---|
| 🗣️ **Speak** | Type a few words and get three sentences from **Gemini Nano on the device**, in about 1.5 s. Each one has Select, Edit, Speak and Copy. "Keep my original words" is always there, and nothing is ever spoken automatically. |
| 🖼️ **Pictures** | Tap pictures of people, places, food, feelings, needs and activities to add words, no typing or AI needed. Or take or choose a photo: **Gemini Nano reads it on the device** (multimodal input) and suggests words for what's in it. Location data is stripped and the photo is never uploaded unless you approve that specific photo. |
| 🔎 **Find a word** | Can't recall a word? Describe it ("the thing you cut bread with") and Gemini Nano offers candidates in under a second. Tap one to add it to your sentence. |
| 👂 **Reply to someone** | Press **Listen** and the other person's words become text **on the device**, using Chrome's on-device speech recognition (never a server). Add your own words, like "yes", and get three short replies to speak. The mic turns on only when you press the button. |
| 🌎 **English and Español** | One tap in the header switches the language. Gemini Nano suggestions, Find a word, photo words, on-device speech recognition, the speaking voice, the picture grid, phrase boards, meaning checks and Privacy Shield all work in Spanish. |
| ✅ **Meaning check** | Every suggestion is validated locally. It is hidden if it drops one of your words, or adds a feeling, number, promise or medical advice you never typed. |
| 🛡️ **Privacy Shield** | Names, phones, emails, addresses, dates of birth and ID numbers are detected **in the browser** and replaced with `[PERSON_1]`-style placeholders before anything may reach the cloud. You see exactly what will be sent. Real values are restored only on your device. |
| 📋 **Prepare** | *The cloud prepares, the device performs.* Gemini Cloud drafts a phrase board for an upcoming conversation. You edit and approve it, and it works **offline** afterwards. |
| 💚 **My Words** | People, places, style and phrases you approve. It is kept on the device, with optional cloud suggestions you accept one by one. You can export or delete it at any time. |
| 🔬 **Diagnostics** | Real on-device, cloud and hybrid tests, plus Privacy Shield and App Check checks, all showing the SDK's actual inference source and the measured time. |

<table>
<tr>
<td width="50%"><img src="docs/images/privacy.png" alt="Privacy Shield detects a person and a phone number in a test sentence and shows the redacted text and the local-only mapping" /><br/><sub><b>Privacy Shield</b>: local detection, redacted text, local-only mapping</sub></td>
<td width="50%"><img src="docs/images/prepare.png" alt="A phrase board for a doctor's appointment generated in the cloud, ready for review" /><br/><sub><b>Prepare</b>: a cloud-made phrase board, approved and saved for offline use</sub></td>
</tr>
</table>

## How it uses Firebase AI Logic hybrid inference

Telegraphic uses the official `firebase/ai` SDK (v13.4). It calls `getGenerativeModel(ai, { mode, onDeviceParams, inCloudParams })` with all four inference modes, each for a specific job:

| Job | Mode | Why |
|---|---|---|
| Speak, Find a word, Reply: nothing sensitive detected | `PREFER_ON_DEVICE` | Gemini Nano first. The SDK falls back to Gemini Cloud on devices without Nano. |
| Speak, personal details detected | `ONLY_ON_DEVICE` | No cloud path exists, so automatic fallback can't carry them. |
| Speak without Nano, personal details | `ONLY_IN_CLOUD` with redacted text | Used only after the user approves the exact redacted text. |
| Photo to words | `ONLY_ON_DEVICE` (image input) | A photo can't be redacted, so it stays on the device. Cloud only with consent and approval of that photo. |
| Prepare, personalization | `ONLY_IN_CLOUD` | Opt-in, redacted, reviewed. |
| Diagnostics | all four, incl. `PREFER_IN_CLOUD` | Real tests of each route. |

**The key finding.** We read the SDK source and found that `PREFER_ON_DEVICE` forwards the *same* request to the cloud whenever `LanguageModel.availability()` isn't `"available"`, with no hook in between. So Telegraphic runs Privacy Shield and chooses the mode **before** calling the SDK:

```mermaid
flowchart LR
  A[Typed words] --> B[Local PII detection]
  B --> C{Personal details?}
  C -- no --> D["PREFER_ON_DEVICE<br/>Gemini Nano, SDK cloud fallback"]
  C -- "yes, Nano ready" --> E["ONLY_ON_DEVICE<br/>Gemini Nano"]
  C -- "yes, no Nano" --> F[Redact and user approves] --> G["ONLY_IN_CLOUD<br/>Gemini"]
  D & E & G --> H[Validate meaning] --> I[Restore placeholders locally] --> J[User chooses, edits, speaks]
```

Every badge comes from `response.inferenceSource` (`on_device` / `in_cloud`). Nothing is hardcoded.

| File | Role |
|---|---|
| [`src/services/firebase.ts`](src/services/firebase.ts) | `initializeApp`, **App Check** (reCAPTCHA Enterprise; debug provider in dev only), `getAI(app, { backend: new GoogleAIBackend() })` |
| [`src/services/aiService.ts`](src/services/aiService.ts) | Hybrid models, JSON `responseConstraint` (device) and `responseSchema` (cloud), `initializeDeviceModel()`, warm-up, measured duration |
| [`src/services/privacyService.ts`](src/services/privacyService.ts) | Route decision made before any SDK call |
| [`src/services/guardedAI.ts`](src/services/guardedAI.ts) | The Privacy Shield pipeline shared by every AI feature |
| [`src/services/piiDetectionService.ts`](src/services/piiDetectionService.ts) · [`piiRedactionService.ts`](src/services/piiRedactionService.ts) | Local detection (patterns, on-device NER, your saved names) and placeholder redaction and restoration |
| [`src/services/speechRecognitionService.ts`](src/services/speechRecognitionService.ts) | On-device speech-to-text (`processLocally`) for Reply to someone; the mic opens only on a button press |
| [`src/services/imageService.ts`](src/services/imageService.ts) | Downsizes and re-encodes photos in the browser, which strips GPS and other EXIF data |
| [`src/utils/promptBuilder.ts`](src/utils/promptBuilder.ts) · [`src/i18n/es.ts`](src/i18n/es.ts) | English and Spanish prompts for every feature, and the Spanish UI |
| [`src/services/syncService.ts`](src/services/syncService.ts) · [`firestore.rules`](firestore.rules) | Anonymous Auth and per-user Firestore sync of approved data only |

## Verified results

Measured on Chrome 158 (Apple M5 Pro).

| Test | Result |
|---|---|
| Gemini Nano via `ONLY_ON_DEVICE` | ✅ `on_device`, ~1.5 s |
| Gemini Cloud via `ONLY_IN_CLOUD` | ✅ `in_cloud`, ~1–3.6 s |
| `PREFER_ON_DEVICE` with Nano | ✅ `on_device` |
| `PREFER_ON_DEVICE` without Nano (real SDK fallback) | ✅ `in_cloud` |
| Photo to words (Gemini Nano image input) | ✅ `on_device`, ~1 s |
| Find a word | ✅ `on_device`, ~0.6 s |
| Reply to someone: on-device speech recognition + replies | ✅ transcript exact, replies `on_device` ~1.5 s |
| Spanish: sentences, words, photo, speech, Prepare | ✅ `on_device` (Prepare `in_cloud`) |
| Network payload for `tell Sarah Johnson call 512-555-0198` (fictional) | ✅ only `tell [PERSON_1] call [PHONE_1]` left the browser |
| App Check (reCAPTCHA Enterprise on Hosting, debug token in dev) | ✅ |
| Firestore rules: another user reading or writing your data | ✅ denied |
| Saved phrase boards with the network off | ✅ open and speak |
| Unit tests (`npm test`) | ✅ 45 passing |
| axe-core WCAG 2.2 AA scan, all six screens | ✅ 0 violations (automated only) |

## Try it

**Hosted:** open **https://telegraphic-6c88b.web.app** in **Chrome desktop 139+**.

1. If the header says Gemini Nano isn't downloaded, go to **Diagnostics → Download Gemini Nano**. The first download takes a few minutes.
2. On **Speak**, type `coffee Sarah tomorrow`. The suggestions are badged `ON_DEVICE`.
3. Tap **Pictures**, or describe a word under **Can't find a word?**.
4. Open **Reply to someone** and press **Listen**. The first time, Chrome downloads its on-device speech model.
5. In **Privacy Shield**, allow the cloud for Prepare, then make a board on **Prepare**.
6. Press **ES** in the header to try everything in Spanish.

Gemini Nano needs a supported desktop: macOS 13+, Windows 10/11, Linux or a Chromebook Plus, with 22 GB free disk and either more than 4 GB VRAM or 16 GB RAM and 4 cores. No flags are needed for text. Without Nano, Speak can use Gemini Cloud with your consent.

**Locally:**

```bash
npm install
cp .env.example .env     # Firebase web config + reCAPTCHA Enterprise site key
npm run dev              # http://localhost:5173
npm test                 # Privacy Shield, routing and validation tests
```

<details>
<summary><b>Firebase setup</b></summary>

1. Create a Firebase project. Under **AI Logic → Get started**, choose the **Gemini Developer API**.
2. Add a **Web app** and copy its config into `.env`.
3. **App Check:** enable the reCAPTCHA Enterprise API, create a website key in the same project, and register the web app with it. Put the key in `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`.
4. **Local development:** create `.env.development.local` with `VITE_APPCHECK_DEBUG=true` and `VITE_APPCHECK_DEBUG_TOKEN=<uuid>`, and register that UUID under App Check → Manage debug tokens. This file is gitignored and never used by `npm run build`.
5. Enable **Authentication → Anonymous** and create a **Firestore** database.
6. Deploy:

```bash
npm run build && npx firebase-tools deploy --only firestore:rules,hosting
```
</details>

## Privacy, in short

- All cloud features are **off by default**. Turning off a detection type never counts as consent to send.
- Temporary placeholder mappings live **only in memory** and are cleared after each request. They are never stored, logged or synced.
- Only approved phrase boards and My Words are synced, to the user's own Firestore space.
- Detection is best-effort ([known gaps](docs/PII_REDACTION.md#known-limitations)). Redaction does not guarantee anonymity, and Telegraphic is not HIPAA compliant.

- Anonymous usage analytics (Google Tag Manager) counts page views and feature use only. It never receives typed text, suggestions, photos, speech or personal details, and it can be turned off in Privacy Shield.
- Photos and speech stay on the device. A photo can't be redacted, so it goes to the cloud only if you approve that specific photo, and the microphone never opens on its own.

More in [docs/PRIVACY.md](docs/PRIVACY.md).

## Built with

React 19 · TypeScript (strict) · Vite · Tailwind CSS · Lucide · React Router · Firebase AI Logic · Gemini Nano (Chrome Prompt API) · Gemini Developer API · App Check · Anonymous Auth · Cloud Firestore · Firebase Hosting · IndexedDB (`idb`) · Web Speech API (synthesis + on-device recognition, English and Spanish) · [compromise](https://github.com/spencermountain/compromise) (on-device NER) · Vitest

## License

[Apache-2.0](LICENSE) © 2026 Rajat Rao. Built for **#BuildHybridAI 2026**.
