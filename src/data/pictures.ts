import {
  Angry, Apple, Armchair, Baby, Bandage, Bath, Bed, BookOpen, Bus, Car, Clock, Coffee, Cookie, CupSoda, Dog, Droplet, Flame,
  Footprints, Frown, Glasses, Hand, HeartPulse, Hospital, House, Meh, Moon, Music, Phone, Pill, Pizza, Sandwich, Shirt,
  ShoppingCart, ShowerHead, Smile, Snowflake, Soup, Stethoscope, Store, Sun, Thermometer, Toilet, Trees, Tv, Users, Utensils,
  type LucideIcon,
} from 'lucide-react'

export interface PictureItem {
  word: string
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
      { word: 'family', Icon: Users },
      { word: 'doctor', Icon: Stethoscope },
      { word: 'nurse', Icon: HeartPulse },
      { word: 'baby', Icon: Baby },
      { word: 'dog', Icon: Dog },
    ],
  },
  {
    id: 'places',
    label: 'Places',
    items: [
      { word: 'home', Icon: House },
      { word: 'hospital', Icon: Hospital },
      { word: 'store', Icon: Store },
      { word: 'shopping', Icon: ShoppingCart },
      { word: 'park', Icon: Trees },
      { word: 'car', Icon: Car },
      { word: 'bus', Icon: Bus },
    ],
  },
  {
    id: 'food',
    label: 'Food',
    items: [
      { word: 'coffee', Icon: Coffee },
      { word: 'water', Icon: Droplet },
      { word: 'juice', Icon: CupSoda },
      { word: 'soup', Icon: Soup },
      { word: 'sandwich', Icon: Sandwich },
      { word: 'fruit', Icon: Apple },
      { word: 'pizza', Icon: Pizza },
      { word: 'snack', Icon: Cookie },
      { word: 'meal', Icon: Utensils },
    ],
  },
  {
    id: 'feelings',
    label: 'Feelings',
    items: [
      { word: 'happy', Icon: Smile },
      { word: 'sad', Icon: Frown },
      { word: 'angry', Icon: Angry },
      { word: 'okay', Icon: Meh },
      { word: 'tired', Icon: Moon },
      { word: 'cold', Icon: Snowflake },
      { word: 'hot', Icon: Flame },
      { word: 'pain', Icon: Bandage },
      { word: 'sick', Icon: Thermometer },
    ],
  },
  {
    id: 'needs',
    label: 'Needs',
    items: [
      { word: 'help', Icon: Hand },
      { word: 'bathroom', Icon: Toilet },
      { word: 'shower', Icon: ShowerHead },
      { word: 'bath', Icon: Bath },
      { word: 'medicine', Icon: Pill },
      { word: 'glasses', Icon: Glasses },
      { word: 'clothes', Icon: Shirt },
      { word: 'rest', Icon: Bed },
      { word: 'sit down', Icon: Armchair },
    ],
  },
  {
    id: 'activities',
    label: 'Activities',
    items: [
      { word: 'walk', Icon: Footprints },
      { word: 'TV', Icon: Tv },
      { word: 'phone call', Icon: Phone },
      { word: 'music', Icon: Music },
      { word: 'read', Icon: BookOpen },
      { word: 'outside', Icon: Sun },
      { word: 'later', Icon: Clock },
    ],
  },
]
