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
    user: 'Words: "coffee Sarah tomorrow"',
    assistant:
      '{"suggestions":[{"text":"Can Sarah come over for coffee tomorrow?","style":"natural"},{"text":"I want coffee with Sarah tomorrow.","style":"simple"},{"text":"Could Sarah and I meet for coffee tomorrow?","style":"conversational"}]}',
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
    if (mentioned.length) lines.push(`Known people (use only if typed): ${mentioned.map((p) => `${p.name} is my ${p.relation}`).join('; ')}.`)
    if (ctx.style === 'short') lines.push('Keep every sentence very short.')
    if (ctx.style === 'simple') lines.push('Prefer very simple words.')
    if (ctx.preferredPhrases.length) lines.push(`I like to say things like: ${ctx.preferredPhrases.slice(0, 5).map((p) => `"${p}"`).join(', ')}.`)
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
