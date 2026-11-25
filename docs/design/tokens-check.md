# Design vs `src/styles/tokens.css`

Checked on every exported prototype and every icon sheet: all `#rrggbb` colours and all `font-family` values.

## Result

- 16 of the 39 colours used in the prototypes match a value in `tokens.css`.
- 23 colours are not in `tokens.css`. They are listed below, with the use count.
- Fonts: Bungee and Archivo are tokens. `JetBrains Mono` is used 318 times (prices, codes and times in the console) and is **not** a token in `tokens.css`.
- Nothing was changed in `tokens.css`: it is the frontend agent's source of truth and the design owner should decide which side moves.

## Night theme differs from the design system file

The design system (`ds/barpraza/tokens.json` in the design artifact) and `tokens.css` disagree on the night values:

| Token        | Design file | `tokens.css`     |
| ------------ | ----------- | ---------------- |
| paper        | `#1C1A17`   | `#151412`        |
| paper-deep   | `#262320`   | `#221E1B`        |
| ink          | `#E9E1D3`   | `#EFE7D8`        |
| band         | `#0F0E0C`   | `#0C0B09`        |
| block shadow | `#000000`   | orange `#E8892B` |

The console prototypes follow the design file (`#0F0E0C`, `#262320`).

## Colours in the prototypes with no token

| Colour                                     | Uses   |
| ------------------------------------------ | ------ |
| `#f4d9b8`                                  | 1145   |
| `#0f0e0c`                                  | 614    |
| `#262320`                                  | 249    |
| `#2f4a5a`                                  | 218    |
| `#e4daca`                                  | 190    |
| `#211e1b`                                  | 83     |
| `#3a3127`                                  | 28     |
| `#c9b79b`                                  | 26     |
| `#f2d7d2`                                  | 25     |
| `#161412`                                  | 15     |
| `#f2d3cc`                                  | 14     |
| `#dce3bf`                                  | 14     |
| `#f5f0e6`                                  | 14     |
| `#3a352f`                                  | 10     |
| `#7e241b`                                  | 10     |
| `#ea4335`, `#4285f4`, `#fbbc05`, `#34a853` | 7 each |
| `#ffffff`                                  | 2      |
| `#b8ae9c`                                  | 1      |
| `#f7f3ea`, `#f4f1ec`                       | 1 each |

Open decision for the engineer or the design owner: add the repeated ones as tokens (the first ten cover almost every use) or change the design to use existing tokens. Until then, frontend agents should not invent token names for them.
