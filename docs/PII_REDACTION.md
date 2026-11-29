# Privacy Shield: PII detection and redaction

All of this runs in the browser. Nothing is sent to an external PII service.

## Pipeline

```
User input
  → local PII detection           src/services/piiDetectionService.ts
  → typed placeholder redaction   src/services/piiRedactionService.ts
  → route decision                src/services/privacyService.ts  (decideRoute)
  → user approval (if cloud)      src/components/privacy/ApprovalPanel.tsx
  → Firebase AI Logic call        src/services/guardedAI.ts → aiService.ts
  → response validation           src/utils/validation.ts
  → local placeholder restoration src/services/piiRedactionService.ts  (restore)
  → user reviews and chooses
```

## Detection layers

| Layer | Finds | Method |
|---|---|---|
| Patterns | email, phone (NANP and international), US SSN shape, ID numbers after a keyword (passport, licence, NHS…), medical record / member / policy numbers after a keyword, card numbers (Luhn-checked), IBAN, account / routing numbers after a keyword, dates of birth after a birth keyword, street addresses (number + street suffix, unit, city, state, ZIP), PO boxes | Deterministic regular expressions with validation |
| Local NER | person names, places | [`compromise`](https://github.com/spencermountain/compromise): a lexicon and rule based NLP library running in the browser. Places containing digits count as ADDRESS, others as LOCATION |
| User vocabulary | names saved in My Words; custom terms from Privacy Shield | Case-insensitive, Unicode word-boundary match |
| Heuristics | names after honorifics (Dr., Mrs., Nurse…) and after relationship words ("your son Mark", "my friend Emma") | Pattern |

Overlapping matches of the **same category are merged into their union** (so a saved first name, "Sarah", can't leave a detected surname, "Johnson", exposed). Remaining overlaps across categories are resolved by priority (pattern > vocabulary/custom > heuristic > NER), then by span length.

## Spanish

With the app set to Español, Privacy Shield adds:
- Phone numbers in Spanish (`612 345 678`, `612 34 56 78`) and Mexican (`55 1234 5678`) formats, plus international `+34` / `+52` numbers.
- Spanish DNI and NIE, Mexican CURP, and values after ID, medical-record and bank keywords (`DNI`, `pasaporte`, `historia clínica`, `número de cuenta`, `CLABE`…).
- Dates of birth after `nací el` / `fecha de nacimiento` (for example `14 de marzo de 1952`).
- Street addresses such as `Calle Mayor 12` or `Avenida de la Reforma 222`.
- Names after `Sr.`, `Sra.`, `Dr.`, `Dra.`, `Don`, `Doña` and after relationship words (`mi hija Lucía`, `mi amigo Juan`).
- A capitalised-word rule: in Spanish, a capitalised word that does not start a sentence is treated as a name.

The on-device NER library is English-only, so it is turned off for Spanish text, which relies on the rules above and on names saved in My Words. Expect more misses for lowercase names and more over-redaction of capitalised place or brand names.

## Redaction

- Values become typed placeholders: `[PERSON_1]`, `[PHONE_1]`, `[ADDRESS_1]`…
- The same value maps to the same placeholder within one request.
- **Collisions:** placeholder-shaped text the user typed (for example a literal `[PERSON_1]`) is recorded as pre-existing. New placeholders skip those numbers, and restoration never replaces them.
- The mapping is a `Map` held in memory for the duration of one operation, then cleared (`finishGuarded` → `clearMapping`). It is never written to IndexedDB, Firestore, logs or diagnostics.

## Restoration

`restore(responseText, redaction)`:
1. Finds every placeholder in the AI response.
2. Rejects the **whole response** if any placeholder was never issued and was not in the user's own text.
3. Replaces issued placeholders with their local values.

The Speak validator also rejects suggestions that drop or invent a placeholder, so a restored sentence still refers to the same people and details.

## Routing rule (why fallback cannot bypass the shield)

Firebase AI Logic's `PREFER_ON_DEVICE` sends the **same request** to the cloud when Gemini Nano is not `available`. The SDK has no hook between that decision and the network call (verified in `@firebase/ai` 3.1.0, `callCloudOrDevice`). So Telegraphic chooses the mode itself:

| Detected entities | Gemini Nano | Cloud allowed | Mode used |
|---|---|---|---|
| 0 | available | any | `PREFER_ON_DEVICE` (real hybrid) |
| 0 | not ready | yes, manual press | `PREFER_ON_DEVICE` → SDK falls back to cloud, reported as `in_cloud` |
| ≥ 1 | available | any | `ONLY_ON_DEVICE`: no cloud path exists |
| ≥ 1 | not ready | yes | redacted text, user approval, then `ONLY_IN_CLOUD` |
| ≥ 1 | not ready | no | blocked, nothing sent |
| any | any | local-only mode | `ONLY_ON_DEVICE`, or blocked for cloud-only features |

`executeGuarded` also re-checks that no detected value appears in the outbound text before any cloud-capable call.

## Known limitations

**False negatives (missed):**
- Lowercase or uncommon names that are not in the NER lexicon and not saved in My Words (for example `priya` typed in lowercase).
- Free-form addresses without a number and street suffix ("the blue house by the church").
- Identifiers typed without a keyword (a bare 8-character code).
- Indirect identifiers ("my neighbour who runs the bakery on Main").
- Non-English text.

**False positives (over-redacted):**
- Common words the NER treats as names (for example "Will", "May", "Rose").
- Place names inside everyday phrases.
- 10-digit numbers that are not phone numbers.

Redaction reduces what is shared. It does not make anyone anonymous, and it is not a guarantee.

## Tests

`src/__tests__/pii.test.ts` (run with `npm test`) covers: phone, email, address, person names (NER, vocabulary, honorifics), government, financial, medical and date-of-birth identifiers, multiple entities, disabled categories, empty content, ordinary text, placeholder format, restoration, unexpected placeholders, collisions, value reuse, the absence of the mapping from payloads, and the routing rules (sensitive text never uses a cloud-capable mode, missing consent blocks, local-only never routes to cloud).
