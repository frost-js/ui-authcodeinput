import { expect, test } from '#test';
import { setupAuthCodeInput } from '../setup/auth-code-input.js';

test.describe('AuthCodeInput', () => {
    test.beforeEach(setupAuthCodeInput);

    test.describe('input attributes', () => {
        test.describe('initial state', () => {
            test('inherits the initial disabled state', async ({ page }) => {
                await page.evaluate(() => {
                    const auth = $.findOne('#auth');
                    $.setProperty(auth, 'disabled', true);
                    UI.AuthCodeInput.init(auth);
                });

                await expect(page.locator('.d-flex input:disabled')).toHaveCount(6);
            });

            test('inherits required and ARIA attributes', async ({ page }) => {
                await page.evaluate(() => {
                    $.setHtml(document.body, `
                            <span id="description">Code</span>
                            <span id="error">Invalid</span>
                            <input
                                id="auth"
                                aria-describedby="description"
                                aria-errormessage="error"
                                aria-invalid="true"
                                aria-required="true"
                                required
                            >
                            <input id="auth2">
                        `);
                    UI.AuthCodeInput.init($.findOne('#auth'));
                    UI.AuthCodeInput.init($.findOne('#auth2'));
                });

                const containers = page.locator('.d-flex');
                const inputs = containers.first().locator('input');
                await expect(inputs).toHaveCount(6);
                for (let index = 0; index < 6; index++) {
                    const input = inputs.nth(index);
                    await expect(input).toHaveAttribute('aria-required', 'true');
                    await expect(input).toHaveAttribute('aria-describedby', 'description');
                    await expect(input).toHaveAttribute('aria-errormessage', 'error');
                    await expect(input).toHaveAttribute('aria-invalid', 'true');
                    await expect(input).toHaveAttribute('required', '');
                }
                await expect(containers.nth(1).locator('input')).toHaveCount(6);
                await expect(containers.nth(1).locator('input[required]')).toHaveCount(0);
            });

            test('preserves readonly during typing, backspace and paste', async ({ page }) => {
                await page.evaluate(() => {
                    const auth = $.findOne('#auth');
                    $.setProperty(auth, 'readOnly', true);
                    $.setValue(auth, '12');
                    UI.AuthCodeInput.init(auth);
                });

                const inputs = page.locator('.d-flex input');
                await expect(page.locator('.d-flex input[readonly]')).toHaveCount(6);
                await inputs.first().press('3');
                await expect(page.locator('#auth')).toHaveValue('12');
                await inputs.first().press('Backspace');
                await expect(page.locator('#auth')).toHaveValue('12');
                await inputs.nth(2).press('Backspace');
                await expect(page.locator('#auth')).toHaveValue('12');
                await inputs.first().evaluate((input) => {
                    const event = new ClipboardEvent('paste', {
                        bubbles: true,
                        cancelable: true,
                    });
                    Object.defineProperty(event, 'clipboardData', {
                        value: { getData: () => '654321' },
                    });
                    input.dispatchEvent(event);
                });

                await expect(page.locator('#auth')).toHaveValue('12');
                for (let index = 0; index < 6; index++) {
                    await expect(inputs.nth(index)).toHaveValue('12'[index] || '');
                }

                await page.evaluate(() => $.getData('#auth', 'authcodeinput').setValue('345678'));
                await expect(page.locator('#auth')).toHaveValue('345678');
                await expect(inputs.first()).toHaveValue('3');
            });

            test('renders autocomplete attributes', async ({ page }) => {
                await page.evaluate(() => {
                    UI.AuthCodeInput.init($.findOne('#auth'));
                });

                const inputs = page.locator('.d-flex input');
                await expect(inputs.first()).toHaveAttribute('autocomplete', 'one-time-code');
                await expect(inputs.nth(1)).toHaveAttribute('autocomplete', 'off');
                await expect(page.locator('.d-flex input[maxlength="1"]')).toHaveCount(6);
            });

            test('preserves the original inputmode', async ({ page }) => {
                await page.evaluate(() => {
                    $.setAttribute('#auth', { inputmode: 'email' });
                    UI.AuthCodeInput.init($.findOne('#auth'));
                });

                await expect(page.locator('.d-flex input[inputmode="email"]')).toHaveCount(6);
            });
        });

        test.describe('native updates', () => {
            for (const { attribute, property } of [
                { attribute: 'disabled', property: 'disabled' },
                { attribute: 'required', property: 'required' },
                { attribute: 'readonly', property: 'readOnly' },
            ]) {
                test(`synchronizes native ${attribute} changes`, async ({ page }) => {
                    await page.evaluate(() => UI.AuthCodeInput.init($.findOne('#auth')));

                    await page.evaluate((property) => $.setProperty('#auth', property, true), property);
                    await expect(page.locator(`.d-flex input[${attribute}]`)).toHaveCount(6);

                    await page.evaluate((property) => $.setProperty('#auth', property, false), property);
                    await expect(page.locator(`.d-flex input[${attribute}]`)).toHaveCount(0);
                });
            }

            test('synchronizes nested fieldsets and respects the first legend exemption', async ({ page }) => {
                await page.evaluate(() => {
                    $.setHtml(document.body, `
                        <fieldset id="outer">
                            <legend><input id="legend-auth"></legend>
                            <fieldset id="inner"><input id="auth"></fieldset>
                        </fieldset>
                    `);
                    UI.AuthCodeInput.init($.findOne('#legend-auth'));
                    UI.AuthCodeInput.init($.findOne('#auth'));
                });

                await page.evaluate(() => $.setProperty('#outer', 'disabled', true));
                await expect(page.locator('#inner .d-flex input[disabled]')).toHaveCount(6);
                await expect(page.locator('legend .d-flex input:enabled')).toHaveCount(6);
                await expect(page.locator('legend .d-flex input[disabled]')).toHaveCount(0);

                await page.evaluate(() => {
                    $.setProperty('#inner', 'disabled', true);
                    $.setProperty('#outer', 'disabled', false);
                });
                await expect(page.locator('#inner .d-flex input[disabled]')).toHaveCount(6);

                await page.evaluate(() => $.setProperty('#inner', 'disabled', false));
                await expect(page.locator('#inner .d-flex input:enabled')).toHaveCount(6);
                await expect(page.locator('#inner .d-flex input[disabled]')).toHaveCount(0);
            });

            for (const attribute of ['aria-describedby', 'aria-errormessage', 'aria-invalid', 'aria-required']) {
                test(`synchronizes native ${attribute} updates and removal`, async ({ page }) => {
                    await page.evaluate(() => UI.AuthCodeInput.init($.findOne('#auth')));
                    const inputs = page.locator('.d-flex input');

                    for (const value of ['true', 'false']) {
                        await page.evaluate(({ attribute, value }) => {
                            $.setAttribute('#auth', { [attribute]: value });
                        }, { attribute, value });
                        for (let index = 0; index < 6; index++) {
                            await expect(inputs.nth(index)).toHaveAttribute(attribute, value);
                        }
                    }

                    await page.evaluate((attribute) => $.removeAttribute('#auth', attribute), attribute);
                    await expect(page.locator(`.d-flex input[${attribute}]`)).toHaveCount(0);
                    await expect(inputs.first()).toHaveAttribute('aria-label', 'Character 1');
                    await expect(page.locator('#auth')).toHaveAttribute('aria-hidden', 'true');
                });
            }

            test('applies readonly changes to editing without changing the value', async ({ page }) => {
                await page.evaluate(() => {
                    UI.AuthCodeInput.init($.findOne('#auth')).setValue('12');
                    $.setProperty('#auth', 'readOnly', true);
                });

                const inputs = page.locator('.d-flex input');
                await expect(inputs.first()).toHaveJSProperty('readOnly', true);
                await inputs.first().press('Backspace');
                await inputs.nth(2).press('3');
                await expect(page.locator('#auth')).toHaveValue('12');

                await page.evaluate(() => $.setProperty('#auth', 'readOnly', false));
                await expect(inputs.first()).toHaveJSProperty('readOnly', false);
                await inputs.nth(2).press('3');
                await expect(page.locator('#auth')).toHaveValue('123');
            });
        });
    });

    test.describe('native synchronization', () => {
        for (const event of ['input', 'change']) {
            test(`synchronizes a native ${event} event silently`, async ({ page }) => {
                await page.evaluate((event) => {
                    $.setHtml(document.body, '<form id="form"><input id="auth"></form>');
                    window.authCodeInputEvents = { changes: 0, submits: 0 };
                    $.addEvent('#form', 'submit', (event) => {
                        event.preventDefault();
                        window.authCodeInputEvents.submits++;
                    });
                    UI.AuthCodeInput.init($.findOne('#auth'), { autoSubmit: true });
                    $.addEvent('#auth', 'change', () => window.authCodeInputEvents.changes++);
                    $.setValue('#auth', '1a234567');
                    $.triggerEvent('#auth', event);
                }, event);

                await expect(page.locator('#auth')).toHaveValue('123456');
                const inputs = page.locator('.d-flex input');
                for (let index = 0; index < 6; index++) {
                    await expect(inputs.nth(index)).toHaveValue('123456'[index]);
                }
                expect(await page.evaluate(() => window.authCodeInputEvents)).toEqual({
                    changes: event === 'change' ? 1 : 0,
                    submits: 0,
                });
            });

            test(`synchronizes a native ${event} event dispatched by a change listener`, async ({ page }) => {
                await page.evaluate((eventType) => {
                    const node = $.findOne('#auth');
                    UI.AuthCodeInput.init(node);
                    window.changes = 0;
                    $.addEvent(node, 'change.ui.authcodeinput', (event) => {
                        window.changes++;
                        if (event.skipUpdate) {
                            $.setValue(node, '98');
                            node.dispatchEvent(new Event(eventType, { bubbles: true }));
                        }
                    });
                }, event);

                const inputs = page.locator('.d-flex input');
                await inputs.first().press('1');
                await expect(page.locator('#auth')).toHaveValue('98');
                for (let index = 0; index < 6; index++) {
                    await expect(inputs.nth(index)).toHaveValue('98'[index] || '');
                }
                expect(await page.evaluate(() => window.changes)).toBe(event === 'change' ? 2 : 1);
            });
        }
    });
});
