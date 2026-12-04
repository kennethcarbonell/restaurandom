/** Curated emoji for food categories, with search words. Any other emoji can be typed in. */
export type EmojiGroup = { label: string; items: [emoji: string, words: string][] };

export const EMOJI_GROUPS: EmojiGroup[] = [
  {
    label: 'Meals',
    items: [
      ['🍔', 'burger hamburger american'], ['🍟', 'fries fast food'], ['🍕', 'pizza italian'], ['🌭', 'hot dog'],
      ['🥪', 'sandwich deli sub'], ['🌮', 'taco mexican'], ['🌯', 'burrito wrap mexican'], ['🫔', 'tamale mexican'],
      ['🥙', 'pita gyro kebab mediterranean greek falafel'], ['🧆', 'falafel middle eastern'], ['🥗', 'salad healthy vegetarian vegan'],
      ['🍝', 'pasta spaghetti italian'], ['🍜', 'noodles ramen pho soup'], ['🍲', 'stew hot pot soup'], ['🍛', 'curry rice indian thai'],
      ['🍣', 'sushi japanese'], ['🍱', 'bento japanese lunch'], ['🍙', 'rice ball onigiri'], ['🍚', 'rice'], ['🍘', 'rice cracker'],
      ['🥟', 'dumpling dim sum gyoza chinese'], ['🥡', 'takeout chinese'], ['🍤', 'shrimp tempura'], ['🦪', 'oyster seafood'],
      ['🦐', 'shrimp seafood'], ['🦞', 'lobster seafood'], ['🦀', 'crab seafood'], ['🐟', 'fish seafood poke'], ['🍢', 'skewer oden'],
      ['🍖', 'meat bbq ribs'], ['🍗', 'chicken wings fried'], ['🥩', 'steak meat steakhouse'], ['🥓', 'bacon breakfast'],
      ['🍳', 'egg breakfast brunch'], ['🥞', 'pancakes breakfast brunch'], ['🧇', 'waffle breakfast'], ['🥐', 'croissant bakery french'],
      ['🥯', 'bagel breakfast'], ['🍞', 'bread bakery'], ['🥖', 'baguette french banh mi'], ['🫓', 'flatbread naan'],
      ['🧀', 'cheese'], ['🥘', 'paella pan spanish'], ['🫕', 'fondue'], ['🥣', 'bowl cereal poke acai'], ['🥫', 'canned'],
      ['🍠', 'sweet potato'], ['🌽', 'corn'], ['🥑', 'avocado'], ['🍆', 'eggplant'], ['🥦', 'broccoli vegetarian'], ['🌶️', 'spicy hot pepper'],
      ['🧄', 'garlic'], ['🍄', 'mushroom'], ['🥜', 'peanut'], ['🫘', 'beans'],
    ],
  },
  {
    label: 'Sweets',
    items: [
      ['🍰', 'cake dessert'], ['🎂', 'birthday cake'], ['🧁', 'cupcake'], ['🥧', 'pie'], ['🍩', 'donut doughnut'], ['🍪', 'cookie'],
      ['🍦', 'soft serve ice cream'], ['🍨', 'ice cream gelato'], ['🍧', 'shaved ice halo halo'], ['🍫', 'chocolate'], ['🍬', 'candy'],
      ['🍭', 'lollipop candy'], ['🍮', 'flan custard pudding'], ['🍡', 'dango mochi'], ['🥮', 'mooncake'], ['🍯', 'honey'],
      ['🥠', 'fortune cookie'], ['🍓', 'strawberry fruit'], ['🍉', 'watermelon fruit'], ['🍑', 'peach'], ['🍌', 'banana'], ['🥭', 'mango'],
    ],
  },
  {
    label: 'Drinks',
    items: [
      ['☕', 'coffee cafe espresso'], ['🍵', 'tea matcha'], ['🧋', 'boba bubble tea milk tea'], ['🥤', 'soda drink smoothie'],
      ['🧃', 'juice'], ['🥛', 'milk'], ['🍺', 'beer brewery pub'], ['🍻', 'beers bar cheers'], ['🍷', 'wine'], ['🥂', 'champagne celebrate'],
      ['🍸', 'cocktail bar'], ['🍹', 'tropical drink cocktail'], ['🍶', 'sake'], ['🥃', 'whiskey'], ['🧉', 'mate'], ['🧊', 'ice'],
    ],
  },
  {
    label: 'Vibes',
    items: [
      ['💕', 'date night love romantic'], ['❤️', 'love heart favorite'], ['⭐', 'star favorite'], ['🔥', 'fire hot popular'],
      ['💰', 'expensive splurge money'], ['💸', 'cheap eats budget'], ['🎉', 'party celebration'], ['🎂', 'birthday'],
      ['👨‍👩‍👧', 'family kids'], ['👯', 'friends group'], ['💼', 'work lunch business'], ['🌙', 'late night'], ['☀️', 'brunch day outdoor'],
      ['🚗', 'drive thru takeout'], ['🛵', 'delivery'], ['🏠', 'home near home'], ['📍', 'nearby location'], ['🌳', 'outdoor patio'],
      ['🏖️', 'beach'], ['🎮', 'arcade games'], ['📺', 'sports bar tv'], ['🐶', 'dog friendly'], ['🌱', 'vegan plant based'], ['🧘', 'healthy'],
      ['🆕', 'new to try'], ['🔁', 'regular usual'], ['🤤', 'craving'], ['😋', 'yum tasty'], ['🍽️', 'sit down dining restaurant'], ['🥢', 'chopsticks asian'],
    ],
  },
  {
    label: 'Flags',
    items: [
      ['🇺🇸', 'american usa'], ['🇲🇽', 'mexican mexico'], ['🇯🇵', 'japanese japan'], ['🇨🇳', 'chinese china'], ['🇰🇷', 'korean korea'],
      ['🇻🇳', 'vietnamese vietnam'], ['🇹🇭', 'thai thailand'], ['🇵🇭', 'filipino philippines'], ['🇮🇳', 'indian india'], ['🇮🇹', 'italian italy'],
      ['🇫🇷', 'french france'], ['🇬🇷', 'greek greece'], ['🇪🇸', 'spanish spain'], ['🇱🇧', 'lebanese lebanon'], ['🇹🇷', 'turkish turkey'],
      ['🇪🇹', 'ethiopian ethiopia'], ['🇧🇷', 'brazilian brazil'], ['🇵🇪', 'peruvian peru'], ['🇸🇻', 'salvadoran el salvador pupusa'],
      ['🇨🇺', 'cuban cuba'], ['🇯🇲', 'jamaican jamaica caribbean'], ['🇮🇩', 'indonesian indonesia'], ['🇲🇾', 'malaysian malaysia'],
      ['🇹🇼', 'taiwanese taiwan'], ['🇭🇰', 'hong kong cantonese'], ['🇩🇪', 'german germany'], ['🇬🇧', 'british uk'], ['🇮🇷', 'persian iran'],
      ['🇦🇫', 'afghan afghanistan'], ['🇳🇵', 'nepalese nepal'],
    ],
  },
];

/** Emoji whose words match any word of the given text (for "Suggested" and search). */
export function matchEmoji(text: string, limit = 12): string[] {
  const terms = text.toLowerCase().split(/[^a-z]+/).filter((t) => t.length >= 2);
  if (!terms.length) return [];
  const out: string[] = [];
  for (const g of EMOJI_GROUPS) {
    for (const [emoji, words] of g.items) {
      const ws = words.split(' ');
      if (terms.some((t) => ws.some((w) => w.startsWith(t) || (w.length >= 4 && t.startsWith(w)))) && !out.includes(emoji)) {
        out.push(emoji);
      }
    }
  }
  return out.slice(0, limit);
}

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

/** The first emoji in a string, or null. Used for "type or paste any emoji". */
export function firstEmoji(text: string): string | null {
  for (const { segment } of graphemes.segment(text)) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(segment)) return segment;
  }
  return null;
}
