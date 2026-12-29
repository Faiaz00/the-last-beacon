import type { Fight } from './fight';

/** How one fight went for him, from the first blow to the last man. */
export class Tally {
  private hits = 0;
  private answered = 0;
  private lost = 0;
  private last: number;
  readonly off: () => void;

  constructor(private readonly fight: Fight) {
    this.last = fight.player.health;
    this.off = fight.events.on('blow', ({ to, outcome }) => {
      if (to !== fight.player) return;
      if (outcome === 'hit') this.hits++;
      else if (outcome !== 'block') this.answered++;
    });
  }

  /** Once per step: what he lost counts, not what he ate afterwards. */
  step(): void {
    const { health } = this.fight.player;
    this.lost += Math.max(0, this.last - health);
    this.last = health;
  }

  /** One stroke for standing, one for losing little, one for answering more than he took, one for not being touched. */
  strokes(): number {
    const { hits, answered, lost } = this;
    return 1 + (lost < this.fight.player.kind.health * 0.35 ? 1 : 0) + (hits === 0 || answered > hits ? 1 : 0) + (hits === 0 && lost === 0 ? 1 : 0);
  }

  clear(): void {
    this.hits = this.answered = this.lost = 0;
    this.last = this.fight.player.health;
  }
}
