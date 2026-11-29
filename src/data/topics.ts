export interface Topic {
  id: string
  label: string
  words: string[]
}

/** Starter words. "People" and "Places" are filled from My Words when the user has added any. */
export const TOPICS: Topic[] = [
  { id: 'people', label: 'People', words: ['doctor', 'nurse', 'friend', 'neighbor'] },
  { id: 'places', label: 'Places', words: ['home', 'store', 'park', 'hospital', 'coffee shop'] },
  { id: 'food', label: 'Food', words: ['coffee', 'tea', 'water', 'breakfast', 'lunch', 'dinner', 'soup'] },
  { id: 'feelings', label: 'Feelings', words: ['tired', 'happy', 'sad', 'worried', 'pain', 'better', 'cold'] },
  { id: 'needs', label: 'Needs', words: ['help', 'bathroom', 'medicine', 'rest', 'glasses', 'phone', 'quiet'] },
  { id: 'activities', label: 'Activities', words: ['walk', 'TV', 'call', 'visit', 'read', 'music', 'shower'] },
  { id: 'time', label: 'Time', words: ['now', 'later', 'today', 'tomorrow', 'morning', 'tonight'] },
]

export const TOPICS_ES: Topic[] = [
  { id: 'people', label: 'People', words: ['médico', 'enfermera', 'amigo', 'vecino'] },
  { id: 'places', label: 'Places', words: ['casa', 'tienda', 'parque', 'hospital', 'cafetería'] },
  { id: 'food', label: 'Food', words: ['café', 'té', 'agua', 'desayuno', 'almuerzo', 'cena', 'sopa'] },
  { id: 'feelings', label: 'Feelings', words: ['cansado', 'contento', 'triste', 'preocupado', 'dolor', 'mejor', 'frío'] },
  { id: 'needs', label: 'Needs', words: ['ayuda', 'baño', 'medicina', 'descansar', 'gafas', 'teléfono', 'silencio'] },
  { id: 'activities', label: 'Activities', words: ['caminar', 'tele', 'llamar', 'visitar', 'leer', 'música', 'ducha'] },
  { id: 'time', label: 'Time', words: ['ahora', 'luego', 'hoy', 'mañana', 'por la mañana', 'esta noche'] },
]
