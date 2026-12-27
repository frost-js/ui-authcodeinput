import { expect, test } from '#test';

test.describe('AuthCodeInput forms', () => {
    test.beforeEach(async ({ page }) => {
        await page.evaluate(() => {
            $.setHtml(document.body, '<form id="form"><input id="auth" name="code" value="123456"></form>');
            window.authCodeInputEvents = { changes: 0, submits: 0 };
            $.findOne('#form').addEventListener('submit', (event) => {
                event.preventDefault();
                window.authCodeInputEvents.submits++;
            });
            $.addEvent('#auth', 'change.ui.authcodeinput', () => window.authCodeInputEvents.changes++);
        });
    });

    test.describe('form ownership', () => {
        test('follows the current form for submission, validation and reset', async ({ page }) => {
            await page.evaluate(() => {
                $.append(document.body, '<form id="other"><input name="requestSubmit"></form>');
                $.findOne('#other').addEventListener('submit', (event) => {
                    event.preventDefault();
                    window.submittedForm = event.target.id;
                });
                const auth = $.findOne('#auth');
                UI.AuthCodeInput.init(auth, { autoSubmit: true }).setValue('98765');
                auth.setAttribute('form', 'other');
            });

            await page.getByLabel('Character 6').press('4');
            expect(await page.evaluate(() => window.submittedForm)).toBe('other');
            expect(await page.evaluate(() => window.authCodeInputEvents.submits)).toBe(0);
            const inputs = page.locator('.d-flex input');
            expect(await inputs.evaluateAll((nodes) => nodes.every((node) => node.form.id === 'other'))).toBe(true);
            await page.locator('#other').evaluate((form) => form.reset());
            await expect(inputs.first()).toHaveValue('1');
            await expect(page.locator('#auth')).toHaveValue('123456');
        });

        for (const placement of ['inside the owner', 'outside a form', 'inside another form']) {
            test(`validates, submits and resets with the owner when ${placement}`, async ({ page }) => {
                await page.evaluate((placement) => {
                    const auth = $.findOne('#auth');
                    $.append(document.body, '<form id="host"></form>');
                    auth.required = true;
                    if (placement !== 'inside the owner') {
                        $.append(placement === 'outside a form' ? document.body : '#host', auth);
                        auth.setAttribute('form', 'form');
                    }
                    UI.AuthCodeInput.init(auth, { autoSubmit: true }).setValue('98765');
                }, placement);

                const owner = page.locator('#form');
                const host = page.locator('#host');
                const inputs = page.locator('.d-flex input');
                expect(await owner.evaluate((form) => form.checkValidity())).toBe(false);
                expect(await host.evaluate((form) => form.checkValidity())).toBe(true);
                await host.evaluate((form) => form.reset());
                await expect(inputs.first()).toHaveValue('9');

                const last = page.getByLabel('Character 6');
                await last.click();
                await last.press('4');
                expect(await owner.evaluate((form) => form.checkValidity())).toBe(true);
                expect(await page.evaluate(() => $('#auth').authcodeinput('getValue'))).toBe('987654');
                expect(await page.evaluate(() => window.authCodeInputEvents.submits)).toBe(1);
                expect(await owner.evaluate((form) => [...new FormData(form)])).toEqual([['code', '987654']]);
                await owner.evaluate((form) => form.reset());
                await expect(inputs.first()).toHaveValue('1');
                await expect(last).toHaveValue('6');
                expect(await page.evaluate(() => $('#auth').authcodeinput('getValue'))).toBe('123456');
            });
        }
    });

    test.describe('autoSubmit', () => {
        for (const source of ['option', 'data attribute']) {
            test(`submits only when user input is complete (${source})`, async ({ page }) => {
                await page.evaluate((source) => {
                    const auth = $.findOne('#auth');
                    $.setValue(auth, '');
                    if (source === 'data attribute') {
                        $.setDataset(auth, 'uiAutoSubmit', true);
                        $.setDataset(auth, 'uiLength', 3);
                    }
                    UI.AuthCodeInput.init(auth, source === 'option' ? { autoSubmit: true, length: 3 } : {});
                }, source);

                const inputs = page.locator('.d-flex input');
                await inputs.nth(0).press('1');
                await inputs.nth(1).press('2');
                expect(await page.evaluate(() => window.authCodeInputEvents.submits)).toBe(0);
                await inputs.nth(2).press('3');
                expect(await page.evaluate(() => window.authCodeInputEvents.submits)).toBe(1);
            });
        }

        test('does not require a form', async ({ page }) => {
            await page.evaluate(() => {
                $.setHtml(document.body, '<input id="auth">');
                UI.AuthCodeInput.init($.findOne('#auth'), { autoSubmit: true, length: 2 });
            });
            const inputs = page.locator('.d-flex input');
            await inputs.first().press('1');
            await inputs.last().press('2');

            await expect(page.locator('#auth')).toHaveValue('12');
        });

        for (const { name, value, expected } of [
            { name: 'complete value', value: '123', expected: '123' },
            { name: 'filtered value', value: '1a2b3', expected: '123' },
            { name: 'truncated value', value: '1234', expected: '123' },
            { name: 'clear', value: null, expected: '' },
        ]) {
            test(`keeps programmatic changes silent (${name})`, async ({ page }) => {
                await page.evaluate((value) => {
                    const instance = UI.AuthCodeInput.init($.findOne('#auth'), {
                        autoSubmit: true,
                        length: 3,
                    });
                    instance.setValue('9');
                    if (value === null) {
                        instance.clear();
                    } else {
                        instance.setValue(value);
                    }
                }, value);

                await expect(page.locator('#auth')).toHaveValue(expected);
                expect(await page.evaluate(() => window.authCodeInputEvents)).toEqual({ changes: 0, submits: 0 });
            });
        }

        for (const { name, expected } of [
            { name: 'clear', expected: '' },
            { name: 'replace', expected: '456' },
        ]) {
            test(`does not submit after a change listener calls ${name}`, async ({ page }) => {
                await page.evaluate((name) => {
                    const auth = $.findOne('#auth');
                    $.setValue(auth, '12');
                    const instance = UI.AuthCodeInput.init(auth, { autoSubmit: true, length: 3 });
                    $.addEvent('#auth', 'change.ui.authcodeinput', () => {
                        if (name === 'clear') {
                            instance.clear();
                        } else {
                            instance.setValue('456');
                        }
                    });
                }, name);
                await page.locator('.d-flex input').last().press('3');

                await expect(page.locator('#auth')).toHaveValue(expected);
                expect(await page.evaluate(() => window.authCodeInputEvents)).toEqual({ changes: 1, submits: 0 });
            });
        }
    });

    test.describe('reset', () => {
        test.beforeEach(async ({ page }) => {
            await page.clock.install({ time: 0 });
            await page.clock.pauseAt(60000);
            await page.evaluate(() => {
                UI.AuthCodeInput.init($.findOne('#auth'), { autoSubmit: true });
            });
        });

        for (const initial of ['', '12', '123456']) {
            test(`restores the default value and tab order (${initial || 'empty'})`, async ({ page }) => {
                await page.evaluate((initial) => {
                    const auth = $.findOne('#auth');
                    $.setProperty(auth, 'defaultValue', initial);
                    $.getData(auth, 'authcodeinput').setValue('987654');
                    $.findOne('#form').reset();
                }, initial);
                await page.clock.runFor(1);

                await expect(page.locator('#auth')).toHaveValue(initial);
                const inputs = page.locator('.d-flex input');
                for (let index = 0; index < 6; index++) {
                    await expect(inputs.nth(index)).toHaveValue(initial[index] || '');
                    if (index > initial.length) {
                        await expect(inputs.nth(index)).toHaveAttribute('tabindex', '-1');
                    } else {
                        await expect(inputs.nth(index)).not.toHaveAttribute('tabindex');
                    }
                }
                expect(await page.evaluate(() => new FormData($.findOne('#form')).get('code'))).toBe(initial);
                expect(await page.evaluate(() => window.authCodeInputEvents)).toEqual({ changes: 0, submits: 0 });
            });
        }

        test('leaves values and tab order alone when reset is canceled', async ({ page }) => {
            await page.evaluate(() => {
                $.getData('#auth', 'authcodeinput').setValue('98');
                const form = $.findOne('#form');
                form.addEventListener('reset', (event) => event.preventDefault());
                form.reset();
            });
            await page.clock.runFor(1);

            await expect(page.locator('#auth')).toHaveValue('98');
            const inputs = page.locator('.d-flex input');
            for (let index = 0; index < 6; index++) {
                await expect(inputs.nth(index)).toHaveValue('98'[index] || '');
            }
            await expect(page.locator('.d-flex input[tabindex="-1"]')).toHaveCount(3);
            expect(await page.evaluate(() => window.authCodeInputEvents)).toEqual({ changes: 0, submits: 0 });
        });

        test('finishes a reset when a later reset is canceled', async ({ page }) => {
            await page.evaluate(() => {
                $.getData('#auth', 'authcodeinput').clear();
                const form = $.findOne('#form');
                form.reset();
                form.addEventListener('reset', (event) => event.preventDefault(), { once: true });
                form.reset();
            });
            await page.clock.runFor(1);

            await expect(page.locator('#auth')).toHaveValue('123456');
            const inputs = page.locator('.d-flex input');
            for (let index = 0; index < 6; index++) {
                await expect(inputs.nth(index)).toHaveValue('123456'[index]);
            }
            await expect(page.locator('.d-flex input[tabindex]')).toHaveCount(0);
        });

        test('ignores a pending reset after disposal', async ({ page }) => {
            await page.evaluate(() => {
                $.findOne('#form').reset();
                $.getData('#auth', 'authcodeinput').dispose();
            });
            await page.clock.runFor(1);

            await expect(page.locator('.d-flex')).toHaveCount(0);
            await expect(page.locator('#auth')).toHaveValue('123456');
        });

        test('keeps other instances subscribed when one is disposed', async ({ page }) => {
            await page.evaluate(() => {
                const form = $.findOne('#form');
                const auth2 = $.create('input');
                $.setProperty(auth2, 'id', 'auth2');
                $.setProperty(auth2, 'defaultValue', '654321');
                $.append(form, auth2);
                UI.AuthCodeInput.init(auth2).clear();
                $.getData('#auth', 'authcodeinput').dispose();
                form.reset();
            });
            await page.clock.runFor(1);

            await expect(page.locator('#auth2')).toHaveValue('654321');
            const inputs = page.locator('.d-flex input');
            await expect(inputs).toHaveCount(6);
            for (let index = 0; index < 6; index++) {
                await expect(inputs.nth(index)).toHaveValue('654321'[index]);
            }
        });
    });
});
