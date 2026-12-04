import type { Category, PlaceResult } from './api.ts';

/** Provider cuisine/type tags that map to a built-in category with a different name. */
const ALIASES: Record<string, string[]> = {
  burger: ['American'],
  american: ['American'],
  sushi: ['Japanese'],
  ramen: ['Japanese', 'Noodles'],
  noodle: ['Noodles'],
  pho: ['Vietnamese', 'Noodles'],
  taco: ['Mexican'],
  tacos: ['Mexican'],
  burrito: ['Mexican'],
  coffee_shop: ['Coffee'],
  cafe: ['Coffee'],
  coffee: ['Coffee'],
  bubble_tea: ['Boba & drinks'],
  tea: ['Boba & drinks'],
  juice: ['Boba & drinks'],
  ice_cream: ['Dessert'],
  dessert: ['Dessert'],
  donut: ['Dessert'],
  bakery: ['Dessert'],
  fast_food: ['Fast food'],
  bbq: ['BBQ'],
  barbecue: ['BBQ'],
  korean_barbecue: ['Korean', 'BBQ'],
  poke: ['Hawaiian', 'Seafood'],
  greek: ['Mediterranean'],
  middle_eastern: ['Mediterranean'],
  lebanese: ['Mediterranean'],
  vegan: ['Vegetarian'],
  pancake: ['Breakfast'],
  brunch: ['Breakfast'],
  restaurant: ['Sit-down'],
};

/** Guesses categories for a search result from its cuisine and type tags. */
export function suggestCategories(place: PlaceResult, categories: Category[]): number[] {
  const byName = new Map(categories.filter((c) => c.builtIn).map((c) => [c.name.toLowerCase(), c.id]));
  const ids = new Set<number>();
  for (const tag of [...place.cuisines, ...place.kinds]) {
    const t = tag.toLowerCase();
    const direct = byName.get(t);
    if (direct) ids.add(direct);
    for (const name of ALIASES[t] ?? []) {
      const id = byName.get(name.toLowerCase());
      if (id) ids.add(id);
    }
  }
  return [...ids];
}
