/** Material ids are written into the geometry buffer and select a layer of the character lookup. */
export const Mat = {
  sky: 0,
  armour: 1,
  steel: 2,
  cloth: 3,
  straw: 4,
  skin: 5,
  hair: 6,
  wood: 7,
  roof: 8,
  rock: 9,
  bark: 10,
  leaves: 11,
  grass: 12,
  ground: 13,
  water: 14,
  snow: 15,
  fire: 16,
} as const;

export type MatId = (typeof Mat)[keyof typeof Mat];

export const LAYER_OUTLINE = 17;
export const LAYER_FULL = 18;
export const LAYER_FAR = 19;
export const LAYER_COUNT = 20;

const ALL = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');

/** Character families, indexed by layer. A space is added to every family by the lookup builder. */
export const FAMILIES: readonly string[] = [
  /* sky      */ ".:-~'`,",
  /* armour   */ '=HE#B-:',
  /* steel    */ '/\\!l|:',
  /* cloth    */ 'sS~cz-:8',
  /* straw    */ "/\\vYw,'",
  /* skin     */ '.:;o-',
  /* hair     */ "ftji,;'",
  /* wood     */ "Il!H|-:'",
  /* roof     */ 'uUnmw-.',
  /* rock     */ '%#0Q8o:.',
  /* bark     */ '=)(]|:;',
  /* leaves   */ '&8@%*:,',
  /* grass    */ "/\\,'v;^`",
  /* ground   */ '.,-_~:',
  /* water    */ '~-_=.',
  /* snow     */ '.\'*":',
  /* fire     */ '^*AMW',
  /* outline  */ '|/\\-_()\'",.[]^Lr7J;',
  /* full     */ ALL,
  /* far      */ '.:-\'`,',
];

/** Families for letters fixed to a surface, ordered from light to dense, eight steps each. */
export const SURFACE_RAMPS: readonly string[] = FAMILIES.map((family, id) => {
  const custom: Record<number, string> = {
    [Mat.armour]: '-=HHEEBB',
    [Mat.steel]: ':!l||/ll',
    [Mat.cloth]: '-~czssSS',
    [Mat.straw]: "',vvYYww",
    [Mat.skin]: '.:-;;ooo',
    [Mat.hair]: ',;ijttff',
    [Mat.wood]: '-!||lIIH',
    [Mat.rock]: '.:o0Q8%#',
  };
  return custom[id] ?? (family + family.slice(-1).repeat(8)).slice(0, 8);
});
