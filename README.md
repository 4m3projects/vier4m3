# Vier4M3

Ein Strategiespiel im Browser: Bring drei, vier oder fünf Steine in eine Reihe. Spiele lokal am selben Gerät, gegen den Computer oder auf mehreren Geräten. Nur der ausdrücklich gewählte Online-Modus nutzt den eigenen Game4M3-Spielserver. Kein Konto und keine externen Skripte.

- **Live:** [Vier4M3](https://4m3projects.github.io/vier4m3/)
- **Hilfe:** Über das Fragezeichen oder direkt mit `?hilfe=1`; Inhalte in `docs/help/topics.json`.
- **Lokal testen:** `python3 -m http.server 8000`, dann im Browser `http://localhost:8000/` öffnen. `npm test` prüft alle Spielregeln, Computerzüge, Partielinks, Zugcodes, QR-Codes und den Offline-Build; `npm run check` prüft die Syntax aller Skripte und die Hilfedateien. Es werden keine Pakete installiert.
- **Veröffentlichung:** GitHub Actions führt auf Pull Requests den Test aus und veröffentlicht Änderungen auf `main` als GitHub-Pages-Site. Die kopierten Dateien sind in `.github/workflows/pages.yml` aufgelistet.
- **Varianten:** Klassisch oder mit 90°- beziehungsweise 180°-Drehung. Bei 90° stehen links und rechts zur Wahl; Breite und Höhe tauschen sich und das bestehende Brett fällt nach unten. Alternativ ist Drehung statt Wurf ein ganzer Zug ohne neuen Stein. Nach einer sofortigen Gewinnreihe wird nicht mehr gedreht. Sonst wartet das Spielfeld nach jedem Wurf (auch durch den Computer) auf „Brett drehen“. Erst daraufhin fallen alle Steine wieder nach unten; danach zählt jede Gewinnerfarbe. Zwei gleichzeitige Gewinnerfarben ergeben ein Unentschieden.
- **Bedienung:** Die Pfeile in der unteren Leiste nehmen Züge zurück oder stellen sie ohne erneutes Würfeln bzw. Suchen wieder her. Eine neue Aktion löscht den Vorwärtsverlauf. Gegen den Computer werden der letzte eigene Zug und die bereits gespielte Antwort gemeinsam zurückgenommen. Spielmodus, Spielvariante, Startspieler-Auswahl, Schwierigkeit und die drei Farbpaletten werden lokal gespeichert. Beim Neuladen beginnt eine neue Partie mit den gespeicherten Einstellungen.
- **Spielstärke:** Die Stufen 1 bis 5 suchen mit 0 %, 25 %, 50 %, 75 % oder 100 % Wahrscheinlichkeit nach einem starken Zug; sonst wird eine erlaubte Spalte gleichmäßig zufällig gewählt. Stufe 5 verwendet eine zeitbegrenzte, stufenweise vertiefte Suche. Die Drehvariante bewertet die Stellungen vor und nach der Drehung und sucht im Web Worker vertieft weiter. Bei einem unvermeidbaren Verlust verzögert sie ihn möglichst und bevorzugt, bei gleicher Länge, die schwierigere Antwort. Sie ist nicht perfekt. Bei vier Steinen und 180° nach jedem Wurf ohne Abräumen kann die startende Person mit richtiger Zugfolge ab jeder Anfangsspalte einen Gewinn im siebten Halbzug erzwingen.
- **Struktur:** `rules.js` enthält die Spielregeln und parametrische Feldgrößen, `computer.js` die Suche im Web Worker, `rotation.js` die spezialisierte Drehsuche und `game.js` die Oberfläche. Das Spielfeld startet mit 7 × 6 und kann bei einer 90°-Drehung auf 6 × 7 wechseln. Bei „Volle Reihen räumen“ bleiben volle horizontale Reihen markiert stehen, bis „Reihe räumen“ bzw. „Reihen räumen“ angeklickt wird; auf Wunsch gilt zusätzlich ein konfigurierbares Punkteziel. Vor einem Abräumen und nach jeder Bewegung der übrigen Steine haben Gewinnreihen der gewählten Länge Vorrang. Gegen den Computer werden auch Punkte, Reihenabräumen und die Kombination mit Drehung bei der Zugwahl vorausberechnet.

Das Spiel ist eine eigenständige Umsetzung des Spielprinzips mit eigenen Texten, Code und Oberflächenelementen. Es ist kein offizielles Produkt von Hasbro.

Gegen den Computer kann bei „Wer beginnt?“ auch der Computer den ersten Stein einwerfen. Die Spielerfarben werden nicht vertauscht. Ein Computer-Eröffnungszug bleibt bei Rücknahme deines ersten Zuges erhalten.

Die Offline-Datei enthält Oberfläche, Hilfetexte und Computerlogik. Sie lässt sich ohne Netz starten. „Teilen“ wählt in 2D und 3D standardmäßig die aktuelle Partie mit Spielstand und Spielregeln. Über „Nur das Spiel teilen“ gibt es weiterhin den allgemeinen Seitenlink. Auch Links aus der Offline-Datei führen zur öffentlichen Version. Für den gemeinsamen Einstieg steht „Spielstand fortsetzen“ zur Verfügung; die Offline-Datei hat eine vom Webauftritt getrennte Ablage, sofern der Browser sie unterstützt.

## 3D-Würfel

[Zum Würfelspiel](https://4m3projects.github.io/vier4m3/wuerfel.html). Die Kantenlänge ist von 3 bis 7 einstellbar; das Reihenziel von 3 bis 5 passt sich der Größe an. Entscheidend sind gerade Reihen einschließlich Ebenen- und Raumdiagonalen. Seitliches Ziehen ändert nur den Blickwinkel. In der Kippvariante fallen die Kugeln nach dem Kippen zur neuen Unterseite. Wähle 90° in eine von vier Richtungen oder 180° auf den Kopf. Die Drehregel bestimmt, ob du nach jedem nicht abschließenden Wurf kippst oder ob das Kippen einen Wurf ersetzt. Mit „Volle Ebenen räumen“ werden volle waagerechte Ebenen markiert und erst nach Bestätigung entfernt; die Ebenen darüber rutschen nach unten.

Die Würfelregeln und Computersuche werden mit `node --test cube-rules.test.js` geprüft.



### Deutsch und Englisch

Die Sprachauswahl steht neben der Hilfe und ändert keinen Spielstand. Englisch kann direkt über `?lang=en` aufgerufen werden, auch im Würfelmodus und in Partielinks. Deutsch bleibt die Standardansicht. Die Ein-Datei-Downloads enthalten beide Sprachen und funktionieren ohne Netzverbindung.

In den Einstellungen findet sich der Spielton-Schalter mit stets sichtbarem Lautstärkeregler. Ton und Lautstärke bleiben lokal gespeichert.

### Gemeinsam spielen mit Zugcodes

„Gemeinsam spielen“ blendet in 2D und 3D unter dem Spiel eine feste Codeleiste ein. Während der Partie sind Einstellungen und die normale Fußleiste ausgeblendet. „Partielink teilen“ bleibt oben verfügbar; „Codespiel beenden“ stellt die normale Ansicht wieder her. Wähle deine Rolle (Spieler 1 oder 2) und teile den Partielink; er weist dem Gegenüber die andere Rolle zu. Auf dem eigenen Gerät sind nur eigene Aktionen möglich. Die andere Person spielt durch Eingabe deines Codes. Kopiert den vollständigen Zugcode. Seine Prüfkennung bindet ihn an die Ausgangsposition und bei neuen Partien auch an Partie, Aktion und Rolle. Bei mehrteiligen Zügen erzeugen Drehen/Kippen und Räumen je einen eigenen Code. Regeln, Rücknahme und Neustart bleiben während eines Codespiels gesperrt. Zum erneuten Abgleich teilt ihr den Partielink. Das funktioniert ohne Konto und auch in den Ein-Datei-Downloads. Rollen verhindern versehentliche Fremdzüge in der Oberfläche; Zugcodes sind kein Identitätsnachweis.


### Zu dritt und Partie einrichten

Brett, Würfel und „Zu dritt“ haben zunächst eine Einrichtung. Spielweise und Regeln werden vor dem Start gewählt; danach bleiben nur Spiel und Spielaktionen sichtbar. „Partie beenden“ (bzw. „Codespiel beenden“) bringt die Einrichtung zurück.

Im [Dreiermodus](https://4m3projects.github.io/vier4m3/zu-dritt.html) könnt ihr auf einem Gerät abwechseln oder an drei Geräten spielen. Der Spielleiter wählt Regeln sowie seine Rolle und sendet je einen separaten Partielink. Jeder Zugcode muss an beide anderen Personen gehen. Nur die eigene Rolle kann direkt spielen. Codes können Kopien desselben Spielstands prüfen, sind aber kein Identitätsnachweis. Die nächste Runde setzt den Startspieler reihum weiter.

Brett und Würfel beherrschen 3/4/5 in einer Reihe, Drehen/Kippen um 90° oder 180°, optional statt Einwurf oder verpflichtend danach. Volle Reihen bzw. Ebenen werden erst auf Bestätigung geräumt. Bei Punktewertung bekommt jeder Stein 1, 2, 4 usw. Punkte entsprechend seiner längsten waagerechten Gruppe derselben Farbe (beim Würfel längere der beiden waagerechten Achsen; keine Doppelzählung). Ein für mehrere Spieler gleichzeitiger Gewinn ist unentschieden. Beim Punkteziel gewinnt ein eindeutiger Führender, der das Ziel erreicht. Variante ohne Punkteziel und manuelle Siegansage sind einstellbar. Der Dreiermodus benötigt keinen Server und lässt sich als Einzel-HTML speichern.


Nach dem Ergebnis könnt ihr mit „Nochmal“ ohne neue Einrichtung dieselben Regeln und Spieler verwenden. Bei Zugcode-Partien tippt jede Person erst nach dem abgeschlossenen Spiel auf „Nochmal“; die neue Runde hat automatisch passende, von der vorherigen Runde getrennte Zugcodes. Bei aktiver Punktewertung zeigt das Ergebnis zusätzlich die Punktreihenfolge mit geteilten Rängen bei Gleichstand. Ein Sieg durch eine Reihe bleibt davon unabhängig.

## Vier4m3: gemeinsamer Einstieg

Der Projektlink öffnet die gemeinsame Einrichtung (`spiel.html`) mit genau zwei Reitern: 2D oder 3D. Auswahl: zwei bis vier Plätze, davon optional bis zu alle bis auf einen mit Computer. „Auf diesem Gerät spielen“ startet eine gemeinsame Partie auf einem Gerät. „Per Messenger spielen“ ist für mehrere Geräte und braucht mindestens zwei Menschen. Im Gruppenspiel berechnet nur das Gerät des Spielleiters die Computerzüge; alle Züge werden als Einzelcodes oder als vollständige aufeinanderfolgende Folge im Messenger weitergegeben. Computercodes sind keine Netzwerkübertragung. Auf anderen Geräten wird die KI nicht gestartet.

2D: Mit zwei Personen sind 3/4/5 möglich; mit mehr Personen 3. 3D: zu zweit 3/4/5 je nach Würfelgröße; zu dritt 3 oder ab Würfelgröße 5 auch 4; zu viert 3. Drehen/Kippen und Räumen bleiben unabhängig von der Spielerzahl möglich. Bei fünf auf dem Brett und bei vier Spielern ist das 2D-Feld größer. Die Offline-Fassung ist `4-for-Me-offline.html`.

Der Veröffentlichungsschritt erhält die bisherigen Zwei-Spieler-Partielinks über eigene Kompatibilitätsseiten. Alte Dreierlinks werden im neuen Einstieg gelesen. Die früheren Einzel-HTML-Dateien bleiben für schon geteilte Links verfügbar. Die neue KI für Mehrspieler ist taktisch und keine Zusage optimalen Spiels.

### QR-Codes für Partien auf mehreren Geräten

Im Einladungsdialog kann jede Person ihren persönlichen Link als QR-Code aufrufen. In der laufenden Partie lässt sich ein Zugcode auch als QR-Code zeigen und auf den anderen Geräten unter „QR scannen“ per Kamera oder aus einem Foto übernehmen. Die App überträgt keine Bilder; Codes werden wie bei der manuellen Eingabe gegen den aktuellen Spielstand geprüft. Kopieren und Messenger bleiben verfügbar.

Die QR-Erzeugung (`shared/qr-code.js`) ist eigener Browsercode ohne Bibliothek. Der erst beim Scannen geladene, lokal gebündelte QR-Leser ist [jsQR 1.4.0](https://github.com/cozmo/jsQR/tree/v1.4.0) unter [Apache 2.0](qr-reader-LICENSE.txt). Er wird nicht von einem externen Dienst geladen.

„QR automatisch verwenden“ öffnet den Zug-QR nach dem Zug und den Scanner beim Warten auf andere Geräte. Nach dem ersten aktiven Kamerastart öffnet der Scanner die Kamera in diesem Tab direkt; eine Fotoauswahl wechselt zurück zum Fotomodus. Die Automatik ist standardmäßig aus und kann in der Zugleiste und in beiden QR-Dialogen ausgeschaltet werden.

Auf der Spiel-Startseite öffnet „QR-Code“ neben 2D und 3D den Scanner für eine Einladung. Ein gültiger persönlicher Einladungslink öffnet die Partie im selben Tab. Die normale Handykamera kann denselben Link weiterhin öffnen.
 
**Spielerprofil:** Unter Einstellungen → Mein Spielerprofil erreichst du das gemeinsame 4M3-Profil. Der Name wird bei einer neuen Partie für Platz 1 verwendet, wenn du dort keinen anderen Namen eingibst. Vier4m3 behält seine eigenen Steine und Kugeln.

### Lokale Mitspieler

Die 4M3-Spieleübersicht verwaltet [lokale Spielernamen](https://4m3projects.github.io/infos/projekte/spiele/#lokale-spieler) im selben Browserprofil. In Vier4m3 werden sie in 2D und 3D für Partien ohne Computer auf demselben Gerät vorgeschlagen. Beim Start einer solchen Partie werden ausschließlich manuell geänderte Namen übernommen. Figuren-IDs anderer Spiele bleiben erhalten. Einladungen, Messenger-Partien und Offline-HTML verwenden nicht diese gemeinsame Namensliste.

Pro menschlichem Platz kann zusätzlich ein wiederverwendbares Profil gewählt werden. Dazu gehört auch „Mein Profil“. Die Namenseingabe bleibt für eine einzelne Partie bearbeitbar; sie ändert kein ausgewähltes Profil. Vier4m3 behält seine eigenen Steine und Kugeln und zeigt nur den Profilnamen.
Ohne Auswahl gelten die Profile in der Reihenfolge aus der 4M3-Spieleübersicht. Für übrige Plätze bleiben die nummerierten Namen als Vorschläge verfügbar.


### Online-Partie über Game4M3

Bei „Online spielen“ erstellt die Spielleitung einen Raum und gibt den Einladungslink oder Einladungs-QR an Mitspielende weiter. Alle bestätigen die Verbindung zu Game4M3, bevor ein Gerät dem Raum beitritt. Es ist kein Konto nötig; Anzeigename und Spielfigur werden aus dem 4M3-Spielerprofil vorgeschlagen. Die Mitspielenden sehen Namen und Figuren. Der Spielserver bekommt dafür nur authentifiziert verschlüsselte Nachrichten, keine Bilder. Alle Online-Aktionen gehen automatisch über den Server.

Für einen Online-Raum sind mindestens zwei menschliche Plätze nötig. Wenn weitere Plätze mit Computern besetzt sind, berechnet sie das Gerät der Spielleitung. Nicht besetzte menschliche Plätze können bei entsprechender Serverunterstützung geschlossen werden. Beim Neuladen im selben Tab „Online-Partie fortsetzen“ wählen. „Per Messenger spielen“ und der HTML-Download bleiben unabhängig vom Spielserver. Siehe [öffentlicher Spielstandard](https://github.com/4m3projects/4m3projects.github.io/blob/main/docs/game4m3-spielintegration.md).

Über „Partielinks teilen“ kann die Spielleitung Zuschauer zulassen. Der separate Link und QR-Code funktionieren auch für laufende Partien. Zuschauerfolge und Profilübertragung verwenden unterschiedliche Schlüssel. Die 2D-Zuschaueransicht zeigt das Brett, die Würfelansicht alle horizontalen Ebenen. Zuschauer sehen keine Namen oder Profilbilder, belegen keinen Sitz und können nicht spielen. Der Link bleibt bis zum Schließen des Raums gültig, auch bei Revanchen.

„Spielstand fortsetzen“ zeigt die Spielstände dieses Spiels auf dem Gerät. Die öffentliche Browserfassung nutzt die gemeinsame Speicherverwaltung der 4M3-Spiele: Namespace `vier4m3/vier4m3`, Adapter `fourme-save.js`, Format 1. Der Speichereintrag enthält Regeln, Rollen, Anzeigenamen, gültige Aktionen und ggf. offene Offline-Zugcodes. Server-Zugangsdaten gehören nicht ins Archiv. Eine noch verfügbare Online-Partie wird getrennt im selben Browser-Tab fortgesetzt. Der Verlauf zeigt die tatsächlich ausgeführten Züge und Spielaktionen.
