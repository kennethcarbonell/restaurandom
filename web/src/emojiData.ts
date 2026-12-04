/**
 * Curated emoji for food categories, with search words, shown first. The full
 * emoji list (generated/emoji.json) is loaded below them.
 */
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
    label: 'Cuisine flags',
    items: [
      ['🇺🇸', 'american usa burger bbq'], ['🇲🇽', 'mexican mexico taco tacos burrito'], ['🇯🇵', 'japanese japan sushi ramen'],
      ['🇨🇳', 'chinese china dim sum szechuan sichuan'], ['🇹🇼', 'taiwanese taiwan boba'], ['🇭🇰', 'hong kong cantonese dim sum'],
      ['🇰🇷', 'korean korea kbbq'], ['🇻🇳', 'vietnamese vietnam pho banh mi'], ['🇹🇭', 'thai thailand'],
      ['🇵🇭', 'filipino philippines pinoy'], ['🇮🇳', 'indian india'], ['🇵🇰', 'pakistani pakistan'], ['🇳🇵', 'nepalese nepali nepal momo'],
      ['🇧🇩', 'bangladeshi bangladesh'], ['🇱🇰', 'sri lankan sri lanka'], ['🇰🇭', 'cambodian cambodia khmer'], ['🇱🇦', 'lao laotian laos'],
      ['🇲🇲', 'burmese myanmar burma'], ['🇮🇩', 'indonesian indonesia'], ['🇲🇾', 'malaysian malaysia'], ['🇸🇬', 'singaporean singapore'],
      ['🇲🇳', 'mongolian mongolia'], ['🇮🇹', 'italian italy pizza pasta'], ['🇫🇷', 'french france'], ['🇪🇸', 'spanish spain tapas paella'],
      ['🇵🇹', 'portuguese portugal'], ['🇬🇷', 'greek greece gyro'], ['🇩🇪', 'german germany'], ['🇬🇧', 'british uk english'],
      ['🇮🇪', 'irish ireland pub'], ['🇵🇱', 'polish poland pierogi'], ['🇷🇺', 'russian russia'], ['🇺🇦', 'ukrainian ukraine'],
      ['🇹🇷', 'turkish turkey kebab doner'], ['🇱🇧', 'lebanese lebanon'], ['🇮🇱', 'israeli israel'], ['🇮🇷', 'persian iranian iran'],
      ['🇦🇫', 'afghan afghanistan'], ['🇸🇾', 'syrian syria'], ['🇵🇸', 'palestinian palestine'], ['🇾🇪', 'yemeni yemen'],
      ['🇸🇦', 'saudi arabian arabia'], ['🇦🇲', 'armenian armenia'], ['🇬🇪', 'georgian georgia khachapuri'], ['🇲🇦', 'moroccan morocco'],
      ['🇪🇬', 'egyptian egypt'], ['🇪🇹', 'ethiopian ethiopia eritrean'], ['🇳🇬', 'nigerian nigeria'], ['🇬🇭', 'ghanaian ghana'],
      ['🇸🇳', 'senegalese senegal'], ['🇿🇦', 'south african'], ['🇧🇷', 'brazilian brazil churrasco'], ['🇦🇷', 'argentinian argentine argentina'],
      ['🇵🇪', 'peruvian peru ceviche'], ['🇨🇴', 'colombian colombia'], ['🇻🇪', 'venezuelan venezuela arepa'], ['🇨🇱', 'chilean chile'],
      ['🇸🇻', 'salvadoran el salvador pupusa'], ['🇬🇹', 'guatemalan guatemala'], ['🇭🇳', 'honduran honduras'], ['🇳🇮', 'nicaraguan nicaragua'],
      ['🇨🇺', 'cuban cuba'], ['🇵🇷', 'puerto rican puerto rico'], ['🇩🇴', 'dominican'], ['🇯🇲', 'jamaican jamaica caribbean jerk'],
      ['🇭🇹', 'haitian haiti'], ['🇹🇹', 'trinidadian trinidad'], ['🇨🇦', 'canadian canada poutine'], ['🇦🇺', 'australian australia'],
      ['🇳🇿', 'new zealand kiwi'], ['🇫🇯', 'fijian fiji'], ['🇼🇸', 'samoan samoa'], ['🇹🇴', 'tongan tonga'], ['🏝️', 'hawaiian hawaii poke island'],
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
];

/**
 * Emoji whose words match any word of the given text (for "Suggested" and
 * search). Cuisine flags are checked first, then the other curated groups,
 * then `more` (the full list, when loaded).
 */
export function matchEmoji(text: string, limit = 12, more: EmojiGroup[] = []): string[] {
  const terms = text.toLowerCase().split(/[^a-z]+/).filter((t) => t.length >= 2);
  if (!terms.length) return [];
  const flagsFirst = [...EMOJI_GROUPS].sort((a, b) => Number(b.label === 'Cuisine flags') - Number(a.label === 'Cuisine flags'));
  const out: string[] = [];
  for (const g of [...flagsFirst, ...more]) {
    for (const [emoji, words] of g.items) {
      if (out.length >= limit) return out;
      const ws = words.toLowerCase().split(/[^a-z]+/);
      if (terms.some((t) => ws.some((w) => w.startsWith(t) || (w.length >= 4 && t.startsWith(w)))) && !out.includes(emoji)) {
        out.push(emoji);
      }
    }
  }
  return out;
}

/** The full Unicode emoji list, loaded on demand (about 16 KB gzipped). */
let allEmoji: Promise<EmojiGroup[]> | null = null;
export const loadAllEmoji = () =>
  (allEmoji ??= import('./generated/emoji.json').then((m) => m.default as unknown as EmojiGroup[]));

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

/** The first emoji in a string, or null. Used for "type or paste any emoji". */
export function firstEmoji(text: string): string | null {
  for (const { segment } of graphemes.segment(text)) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(segment)) return segment;
  }
  return null;
}
