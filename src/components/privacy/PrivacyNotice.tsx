import { Card } from '../common/ui'

export default function PrivacyNotice() {
  return (
    <Card>
      <h2 className="text-2xl font-bold text-forest">How Telegraphic handles your information</h2>
      <div className="mt-3 grid gap-5 text-lg md:grid-cols-2">
        <section>
          <h3 className="font-bold">Stays on this device</h3>
          <ul className="mt-1 list-disc space-y-1 pl-6">
            <li>Everything you type on Speak, when Gemini Nano is ready.</li>
            <li>Privacy Shield checks and the temporary list of hidden values. That list is held in memory and cleared after each request.</li>
            <li>Drafts, phrase boards and My Words, stored in this browser.</li>
            <li>Speech: your browser reads text aloud itself.</li>
            <li>Listen and reply: the microphone opens only when you press Listen, and speech becomes text on this device. Audio is never stored or sent.</li>
          </ul>
        </section>
        <section>
          <h3 className="font-bold">May be sent to Firebase / Gemini Cloud</h3>
          <ul className="mt-1 list-disc space-y-1 pl-6">
            <li>Only when you have switched cloud on for that feature in Privacy Shield.</li>
            <li>Speak uses the cloud only if Gemini Nano is not ready and you press Suggest. Detected personal details are replaced with placeholders like [PERSON_1] and shown to you first.</li>
            <li>Prepare sends the scenario you type, with personal details hidden.</li>
            <li>If you sign in to sync, approved phrase boards and My Words are saved to your own Firestore space, which only you can read.</li>
            <li>Anonymous usage analytics (Google Tag Manager): page views and coarse feature counts only, never your words, photos, speech or personal details. You can turn it off above.</li>
          </ul>
        </section>
        <section>
          <h3 className="font-bold">Limits</h3>
          <p>Privacy Shield uses patterns and a small on-device language library. It will miss some names, such as unusual names typed in lowercase, and it sometimes hides ordinary words. Hiding details reduces what is shared; it does not make you anonymous. Telegraphic is a communication aid, not a medical device, and is not HIPAA certified.</p>
        </section>
        <section>
          <h3 className="font-bold">Your control</h3>
          <p>You can turn the cloud off, use local-only mode, review exactly what will be sent, cancel any request, export My Words, and delete everything from the button below.</p>
        </section>
      </div>
    </Card>
  )
}
