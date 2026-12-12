/** @import { Page } from '@playwright/test'; */

/**
 * Sets up the AuthCodeInput test page.
 * @param {object} fixtures The test fixtures.
 * @param {Page} fixtures.page The Playwright page.
 * @returns {Promise<void>} The promise.
 */
export async function setupAuthCodeInput({ page }) {
    await page.evaluate(() => {
        $.setHtml(document.body, '<input id="auth"><input id="auth2">');
    });
}
