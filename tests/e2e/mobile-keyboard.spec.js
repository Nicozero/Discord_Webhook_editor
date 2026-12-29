import { test, expect } from '@playwright/test';

// Chromium touch emulation can verify DOM focus transitions, but cannot prove
// that a native iOS/Android soft keyboard remains visible.
test.describe('mobile editor focus stability', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('switching between poll text fields keeps focus on the newly tapped field', async ({ page }) => {
    await page.evaluate(() => {
      window.__editorFocusTrace = [];
      document.addEventListener('focusin', event => {
        const target = event.target;
        if (target.matches('#p_q')) {
          window.__editorFocusTrace.push('question');
        } else if (target.matches('#p_ans input[type="text"]')) {
          const index = [...document.querySelectorAll('#p_ans input[type="text"]')].indexOf(target);
          window.__editorFocusTrace.push('answer-' + index);
        }
      });
    });

    await page.locator('#plus').tap();
    await page.locator('#mpoll').tap();
    await expect(page.locator('#mobileEditor')).toHaveClass(/open/);

    const question = page.locator('#p_q');
    const answers = page.locator('#p_ans input[type="text"]');

    await question.tap();
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('p_q');

    await answers.nth(0).tap();
    await expect.poll(() => page.evaluate(() =>
      document.activeElement === document.querySelectorAll('#p_ans input[type="text"]')[0]
    )).toBe(true);

    await answers.nth(1).tap();
    await expect.poll(() => page.evaluate(() =>
      document.activeElement === document.querySelectorAll('#p_ans input[type="text"]')[1]
    )).toBe(true);

    await expect.poll(() => page.evaluate(() => window.__editorFocusTrace)).toEqual([
      'question',
      'answer-0',
      'answer-1'
    ]);
  });
});
