export type CategoryKind = 'cuisine' | 'style' | 'service' | 'custom';

/** Categories every user starts with. Users add their own on top. */
export const BUILT_IN_CATEGORIES: { name: string; kind: CategoryKind; emoji: string }[] = [
  // Cuisines
  { name: 'American', kind: 'cuisine', emoji: '🍔' },
  { name: 'Mexican', kind: 'cuisine', emoji: '🌮' },
  { name: 'Japanese', kind: 'cuisine', emoji: '🍣' },
  { name: 'Chinese', kind: 'cuisine', emoji: '🥡' },
  { name: 'Korean', kind: 'cuisine', emoji: '🇰🇷' },
  { name: 'Vietnamese', kind: 'cuisine', emoji: '🍜' },
  { name: 'Thai', kind: 'cuisine', emoji: '🌶️' },
  { name: 'Filipino', kind: 'cuisine', emoji: '🇵🇭' },
  { name: 'Indian', kind: 'cuisine', emoji: '🍛' },
  { name: 'Italian', kind: 'cuisine', emoji: '🍝' },
  { name: 'Mediterranean', kind: 'cuisine', emoji: '🥙' },
  { name: 'Hawaiian', kind: 'cuisine', emoji: '🌺' },
  // Styles / food types
  { name: 'Fast food', kind: 'style', emoji: '🍟' },
  { name: 'Noodles', kind: 'style', emoji: '🍜' },
  { name: 'Pizza', kind: 'style', emoji: '🍕' },
  { name: 'BBQ', kind: 'style', emoji: '🍖' },
  { name: 'Seafood', kind: 'style', emoji: '🦐' },
  { name: 'Breakfast', kind: 'style', emoji: '🥞' },
  { name: 'Dessert', kind: 'style', emoji: '🍰' },
  { name: 'Boba & drinks', kind: 'style', emoji: '🧋' },
  { name: 'Coffee', kind: 'style', emoji: '☕' },
  { name: 'Vegetarian', kind: 'style', emoji: '🥗' },
  // How you eat there (shown as "Dining")
  { name: 'Sit-down', kind: 'service', emoji: '🍽️' },
  { name: 'Takeout', kind: 'service', emoji: '🛍️' },
  { name: 'Delivery', kind: 'service', emoji: '🛵' },
  { name: 'Drive-thru', kind: 'service', emoji: '🚗' },
  { name: 'Counter service', kind: 'service', emoji: '🧾' },
  { name: 'Buffet', kind: 'service', emoji: '🍱' },
  { name: 'Food truck', kind: 'service', emoji: '🚚' },
];
