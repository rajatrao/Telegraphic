# Competition compliance — #BuildHybridAI 2026

Verified on 2026-11-28 by reading the live Devpost pages in a browser:

- Overview: https://firebasehybridaihackathon.devpost.com/
- Official rules: https://firebasehybridaihackathon.devpost.com/rules

> Note: the URL in the original brief (`buildhybridai.devpost.com`) returns 404. The official site is `firebasehybridaihackathon.devpost.com`.

Status legend: ✅ verified done · 🟡 in progress · ⬜ not started. Nothing is marked ✅ until it has been tested.

## Key dates (from the official rules)

| Item | Date |
|---|---|
| Submission period | Nov 11, 2026 1:30 PM PT → **Nov 30, 2026 2:00 PM PT** |
| Judging | Dec 10 – Dec 16, 2026 |
| Winners announced | on or around Dec 21, 2026 |

## Mandatory requirements

| # | Requirement (from rules/overview) | How Telegraphic meets it | Status |
|---|---|---|---|
| M1 | Gen AI app built with **Firebase AI Logic** hybrid inference SDK | `firebase/ai` `getGenerativeModel(ai, { mode, onDeviceParams, inCloudParams })` in `src/services/aiService.ts` ; on-device, cloud and SDK fallback verified (see HYBRID_AI_VERIFICATION.md) | ✅ |
| M2 | Pick at least one platform. **Web (Chrome): Gemini Nano via Firebase AI Logic** | Web app, Chrome desktop, Gemini Nano through the SDK's Chrome adapter; `on_device` verified on Chrome 158 | ✅ |
| M3 | **Firebase AI Logic requires App Check**; debug tokens accepted in submissions | `initializeAppCheck`: debug provider in dev (verified, AI Logic accepts it); `ReCaptchaEnterpriseProvider` on Hosting | 🟡 hosted reCAPTCHA Enterprise exchange still failing |
| M4 | Public GitHub/GitLab repo with all source, assets, instructions; must show Firebase AI Logic **imported and actually called at runtime** | This repo; AI calls in `src/services/aiService.ts` | 🟡 |
| M5 | Open-source license file, detectable in the repo "About" section (Apache preferred) | `LICENSE` (Apache-2.0) | ✅ file added; visible once repo is pushed |
| M6 | Text description: how Firebase AI Logic is used, features, value proposition | Devpost form + README | ⬜ |
| M7 | Demo video ≤ 3 minutes, shows the project working on its platform, **public on YouTube**, English | `docs/DEMO_SCRIPT.md` | ⬜ |
| M8 | App supports English; submission materials in English; free of charge | English UI, free | 🟡 |
| M9 | Existing-app rule: new project or significantly updated | New project, repo started 2026-11-28 | ✅ |
| M10 | Third-party SDKs/data used under their licenses | npm deps are OSS; no third-party data | 🟡 |

## Strongly encouraged (not mandatory)

| Item | Plan |
|---|---|
| Hosted URL for judges | https://telegraphic-6c88b.web.app (Firebase Hosting) |
| Other Firebase products (Firestore, Auth, Remote Config) | Firestore + Anonymous Auth |
| Multi-platform (Grand Prize consideration) | Out of scope: web only |

## Judging (Stage Two, equally weighted, 1–5 each)

Stage One is pass/fail on having all submission requirements. Stage Two criteria:

1. **Technological implementation** — how well it is built and how effectively it uses Firebase AI Logic hybrid inference.
2. **Design** — a complete, coherent product, not just a proof of concept.
3. **Potential impact** — a credible, specific case for a real problem and audience.
4. **Quality of the idea** — creative, non-obvious use of Firebase AI Logic; genuine understanding of the problem space.

## Implementation choices (ours, not required by the rules)

- Gemini Developer API backend (`GoogleAIBackend`), no-cost tier.
- Cloud model `gemini-3.5-flash-lite` (the SDK 13.x hybrid default).
- Privacy Shield (local PII redaction) and the mode-per-screen routing policy.
- Firestore + Anonymous Auth + IndexedDB offline cache.
