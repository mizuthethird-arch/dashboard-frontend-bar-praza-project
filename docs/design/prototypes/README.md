# HTML prototypes

One `.dc.html` file per exported screen, grouped by area. Each file loads `./support.js` (a copy sits in each folder) and, for the sign-in screens, `login.dc.html` (in `auth/`).

To view them, serve this folder and open a file:

```
cd docs/design/prototypes
python3 -m http.server 8765
```

Then open `http://localhost:8765/panel/dash-resumen.dc.html`. Fonts come from Google Fonts, so a network is needed to see Bungee and Archivo.

Each file is the approved design as drawn, so copy and values here are the reference, not the source of truth for tokens: use `src/styles/tokens.css` (see `../tokens-check.md`).
