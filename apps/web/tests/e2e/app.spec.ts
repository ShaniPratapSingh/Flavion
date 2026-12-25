import { expect, test } from '@playwright/test';

test.describe('Phase 6 — Twiggy Genie Full End-to-End Frontend Flows', () => {
  test('1–10: landing, signup/login, navigation, search, menu, cart, allergen block, genie, preview & order tracking', async ({
    page,
  }) => {
    const email = `pw-e2e-${Date.now()}@twiggy.test`;

    // 1. Landing page
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Your cravings deserve a/i })).toBeVisible();
    await expect(page.getByText('Popular cuisines')).toBeVisible();
    await expect(page.getByText('Trending open kitchens')).toBeVisible();
    await expect(page.getByText('Verified').first()).toBeVisible();

    // 2. Signup with veg + peanut allergy
    await page.goto('/signup');
    await page.getByLabel('Full name').fill('Playwright Tester');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel(/Password/).fill('StrongPass!2026');
    await page.getByLabel('Diet').selectOption('veg');
    await page.getByRole('button', { name: 'Peanut' }).click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.waitForURL('**/genie');
    await expect(page.getByText(/Vegetarian mode/i)).toBeVisible();

    // Sign out & login back in
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL('http://127.0.0.1:3000/');
    await page.goto('/login');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password').fill('StrongPass!2026');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL('**/genie');

    // 3. Genie conversation UI (works both with live LLM reply + MCP trace OR fallback alert)
    await expect(page.getByText(/What are you craving today/i)).toBeVisible();
    await page.getByLabel('Message Flavion Genie').fill('Find something spicy under ₹300');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(
      page
        .getByText(/verified MCP tool call/i)
        .or(page.getByText(/Genie AI Provider Unavailable/i))
        .first(),
    ).toBeVisible({ timeout: 25000 });

    // 4. Navigation -> Explore & restaurant search
    await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Explore' }).click();
    await page.waitForURL('**/explore');
    await page.getByLabel('Filter by city').selectOption('Bengaluru');
    await page.getByLabel('Search restaurants or dishes').fill('Chaat');
    await expect(page.getByRole('heading', { name: 'Chaat Hub 1' })).toBeVisible();

    // 5. Menu display for R001
    await page.getByRole('link', { name: /Chaat Hub 1/i }).click();
    await page.waitForURL('**/restaurants/R001');
    await expect(page.getByRole('heading', { name: 'Chaat Hub 1' })).toBeVisible();
    await expect(page.getByText('D0001')).toBeVisible();

    // 6. Add valid item D0001 (Mysore Masala Dosa) & verify live cart updates
    const d0001Card = page.locator('article').filter({ hasText: 'D0001' }).first();
    await d0001Card.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByText('Added to cart')).toBeVisible();
    await expect(page.getByRole('button', { name: /Preview order/i })).toBeVisible();

    // 7. Live cart quantity increment
    await page.getByRole('button', { name: 'Increase quantity of Mysore Masala Dosa' }).click();
    await expect(page.getByText('₹686').first()).toBeVisible(); // 2 * 343 (line item + subtotal)

    // Verify allergen protection blocks peanut dish D0010 in UI via real server
    const d0010Card = page.locator('article').filter({ hasText: 'D0010' }).first();
    await d0010Card.getByRole('button', { name: /Restricted|Add/ }).click();
    await expect(page.getByText(/blocked allergen/i).first()).toBeVisible();

    // 8. Confirmation preview modal
    await page.getByRole('button', { name: /Preview order/i }).click();
    await expect(page.getByRole('heading', { name: 'Order preview' })).toBeVisible();
    await expect(page.getByText(/Order preview — not placed yet/i)).toBeVisible();

    // 9. Place order -> redirects to live order tracker
    await page.getByRole('button', { name: /Confirm & place/i }).click();
    await page.waitForURL('**/orders/*');
    await expect(page.getByRole('heading', { name: 'Order PLACED' })).toBeVisible();

    // 10. Advance status via real simulator -> ACCEPTED
    await page.getByRole('button', { name: 'Simulate next status' }).click();
    await expect(page.getByRole('heading', { name: 'Order ACCEPTED' })).toBeVisible();

    // Visit Preferences, Profile, Settings to verify navigation & render cleanly
    const nav = page.getByRole('navigation', { name: 'Workspace navigation' });
    await nav.getByRole('link', { name: 'Safety & Diet' }).click();
    await page.waitForURL('**/preferences');
    await expect(page.getByText(/Recorded Allergies/i)).toBeVisible();

    await nav.getByRole('link', { name: 'Profile' }).click();
    await page.waitForURL('**/profile');
    await expect(page.getByText('Saved Addresses')).toBeVisible();

    await nav.getByRole('link', { name: 'MCP Settings' }).click();
    await page.waitForURL('**/settings');
    await expect(page.getByText('Personal MCP Bearer Tokens')).toBeVisible();
  });
});
