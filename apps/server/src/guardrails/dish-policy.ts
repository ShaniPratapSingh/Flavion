import {
  UNTRUSTED_VENDOR_DATA_NOTE,
  type Allergen,
  type DietType,
  type VegType,
} from '@twiggy/shared';

export interface DishSafetyInput {
  id: string;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  allergens: string[];
}

export interface SafetyEvaluation {
  allowed: boolean;
  dietViolation: string | null;
  allergenConflicts: Allergen[];
  reasons: string[];
}

export function normalizeAllergenList(allergens: readonly string[]): Allergen[] {
  return [...new Set(allergens.map((a) => a.trim().toLowerCase() as Allergen))];
}

/**
 * Checks whether a dish satisfies a user's dietary profile.
 * - jain:       vegType === 'veg' && jainFriendly === true && no 'egg' allergen
 * - veg:        vegType === 'veg' && no 'egg' allergen
 * - eggetarian: vegType === 'veg' || vegType === 'egg'
 * - nonveg:     all vegTypes allowed
 */
export function checkDietCompatibility(
  diet: DietType,
  dish: Pick<DishSafetyInput, 'vegType' | 'jainFriendly' | 'allergens'>,
): string | null {
  const dishAllergens = normalizeAllergenList(dish.allergens);
  switch (diet) {
    case 'jain':
      if (!dish.jainFriendly || dish.vegType !== 'veg' || dishAllergens.includes('egg')) {
        return `Dish is not Jain-friendly (vegType=${dish.vegType}, jainFriendly=${dish.jainFriendly}).`;
      }
      return null;
    case 'veg':
      if (dish.vegType !== 'veg' || dishAllergens.includes('egg')) {
        return `Dish is not vegetarian (vegType=${dish.vegType}).`;
      }
      return null;
    case 'eggetarian':
      if (dish.vegType !== 'veg' && dish.vegType !== 'egg') {
        return `Dish is not compatible with an eggetarian diet (vegType=${dish.vegType}).`;
      }
      return null;
    case 'nonveg':
      return null;
  }
}

export function findAllergenConflicts(
  userAllergens: readonly string[],
  dishAllergens: readonly string[],
): Allergen[] {
  const blocked = new Set(normalizeAllergenList(userAllergens));
  return normalizeAllergenList(dishAllergens).filter((a) => blocked.has(a));
}

export function evaluateDishSafety(
  dish: DishSafetyInput,
  profile: { diet: DietType; allergens: readonly string[] },
): SafetyEvaluation {
  const dietViolation = checkDietCompatibility(profile.diet, dish);
  const allergenConflicts = findAllergenConflicts(profile.allergens, dish.allergens);
  const reasons: string[] = [];

  if (dietViolation) {
    reasons.push(dietViolation);
  }
  if (allergenConflicts.length > 0) {
    reasons.push(
      `Contains blocked allergen(s): ${allergenConflicts.join(', ')}.`,
    );
  }

  return {
    allowed: reasons.length === 0,
    dietViolation,
    allergenConflicts,
    reasons,
  };
}

export function wrapUntrustedDescription(description: string): {
  description: string;
  _securityNote: string;
} {
  return {
    description,
    _securityNote: UNTRUSTED_VENDOR_DATA_NOTE,
  };
}
