// How cuisines are shown: an emoji and a natural plural for the common ones.
import type { Cuisine, Meta } from './types';

interface Look { emoji: string; plural: string; short?: string }

const LOOK: Record<string, Look> = {
  pizza: { emoji: '🍕', plural: 'pizza places' },
  'coffee-tea': { emoji: '☕', plural: 'coffee and tea shops', short: 'Coffee & tea' },
  chinese: { emoji: '🥡', plural: 'Chinese restaurants' },
  mexican: { emoji: '🌮', plural: 'Mexican restaurants' },
  japanese: { emoji: '🍣', plural: 'Japanese restaurants' },
  italian: { emoji: '🍝', plural: 'Italian restaurants' },
  hamburgers: { emoji: '🍔', plural: 'burger places', short: 'Burgers' },
  'bakery-products-desserts': { emoji: '🥐', plural: 'bakeries and dessert shops', short: 'Bakery & desserts' },
  chicken: { emoji: '🍗', plural: 'chicken places' },
  indian: { emoji: '🍛', plural: 'Indian restaurants' },
  thai: { emoji: '🍜', plural: 'Thai restaurants' },
  korean: { emoji: '🍲', plural: 'Korean restaurants' },
  caribbean: { emoji: '🥘', plural: 'Caribbean restaurants' },
  sandwiches: { emoji: '🥪', plural: 'sandwich shops' },
  'juice-smoothies-fruit-salads': { emoji: '🥤', plural: 'juice and smoothie bars', short: 'Juice & smoothies' },
  mediterranean: { emoji: '🥙', plural: 'Mediterranean restaurants' },
  american: { emoji: '🍽️', plural: 'American restaurants' },
  'latin-american': { emoji: '🫓', plural: 'Latin American restaurants' },
  donuts: { emoji: '🍩', plural: 'donut shops' },
  'frozen-desserts': { emoji: '🍦', plural: 'ice cream and frozen dessert shops', short: 'Ice cream' },
  'bagels-pretzels': { emoji: '🥯', plural: 'bagel shops', short: 'Bagels' },
  seafood: { emoji: '🦞', plural: 'seafood restaurants' },
  'middle-eastern': { emoji: '🧆', plural: 'Middle Eastern restaurants' },
  french: { emoji: '🥖', plural: 'French restaurants' },
};

/** Shown as big tiles on the first screen, in this order. */
export const FEATURED = [
  'pizza', 'coffee-tea', 'chinese', 'mexican', 'japanese', 'italian', 'hamburgers',
  'bakery-products-desserts', 'chicken', 'indian', 'thai', 'korean', 'caribbean',
  'sandwiches', 'juice-smoothies-fruit-salads', 'mediterranean',
];

/** Catch-all labels in the source data that are not a real choice. */
const NOT_A_CHOICE = /^(other|not listed|not applicable)/i;

export const emojiOf = (id: string | null): string => (id && LOOK[id]?.emoji) || '🍴';
export const shortLabel = (c: Cuisine): string => LOOK[c.id]?.short ?? c.label;
/** "pizza places", "Thai restaurants", or "restaurants" when no cuisine is chosen. */
export const pluralOf = (c: Cuisine | null): string => (c ? LOOK[c.id]?.plural ?? `${c.label} restaurants` : 'restaurants');

export function featuredCuisines(meta: Meta): Cuisine[] {
  return FEATURED.flatMap((id) => meta.cuisines.find((c) => c.id === id) ?? []);
}

export function selectableCuisines(meta: Meta): Cuisine[] {
  return meta.cuisines.filter((c) => !NOT_A_CHOICE.test(c.label)).sort((a, b) => a.label.localeCompare(b.label));
}
