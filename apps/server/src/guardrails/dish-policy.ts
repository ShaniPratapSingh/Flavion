export {
  checkAllergenConflicts as findAllergenConflicts,
  checkDietRule as checkDietCompatibility,
  evaluateDishPolicy as evaluateDishSafety,
  isRestaurantAvailable,
  normalizeAllergen,
  normalizeAllergens as normalizeAllergenList,
  wrapUntrustedVendorText as wrapUntrustedDescription,
  type PolicyDish as DishSafetyInput,
  type PolicyResult as SafetyEvaluation,
} from '@twiggy/shared';
