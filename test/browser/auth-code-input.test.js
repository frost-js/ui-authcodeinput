import { expect, test } from '#test';
import { setupAuthCodeInput } from '../setup/auth-code-input.js';

test.describe('AuthCodeInput', () => {
    test.beforeEach(setupAuthCodeInput);

    test.describe('#init', () => {
        for (const { name, init } of [
            { name: 'class', init: () => UI.AuthCodeInput.init($.findOne('#auth')) },
            { name: 'QuerySet', init: () => $('#auth').authcodeinput() },
        ]) {
            test(`creates and registers an AuthCodeInput (${name})`, async ({ page }) => {
                const instance = await page.evaluateHandle(init);
                expect(await instance.evaluate((value) => value instanceof UI.AuthCodeInput)).toBe(true);
                expect(await instance.evaluate((value) => $.getData('#auth', 'authcodeinput') === value)).toBe(true);
                await expect(page.locator('.d-flex input')).toHaveCount(6);
            });
        }

        test('rejects non-element arguments without disturbing an existing instance', async ({ page }) => {
            const state = await page.evaluate(() => {
                const node = $.findOne('#auth');
                const instance = UI.AuthCodeInput.init(node);
                const html = $.getHtml(document.body);
                const errors = [];

                for (const [name, argument] of [
                    ['null', null],
                    ['undefined', undefined],
                    ['selector', '#auth'],
                    ['malformed selector', '['],
                    ['array', [node]],
                    ['QuerySet', $('#auth')],
                    ['document', document],
                    ['text node', document.createTextNode('text')],
                ]) {
                    for (const [method, init] of [
                        ['constructor', (node) => new UI.AuthCodeInput(node)],
                        ['init', (node) => UI.AuthCodeInput.init(node)],
                    ]) {
                        let message = null;

                        try {
                            init(argument);
                        } catch (error) {
                            message = `${error.name}: ${error.message}`;
                        }

                        errors.push({ name, method, message });
                    }
                }

                return {
                    errors,
                    unchanged: $.getHtml(document.body) === html &&
                        $.getData(node, UI.AuthCodeInput.DATA_KEY) === instance,
                };
            });

            for (const { name, method, message } of state.errors) {
                expect(message, `${name} (${method})`).toBe('TypeError: AuthCodeInput must be created on an input element.');
            }
            expect(state.unchanged).toBe(true);
        });

        for (const tag of ['div', 'select', 'textarea']) {
            for (const { name, init } of [
                { name: 'class', init: () => UI.AuthCodeInput.init($.findOne('#invalid')) },
                { name: 'QuerySet', init: () => $('#invalid').authcodeinput() },
            ]) {
                test(`rejects ${tag} elements without side effects (${name})`, async ({ page }) => {
                    const markup = await page.evaluate((tag) => {
                        $.setHtml(document.body, `<${tag} id="invalid" class="existing" tabindex="7"></${tag}>`);
                        return $.getHtml(document.body);
                    }, tag);

                    await expect(page.evaluate(init)).rejects.toThrow(
                        'AuthCodeInput must be created on an input element.',
                    );

                    expect(await page.evaluate(() => $.hasData('#invalid', 'authcodeinput'))).toBe(false);
                    expect(await page.evaluate(() => $.getHtml(document.body))).toBe(markup);
                });
            }
        }

        test('creates multiple AuthCodeInputs (QuerySet)', async ({ page }) => {
            expect(await page.evaluate(() => {
                $('input').authcodeinput();
                return ['#auth', '#auth2'].every((selector) =>
                    $.getData(selector, 'authcodeinput') instanceof UI.AuthCodeInput,
                );
            })).toBe(true);
        });

        test('returns the first AuthCodeInput (QuerySet)', async ({ page }) => {
            expect(await page.evaluate(() => {
                const authCodeInput = $('input').authcodeinput();
                return authCodeInput === $.getData('#auth', 'authcodeinput');
            })).toBe(true);
        });

        test('reuses an existing AuthCodeInput', async ({ page }) => {
            expect(await page.evaluate(() => {
                const auth = $.findOne('#auth');
                const first = UI.AuthCodeInput.init(auth, { length: 4 });
                const second = UI.AuthCodeInput.init(auth, { length: 2 });
                return first === second;
            })).toBe(true);
            await expect(page.locator('.d-flex input')).toHaveCount(4);
        });

        test('exposes frozen default options', async ({ page }) => {
            expect(await page.evaluate(() => {
                const authCodeInput = UI.AuthCodeInput.init($.findOne('#auth'));
                return {
                    autoSubmit: authCodeInput.options.autoSubmit,
                    frozen: Object.isFrozen(authCodeInput.options),
                    label: authCodeInput.options.getAriaLabel(2),
                    length: authCodeInput.options.length,
                    regExp: authCodeInput.options.regExp,
                    style: authCodeInput.options.style,
                };
            })).toEqual({
                autoSubmit: false,
                frozen: true,
                label: 'Character 2',
                length: [3, 3],
                regExp: '[0-9]',
                style: 'outline',
            });
        });

        for (const { name, value, expected } of [
            { name: 'renders', value: '1234', expected: '1234' },
            { name: 'filters', value: '1a2-3', expected: '123' },
            { name: 'truncates', value: '1234567', expected: '123456' },
        ]) {
            test(`${name} an initial value`, async ({ page }) => {
                await page.evaluate((value) => {
                    const auth = $.findOne('#auth');
                    $.setValue(auth, value);
                    UI.AuthCodeInput.init(auth);
                }, value);

                await expect(page.locator('#auth')).toHaveValue(expected);
                const inputs = page.locator('.d-flex input');
                await expect(inputs).toHaveCount(6);
                for (let index = 0; index < 6; index++) {
                    await expect(inputs.nth(index)).toHaveValue(expected[index] || '');
                }
            });
        }

        for (const { name, value, focusIndex } of [
            { name: 'empty', value: '', focusIndex: 0 },
            { name: 'partial', value: '12', focusIndex: 2 },
            { name: 'complete', value: '123456', focusIndex: 0 },
        ]) {
            for (const focused of [false, true]) {
                test(`preserves focus when initialized ${focused ? 'focused' : 'unfocused'} (${name} value)`, async ({ page }) => {
                    await page.evaluate(({ value, focused }) => {
                        $.setHtml(document.body, '<button>Other control</button><input id="auth">');
                        const auth = $.findOne('#auth');
                        $.setValue(auth, value);
                        $.focus(focused ? auth : $.findOne('button'));
                        UI.AuthCodeInput.init(auth);
                    }, { value, focused });

                    const inputs = page.locator('.d-flex input');
                    await expect(focused ? inputs.nth(focusIndex) : page.getByRole('button')).toBeFocused();
                    await expect(page.locator('#auth')).toHaveAttribute('aria-hidden', 'true');
                    await expect(page.getByRole('textbox')).toHaveCount(6);
                });
            }
        }

        test.describe('failed initialization', () => {
            test.beforeEach(async ({ page }) => {
                await page.evaluate(() => {
                    $.setHtml(document.body,
                        '<form id="lifecycle-form"><label for="lifecycle-input">Label</label>' +
                        '<input id="lifecycle-input" tabindex="7" aria-hidden="false" aria-describedby="hint" type="text"></form>',
                    );
                    window.resetCalls = 0;
                    $.addEvent('#lifecycle-form', 'reset.ui.authcodeinput', () => window.resetCalls++);
                });
            });

            for (const ariaHidden of [null, 'false', 'true']) {
                test(`restores original aria-hidden ${ariaHidden ?? 'absence'} after a refresh failure`, async ({ page }) => {
                    expect(await page.evaluate((ariaHidden) => {
                        const node = $.findOne('#lifecycle-input');
                        if (ariaHidden === null) {
                            $.removeAttribute(node, 'aria-hidden');
                        } else {
                            $.setAttribute(node, 'aria-hidden', ariaHidden);
                        }

                        let hiddenDuringFailure;
                        class FailingAuthCodeInput extends UI.AuthCodeInput {
                            getValue() {
                                hiddenDuringFailure = $.getAttribute(this.node, 'aria-hidden');
                                throw new Error('Value failed');
                            }
                        }

                        try {
                            FailingAuthCodeInput.init(node);
                        } catch (error) {
                            return {
                                message: error.message,
                                hiddenDuringFailure,
                                restored: $.getAttribute(node, 'aria-hidden'),
                                registered: $.hasData(node, 'authcodeinput'),
                                containers: $.find('.d-flex').length,
                            };
                        }
                    }, ariaHidden)).toEqual({
                        message: 'Value failed',
                        hiddenDuringFailure: 'true',
                        restored: ariaHidden,
                        registered: false,
                        containers: 0,
                    });
                });
            }

            test('rolls back an invalid regex', async ({ page }) => {
                await expect(page.evaluate(() =>
                    UI.AuthCodeInput.init($.findOne('#lifecycle-input'), { regExp: '[' }),
                )).rejects.toThrow();

                expect(await page.evaluate(() => $.hasData('#lifecycle-input', 'authcodeinput'))).toBe(false);
                await expect(page.locator('#lifecycle-input')).not.toHaveClass(/\bvisually-hidden\b/);
                await expect(page.locator('#lifecycle-input')).toHaveAttribute('tabindex', '7');
                await expect(page.locator('#lifecycle-input')).toHaveAttribute('aria-hidden', 'false');
                await expect(page.locator('#lifecycle-input')).toHaveAttribute('aria-describedby', 'hint');
                await expect(page.locator('#lifecycle-form > label')).not.toHaveAttribute('id');
                await expect(page.locator('#lifecycle-form > *')).toHaveCount(2);

                await page.evaluate(() => $.triggerEvent('#lifecycle-form', 'reset.ui.authcodeinput'));
                expect(await page.evaluate(() => window.resetCalls)).toBe(1);

                expect(await page.evaluate(() => {
                    const node = $.findOne('#lifecycle-input');
                    const instance = UI.AuthCodeInput.init(node);
                    return $.getData(node, 'authcodeinput') === instance;
                })).toBe(true);
            });

            test('rolls back a label callback failure', async ({ page }) => {
                await expect(page.evaluate(() =>
                    UI.AuthCodeInput.init($.findOne('#lifecycle-input'), { getAriaLabel: () => {
                        throw new Error('Label failed');
                    } }),
                )).rejects.toThrow();

                expect(await page.evaluate(() => $.hasData('#lifecycle-input', 'authcodeinput'))).toBe(false);
                await expect(page.locator('#lifecycle-input')).not.toHaveClass(/\bvisually-hidden\b/);
                await expect(page.locator('#lifecycle-input')).toHaveAttribute('tabindex', '7');
                await expect(page.locator('#lifecycle-input')).toHaveAttribute('aria-hidden', 'false');
                await expect(page.locator('#lifecycle-input')).toHaveAttribute('aria-describedby', 'hint');
                await expect(page.locator('#lifecycle-form > label')).not.toHaveAttribute('id');
                await expect(page.locator('#lifecycle-form > *')).toHaveCount(2);

                await page.evaluate(() => $.triggerEvent('#lifecycle-form', 'reset.ui.authcodeinput'));
                expect(await page.evaluate(() => window.resetCalls)).toBe(1);

                expect(await page.evaluate(() => {
                    const node = $.findOne('#lifecycle-input');
                    const instance = UI.AuthCodeInput.init(node);
                    return $.getData(node, 'authcodeinput') === instance;
                })).toBe(true);
            });
        });
    });

    test.describe('#dispose', () => {
        for (const { name, dispose } of [
            { name: 'class', dispose: ({ instance }) => instance.dispose() },
            { name: 'QuerySet', dispose: () => $('#auth').authcodeinput('dispose') },
        ]) {
            test(`removes the AuthCodeInput and restores the original input (${name})`, async ({ page }) => {
                const state = await page.evaluateHandle(() => {
                    $.setHtml(document.body, '<input class="existing" id="auth" tabindex="4">');
                    const auth = $.findOne('#auth');
                    const instance = UI.AuthCodeInput.init(auth);
                    const container = auth.previousElementSibling;
                    $.addClass(auth, 'runtime');
                    return { instance, container };
                });
                await page.evaluate(dispose, state);

                expect(await state.evaluate(({ instance, container }) => ({
                    connected: container.isConnected,
                    registered: $.hasData('#auth', 'authcodeinput'),
                    node: instance.node,
                    options: instance.options,
                }))).toEqual({ connected: false, registered: false, node: null, options: null });
                await expect(page.locator('#auth')).toHaveClass('existing runtime');
                await expect(page.locator('#auth')).toHaveAttribute('tabindex', '4');
                await expect(page.locator('.d-flex')).toHaveCount(0);
            });
        }

        test('restores existing hidden and absent tabindex state', async ({ page }) => {
            await page.evaluate(() => {
                $.setHtml(document.body, '<input class="visually-hidden existing" id="auth">');
                const auth = $.findOne('#auth');
                UI.AuthCodeInput.init(auth).dispose();
            });

            const auth = page.locator('#auth');
            await expect(auth).toHaveClass('visually-hidden existing');
            await expect(auth).not.toHaveAttribute('tabindex');
        });

        for (const ariaHidden of [null, 'false', 'true']) {
            test(`restores original aria-hidden ${ariaHidden ?? 'absence'} after disposal`, async ({ page }) => {
                await page.evaluate((ariaHidden) => {
                    const node = $.findOne('#auth');
                    if (ariaHidden !== null) {
                        $.setAttribute(node, 'aria-hidden', ariaHidden);
                    }
                    UI.AuthCodeInput.init(node);
                }, ariaHidden);

                const auth = page.locator('#auth');
                await expect(auth).toHaveAttribute('aria-hidden', 'true');
                await expect(page.getByRole('textbox')).toHaveCount(7);
                await expect(page.locator('.d-flex').getByRole('textbox')).toHaveCount(6);

                await page.evaluate(() => $.getData('#auth', 'authcodeinput').dispose());

                if (ariaHidden === null) {
                    await expect(auth).not.toHaveAttribute('aria-hidden');
                } else {
                    await expect(auth).toHaveAttribute('aria-hidden', ariaHidden);
                }
            });
        }

        test('preserves consumer change listeners registered before and after initialization', async ({ page }) => {
            const events = await page.evaluate(() => {
                const node = $.findOne('#auth');
                const events = [];
                $.addEvent(node, 'change.ui.authcodeinput', (event) => events.push(`before:${event.type}`));

                const instance = UI.AuthCodeInput.init(node);
                $.addEvent(node, 'change.ui.authcodeinput', (event) => events.push(`after:${event.type}`));

                instance.dispose();
                instance.dispose();
                $.triggerEvent(node, 'change.ui.authcodeinput');

                return events;
            });

            expect(events).toEqual(['before:change', 'after:change']);
        });

        test('ignores repeated disposal after reinitialization', async ({ page }) => {
            expect(await page.evaluate(() => {
                const node = $.findOne('#auth');
                const first = UI.AuthCodeInput.init(node);
                first.dispose();
                first.dispose();
                const second = UI.AuthCodeInput.init(node);
                first.dispose();
                return $.getData(node, 'authcodeinput') === second;
            })).toBe(true);
        });

        test('removes the AuthCodeInput when the original input is removed', async ({ page }) => {
            expect(await page.evaluate(() => {
                const auth = $.findOne('#auth');
                const authCodeInput = UI.AuthCodeInput.init(auth);
                const container = $.prev(auth).shift();
                $.remove(auth);
                return {
                    containerConnected: container.isConnected,
                    inputConnected: auth.isConnected,
                    node: authCodeInput.node,
                    options: authCodeInput.options,
                };
            })).toEqual({ containerConnected: false, inputConnected: false, node: null, options: null });

            await expect(page.locator('#auth')).toHaveCount(0);
            await expect(page.locator('.d-flex')).toHaveCount(0);
        });

        test('stops native synchronization after disposal with pending mutations', async ({ page }) => {
            expect(await page.evaluate(async () => {
                $.setHtml(document.body, '<fieldset id="fieldset"><input id="auth"></fieldset>');
                const auth = $.findOne('#auth');
                const instance = UI.AuthCodeInput.init(auth);
                const inputs = $.find('input', $.prev(auth).shift());
                $.setProperty(auth, { disabled: true, required: true, readOnly: true });
                $.setAttribute(auth, { 'aria-invalid': 'true' });
                instance.dispose();
                $.setProperty('#fieldset', 'disabled', true);
                $.setValue(auth, 'abc123');
                $.triggerEvent(auth, 'input');
                $.triggerEvent(auth, 'change');
                await new Promise((resolve) => setTimeout(resolve, 0));
                return {
                    value: $.getValue(auth),
                    untouched: inputs.every((input) =>
                        !input.disabled && !input.required && !input.readOnly &&
                        $.getAttribute(input, 'aria-invalid') === null,
                    ),
                };
            })).toEqual({ value: 'abc123', untouched: true });
        });

        test.describe('disposal in a change listener', () => {
            for (const { name, initial, action, expected } of [
                { name: 'typing', initial: '12', action: (inputs) => inputs.last().press('3'), expected: '123' },
                { name: 'backspace on a filled input', initial: '123', action: (inputs) => inputs.last().press('Backspace'), expected: '12' },
                { name: 'backspace on an empty input', initial: '12', action: (inputs) => inputs.last().press('Backspace'), expected: '1' },
                {
                    name: 'autofill',
                    initial: '',
                    expected: '123',
                    action: (inputs) => inputs.first().evaluate((input) => {
                        $.setValue(input, '123');
                        input.dispatchEvent(new Event('input', { bubbles: true }));
                    }),
                },
                {
                    name: 'paste',
                    initial: '',
                    expected: '123',
                    action: (inputs) => inputs.first().evaluate((input) => {
                        const event = new ClipboardEvent('paste', {
                            bubbles: true,
                            cancelable: true,
                        });
                        // Firefox leaves DataTransfer-backed synthetic paste events empty.
                        Object.defineProperty(event, 'clipboardData', {
                            value: { getData: () => '123' },
                        });
                        input.dispatchEvent(event);
                    }),
                },
            ]) {
                test(`can dispose during ${name}`, async ({ page }) => {
                    await page.evaluate((initial) => {
                        $.setHtml(document.body, '<form id="form"><input id="auth"></form>');
                        window.authCodeInputEvents = { changes: 0, submits: 0 };
                        $.findOne('#form').addEventListener('submit', (event) => {
                            event.preventDefault();
                            window.authCodeInputEvents.submits++;
                        });
                        $.addEvent('#auth', 'change.ui.authcodeinput', () => window.authCodeInputEvents.changes++);
                        const auth = $.findOne('#auth');
                        $.setValue(auth, initial);
                        const instance = UI.AuthCodeInput.init(auth, { autoSubmit: true, length: 3 });
                        $.addEvent(auth, 'change.ui.authcodeinput', () => instance.dispose());
                    }, initial);
                    await action(page.locator('.d-flex input'));

                    await expect(page.locator('.d-flex')).toHaveCount(0);
                    await expect(page.locator('#auth')).toHaveValue(expected);
                    expect(await page.evaluate(() => window.authCodeInputEvents)).toEqual({ changes: 1, submits: 0 });
                });
            }
        });
    });

    test.describe('#clear', () => {
        for (const { name, clear } of [
            { name: 'class', clear: () => $.getData('#auth', 'authcodeinput').clear() },
            { name: 'QuerySet', clear: () => $('#auth').authcodeinput('clear') },
        ]) {
            test(`clears the value (${name})`, async ({ page }) => {
                await page.evaluate(() => {
                    UI.AuthCodeInput.init($.findOne('#auth')).setValue('987654');
                });
                await page.evaluate(clear);

                await expect(page.locator('#auth')).toHaveValue('');
                const inputs = page.locator('.d-flex input');
                await expect(inputs).toHaveCount(6);
                for (let index = 0; index < 6; index++) {
                    await expect(inputs.nth(index)).toHaveValue('');
                }
            });
        }
    });

    for (const method of ['disable', 'enable']) {
        test.describe(`#${method}`, () => {
            for (const { name, update } of [
                { name: 'class', update: (method) => $.getData('#auth', 'authcodeinput')[method]() },
                { name: 'QuerySet', update: (method) => $('#auth').authcodeinput(method) },
            ]) {
                test(`${method}s the AuthCodeInput (${name})`, async ({ page }) => {
                    await page.evaluate((method) => {
                        const instance = UI.AuthCodeInput.init($.findOne('#auth'));
                        if (method === 'enable') {
                            instance.disable();
                        }
                    }, method);
                    await page.evaluate(update, method);

                    const enabled = method === 'enable';
                    await expect(page.locator('#auth')).toBeEnabled({ enabled });
                    const inputs = page.locator('.d-flex input');
                    await expect(inputs).toHaveCount(6);
                    for (let index = 0; index < 6; index++) {
                        await expect(inputs.nth(index)).toBeEnabled({ enabled });
                    }
                });
            }
        });
    }

    test.describe('#getValue', () => {
        for (const { name, getValue } of [
            { name: 'class', getValue: () => $.getData('#auth', 'authcodeinput').getValue() },
            { name: 'QuerySet', getValue: () => $('#auth').authcodeinput('getValue') },
        ]) {
            test(`gets the value (${name})`, async ({ page }) => {
                await page.evaluate(() => {
                    UI.AuthCodeInput.init($.findOne('#auth')).setValue('1234');
                });

                expect(await page.evaluate(getValue)).toBe('1234');
            });
        }
    });

    test.describe('#setValue', () => {
        for (const { name, setValue } of [
            { name: 'class', setValue: (value) => $.getData('#auth', 'authcodeinput').setValue(value) },
            { name: 'QuerySet', setValue: (value) => $('#auth').authcodeinput('setValue', value) },
        ]) {
            test(`sets the value (${name})`, async ({ page }) => {
                await page.evaluate(() => {
                    UI.AuthCodeInput.init($.findOne('#auth')).setValue('987654');
                });
                await page.evaluate(setValue, '1234');

                await expect(page.locator('#auth')).toHaveValue('1234');
                const inputs = page.locator('.d-flex input');
                await expect(inputs).toHaveCount(6);
                for (let index = 0; index < 6; index++) {
                    await expect(inputs.nth(index)).toHaveValue('1234'[index] || '');
                }
            });
        }

        for (const { name, value, expected, length } of [
            { name: 'filters', value: 'a1b2c3', expected: '123', length: 6 },
            { name: 'truncates', value: '123456', expected: '123', length: 3 },
        ]) {
            test(`${name} the value`, async ({ page }) => {
                await page.evaluate(({ value, length }) => {
                    UI.AuthCodeInput.init($.findOne('#auth'), { length }).setValue(value);
                }, { value, length });

                await expect(page.locator('#auth')).toHaveValue(expected);
                const inputs = page.locator('.d-flex input');
                await expect(inputs).toHaveCount(length);
                for (let index = 0; index < length; index++) {
                    await expect(inputs.nth(index)).toHaveValue(expected[index] || '');
                }
            });
        }
    });
});
