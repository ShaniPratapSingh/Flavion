import type {
  AddressDto,
  CartDto,
  ConversationDto,
  ConversationMessageDto,
  DishDto,
  OrderDto,
  OrderPreviewDto,
  RestaurantDto,
  ToolTraceEvent,
  UserProfileDto,
} from '@twiggy/shared';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: Record<string, unknown>;

  constructor(code: string, status: number, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let code = 'INTERNAL_ERROR';
    let message = `Request failed (${res.status})`;
    let details: Record<string, unknown> | undefined;
    const rawBody = await res.text();
    try {
      const json = JSON.parse(rawBody) as {
        error?: { code?: string; message?: string; details?: Record<string, unknown> };
      };
      if (json.error) {
        code = json.error.code ?? code;
        message = json.error.message ?? message;
        details = json.error.details;
      }
    } catch {
      if (rawBody.includes('DNS_HOSTNAME_RESOLVED_PRIVATE')) {
        code = 'BAD_GATEWAY';
        message =
          'Backend API proxy is misconfigured (set BACKEND_URL in Vercel Production and redeploy).';
      }
    }
    throw new ApiClientError(code, res.status, message, details);
  }

  return (await res.json()) as T;
}

export const api = {
  // Auth
  me: () => request<{ user: UserProfileDto }>('/api/auth/me'),
  login: (payload: { email: string; password: string }) =>
    request<{ user: UserProfileDto }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  register: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    city: string;
    diet: string;
    allergens: string[];
    defaultBudget?: number;
  }) =>
    request<{ user: UserProfileDto }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Profile & Addresses
  updateProfile: (payload: Record<string, unknown>) =>
    request<{ profile: UserProfileDto }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  createAddress: (payload: Record<string, unknown>) =>
    request<{ address: AddressDto }>('/api/addresses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAddress: (id: string, payload: Record<string, unknown>) =>
    request<{ address: AddressDto }>(`/api/addresses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteAddress: (id: string) =>
    request<{ ok: boolean }>(`/api/addresses/${id}`, { method: 'DELETE' }),

  // API Tokens & Audit
  listTokens: () =>
    request<{
      tokens: Array<{
        id: string;
        label: string;
        tokenPrefix: string;
        source: string;
        expiresAt: string | null;
        revokedAt: string | null;
        lastUsedAt: string | null;
        createdAt: string;
      }>;
    }>('/api/tokens'),
  createToken: (payload: { label: string; expiresInHours?: number }) =>
    request<{
      id: string;
      label: string;
      token: string;
      tokenPrefix: string;
      expiresAt: string | null;
    }>('/api/tokens', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  revokeToken: (id: string) =>
    request<{ ok: boolean }>(`/api/tokens/${id}`, { method: 'DELETE' }),
  auditLogs: (limit = 30) =>
    request<{
      logs: Array<{
        id: string;
        channel: string;
        toolName: string;
        input: Record<string, unknown>;
        status: string;
        errorCode: string | null;
        durationMs: number;
        createdAt: string;
      }>;
    }>(`/api/audit/tools?limit=${limit}`),

  // Catalog
  restaurants: (params?: URLSearchParams) =>
    request<{ restaurants: RestaurantDto[]; total: number }>(
      `/api/restaurants${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),
  restaurantMenu: (id: string, params?: URLSearchParams) =>
    request<{ restaurant: RestaurantDto; dishes: DishDto[] }>(
      `/api/restaurants/${id}/menu${params && params.toString() ? `?${params.toString()}` : ''}`,
    ),

  // Cart
  getCart: () => request<{ cart: CartDto }>('/api/cart'),
  addToCart: (payload: { dishId: string; quantity: number; notes?: string }) =>
    request<{ cart: CartDto }>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCartItem: (dishId: string, quantity: number) =>
    request<{ cart: CartDto }>(`/api/cart/items/${dishId}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),
  removeCartItem: (dishId: string) =>
    request<{ cart: CartDto }>(`/api/cart/items/${dishId}`, { method: 'DELETE' }),
  clearCart: () => request<{ cart: CartDto }>('/api/cart', { method: 'DELETE' }),
  setCartAddress: (addressId: string) =>
    request<{ cart: CartDto }>('/api/cart/address', {
      method: 'PATCH',
      body: JSON.stringify({ addressId }),
    }),

  // Orders
  previewOrder: (payload?: { addressId?: string }) =>
    request<{ preview: OrderPreviewDto }>('/api/orders/preview', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),
  acknowledgeHighValue: (confirmationId: string) =>
    request<{ confirmationId: string; highValueApproved: true; totalAmount: number }>(
      '/api/orders/acknowledge-high-value',
      {
        method: 'POST',
        body: JSON.stringify({ confirmationId, acknowledged: true }),
      },
    ),
  placeOrder: (payload: { confirmationId: string; highValueApproved?: boolean }) =>
    request<{ order: OrderDto }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listOrders: () => request<{ orders: OrderDto[] }>('/api/orders'),
  getOrder: (id: string) => request<{ order: OrderDto }>(`/api/orders/${id}`),
  cancelOrder: (id: string, reason?: string) =>
    request<{ order: OrderDto }>(`/api/orders/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  advanceOrder: (id: string) =>
    request<{ order: OrderDto }>(`/api/orders/${id}/advance`, { method: 'POST' }),

  // Conversations
  listConversations: () => request<{ conversations: ConversationDto[] }>('/api/conversations'),
  createConversation: (title?: string) =>
    request<{ conversation: ConversationDto }>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(title ? { title } : {}),
    }),
  getConversation: (id: string) =>
    request<{ conversation: ConversationDto }>(`/api/conversations/${id}`),
  deleteConversation: (id: string) =>
    request<{ ok: boolean }>(`/api/conversations/${id}`, { method: 'DELETE' }),
};

export interface StreamCallbacks {
  onStatus?: (message: string) => void;
  onToolStart?: (toolName: string, args: Record<string, unknown>) => void;
  onToolResult?: (trace: ToolTraceEvent) => void;
  onTextDelta?: (delta: string) => void;
  onDone?: (payload: { message: ConversationMessageDto; toolCalls: ToolTraceEvent[] }) => void;
  onError?: (code: string, message: string) => void;
}

export async function streamGenieMessage(
  conversationId: string,
  content: string,
  callbacks: StreamCallbacks,
): Promise<void> {
  const res = await fetch(`/api/conversations/${conversationId}/messages?stream=true`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({ content, stream: true }),
  });

  if (!res.ok) {
    let code = 'LLM_UNAVAILABLE';
    let message = 'Could not reach Genie right now.';
    try {
      const json = (await res.json()) as { error?: { code?: string; message?: string } };
      code = json.error?.code ?? code;
      message = json.error?.message ?? message;
    } catch {
      // ignore
    }
    callbacks.onError?.(code, message);
    return;
  }

  const reader = res.body?.getReader();
  if (!reader) {
    callbacks.onError?.('INTERNAL_ERROR', 'Streaming body unavailable.');
    return;
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const lines = part.split('\n');
      let eventName = 'message';
      let dataRaw = '';
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataRaw += line.slice(5).trim();
        }
      }
      if (!dataRaw) continue;
      try {
        const data = JSON.parse(dataRaw) as Record<string, unknown>;
        if (eventName === 'status') callbacks.onStatus?.(String(data.message ?? ''));
        else if (eventName === 'tool_start')
          callbacks.onToolStart?.(
            String(data.toolName ?? ''),
            (data.args as Record<string, unknown>) ?? {},
          );
        else if (eventName === 'tool_result')
          callbacks.onToolResult?.(data.trace as ToolTraceEvent);
        else if (eventName === 'text_delta') callbacks.onTextDelta?.(String(data.delta ?? ''));
        else if (eventName === 'done')
          callbacks.onDone?.({
            message: data.message as ConversationMessageDto,
            toolCalls: (data.toolCalls as ToolTraceEvent[]) ?? [],
          });
        else if (eventName === 'error')
          callbacks.onError?.(String(data.code ?? 'ERROR'), String(data.message ?? 'Error'));
      } catch {
        // skip malformed chunk
      }
    }
  }
}
