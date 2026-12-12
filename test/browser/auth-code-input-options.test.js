import { expect, test } from '#test';
import { setupAuthCodeInput } from '../setup/auth-code-input.js';

test.describe('AuthCodeInput', () => {
    test.beforeEach(setupAuthCodeInput);

    test.describe('getAriaLabel option', () => {
        for (const { name, init, labels } of [
            {
                name: 'default',
                init: () => UI.AuthCodeInput.init($.findOne('#auth')),
                labels: ['Character 1', 'Character 2', 'Character 3', 'Character 4', 'Character 5', 'Character 6'],
            },
            {
                name: 'custom',
                init: () => UI.AuthCodeInput.init($.findOne('#auth'), {
                    getAriaLabel: (index) => `Digit ${index}`,
                    length: 3,
                }),
                labels: ['Digit 1', 'Digit 2', 'Digit 3'],
            },
        ]) {
            test(`renders accessible labels (${name})`, async ({ page }) => {
                await page.evaluate(init);

                const inputs = page.locator('.d-flex input');
                await expect(inputs).toHaveCount(labels.length);
                for (const [index, label] of labels.entries()) {
                    await expect(inputs.nth(index)).toHaveAttribute('aria-label', label);
                }
            });
        }
    });

    test.describe('length option', () => {
        for (const { name, options = {}, attributes = {}, segments } of [
            { name: 'default', segments: [3, 3] },
            { name: 'option', options: { length: [2, 4] }, segments: [2, 4] },
            { name: 'single segment option', options: { length: [2] }, segments: [2] },
            { name: 'empty segment option', options: { length: [] }, segments: [] },
            { name: 'data attribute', attributes: { 'data-ui-length': '[2,2]' }, segments: [2, 2] },
            { name: 'single segment data attribute', attributes: { 'data-ui-length': '[2]' }, segments: [2] },
            { name: 'empty segment data attribute', attributes: { 'data-ui-length': '[]' }, segments: [] },
            { name: 'option over data attribute', options: { length: [2] }, attributes: { 'data-ui-length': '[3,3,3]' }, segments: [2] },
            { name: 'shorter maxlength', attributes: { maxlength: '4' }, segments: [4] },
            { name: 'longer maxlength', attributes: { maxlength: '8' }, segments: [3, 3] },
        ]) {
            test(`renders the segmented layout (${name})`, async ({ page }) => {
                await page.evaluate(({ options, attributes }) => {
                    const auth = $.findOne('#auth');
                    for (const [name, value] of Object.entries(attributes)) {
                        $.setAttribute(auth, name, value);
                    }
                    UI.AuthCodeInput.init(auth, options);
                }, { options, attributes });

                const container = page.locator('.d-flex');
                const length = segments.reduce((total, segment) => total + segment, 0);
                await expect(container).toHaveClass('d-flex justify-content-between');
                await expect(container.locator('input')).toHaveCount(length);
                await expect(container.locator(':scope > div.form-input.w-auto')).toHaveCount(length);
                await expect(container.locator(':scope > span.vr.align-self-center.fs-5'))
                    .toHaveCount(Math.max(0, segments.length - 1));
                await expect(container.locator(':scope > *')).toHaveCount(length + Math.max(0, segments.length - 1));
                let offset = 0;
                for (const segment of segments.slice(0, -1)) {
                    offset += segment;
                    await expect(container.locator(':scope > *').nth(offset))
                        .toHaveClass('vr align-self-center fs-5');
                    offset++;
                }
            });
        }

        test('keeps custom segment arrays separate from callers and other instances', async ({ page }) => {
            expect(await page.evaluate(() => {
                const configured = Object.freeze([2]);
                const instance = UI.AuthCodeInput.init($.findOne('#auth'), { length: configured });
                const other = $.create('input');
                $.append(document.body, other);

                return {
                    configured,
                    sameArray: instance.options.length === configured,
                    defaults: UI.AuthCodeInput.init(other).options.length,
                };
            })).toEqual({ configured: [2], sameArray: false, defaults: [3, 3] });
        });
    });

    test.describe('regExp option', () => {
        test('renders numeric input hints by default', async ({ page }) => {
            await page.evaluate(() => {
                UI.AuthCodeInput.init($.findOne('#auth'));
            });

            await expect(page.locator(
                '.d-flex input[inputmode="numeric"][pattern="[0-9]"]',
            )).toHaveCount(6);
        });

        for (const source of ['option', 'data attribute']) {
            test(`filters alphabetic input (${source})`, async ({ page }) => {
                await page.evaluate((source) => {
                    const auth = $.findOne('#auth');
                    if (source === 'data attribute') {
                        $.setDataset(auth, 'uiRegExp', '[A-Z]');
                    }
                    const options = source === 'option' ? { regExp: '[A-Z]' } : {};
                    UI.AuthCodeInput.init(auth, options).setValue('A1B2');
                }, source);

                await expect(page.locator('#auth')).toHaveValue('AB');
                await expect(page.locator('.d-flex input[inputmode="text"][pattern="[A-Z]"]'))
                    .toHaveCount(6);
            });
        }
    });

    test.describe('style option', () => {
        for (const { name, options = {}, attribute, style } of [
            { name: 'default', style: 'outline' },
            { name: 'option', options: { style: 'filled' }, style: 'filled' },
            { name: 'data attribute', attribute: 'filled', style: 'filled' },
        ]) {
            test(`renders styled inputs (${name})`, async ({ page }) => {
                await page.evaluate(({ options, attribute }) => {
                    const auth = $.findOne('#auth');
                    if (attribute) {
                        $.setDataset(auth, 'uiStyle', attribute);
                    }
                    UI.AuthCodeInput.init(auth, options);
                }, { options, attribute });

                const inputs = page.locator('.d-flex input');
                await expect(inputs).toHaveCount(6);
                for (let index = 0; index < 6; index++) {
                    await expect(inputs.nth(index)).toHaveClass(`input-${style} fw-bold text-center px-0`);
                }
                await expect(page.locator('.ripple-line')).toHaveCount(0);
            });
        }
    });
});
