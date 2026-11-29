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
