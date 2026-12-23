import { describe, expect, it } from 'vitest';
import { CITIES, HIGH_VALUE_ORDER_THRESHOLD_INR } from '@twiggy/shared';

describe('@twiggy/web foundation', () => {
  it('imports shared constants cleanly', () => {
    expect(CITIES).toHaveLength(6);
    expect(HIGH_VALUE_ORDER_THRESHOLD_INR).toBe(2000);
  });
});
