import { describe, expect, it } from 'vitest';
import { Held } from '../src/core/input';
import { KEYS } from '../src/content/controls';

describe('what is held down', () => {
  it('lets go of every key when Command comes up, because macOS does not tell of the others', () => {
    const h = new Held();
    h.press('KeyW');
    h.press('Mouse2');
    h.lift('MetaLeft');
    expect([h.has('KeyW'), h.has('Mouse2')]).toEqual([false, true]);
  });
  it('believes the mouse about its buttons, whatever the last release was called', () => {
    const h = new Held();
    h.press('Mouse2');
    h.lift('Mouse0');
    expect(h.has('Mouse2')).toBe(true);
    h.buttons(0);
    expect(h.has('Mouse2')).toBe(false);
    h.press('Mouse0');
    h.press('Mouse2');
    h.buttons(2);
    expect([h.has('Mouse0'), h.has('Mouse2')]).toEqual([false, true]);
  });
  it('drops a key that was repeated and then fell silent', () => {
    const h = new Held();
    h.press('KeyW', 0);
    h.again('KeyW', 500);
    h.again('KeyW', 530);
    h.tick(1500);
    expect(h.has('KeyW')).toBe(true);
    h.tick(2100);
    expect(h.has('KeyW')).toBe(false);
  });
  it('keeps a key that never repeats, and one whose repeating another key ended', () => {
    const h = new Held();
    h.press('KeyW', 0);
    h.tick(60000);
    expect(h.has('KeyW')).toBe(true);
    h.again('KeyW', 60100);
    h.press('ShiftLeft', 60200);
    h.tick(90000);
    expect(h.has('KeyW')).toBe(true);
    h.lift('ShiftLeft');
    h.tick(99000);
    expect(h.has('KeyW')).toBe(true);
  });
  it('comes back when the system says the key is down after all', () => {
    const h = new Held();
    h.press('KeyW', 0);
    h.again('KeyW', 100);
    h.tick(5000);
    h.again('KeyW', 5100);
    expect(h.has('KeyW')).toBe(true);
  });
});

describe('the keys', () => {
  it('give every key one meaning', () => {
    const all = Object.values(KEYS).flat();
    expect(new Set(all).size).toBe(all.length);
  });
  it('can do everything without a mouse', () => {
    for (const a of ['light', 'heavy', 'block', 'lock', 'lookLeft', 'lookRight', 'lookUp', 'lookDown'] as const) expect(KEYS[a].some((k) => !k.startsWith('Mouse') && !k.startsWith('Wheel')), a).toBe(true);
  });
});
