export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatAllergenLabel(allergen: string): string {
  const labels: Record<string, string> = {
    peanut: 'Peanut',
    tree_nut: 'Tree Nut',
    dairy: 'Dairy',
    gluten: 'Gluten',
    soy: 'Soy',
    egg: 'Egg',
    shellfish: 'Shellfish',
  };
  return labels[allergen.toLowerCase()] ?? allergen;
}

export function formatDietLabel(diet: string): string {
  const labels: Record<string, string> = {
    jain: 'Jain',
    veg: 'Vegetarian',
    eggetarian: 'Eggetarian',
    nonveg: 'Non-Veg',
  };
  return labels[diet.toLowerCase()] ?? diet;
}

export function formatToolDisplayName(toolName: string): string {
  const labels: Record<string, string> = {
    search_restaurants: 'Searching restaurants…',
    get_menu: 'Retrieving menu…',
    add_to_cart: 'Adding item to cart…',
    view_cart: 'Checking live cart…',
    preview_order: 'Preparing order preview…',
    place_order: 'Placing order…',
    track_order: 'Checking order status…',
    cancel_order: 'Cancelling order…',
  };
  return labels[toolName] ?? toolName;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function priceBandLabel(band: number): string {
  return '₹'.repeat(Math.max(1, Math.min(4, band)));
}
