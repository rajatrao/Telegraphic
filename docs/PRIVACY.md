# Privacy

Telegraphic is a communication aid for people with word-finding difficulties. It handles personal communication, so it is built to keep data on the device by default.

## What stays on the device

- Text typed on **Speak**, whenever Gemini Nano (on-device) is used. The inference source shown on each suggestion comes from SDK metadata (`response.inferenceSource`), never from an assumption.
- Privacy Shield detection, redaction and the temporary placeholder mapping (in memory, cleared after each request).
- Drafts, My Words, saved sentences and phrase boards, in IndexedDB in this browser.
- Text-to-speech, using the browser's own `speechSynthesis`.
- **Photos:** read by Gemini Nano on the device. Before that, the photo is downsized and re-encoded in the browser, which removes EXIF data such as GPS location. Photos are not stored. Because Privacy Shield cannot hide faces or text inside a picture, a photo goes to Gemini Cloud only if cloud is on for Speak and you approve that specific photo.
- **Listen and reply:** the microphone opens only when you press Listen and closes when that one utterance ends or you press Stop. Speech is turned into text with Chrome's **on-device** recognition (`processLocally`). Audio is never stored or sent. If on-device recognition is unavailable, Telegraphic does not fall back to server recognition; you can type what was said instead.

## What may be sent to Firebase / Google

| When | What is sent | Condition |
|---|---|---|
| Speak, Gemini Nano not ready | The typed words. If personal details were detected, only the redacted version with placeholders | "Speak may use Gemini Cloud" is on, the user pressed **Suggest**, and (if redacted) approved the exact text shown |
| Prepare | The scenario text, redacted if needed | "Prepare may use Gemini Cloud" is on; redacted text approved |
| My Words → Suggest updates | Saved sentences, redacted | "Cloud personalization" is on; redacted text approved |
| Sync (optional) | Approved phrase boards and My Words | The user turned on sync (anonymous Firebase Auth). Stored under `users/{uid}`, readable only by that user (see `firestore.rules`) |
| Every Firebase call | App Check token | Required by Firebase AI Logic |

| Usage analytics (Google Tag Manager, on by default, can be turned off in Privacy Shield) | Page paths (`/`, `/prepare`…) and coarse feature events such as `speak_suggestions` with `source: on_device`, `lang: es`, or `cloud_approval: cancelled` | Production site only. Every parameter is checked against a fixed allow-list of keys and values before it is pushed to the dataLayer |

Never sent: temporary PII mappings, typed fragments that were not submitted, diagnostics. Analytics never receives typed text, suggestions, transcripts, photos, names or anything Privacy Shield detects.

## Consent rules

- All cloud features are **off by default**.
- Turning off a detection category does **not** grant cloud permission.
- Automatic (as-you-type) suggestions never use the cloud.
- Local-only mode disables every cloud path.
- Nothing is spoken, sent or saved automatically, and the microphone never opens on its own.

## Deleting data

Privacy Shield → **Delete stored information** removes IndexedDB data, local settings and, if sync was on, the user's Firestore documents. My Words also has **Export** and **Clear**.

## Languages

Telegraphic supports English and Spanish (Español). Gemini Nano, on-device speech recognition and speech output run on the device in both languages. The Privacy Shield and Diagnostics screens are still in English.

## Limits and non-claims

- PII detection is best-effort. See [PII_REDACTION.md](PII_REDACTION.md) for known misses.
- Redaction does not guarantee anonymity.
- Telegraphic is not a medical device, gives no medical advice, and makes no clinical claims.
- Telegraphic is not HIPAA compliant. No such legal, contractual or technical assessment has been made.
- Gemini Cloud requests are processed by Google under the Firebase AI Logic and Gemini API terms.
