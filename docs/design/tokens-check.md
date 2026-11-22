# Design vs `src/styles/tokens.css`

Checked on every exported prototype and every icon sheet: all `#rrggbb` colours and all `font-family` values.

## Result

- 16 of the 39 colours used in the prototypes match a value in `tokens.css`.
- 23 colours are not in `tokens.css`. They are listed below, with the use count.
- Fonts: Bungee and Archivo are tokens. `JetBrains Mono` is used 318 times (prices, codes and times in the console) and is **not** a token in `tokens.css`.
- Nothing was changed in `tokens.css`: it is the frontend agent's source of truth and the design owner should decide which side moves.

## Night theme differs from the design system file

The design system (`ds/barpraza/tokens.json` in the design artifact) and `tokens.css` disagree on the night values:

| Token | Design file | `tokens.css` |
| --- | --- | --- |
| paper | `#1C1A17` | `#151412` |
| paper-deep | `#262320` | `#221E1B` |
| ink | `#E9E1D3` | `#EFE7D8` |
| band | `#0F0E0C` | `#0C0B09` |
| block shadow | `#000000` | orange `#E8892B` |

The console prototypes follow the design file (`#0F0E0C`, `#262320`).

## Colours in the prototypes with no token

| Colour | Uses | Where it appears |
| --- | --- | --- |
| `#f4d9b8` | 1145 | tint on dark surfaces |
| `#0f0e0c` | 614 | night band (see table above) |
| `#262320` | 249 | night paper-deep (see table above) |
| `#2f4a5a` | 218 | blue-grey state colour |
| `#e4daca` | 190 | light surface tint |
| `#211e1b` | 83 | console surface |
| `#3a3127` | 28 | console border |
| `#c9b79b` | 26 | muted tan |
| `#f2d7d2` | 25 | error tint |
| `#161412` | 15 | console background |
| `#f2d3cc` | 14 | error tint |
| `#dce3bf` | 14 | success tint |
| `#f5f0e6` | 14 | light surface |
| `#3a352f` | 10 | border |
| `#7e241b` | 10 | dark error |
| `#ea4335`, `#4285f4`, `#fbbc05`, `#34a853` | 7 each | Google sign-in logo (brand colours, not tokens) |
| `#ffffff` | 2 | white |
| `#b8ae9c` | 1 | muted text on dark |
| `#f7f3ea`, `#f4f1ec` | 1 each | light surfaces |

Open decision for the engineer or the design owner: add the repeated ones as tokens (the first ten cover almost every use) or change the design to use existing tokens. Until then, frontend agents should not invent token names for them.
