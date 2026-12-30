import { OPTIONS, OPTION_NAMES, type OptionName } from '../content/settings';

const KEY = 'the-last-beacon-settings';
type Values = Record<OptionName, number>;

export const range = (n: OptionName): [number, number] => {
  const o = OPTIONS[n];
  return o.names ? [0, o.names.length - 1] : o.most !== undefined ? [o.least ?? 0, o.most] : [0, 1];
};

/** What he set to his liking. Kept apart from the journey, so beginning again leaves it alone. */
export class Settings {
  readonly now = Object.fromEntries(OPTION_NAMES.map((n) => [n, OPTIONS[n].start])) as Values;
  /** Called after every change. */
  changed: () => void = () => undefined;

  constructor(private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null) {
    try {
      const old = JSON.parse(store?.getItem(KEY) ?? '{}') as (Partial<Values> & { since?: number }) | null;
      // A key beside two others used to switch the sound off, mostly by accident. That is not kept.
      if (old && old.since === undefined) delete old.sound;
      for (const n of OPTION_NAMES) if (typeof old?.[n] === 'number') this.now[n] = this.fit(n, old[n]);
    } catch {
      // Something unreadable was kept. What it is set to at first will do.
    }
  }

  private fit(n: OptionName, v: number): number {
    const [least, most] = range(n);
    return Number.isFinite(v) ? Math.min(most, Math.max(least, Math.round(v))) : OPTIONS[n].start;
  }

  /** True when something is different now. */
  set(n: OptionName, v: number): boolean {
    const next = this.fit(n, v);
    if (next === this.now[n]) return false;
    this.now[n] = next;
    this.keep();
    return true;
  }

  /** One step on a scale, or the next choice. */
  step(n: OptionName, by: number): boolean {
    const [least, most] = range(n);
    const scale = OPTIONS[n].most !== undefined;
    return this.set(n, scale ? this.now[n] + by : least + ((this.now[n] - least + by + most - least + 1) % (most - least + 1)));
  }

  reset(): void {
    for (const n of OPTION_NAMES) this.now[n] = OPTIONS[n].start;
    this.keep();
  }

  private keep(): void {
    try {
      this.store?.setItem(KEY, JSON.stringify({ ...this.now, since: 2 }));
    } catch {
      // No room or no permission. It still counts until the page is closed.
    }
    this.changed();
  }
}
