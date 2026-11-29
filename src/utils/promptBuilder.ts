import { Schema } from 'firebase/ai'

export interface FewShot {
  user: string
  assistant: string
}

export interface SpeakContext {
  people: { name: string; relation?: string }[]
  places: string[]
  style: 'simple' | 'natural' | 'short'
  preferredPhrases: string[]
}

export const SPEAK_SYSTEM = `You help a person with aphasia say what they mean.
They type a few words. You write exactly three short sentences they could say out loud, in the first person.
Rules:
- Use EVERY word they typed, in some form. Never drop a name, place, time or object.
- Keep their meaning. Do not add facts, times, numbers, places or people they did not type.
- Do not add emotions, relationships, promises or medical advice.
- Placeholders like [PERSON_1] are names that were hidden for privacy. Copy them exactly, brackets included.
- Each sentence under 15 words. Plain everyday English.
- Styles: "natural" (a polite question or request), "simple" (very plain statement), "conversational" (friendly, relaxed).
Reply only with JSON: {"suggestions":[{"text":"...","style":"natural"},{"text":"...","style":"simple"},{"text":"...","style":"conversational"}]}`

export const SPEAK_EXAMPLES: FewShot[] = [
  {
    user: 'Words: "lunch Maria Sunday"',
    assistant:
      '{"suggestions":[{"text":"Can Maria come over for lunch on Sunday?","style":"natural"},{"text":"I want lunch with Maria on Sunday.","style":"simple"},{"text":"Could Maria and I have lunch on Sunday?","style":"conversational"}]}',
  },
  {
    user: 'Words: "water please"',
    assistant:
      '{"suggestions":[{"text":"Could I have some water, please?","style":"natural"},{"text":"I want water, please.","style":"simple"},{"text":"Can you get me some water, please?","style":"conversational"}]}',
  },
  {
    user: 'Words: "call [PERSON_1] later"',
    assistant:
      '{"suggestions":[{"text":"Can I call [PERSON_1] later?","style":"natural"},{"text":"I will call [PERSON_1] later.","style":"simple"},{"text":"Let\'s call [PERSON_1] later.","style":"conversational"}]}',
  },
]

export const speakSchema = Schema.object({
  properties: {
    suggestions: Schema.array({
      items: Schema.object({
        properties: {
          text: Schema.string(),
          style: Schema.enumString({ enum: ['natural', 'simple', 'conversational'] }),
        },
      }),
    }),
  },
})

/** Builds the user turn. Context is only what the user explicitly approved in My Words. */
export function buildSpeakPrompt(fragments: string, ctx?: SpeakContext): string {
  const lines = [`Words: "${fragments.trim()}"`]
  if (ctx) {
    const mentioned = ctx.people.filter((p) => p.relation && new RegExp(`\\b${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(fragments))
    // Approved context may only clarify words the user typed; the rules forbid adding it to the sentence.
    if (mentioned.length) lines.push(`(${mentioned.map((p) => `${p.name} is my ${p.relation}`).join('. ')}. Keep every word above.)`)
  }
  return lines.join('\n')
}


export const PREPARE_SYSTEM = `You prepare a communication phrase board for a person with aphasia before a conversation.
Write short first-person phrases they can point to or have read aloud.
Rules:
- These are communication phrases, not medical advice. Never recommend treatments, doses or diagnoses.
- Never invent the person's medical history, symptoms, medications, allergies, names or facts. Use open templates with "..." for details they will fill in, e.g. "I have been feeling ...".
- Include phrases for asking to slow down, repeat, explain, and for needing more time.
- Placeholders like [PERSON_1] are hidden names; copy them exactly if you use them.
- 4 to 6 categories, each with 3 to 6 phrases under 12 words. Plain everyday English.
Reply only with JSON: {"title":"...","categories":[{"title":"...","phrases":["..."]}]}`

export const boardSchema = Schema.object({
  properties: {
    title: Schema.string(),
    categories: Schema.array({
      items: Schema.object({
        properties: {
          title: Schema.string(),
          phrases: Schema.array({ items: Schema.string() }),
        },
      }),
    }),
  },
})

export function buildPreparePrompt(scenario: string): string {
  return `Conversation to prepare for: "${scenario.trim()}"`
}

export const PERSONALIZE_SYSTEM = `You help personalize a communication aid for a person with aphasia.
You get sentences the person chose to save. Suggest:
- "vocabulary": up to 8 single words or short terms they use often (nouns, activities, foods). No names of people.
- "phrases": up to 5 short reusable first-person phrases in their style, built only from their own sentences.
- "style": one of "natural", "simple", "short" that best matches how they write.
Never invent facts, people, relationships, health information or feelings. Placeholders like [PERSON_1] are hidden names: do not put them in vocabulary.
Reply only with JSON: {"vocabulary":["..."],"phrases":["..."],"style":"simple"}`

export const personalizeSchema = Schema.object({
  properties: {
    vocabulary: Schema.array({ items: Schema.string() }),
    phrases: Schema.array({ items: Schema.string() }),
    style: Schema.enumString({ enum: ['natural', 'simple', 'short'] }),
  },
})

export function buildPersonalizePrompt(sentences: string[]): string {
  return `Saved sentences:\n${sentences.slice(0, 30).map((s) => `- ${s.replace(/\n/g, ' ')}`).join('\n')}`
}

// ---------- Word-finding helper ----------

export const WORD_SYSTEM = `You help a person with aphasia find a word they cannot recall.
They describe the thing, person-type, action or feeling. Reply with up to 6 candidate words, most likely first.
Each candidate is one to three words. No sentences, no explanations.
Never invent people's names. Placeholders like [PERSON_1] are hidden names; only repeat one if it is the answer.
Reply only with JSON: {"words":["...","..."]}`

export const WORD_EXAMPLES: FewShot[] = [
  { user: 'Description: "the thing you drink from"', assistant: '{"words":["cup","mug","glass","bottle"]}' },
  { user: 'Description: "hot brown drink in the morning"', assistant: '{"words":["coffee","tea","hot chocolate"]}' },
  { user: 'Description: "you open it with a key, front of the house"', assistant: '{"words":["door","front door","lock","gate"]}' },
]

export const wordSchema = Schema.object({ properties: { words: Schema.array({ items: Schema.string() }) } })

export function buildWordPrompt(description: string): string {
  return `Description: "${description.replace(/\s+/g, ' ').trim()}"`
}

// ---------- Listen and reply ----------

export const REPLY_SYSTEM = `Someone just spoke to a person with aphasia. Write exactly three short first-person replies the person could say back.
Rules:
- If the person gave their own words, every reply must use all of them and keep their meaning (for example yes stays yes, no stays no).
- If they gave no words, offer three different options: one agreeing, one declining or unsure, and one asking to repeat or slow down.
- Do not add facts, times, numbers, places or people that neither of them said. Do not add feelings, promises or medical advice.
- Placeholders like [PERSON_1] are hidden names. Copy them exactly when needed.
- Each reply under 12 words. Plain everyday English.
Reply only with JSON: {"suggestions":[{"text":"...","style":"natural"},{"text":"...","style":"simple"},{"text":"...","style":"conversational"}]}`

export const REPLY_EXAMPLES: FewShot[] = [
  {
    user: 'They said: "Do you want to go for a walk after lunch?"\nMy words: "yes later"',
    assistant: '{"suggestions":[{"text":"Yes, but a little later, please.","style":"natural"},{"text":"Yes. Later.","style":"simple"},{"text":"Yes, let\'s walk a bit later.","style":"conversational"}]}',
  },
  {
    user: 'They said: "Did you take your morning pills?"\nMy words: ""',
    assistant: '{"suggestions":[{"text":"Yes, I took them.","style":"natural"},{"text":"No, not yet.","style":"simple"},{"text":"Can you say that again, slowly?","style":"conversational"}]}',
  },
]

export function buildReplyPrompt(heard: string, myWords: string): string {
  return `They said: "${heard.replace(/\s+/g, ' ').trim()}"\nMy words: "${myWords.replace(/\s+/g, ' ').trim()}"`
}

/** Splits a (possibly redacted) reply prompt back into its two parts. */
export function parseReplyPrompt(prompt: string): { heard: string; myWords: string } {
  const m = prompt.match(/^They said: "([\s\S]*)"\nMy words: "([\s\S]*)"$/)
  return m ? { heard: m[1], myWords: m[2] } : { heard: prompt, myWords: '' }
}

// ---------- Picture to words ----------

export const PHOTO_SYSTEM = `You help a person with aphasia find words for what is in a photo they took or chose.
List up to 6 simple, everyday words or short phrases (one to three words) for the main things, actions or places in the image, most important first.
No sentences. Do not guess anyone's name, identity, age, health or other private details. Do not read out documents or screens.
Reply only with JSON: {"words":["...","..."]}`

export const PHOTO_PROMPT = 'What is in this picture? Give me words I can use.'
