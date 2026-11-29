import {
  Angry, Apple, Armchair, Baby, Bandage, Bath, Bed, BookOpen, Bus, Car, Clock, Coffee, Cookie, CupSoda, Dog, Droplet, Flame,
  Footprints, Frown, Glasses, Hand, HeartPulse, Hospital, House, Meh, Moon, Music, Phone, Pill, Pizza, Sandwich, Shirt,
  ShoppingCart, ShowerHead, Smile, Snowflake, Soup, Stethoscope, Store, Sun, Thermometer, Toilet, Trees, Tv, Users, Utensils,
  type LucideIcon,
} from 'lucide-react'

export interface PictureItem {
  word: string
  /** Spanish word */
  es: string
  Icon: LucideIcon
}

export interface PictureCategory {
  id: string
  label: string
  items: PictureItem[]
}

/** A local picture vocabulary. No AI and no network: tapping a picture adds its word. */
export const PICTURES: PictureCategory[] = [
  {
    id: 'people',
    label: 'People',
    items: [
      { word: 'family', es: 'familia', Icon: Users },
      { word: 'doctor', es: 'médico', Icon: Stethoscope },
      { word: 'nurse', es: 'enfermera', Icon: HeartPulse },
      { word: 'baby', es: 'bebé', Icon: Baby },
      { word: 'dog', es: 'perro', Icon: Dog },
    ],
  },
  {
    id: 'places',
    label: 'Places',
    items: [
      { word: 'home', es: 'casa', Icon: House },
      { word: 'hospital', es: 'hospital', Icon: Hospital },
      { word: 'store', es: 'tienda', Icon: Store },
      { word: 'shopping', es: 'compras', Icon: ShoppingCart },
      { word: 'park', es: 'parque', Icon: Trees },
      { word: 'car', es: 'coche', Icon: Car },
      { word: 'bus', es: 'autobús', Icon: Bus },
    ],
  },
  {
    id: 'food',
    label: 'Food',
    items: [
      { word: 'coffee', es: 'café', Icon: Coffee },
      { word: 'water', es: 'agua', Icon: Droplet },
      { word: 'juice', es: 'jugo', Icon: CupSoda },
      { word: 'soup', es: 'sopa', Icon: Soup },
      { word: 'sandwich', es: 'sándwich', Icon: Sandwich },
      { word: 'fruit', es: 'fruta', Icon: Apple },
      { word: 'pizza', es: 'pizza', Icon: Pizza },
      { word: 'snack', es: 'merienda', Icon: Cookie },
      { word: 'meal', es: 'comida', Icon: Utensils },
    ],
  },
  {
    id: 'feelings',
    label: 'Feelings',
    items: [
      { word: 'happy', es: 'contento', Icon: Smile },
      { word: 'sad', es: 'triste', Icon: Frown },
      { word: 'angry', es: 'enojado', Icon: Angry },
      { word: 'okay', es: 'bien', Icon: Meh },
      { word: 'tired', es: 'cansado', Icon: Moon },
      { word: 'cold', es: 'frío', Icon: Snowflake },
      { word: 'hot', es: 'calor', Icon: Flame },
      { word: 'pain', es: 'dolor', Icon: Bandage },
      { word: 'sick', es: 'enfermo', Icon: Thermometer },
    ],
  },
  {
    id: 'needs',
    label: 'Needs',
    items: [
      { word: 'help', es: 'ayuda', Icon: Hand },
      { word: 'bathroom', es: 'baño', Icon: Toilet },
      { word: 'shower', es: 'ducha', Icon: ShowerHead },
      { word: 'bath', es: 'bañera', Icon: Bath },
      { word: 'medicine', es: 'medicina', Icon: Pill },
      { word: 'glasses', es: 'gafas', Icon: Glasses },
      { word: 'clothes', es: 'ropa', Icon: Shirt },
      { word: 'rest', es: 'descansar', Icon: Bed },
      { word: 'sit down', es: 'sentarme', Icon: Armchair },
    ],
  },
  {
    id: 'activities',
    label: 'Activities',
    items: [
      { word: 'walk', es: 'caminar', Icon: Footprints },
      { word: 'TV', es: 'tele', Icon: Tv },
      { word: 'phone call', es: 'llamada', Icon: Phone },
      { word: 'music', es: 'música', Icon: Music },
      { word: 'read', es: 'leer', Icon: BookOpen },
      { word: 'outside', es: 'afuera', Icon: Sun },
      { word: 'later', es: 'luego', Icon: Clock },
    ],
  },
]
