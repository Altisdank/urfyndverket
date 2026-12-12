# Urfyndverket

Hemsida för Urfyndverket – begagnade klockor och teknikprylar.

## Lägga till en vara
1. Ladda upp bilden i mappen `bilder/` (t.ex. `bilder/seiko.jpg`). Små filer, max ca 500 KB.
2. Öppna `lager.json`, klicka på pennan och lägg till en vara. Kopiera formatet från `lager-exempel.json`.
3. Tryck **Commit changes**. Sidan uppdateras inom någon minut.

Fält:
- `kategori`: `Klocka` eller `Teknik`
- `typ`: för klockor `Automatiskt`, `Kvarts`, `Mekaniskt (handuppdraget)` eller `Smartklocka`. För teknik fritt, t.ex. `Kamera`.
- `skick`: 1–5
- `pris`: bara siffror, i kronor
- `bild`: sökväg som `bilder/namn.jpg`, eller tom `""`

Ta bort en vara genom att radera dess block i `lager.json`. Tomt lager = `[]`.

## Filer
- `index.html` – sidan och all stil.
- `scen.js` – bakgrunden: den stora mässingspendeln, kugghjulen och värmeljusen, ritade med kod. Rörelsen följer scrollen.
- `butik.js` – läser `lager.json` och sköter filtren och verkstadslappen.
- `lager.json` – lagret. `lager-exempel.json` visar formatet.

## Egen domän
När urfyndverket.se är köpt: Settings → Pages → Custom domain → `urfyndverket.se`, och peka domänens DNS mot GitHub Pages.
