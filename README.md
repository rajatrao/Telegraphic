# Telegraphic

**Helping people say what they mean.**

Telegraphic is a communication companion for people with aphasia and other word-finding difficulties. You type the few words you can find, like `coffee Sarah tomorrow`, and it offers three complete sentences that keep your meaning:

> Can Sarah come over for coffee tomorrow?
> I want coffee with Sarah tomorrow.
> Could Sarah and I meet for coffee tomorrow?

You pick one, edit it if you like, and press **Speak** to have your browser say it out loud.

> *The device gives them speed. The cloud gives them their own voice. Privacy Shield keeps their personal information in their hands.*

**Live:** https://telegraphic-6c88b.web.app (Chrome desktop)

Built for **#BuildHybridAI 2026** (Web / Chrome) with **Firebase AI Logic hybrid inference**: Gemini Nano on the device, Gemini in the cloud.

Telegraphic is a communication aid. It is not a medical device or a therapy, and it makes no clinical claims.

---

## Why hybrid matters here

| Need | Where it runs | Why |
|---|---|---|
| Turn fragments into sentences while you type | **Gemini Nano, on device** (`PREFER_ON_DEVICE` / `ONLY_ON_DEVICE`) | About 1.5 s, works offline, private |
| Sentences that mention people or contact details | **Gemini Nano only** (`ONLY_ON_DEVICE`) | Personal details never take an automatic cloud path |
| Prepare a phrase board before a doctor's visit | **Gemini Cloud** (`ONLY_IN_CLOUD`), after consent and redaction | Larger structured output, done ahead of time, then saved for offline use |
| Learn your words and style | **Gemini Cloud**, opt-in, redacted, every change approved | Personalization without uploading every fragment |

Every suggestion shows where it **actually** ran (`ON_DEVICE` / `IN_CLOUD`), read from the SDK's `response.inferenceSource`, and the measured duration.

## Features

- **Speak:** large input, topic chips (People, Places, Food, Feelings, Needs, Activities, Time, My words), debounced suggestions (700 ms, adjustable) that ignore stale responses, three suggestion cards with Select / Edit / Speak / Copy, an always-present "Keep my original words" card, and text-to-speech with stop, speed and voice settings. Nothing is spoken automatically.
- **Meaning preservation:** every suggestion is checked locally. It is rejected if it drops one of your words, adds a feeling, number, promise or medical advice, or invents or drops a hidden name. Rejected suggestions are listed, with reasons.
- **Privacy Shield:** on-device detection of names, phone numbers, emails, addresses, dates of birth and government, financial and medical identifiers. Values become `[PERSON_1]`-style placeholders. You see the exact redacted text and approve it before any cloud call. Restoration happens locally, and unknown placeholders are rejected.
- **Prepare:** "The cloud prepares. The device performs." Gemini Cloud drafts a phrase board for a scenario. You edit and approve it, and it is saved to IndexedDB (available offline) and optionally synced to Firestore.
- **My Words:** people (with relationships), places, style preference, words and phrases, and saved sentences. Optional cloud suggestions, each approved one by one. Export, clear and delete.
- **Diagnostics:** real tests for on-device, cloud and hybrid inference, Privacy Shield and App Check. Shows the browser, Nano availability, requested mode, actual source, model version (when the SDK reports one) and duration. No user text is ever shown.
- **Accessible by design** (automated axe-core WCAG 2.2 AA scan: 0 violations on all six screens; not a substitute for testing with users): large type and targets, adjustable text size, high-contrast mode, keyboard navigation, visible focus, screen-reader labels, reduced motion.

## How Firebase AI Logic is used

| File | What it does |
|---|---|
| [`src/services/firebase.ts`](src/services/firebase.ts) | `initializeApp`, **App Check** (`ReCaptchaEnterpriseProvider`, debug token in dev), `getAI(app, { backend: new GoogleAIBackend() })` |
| [`src/services/aiService.ts`](src/services/aiService.ts) | `getGenerativeModel(ai, { mode, onDeviceParams, inCloudParams })` with `InferenceMode.*`, JSON `responseConstraint` (device) / `responseSchema` (cloud), `initializeDeviceModel()`, reads `response.inferenceSource` |
| [`src/services/privacyService.ts`](src/services/privacyService.ts) | Picks the inference mode **before** the SDK call, so automatic cloud fallback can never receive detected personal data |
| [`src/services/guardedAI.ts`](src/services/guardedAI.ts) | Privacy Shield pipeline shared by all AI features |

```mermaid
flowchart LR
  A[Typed words] --> B[Local PII detection]
  B --> C{Personal details?}
  C -- no --> D[PREFER_ON_DEVICE<br/>Gemini Nano → SDK cloud fallback]
  C -- yes, Nano ready --> E[ONLY_ON_DEVICE<br/>Gemini Nano]
  C -- yes, Nano not ready --> F[Redact → user approves] --> G[ONLY_IN_CLOUD<br/>Gemini]
  D & E & G --> H[Validate meaning] --> I[Restore placeholders locally] --> J[User chooses, edits, speaks]
```

Verified SDK behaviour and test results are in [docs/HYBRID_AI_VERIFICATION.md](docs/HYBRID_AI_VERIFICATION.md).

## Requirements

- **Chrome desktop 139+** (tested on Chrome 158, macOS) on hardware that supports Gemini Nano: macOS 13+, Windows 10/11, Linux or ChromeOS Chromebook Plus; at least 22 GB free disk; GPU with more than 4 GB VRAM, or 16 GB RAM and 4 CPU cores.
- No Chrome flags are needed for text. On first use, open **Diagnostics → Download Gemini Nano** (the download needs a click and takes a few minutes).
- Without Gemini Nano, the app still works through Gemini Cloud once you allow it in Privacy Shield.
- Node 20+ for development.

## Run it locally

```bash
npm install
cp .env.example .env   # fill in your Firebase web config
npm run dev            # http://localhost:5173
npm test               # Privacy Shield and routing tests
```

### Firebase setup

1. Create a Firebase project. Under **AI Logic → Get started**, choose the **Gemini Developer API**.
2. Add a **Web app** and copy its config into `.env`.
3. **App Check:** register the web app with **reCAPTCHA Enterprise** and put the site key in `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`. For localhost, keep `VITE_APPCHECK_DEBUG=true`, then register the debug token printed in the browser console under App Check → Manage debug tokens.
4. Enable **Authentication → Anonymous** and create a **Firestore** database.
5. Deploy the rules and the site:

```bash
npm run build && npx firebase-tools deploy --only firestore:rules,hosting
```

## Privacy

See [docs/PRIVACY.md](docs/PRIVACY.md) and [docs/PII_REDACTION.md](docs/PII_REDACTION.md). In short:
- Cloud features are off by default.
- Temporary PII mappings live only in memory.
- Detection is best-effort and does not guarantee anonymity.
- Telegraphic is not HIPAA compliant.

## Project docs

- [Competition compliance](docs/COMPETITION_COMPLIANCE.md)
- [Hybrid AI verification log](docs/HYBRID_AI_VERIFICATION.md)
- [Privacy](docs/PRIVACY.md)
- [PII detection and redaction](docs/PII_REDACTION.md)
- [Demo script](docs/DEMO_SCRIPT.md)

## License

[Apache-2.0](LICENSE)
