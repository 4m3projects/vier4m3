# Vier4M3

Ein Strategiespiel im Browser: Bring vier Steine in eine Reihe. Spiele lokal am selben Gerät oder gegen den Computer. Kein Konto, kein Spielserver, keine externen Skripte oder Dienste.

- **Live:** [Vier4M3](https://4m3projects.github.io/vier4m3/)
- **Hilfe:** Über das Fragezeichen oder direkt mit `?hilfe=1`; Inhalte in `docs/help/topics.json`.
- **Lokal testen:** `python3 -m http.server 8000`, dann im Browser `http://localhost:8000/` öffnen. `node --test rules.test.js` testet Spielregeln und Computerzüge.
- **Veröffentlichung:** GitHub Actions führt auf Pull Requests den Test aus und veröffentlicht Änderungen auf `main` als GitHub-Pages-Site. Die kopierten Dateien sind in `.github/workflows/pages.yml` aufgelistet.
- **Varianten:** Klassisch oder mit 180°-Drehung. Nach einer sofortigen Viererreihe wird nicht mehr gedreht. Sonst wartet das Spielfeld nach jedem Wurf (auch durch den Computer) auf „Brett drehen“. Erst daraufhin fallen alle Steine wieder nach unten; danach zählt jede Gewinnerfarbe. Zwei gleichzeitige Gewinnerfarben ergeben ein Unentschieden.
- **Bedienung:** Über „Letzten Zug zurück“ kannst du nach Bestätigung zurückgehen. Gegen den Computer werden der letzte eigene Zug und die bereits gespielte Antwort gemeinsam zurückgenommen. Spielmodus, Spielvariante, Startspieler-Auswahl, Schwierigkeit und die drei Farbpaletten werden lokal gespeichert. Beim Neuladen beginnt eine neue Partie mit den gespeicherten Einstellungen.
- **Spielstärke:** Die Stufen 1 bis 5 suchen mit 0 %, 25 %, 50 %, 75 % oder 100 % Wahrscheinlichkeit nach einem starken Zug; sonst wird eine erlaubte Spalte gleichmäßig zufällig gewählt. Stufe 5 verwendet eine zeitbegrenzte, stufenweise vertiefte Suche. Die Drehvariante bewertet die Stellungen vor und nach der Drehung und sucht im Web Worker vertieft weiter. Bei einem unvermeidbaren Verlust verzögert sie ihn möglichst und bevorzugt, bei gleicher Länge, die schwierigere Antwort. Sie ist nicht perfekt. Nach den aktuellen Drehregeln ohne Abräumen kann die startende Person mit richtiger Zugfolge ab jeder Anfangsspalte einen Gewinn im siebten Halbzug erzwingen.
- **Struktur:** `rules.js` enthält die Spielregeln und parametrische Feldgrößen, `computer.js` die Suche im Web Worker `rotation.js` die spezialisierte Drehsuche und `game.js` die Oberfläche. Beide Spielvarianten verwenden ein 7 × 6-Feld mit Viererreihen. Bei „Volle Reihen räumen“ bleiben volle horizontale Reihen markiert stehen, bis „Reihe räumen“ bzw. „Reihen räumen“ angeklickt wird; auf Wunsch gilt zusätzlich ein konfigurierbares Punkteziel. Vor einem Abräumen und nach jeder Bewegung der übrigen Steine haben Viererreihen Vorrang. Gegen den Computer werden auch Punkte, Reihenabräumen und die Kombination mit Drehung bei der Zugwahl vorausberechnet.

Das Spiel ist eine eigenständige Umsetzung des Spielprinzips mit eigenen Texten, Code und Oberflächenelementen. Es ist kein offizielles Produkt von Hasbro.

Gegen den Computer kann bei „Wer beginnt?“ auch der Computer den ersten Stein einwerfen. Die Spielerfarben werden nicht vertauscht. Ein Computer-Eröffnungszug bleibt bei Rücknahme deines ersten Zuges erhalten.
