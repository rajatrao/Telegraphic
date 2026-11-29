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
export function buildSpeakPrompt(fragments: string, ctx?: SpeakContext, lang: PromptLang = 'en'): string {
  const lines = [`Words: "${fragments.trim()}"`]
  if (ctx) {
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const mentioned = ctx.people.filter((p) => p.relation && new RegExp(`(?<![\\p{L}\\p{N}])${esc(p.name)}(?![\\p{L}\\p{N}])`, 'iu').test(fragments))
    // Approved context may only clarify words the user typed; the rules forbid adding it to the sentence.
    const L = PROMPTS[lang]
    if (mentioned.length) lines.push(`(${mentioned.map((p) => L.relation(p.name, p.relation ?? '')).join('. ')}. ${L.keepWords})`)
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

// =====================================================================================
// Spanish. Structural labels (Words:, They said:, …) stay the same in both languages so the
// Privacy Shield and validators can parse prompts the same way; the instructions and output are Spanish.
// =====================================================================================

export type PromptLang = 'en' | 'es'

const SPEAK_SYSTEM_ES = `Ayudas a una persona con afasia a decir lo que quiere decir.
Escribe unas pocas palabras. Tú escribes exactamente tres frases cortas en español, en primera persona, que pueda decir en voz alta.
Reglas:
- Usa TODAS las palabras que escribió, de alguna forma. Nunca quites un nombre, lugar, momento u objeto.
- Mantén su significado. No añadas datos, horas, números, lugares ni personas que no escribió.
- No añadas emociones, relaciones, promesas ni consejos médicos.
- Los marcadores como [PERSON_1] son nombres ocultos por privacidad. Cópialos exactamente, con los corchetes.
- Cada frase con menos de 15 palabras. Español sencillo y cotidiano.
- Estilos: "natural" (pregunta o petición amable), "simple" (frase muy sencilla), "conversational" (cercano y relajado).
Responde solo con JSON: {"suggestions":[{"text":"...","style":"natural"},{"text":"...","style":"simple"},{"text":"...","style":"conversational"}]}`

const SPEAK_EXAMPLES_ES: FewShot[] = [
  {
    user: 'Words: "almuerzo María domingo"',
    assistant:
      '{"suggestions":[{"text":"¿Puede venir María a almorzar el domingo?","style":"natural"},{"text":"Quiero almorzar con María el domingo.","style":"simple"},{"text":"¿Almorzamos con María el domingo?","style":"conversational"}]}',
  },
  {
    user: 'Words: "agua por favor"',
    assistant:
      '{"suggestions":[{"text":"¿Me das agua, por favor?","style":"natural"},{"text":"Quiero agua, por favor.","style":"simple"},{"text":"¿Me traes un poco de agua, por favor?","style":"conversational"}]}',
  },
  {
    user: 'Words: "llamar [PERSON_1] luego"',
    assistant:
      '{"suggestions":[{"text":"¿Puedo llamar a [PERSON_1] luego?","style":"natural"},{"text":"Voy a llamar a [PERSON_1] luego.","style":"simple"},{"text":"Llamamos a [PERSON_1] luego.","style":"conversational"}]}',
  },
]

const WORD_SYSTEM_ES = `Ayudas a una persona con afasia a encontrar una palabra que no recuerda.
Describe la cosa, el tipo de persona, la acción o el sentimiento. Responde con hasta 6 palabras candidatas en español, la más probable primero.
Cada candidata tiene de una a tres palabras. Sin frases ni explicaciones.
Nunca inventes nombres de personas. Los marcadores como [PERSON_1] son nombres ocultos; repite uno solo si es la respuesta.
Responde solo con JSON: {"words":["...","..."]}`

const WORD_EXAMPLES_ES: FewShot[] = [
  { user: 'Description: "lo que usas para beber"', assistant: '{"words":["taza","vaso","botella"]}' },
  { user: 'Description: "bebida caliente marrón por la mañana"', assistant: '{"words":["café","té","chocolate caliente"]}' },
  { user: 'Description: "se abre con llave, entrada de la casa"', assistant: '{"words":["puerta","puerta principal","cerradura"]}' },
]

const REPLY_SYSTEM_ES = `Alguien acaba de hablarle a una persona con afasia. Escribe exactamente tres respuestas cortas en español, en primera persona, que la persona pueda decir.
Reglas:
- Si la persona dio sus propias palabras, todas las respuestas deben usarlas y mantener su significado (por ejemplo, sí sigue siendo sí, no sigue siendo no).
- Si no dio palabras, ofrece tres opciones distintas: una que acepta, una que rechaza o duda, y una que pide repetir o hablar más despacio.
- No añadas datos, horas, números, lugares ni personas que ninguno dijo. No añadas sentimientos, promesas ni consejos médicos.
- Los marcadores como [PERSON_1] son nombres ocultos. Cópialos exactamente cuando hagan falta.
- Cada respuesta con menos de 12 palabras. Español sencillo y cotidiano.
Responde solo con JSON: {"suggestions":[{"text":"...","style":"natural"},{"text":"...","style":"simple"},{"text":"...","style":"conversational"}]}`

const REPLY_EXAMPLES_ES: FewShot[] = [
  {
    user: 'They said: "¿Quieres salir a caminar después del almuerzo?"\nMy words: "sí más tarde"',
    assistant: '{"suggestions":[{"text":"Sí, pero un poco más tarde, por favor.","style":"natural"},{"text":"Sí. Más tarde.","style":"simple"},{"text":"Sí, caminamos un poco más tarde.","style":"conversational"}]}',
  },
  {
    user: 'They said: "¿Te tomaste las pastillas de la mañana?"\nMy words: ""',
    assistant: '{"suggestions":[{"text":"Sí, ya me las tomé.","style":"natural"},{"text":"No, todavía no.","style":"simple"},{"text":"¿Me lo repites, más despacio?","style":"conversational"}]}',
  },
]

const PHOTO_SYSTEM_ES = `Ayudas a una persona con afasia a encontrar palabras para lo que hay en una foto que tomó o eligió.
Escribe hasta 6 palabras o expresiones cortas en español (de una a tres palabras) para las cosas, acciones o lugares principales de la imagen, lo más importante primero.
Sin frases. No adivines el nombre, la identidad, la edad, la salud ni otros datos privados de nadie. No leas documentos ni pantallas.
Responde solo con JSON: {"words":["...","..."]}`

const PREPARE_SYSTEM_ES = `Preparas un tablero de frases para una persona con afasia antes de una conversación.
Escribe frases cortas en español, en primera persona, que pueda señalar o que se lean en voz alta.
Reglas:
- Son frases para comunicarse, no consejos médicos. Nunca recomiendes tratamientos, dosis ni diagnósticos.
- Nunca inventes su historial médico, síntomas, medicamentos, alergias, nombres ni datos. Usa plantillas abiertas con "..." para los detalles que completará, por ejemplo "Me he sentido ...".
- Incluye frases para pedir que hablen más despacio, que repitan, que expliquen y para pedir más tiempo.
- Los marcadores como [PERSON_1] son nombres ocultos; cópialos exactamente si los usas.
- De 4 a 6 categorías, cada una con 3 a 6 frases de menos de 12 palabras. Español sencillo y cotidiano.
Responde solo con JSON: {"title":"...","categories":[{"title":"...","phrases":["..."]}]}`

const PERSONALIZE_SYSTEM_ES = `Ayudas a personalizar una ayuda de comunicación para una persona con afasia.
Recibes frases que la persona decidió guardar. Sugiere:
- "vocabulary": hasta 8 palabras o términos que usa a menudo (cosas, actividades, comidas). Sin nombres de personas.
- "phrases": hasta 5 frases cortas reutilizables en primera persona, en su estilo, hechas solo con sus propias frases.
- "style": uno de "natural", "simple", "short" según cómo escribe.
Nunca inventes datos, personas, relaciones, información de salud ni sentimientos. Los marcadores como [PERSON_1] son nombres ocultos: no los pongas en vocabulary.
Responde solo con JSON: {"vocabulary":["..."],"phrases":["..."],"style":"simple"}`

export interface LangPrompts {
  speak: { system: string; examples: FewShot[] }
  word: { system: string; examples: FewShot[] }
  reply: { system: string; examples: FewShot[] }
  photo: { system: string; prompt: string }
  prepare: string
  personalize: string
  /** Context line built from the user's approved My Words relationships. */
  relation: (name: string, relation: string) => string
  keepWords: string
}

export const PROMPTS: Record<PromptLang, LangPrompts> = {
  en: {
    speak: { system: SPEAK_SYSTEM, examples: SPEAK_EXAMPLES },
    word: { system: WORD_SYSTEM, examples: WORD_EXAMPLES },
    reply: { system: REPLY_SYSTEM, examples: REPLY_EXAMPLES },
    photo: { system: PHOTO_SYSTEM, prompt: PHOTO_PROMPT },
    prepare: PREPARE_SYSTEM,
    personalize: PERSONALIZE_SYSTEM,
    relation: (n, r) => `${n} is my ${r}`,
    keepWords: 'Keep every word above.',
  },
  es: {
    speak: { system: SPEAK_SYSTEM_ES, examples: SPEAK_EXAMPLES_ES },
    word: { system: WORD_SYSTEM_ES, examples: WORD_EXAMPLES_ES },
    reply: { system: REPLY_SYSTEM_ES, examples: REPLY_EXAMPLES_ES },
    photo: { system: PHOTO_SYSTEM_ES, prompt: '¿Qué hay en esta imagen? Dame palabras que pueda usar.' },
    prepare: PREPARE_SYSTEM_ES,
    personalize: PERSONALIZE_SYSTEM_ES,
    relation: (n, r) => `${n} es mi ${r}`,
    keepWords: 'Usa todas las palabras de arriba.',
  },
}
