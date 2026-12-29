import { test, expect } from '@playwright/test';

// This suite runs in Chromium touch emulation and the WebKit iPhone-profile project.
// Neither environment can prove that a native iOS/Android soft keyboard stays visible.
test.describe('mobile editor focus stability', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('composer-to-editor and field switches preserve the newly tapped focus', async ({ page }) => {
    await page.evaluate(() => {
      window.__editorFocusTrace = [];
      window.__editorBlurTrace = [];
      const fieldName = target => {
        if (target.matches('#message')) return 'composer';
        if (target.matches('#p_q')) return 'question';
        if (target.matches('#p_ans input[type="text"]')) {
          return 'answer-' + [...document.querySelectorAll('#p_ans input[type="text"]')].indexOf(target);
        }
        return null;
      };
      document.addEventListener('focusout', event => {
        const name = fieldName(event.target);
        if (name) window.__editorBlurTrace.push(name);
      });
      document.addEventListener('focusin', event => {
        const target = event.target;
        if (target.matches('#message')) {
          window.__editorFocusTrace.push('composer');
        } else if (target.matches('#p_q')) {
          window.__editorFocusTrace.push('question');
        } else if (target.matches('#p_ans input[type="text"]')) {
          const index = [...document.querySelectorAll('#p_ans input[type="text"]')].indexOf(target);
          window.__editorFocusTrace.push('answer-' + index);
        }
      });
    });

    const composer = page.locator('#message');
    await composer.tap();
    await expect(composer).toBeFocused();

    await page.locator('#plus').tap();
    await expect(composer).toHaveAttribute('inputmode', 'none');
    await page.locator('#mpoll').tap();
    await expect(page.locator('#mobileEditor')).toHaveClass(/open/);

    const question = page.locator('#p_q');
    const answers = page.locator('#p_ans input[type="text"]');

    await question.tap();
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('p_q');
    // The previous composer field must be restored without stealing focus.
    await expect(composer).toHaveAttribute('inputmode', 'text');

    await answers.nth(0).tap();
    await expect.poll(() => page.evaluate(() =>
      document.activeElement === document.querySelectorAll('#p_ans input[type="text"]')[0]
    )).toBe(true);

    await answers.nth(1).tap();
    await expect.poll(() => page.evaluate(() =>
      document.activeElement === document.querySelectorAll('#p_ans input[type="text"]')[1]
    )).toBe(true);

    await expect.poll(() => page.evaluate(() => window.__editorFocusTrace)).toEqual([
      'composer',
      'question',
      'answer-0',
      'answer-1'
    ]);
    await expect.poll(() => page.evaluate(() => window.__editorBlurTrace)).toEqual([
      'composer',
      'question',
      'answer-0'
    ]);
  });

  test('emoji picker toggle restores composer focus and input mode', async ({ page }) => {
    const composer = page.locator('#message');
    const picker = page.locator('#picker');

    await composer.tap();
    await expect(composer).toBeFocused();

    await page.locator('#emojibtn').tap();
    await expect(picker).toHaveClass(/open/);
    await expect(composer).not.toBeFocused();
    await expect(composer).toHaveAttribute('inputmode', 'none');

    await page.locator('#emojibtn').tap();
    await expect(picker).not.toHaveClass(/open/);
    await expect(composer).toBeFocused();
    await expect(composer).toHaveAttribute('inputmode', 'text');
  });

});
