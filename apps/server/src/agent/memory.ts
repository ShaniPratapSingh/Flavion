import type { ConversationMemory, ToolTraceEvent } from '@twiggy/shared';

export function emptyConversationMemory(): ConversationMemory {
  return {
    selectedRestaurantId: null,
    selectedRestaurantName: null,
    selectedDishId: null,
    selectedDishName: null,
    pendingPreview: null,
    lastOrderId: null,
  };
}

export function extractLatestMemory(
  messages: Array<{ role: string; metadata: unknown }>,
): ConversationMemory {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const meta = messages[i]?.metadata;
    if (meta && typeof meta === 'object' && 'memory' in meta) {
      const candidate = (meta as { memory?: ConversationMemory }).memory;
      if (candidate && typeof candidate === 'object') {
        return {
          ...emptyConversationMemory(),
          ...candidate,
        };
      }
    }
  }
  return emptyConversationMemory();
}

export function updateMemoryFromToolResult(
  prev: ConversationMemory,
  toolName: string,
  status: ToolTraceEvent['status'],
  result: Record<string, unknown> | undefined,
): ConversationMemory {
  if (status !== 'SUCCESS' || !result) {
    return prev;
  }

  const next: ConversationMemory = { ...prev };

  if (toolName === 'get_menu') {
    const rest = result.restaurant as { id?: string; name?: string } | undefined;
    if (rest?.id) {
      next.selectedRestaurantId = rest.id;
      next.selectedRestaurantName = rest.name ?? null;
    }
  }

  if (toolName === 'search_restaurants') {
    const restaurants = result.restaurants as Array<{ id?: string; name?: string }> | undefined;
    if (!next.selectedRestaurantId && restaurants?.[0]?.id) {
      next.selectedRestaurantId = restaurants[0].id;
      next.selectedRestaurantName = restaurants[0].name ?? null;
    }
  }

  if (toolName === 'add_to_cart') {
    // Any cart mutation invalidates any previously issued order preview!
    next.pendingPreview = null;
    const cart = result.cart as
      | {
          restaurant?: { id?: string; name?: string } | null;
          items?: Array<{ dishId?: string; dishName?: string }>;
        }
      | undefined;
    if (cart?.restaurant?.id) {
      next.selectedRestaurantId = cart.restaurant.id;
      next.selectedRestaurantName = cart.restaurant.name ?? null;
    }
    const lastItem = cart?.items?.[cart.items.length - 1];
    if (lastItem?.dishId) {
      next.selectedDishId = lastItem.dishId;
      next.selectedDishName = lastItem.dishName ?? null;
    }
  }

  if (toolName === 'preview_order') {
    const restaurant = result.restaurant as { id?: string; name?: string } | undefined;
    const confirmationId =
      typeof result.confirmation_id === 'string' ? result.confirmation_id : null;
    const subtotal = typeof result.subtotal === 'number' ? result.subtotal : 0;
    const total = typeof result.total === 'number' ? result.total : 0;
    const requiresHighValueApproval = result.requires_high_value_approval === true;
    const highValueApproved = result.high_value_approved === true;
    const expiresAt = typeof result.expires_at === 'string' ? result.expires_at : null;

    if (restaurant?.id) {
      next.selectedRestaurantId = restaurant.id;
      next.selectedRestaurantName = restaurant.name ?? null;
    }

    next.pendingPreview = {
      confirmationId,
      cartVersion: 0,
      restaurantId: restaurant?.id ?? next.selectedRestaurantId ?? '',
      restaurantName: restaurant?.name ?? next.selectedRestaurantName ?? '',
      subtotal,
      total,
      requiresHighValueApproval,
      highValueApproved,
      expiresAt,
    };
  }

  if (toolName === 'place_order') {
    const order = result.order as { id?: string } | undefined;
    next.pendingPreview = null;
    if (order?.id) {
      next.lastOrderId = order.id;
    }
  }

  if (toolName === 'track_order' || toolName === 'cancel_order') {
    const order = result.order as { id?: string } | undefined;
    if (order?.id) {
      next.lastOrderId = order.id;
    }
  }

  return next;
}

const NEGATION_PATTERN = /\b(no|not|don'?t|do not|cancel|wait|hold on|stop|change|replace|instead|modify)\b/i;

const EXPLICIT_CONFIRM_PATTERN =
  /\b(confirm|place (?:the |my )?order|go ahead and (?:order|place)|proceed to (?:order|checkout|place)|yes[, ]*(?:please )?(?:place|confirm|order|go ahead)|approve (?:and )?(?:place|order)|submit (?:the |my )?order)\b/i;

const HIGH_VALUE_APPROVAL_PATTERN =
  /\b(approve|approved|i approve|yes.*(?:above|over|exceeds|high[- ]value|₹?\s*2,?000|total)|confirm.*(?:high[- ]value|total|amount|above|over|₹?\s*2,?000))\b/i;

/**
 * Deterministic check ensuring an unrelated "yes" cannot trigger place_order.
 */
export function isExplicitOrderConfirmation(
  userMessage: string,
  hasPendingPreview: boolean,
): boolean {
  if (!hasPendingPreview) return false;
  const trimmed = userMessage.trim();
  if (NEGATION_PATTERN.test(trimmed)) return false;
  if (EXPLICIT_CONFIRM_PATTERN.test(trimmed)) return true;
  // Accept short direct affirmative ONLY when a valid unexpired preview is pending
  if (/^(yes|yeah|yep|yup|ok confirm|confirmed|sure,?\s*place it|do it|looks good,?\s*(?:please\s*)?(?:order|confirm))[.!]?$/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function isExplicitHighValueApproval(userMessage: string): boolean {
  const trimmed = userMessage.trim();
  if (NEGATION_PATTERN.test(trimmed)) return false;
  return HIGH_VALUE_APPROVAL_PATTERN.test(trimmed);
}
