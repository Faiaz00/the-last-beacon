import type { PlaceId } from './places';

/** Small drawings for the weapon wheel, the bag and the map. */
export const GLYPHS = {
  sword: [
    '         /',
    '       / ',
    '     /   ',
    '   \\/    ',
    '  //\\    ',
    ' //      ',
  ],
  daggers: [
    ' /    \\ ',
    '/|    |\\',
    '||    ||',
    '-+    +-',
    ' |    | ',
  ],
  nunchucks: [
    '  o~~~o ',
    ' /     |',
    '||     |',
    '||     |',
    '||     |',
  ],
  riceBall: [
    '   /\\   ',
    '  /::\\  ',
    ' /::::\\ ',
    '/:|##|:\\',
    '\\_|##|_/',
  ],
  gourd: [
    '   ii   ',
    '  (  )  ',
    '   )(   ',
    '  /  \\  ',
    '  \\__/  ',
  ],
  salve: [
    '  ____  ',
    ' (____) ',
    ' |%  %| ',
    ' | %% | ',
    ' \\____/ ',
  ],
  armour: [
    ' _/~~\\_ ',
    '[##||##]',
    ' |====| ',
    ' |====| ',
    ' /#/\\#\\ ',
  ],
  shield: [
    '  ____  ',
    ' /####\\ ',
    '|##()##|',
    '|##()##|',
    ' \\####/ ',
  ],
} as const;

/** What a place is, at a glance. Smoke, water and grass in them move while the map is open. */
export const SIGHTS: Record<PlaceId, readonly string[]> = {
  yard: [
    '\\       /',
    ' \\\\   // ',
    '   \\X/   ',
    '  //X\\\\  ',
    ' o/   \\o ',
  ],
  village: [
    '     )   ',
    '    (    ',
    '  /^^^\\  ',
    ' /_____\\ ',
    ' |_[]__| ',
  ],
  river: [
    '    ,    ',
    '  \\_|_/  ',
    ' <__|__> ',
    '    |    ',
    '~-~-~-~-~',
  ],
  ridge: [
    '    /\\   ',
    '   /  \\/\\',
    '  / ^  \\ ',
    ' /    ^ \\',
    '|/|/|/|/|',
  ],
  shallows: [
    '   .--.  ',
    '  (  (   ',
    "   '--'  ",
    '-~-~-~-~-',
    ' ~-~-~-~ ',
  ],
  bamboo: [
    ' ||  | / ',
    ' H|\\ |/  ',
    ' || \\H   ',
    ' |H  | \\ ',
    ' ||  H  \\',
  ],
  cape: [
    '    )    ',
    '   ) (   ',
    '  ( ) )  ',
    ' (  (  ) ',
    '  \\_)_/  ',
  ],
  beacon: [
    '   (*)   ',
    '  \\###/  ',
    '   |X|   ',
    '   |X|   ',
    '  /_X_\\  ',
  ],
};
