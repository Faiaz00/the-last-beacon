import type { TEXT_COLORS } from '../ui/textgrid';

type Color = keyof typeof TEXT_COLORS;

/** The three ways an enemy strikes, side by side. */
export const STRIKES: readonly { name: string; color: Color; mark: boolean; answer: string; lines: readonly string[] }[] = [
  { name: 'normal attack', color: 'paper', mark: false, answer: 'block, parry or dodge', lines: ['no mark over his head,', 'only a glint on the blade.', '', 'hold right mouse: blocked.', 'tap in time: parried, and', 'he is hurt by his own blow'] },
  { name: 'light attack', color: 'yellow', mark: true, answer: 'parry it', lines: ['a big yellow asterisk.', '', 'tap right mouse as the ring', 'closes: he is hurt more and', 'stunned for 3 seconds.', 'a block holds it too'] },
  { name: 'heavy attack', color: 'scarlet', mark: true, answer: 'dodge it', lines: ['a big red asterisk.', '', 'goes through every block', 'and every parry. dash away', 'with Q, sideways or', 'behind him'] },
];

export const LESSONS: readonly { title: string; lines: readonly string[] }[] = [
  { title: 'parry', lines: ['only the moment counts, not where he looks.', 'each one gives a part of the block back at once'] },
  { title: 'block', lines: ['turns to the enemy by itself while he walks.', 'too many blows break it, then it needs a few seconds. arrows can be blocked and parried too'] },
  { title: 'break them', lines: ['the blue bar is balance. empty, or stunned:', 'strike hard, or end it when the game says so'] },
];

export const ISLAND: readonly { title: string; lines: readonly string[] }[] = [
  { title: 'the way', lines: ['eleven places, joined by paths. walk to the edge of one to reach the next.', 'M shows all of them. mark one, and a blue light leads there.', 'where he has been before he can go at once, from the map'] },
  { title: 'the goal', lines: ['the story goes from place to place, one road at a time.', 'the list at the top left always says what comes next'] },
  { title: 'getting stronger', lines: ['everyone he beats carries coins. I opens the bag, Tab turns to the upgrades:', 'sharper weapons, better armour, a hand guard that holds longer, food.', 'the map tells how dangerous a place is. go there prepared'] },
  { title: 'staying alive', lines: ['R eats what is in the bag. without food one resolve closes a wound.', 'running, jumping and dashing cost breath. it returns when he slows down'] },
  { title: 'unseen', lines: ['C crouches. tall grass hides him. from behind and unseen,', 'one cut is worth three'] },
  { title: 'climbing', lines: ['E takes hold of rods, sills and edges. W S A D climb on, Space leaps, Q lets go.', 'E at a window goes in. left mouse strikes the man behind it, or below him'] },
  { title: 'chests', lines: ['each stands in its own light. pale and blue ones just open.', 'violet needs a bronze key, gold a gold one. leaders of groups carry them'] },
  { title: 'weapons', lines: ['the sword has three guards, G changes them, and each beats another enemy.', 'daggers are quick and quiet, nunchucks break balance. a bow lies in a gold chest:', 'right mouse aims, hold left to pull, let go. walk over arrows to take them back'] },
];
