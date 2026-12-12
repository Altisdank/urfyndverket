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
- `scen.js` – bakgrunden: den stora mässingspendeln, kugghjulen och värmeljusen, ritade med kod. Rörelsen följer scrollen i ett lugnt tempo. Högsta farten ställs med `PACE` överst i filen.
- `butik.js` – läser `lager.json`, sköter filtren och skickar verkstadslappen.
- `lager.json` – lagret. `lager-exempel.json` visar formatet.

## Verkstadslappen
Lappen skickas med tjänsten Web3Forms, direkt från besökarens webbläsare till butikens e-post.

- Nyckeln står i `index.html`, i det dolda fältet `access_key`. Den får synas öppet.
- Tomt värde = lappen visas som stängd ("Verkstadslappen öppnar snart.").
- Byta adress: hämta en ny nyckel på web3forms.com med den nya adressen och byt ut värdet.
- Gratisnivån räcker till 250 lappar i månaden och tar inte emot bilder. Bilder skickar kunden som svar på ditt mejl.

## Egen domän
När urfyndverket.se är köpt: Settings → Pages → Custom domain → `urfyndverket.se`, och peka domänens DNS mot GitHub Pages.
