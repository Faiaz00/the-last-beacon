# Visual reference

**Source:** a work-in-progress clip of *Dokkaebi*, an ASCII game by ztryfu, chosen by the user.
https://www.instagram.com/reel/DhZ1ljjIj03/

It is a reference for **technique only**. That game's designs belong to its maker: no glowing round hat or head, no lightning crown, no white-coated figure, no chain of hat-and-coat afterimages.

## What it does well

| Seen in the clip | Why it works | Use here |
|---|---|---|
| Letters on the figure follow the body. Rows curve around the coat and get narrower as the surface turns away | The strongest 3D cue in the clip. Letters move with the body instead of crawling over it | Yes, see decision 16 |
| Grass and pine needles are thousands of separate angled strokes, not grid cells | Reads as real grass and moves naturally | Yes, using real `/` `\` `'` `,` and vertical bar characters |
| Stones and paving use upright rows of text on a grid: `8 $ # a o` for stone, `< = > + ~` for paving | Flat, calm texture that contrasts with the figure. Materials are easy to tell apart | Yes, this is the planned grid pass |
| Character size varies: tiny on the figure, large on stones and water rings | Detail goes where the eye should look | Yes |
| Thin dashed outlines on stones and the figure | Shapes stay clear in the dark | Yes, matches decision 1 |
| Near-black background, one bright figure, one accent colour | The player is never lost | At night. Day scenes keep the palettes in SPEC 4.9 |
| The light the figure carries tints the grass around it | Ties figure and world together | Yes, for lanterns, fire and the beacon |
| Broken, stretched reflection in the pond, and rings made of letters | Water is recognisable with very little drawn | Yes, plus the visible current the spec requires |
| After a blink, filled copies fade to bare outlines in about half a second | Fast movement stays readable | The principle only. Our trails follow the blade |

## Where this game differs

- **Camera:** the clip mostly looks down from high up. Ours stays behind Toma, as SPEC 5.1 requires, so depth, horizon and distance fading matter much more.
- **Light:** the clip shows almost no cast shadows. Ours needs them everywhere.
- **Colour:** the clip is close to black and white with yellow. Ours has a palette for each place.
- **Motion:** the clip is mostly still apart from the figure and grass. Ours must pass the motion test.
