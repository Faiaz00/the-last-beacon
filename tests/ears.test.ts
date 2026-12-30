import { describe, expect, it } from 'vitest';
import { HELP } from '../src/content/keys';
import { Settings } from '../src/game/settings';
import { judge, OPEN } from '../src/combat/rules';

const store = (text: string | null): { text: string | null; getItem: () => string | null; setItem: (k: string, v: string) => void } => {
  const s = { text, getItem: () => s.text, setItem: (_: string, v: string) => void (s.text = v) };
  return s;
};

describe('the ears', () => {
  it('forgets a sound switched off by the old key, but keeps one switched off on purpose', () => {
    const s = store('{"sound":0,"music":3}');
    const old = new Settings(s);
    expect(old.now.sound).toBe(1);
    expect(old.now.music).toBe(3);
    old.set('sound', 0);
    expect(new Settings(s).now.sound).toBe(0);
  });
  it('has no key for it any more', () => {
    expect(HELP.flat().some((h) => h.keys.includes('N'))).toBe(false);
  });
});

describe('a blow against somebody who cannot parry', () => {
  it('lands, but a dash still saves him', () => {
    expect(judge('gold', OPEN)).toBe('hit');
    expect(judge('gold', { ...OPEN, safe: true, dodge: 6 })).toMatch(/odge/);
  });
});
