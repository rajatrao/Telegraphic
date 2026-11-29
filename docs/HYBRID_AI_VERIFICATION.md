# Hybrid AI verification log

Only results that were actually observed are recorded here. "Not yet run" means not tested.

## Environment

| Item | Value |
|---|---|
| Machine | Apple M5 Pro, 64 GB RAM, macOS 26.6.2, ~590 GB free |
| Browser | Google Chrome 158.0.8127.89 (stable), dedicated test profile, no flags set |
| SDK | `firebase@13.4.0` → `@firebase/ai@3.1.0` |
| Cloud backend | Gemini Developer API (`GoogleAIBackend`), model `gemini-3.5-flash-lite` (SDK default) |

## SDK facts verified from the installed package (types + source)

Read from `node_modules/@firebase/ai/dist/ai-public.d.ts` and `dist/esm/index.esm.js`.

- `getGenerativeModel(ai, HybridParams)` where `HybridParams = { mode, onDeviceParams?, inCloudParams? }`.
- `InferenceMode` values: `PREFER_ON_DEVICE='prefer_on_device'`, `ONLY_ON_DEVICE='only_on_device'`, `PREFER_IN_CLOUD='prefer_in_cloud'`, `ONLY_IN_CLOUD='only_in_cloud'`.
- `response.inferenceSource` is `InferenceSource.ON_DEVICE='on_device'` or `IN_CLOUD='in_cloud'`. The docs print it as `ON_DEVICE`/`IN_CLOUD`; the runtime strings are lowercase.
- `OnDeviceParams = { createOptions?: LanguageModelCreateOptions, promptOptions?: { responseConstraint } }`.
- `GenerativeModel.initializeDeviceModel(onProgress)` starts the Nano download; must run after a user gesture.
- **Routing (`callCloudOrDevice`)**:
  - `ONLY_ON_DEVICE`: on-device if available (waits for a pending download), otherwise throws `AIError` — never calls cloud.
  - `ONLY_IN_CLOUD`: cloud only.
  - `PREFER_ON_DEVICE`: if `LanguageModel.availability()` is exactly `"available"` and the request is on-device compatible → on-device; otherwise the **same request** goes to cloud. If on-device inference throws *after* being chosen, the error propagates (no cloud retry).
  - `PREFER_IN_CLOUD`: cloud; on `FETCH_ERROR`, `ERROR` or `API_NOT_ENABLED` it retries on-device if available.
- **No hook exists** between the routing decision and the cloud send. Privacy enforcement therefore has to happen before content is handed to any model whose mode can reach the cloud.
- On-device, the SDK maps only `request.contents`; `systemInstruction` is not passed to Chrome. System text must go in `onDeviceParams.createOptions.initialPrompts`.
- SDK default on-device `expectedInputs` includes image, which needs the multimodal flag. We pin text-only English input/output.
- On-device responses carry no `modelVersion`; cloud responses may. The public types do not declare `modelVersion`, so we read it defensively and show "not reported" otherwise.
- `countTokens` is not available on-device.

## Test results

### T1 — Gemini Nano availability and download (Chrome Prompt API) — ✅ PASSED 2026-11-28 7:39 PM CST
- `LanguageModel.availability({text/en in, text/en out})` → `"downloadable"` on a fresh profile.
- Clicking **Download Gemini Nano** in the lab (`src/pages/Lab.tsx`) called `LanguageModel.create()` with a download monitor. Progress reached 100% in roughly 2–3 minutes; availability then reported `"available"`.

### T2 — Local inference with Gemini Nano (raw Prompt API, structured output) — ✅ PASSED
Direct Chrome Prompt API call (not yet through Firebase), with a JSON-schema `responseConstraint`:

| Input | Session create | Prompt time | Output (verbatim) |
|---|---|---|---|
| `coffee Sarah tomorrow` | 118 ms | 1,490 ms | "I need coffee tomorrow." / "Sarah wants coffee tomorrow." / "Tomorrow, I'm getting coffee with Sarah." |
| `doctor pain knee` | — | 1,563 ms | "The doctor is examining my knee, and I feel pain." / "I have knee pain, so I need to see a doctor." / "This doctor is checking my knee for pain." |

Finding: output is valid JSON, but Nano drops keywords ("Sarah" missing in suggestion 1) and adds small assumptions. This confirms the need for few-shot prompting plus a local keyword-preservation validator that rejects such suggestions.

### T3 — On-device inference through Firebase AI Logic (`ONLY_ON_DEVICE`) — ✅ PASSED 2026-11-28 7:53 PM CST
Run from the in-app Diagnostics screen (`Test On-Device AI`) with a **placeholder** Firebase config (`projectId: demo-telegraphic`). That is valid for this test because `ONLY_ON_DEVICE` never contacts the cloud; the SDK still needs a config object to construct the model.
- `response.inferenceSource` = `on_device`; measured 1,482 ms and 1,488 ms on two consecutive runs; `modelVersion` not reported (expected on-device).
- The Speak screen produced 3 valid suggestions for `coffee Sarah tomorrow` via `ONLY_ON_DEVICE` (routed there because "Sarah" was detected as a person name). The first request after a dev-server restart took 10.8 s (cold model load); later requests ~1.5 s.

### T4 — Cloud inference (`ONLY_IN_CLOUD`) — ❌ expected failure with placeholder config; real test pending Firebase project
With the placeholder config the SDK called `https://firebasevertexai.googleapis.com/v1beta/projects/demo-telegraphic/models/gemini-3.5-flash-lite:generateContent` and got `400 API_KEY_INVALID` (`AI/fetch-error`). This confirms the request path; a real project is needed for a real result.

### T5 — Hybrid `PREFER_ON_DEVICE` with Nano available — ✅ PASSED 2026-11-28 7:53 PM CST
`Test Hybrid AI`: requested `prefer_on_device` → actual `on_device`, 1,522 ms, 3 valid suggestions.
### T6 — Hybrid fallback: `PREFER_ON_DEVICE` with Nano unavailable → expect `in_cloud` — not yet run
### T7 — App Check token accepted by AI Logic — not yet run
