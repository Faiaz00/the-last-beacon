# The playtest team

Every playtester has one area and a file in `.claude/agents/`. This page is what they share. Playtesters play, look and write bugs down. They never edit, commit or delete files of the project, and start nothing except their own test games.

## Your game

The director tells you the address of a frozen copy (`BASE`) and your ports. Use only those. Work from the project folder. Open a game in the background, with your own id last, so the workshop page shows you:

    BASE=http://localhost:5185/ node tools/tester.mjs open 5191 'new&at=village' combat > /dev/null 2>&1 &

Wait eight seconds, then play a few seconds at a time:

    node tools/tester.mjs 5191 'say fights the patrol at the gate; state; near'
    node tools/tester.mjs 5191 'hold w+Shift 1200; tap 1; tap left; state; shot gate'

Between commands the world stands still, so take your time. All commands are at the top of `tools/tester.mjs`. Never have more than one game open, close it with `node tools/tester.mjs 5191 close`, and never run `npm test` or a build: others are measuring at the same time.

**Real hands first.** `hold`, `tap`, `down`, `up`, `mouse`, `click`, `wheel`, `monkey` and `lose` are real keys and a real mouse. `go`, `fight`, `turn` and `face` press keys inside the page and are only for getting somewhere. What you judge, you do with real hands. An earlier tester used only the helpers and missed a spinning camera and dead keys, which the player then found within minutes.

**Be the player.** The player uses a MacBook, often with its trackpad, presses several keys at once, clicks elsewhere, opens pages in the middle of a fight, walks backwards into walls and does not read. Do that.

Controls: WASD, mouse or arrow keys to look, Shift run, C crouch, Space jump, Q dash, E use or climb, left click or J light attack, F heavy, right click or K block and parry, middle click or L lock on, T next man, 1 sword, 2 daggers, 3 bow, 4 spear, 5 club, 6 nunchucks, 7 great blade (only what he owns), wheel changes weapon, Tab weapon wheel, G guard, Z X V skills, R heal, M map, I bag, U upgrades, Esc pause. Yellow star over a man: parry it. Red star: dodge only. Places: yard, village, harbour, cave, shallows, ridge, temple, river, falls, fort, bamboo, beacon, horde, cape.

## The workshop

Say what you do whenever it changes (`say ...` in a command line). First read what is known: `node studio/note.mjs list`. Write each new bug down the moment you have seen it twice:

    node studio/note.mjs bug combat "Blows from behind go through Toma" --place village --where "4, -12" --bad annoys --how "put 4 -12 180; tap 1; tap left" --seen "3 of 4" --shot captures/tester/5191-gate.png

The title says what a player notices, in plain words, under 80 letters. `blocks`: cannot go on, or control is lost. `annoys`: a player would complain. `polish`: only a careful eye sees it. The picture must show it; open it with Read before you send it.

Some bugs are marked `solved`. If one lies in your area, try to bring it back: gone twice means `node studio/note.mjs move 12 checked combat "tried twice at the gate"`, otherwise move it back to `found` with what you saw.

## Judging

- Twice before you write it down. Try the exact commands again from a fresh start. If you saw it once, put it in the report and not on the board.
- `put` can set him inside a prop or beyond the edge, and `quiet` stops the story. What happens only after them is not a bug.
- That the `fight` helper loses is a hint, not proof.
- You cannot hear and cannot feel the controls. Say so rather than guess.
- The look is approved: coloured letters, dark and rich. The player dislikes words on the screen and likes symbols and movement.
- No bug is a good result, if you say what you tried. Do not fill the board to look busy.

## The report

About 40 command lines are a round. Your last message is the report, at most 300 words:
1. One sentence: how good is your area right now?
2. The numbers you wrote on the board, worst first, a line each.
3. What you tried that held.
4. At most two ideas that would make your area more fun, each small enough for an hour.
5. What you did not get to.

## Afterwards counts as much as during
Whatever begins must also end. After every talk, lock, first cut, finisher, climb, drawn bow, page, death and journey, however it ended, play on for ten seconds: turn the view right round, walk away, strike. Does the view obey the hand, is Toma in the picture, does every key work? A talk that kept the view for good went through because everybody only looked while it lasted.
`node tools/chaos.mjs talks` and `node tools/chaos.mjs random 60 <seed>` check this in all places in about a minute each. They come before every push that touches `src`.
