# Vier4M3

Ein Strategiespiel im Browser: Bring vier Steine in eine Reihe. Spiele lokal am selben Gerät oder gegen den Computer. Kein Konto, kein Spielserver, keine externen Skripte oder Dienste.

- **Live:** [Vier4M3](https://4m3projects.github.io/vier4m3/)
- **Hilfe:** Über das Fragezeichen oder direkt mit `?hilfe=1`; Inhalte in `docs/help/topics.json`.
- **Lokal testen:** `python3 -m http.server 8000`, dann im Browser `http://localhost:8000/` öffnen. `node --test rules.test.js` testet Spielregeln und Computerzüge.
- **Veröffentlichung:** GitHub Actions führt auf Pull Requests den Test aus und veröffentlicht Änderungen auf `main` als GitHub-Pages-Site. Die kopierten Dateien sind in `.github/workflows/pages.yml` aufgelistet.
- **Spielstärke:** Die Stufen 1 bis 5 suchen mit 0 %, 25 %, 50 %, 75 % oder 100 % Wahrscheinlichkeit nach einem starken Zug; sonst wird eine erlaubte Spalte gleichmäßig zufällig gewählt. Stufe 5 verwendet eine zeitbegrenzte, stufenweise vertiefte Suche. Sie ist nicht als perfekt gelöstes Spiel für alle Stellungen zu verstehen.
- **Struktur:** `rules.js` enthält die Spielregeln und parametrische Feldgrößen, `computer.js` die Suche im Web Worker und `game.js` die Oberfläche. Die erste Version bietet ein 7 × 6-Feld mit Viererreihen.

Das Spiel ist eine eigenständige Umsetzung des Spielprinzips mit eigenen Texten, Code und Oberflächenelementen. Es ist kein offizielles Produkt von Hasbro.
