import { ALLERGENS } from '../constants.js';
import type { Allergen } from '../types.js';

const CANONICAL_ALLERGEN_SET = new Set<string>(ALLERGENS);

const ALLERGEN_ALIASES: Record<string, Allergen> = {
  // Peanut
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  // Tree nut
  tree_nut: 'tree_nut',
  'tree nut': 'tree_nut',
  'tree-nut': 'tree_nut',
  treenut: 'tree_nut',
  treenuts: 'tree_nut',
  tree_nuts: 'tree_nut',
  'tree nuts': 'tree_nut',
  cashew: 'tree_nut',
  cashews: 'tree_nut',
  almond: 'tree_nut',
  almonds: 'tree_nut',
  walnut: 'tree_nut',
  walnuts: 'tree_nut',
  pistachio: 'tree_nut',
  pistachios: 'tree_nut',
  hazelnut: 'tree_nut',
  hazelnuts: 'tree_nut',
  // Dairy
  dairy: 'dairy',
  milk: 'dairy',
  lactose: 'dairy',
  'dairy products': 'dairy',
  // Gluten
  gluten: 'gluten',
  wheat: 'gluten',
  barley: 'gluten',
  rye: 'gluten',
  // Soy
  soy: 'soy',
  soya: 'soy',
  soybean: 'soy',
  soybeans: 'soy',
  'soy sauce': 'soy',
  // Egg
  egg: 'egg',
  eggs: 'egg',
  // Shellfish
  shellfish: 'shellfish',
  'shell fish': 'shellfish',
  shrimp: 'shellfish',
  shrimps: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  crab: 'shellfish',
  lobster: 'shellfish',
};

/**
 * Normalizes an allergen string (trim, lowercase, alias lookup).
 * Returns the canonical Allergen value when recognized, or null otherwise.
 */
export function normalizeAllergen(raw: string): Allergen | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  if (ALLERGEN_ALIASES[cleaned]) {
    return ALLERGEN_ALIASES[cleaned]!;
  }
  const underscored = cleaned.replace(/[\s-]+/g, '_');
  if (ALLERGEN_ALIASES[underscored]) {
    return ALLERGEN_ALIASES[underscored]!;
  }
  if (CANONICAL_ALLERGEN_SET.has(underscored)) {
    return underscored as Allergen;
  }
  return null;
}

/**
 * Normalizes a list of allergens, preserving unrecognized normalized strings
 * strictly so caller-stated custom restrictions are never silently dropped.
 */
export function normalizeAllergens(values: readonly string[]): string[] {
  const result = new Set<string>();
  for (const val of values) {
    const canonical = normalizeAllergen(val);
    if (canonical) {
      result.add(canonical);
    } else {
      const cleaned = val.trim().toLowerCase();
      if (cleaned) result.add(cleaned);
    }
  }
  return [...result];
}
