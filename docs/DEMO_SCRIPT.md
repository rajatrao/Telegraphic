# Three-minute demo script

Rules for recording:
- Show only results that happen live.
- Every inference badge on screen must come from SDK metadata.
- Do not claim local inference unless the badge says `ON_DEVICE`.
- All names and numbers are fictional test data. Phone numbers use the 555 range, and this is said on screen.

| Time | Screen | Action | Narration (draft) |
|---|---|---|---|
| 0:00–0:25 | Title card, then Speak | Text card: "Imagine knowing exactly what you want to say, but struggling to find the words." | "Millions of people live with aphasia after a stroke or brain injury. Often they know what they mean, but the sentence won't come. Telegraphic helps them say it." |
| 0:25–1:10 | Speak | Type `coffee Sarah tomorrow`. Three suggestions appear with the `ON_DEVICE` badge and real duration. Select one, edit a word, press **Speak**. Show "Keep my original words". | "Three short words. Gemini Nano, running right here in Chrome, offers three sentences in about a second and a half. The badge comes from Firebase AI Logic itself. Because 'Sarah' is a name, Telegraphic locked this request to the device. I pick one, tweak it, and Telegraphic speaks it. Nothing is ever spoken on its own." |
| 1:10–1:40 | My Words, then Speak | Show Sarah — daughter, style "Simple sentences". Back on Speak, type `call Sarah later` and show the personalized sentences. | "My Words holds the people, places and phrasing that make it sound like me. It lives on the device, and every change is approved." |
| 1:40–2:15 | Privacy Shield, then Speak with Nano unavailable | Privacy Shield "Try it" with `Please tell Sarah Johnson that my phone number is 512-555-0198` (fictional, 555 test number). Show the detected items, redacted text and local-only mapping. Then, in a browser without Gemini Nano, press Suggest. The approval panel shows exactly what will be sent. Approve. The response comes back `IN_CLOUD` with names restored locally. | "When the device model isn't available, Firebase can fall back to the cloud. But fallback must never leak personal details. Privacy Shield finds them on the device, replaces them with placeholders, shows me exactly what leaves, and puts the names back only here." |
| 2:15–2:40 | Prepare | Pick "Doctor's appointment", generate (`IN_CLOUD`), approve and save. Turn on DevTools offline (the badge shows Offline) and open the saved board, tapping a phrase to speak it. | "The cloud prepares. The device performs. The phrase board is saved locally and works with no connection." |
| 2:40–3:00 | Diagnostics | Click **Test On-Device AI** and **Test Cloud AI**. Show the real results. | "Gemini Nano gives people speed. Gemini Cloud helps personalize their communication. Privacy Shield keeps sensitive information under their control. Telegraphic. Helping people say what they mean." |

## Pre-flight checklist

- [ ] Gemini Nano shows "ready" in the header of the recording browser.
- [ ] A second browser profile or machine without Gemini Nano is ready for the fallback segment, or Nano's absence is shown honestly.
- [ ] Cloud toggles are on for Speak and Prepare in the recording profile.
- [ ] My Words is seeded with fictional people only.
- [ ] The App Check debug token is registered, or production reCAPTCHA is used on the hosted URL.
- [ ] Video is under 3:00, uploaded to YouTube as public, and in English.
