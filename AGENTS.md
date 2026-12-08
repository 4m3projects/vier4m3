# Vier4M3: Hinweise für Änderungen

- Lies vor Änderungen die gemeinsamen Anweisungen im 4M3-Hauptrepository. Folge dem [4M3-Projektstandard](https://github.com/4m3projects/4m3projects.github.io/blob/main/docs/4m3-projektstandard.md).
- Vier4M3 bleibt browserbasiert. Nur den ausdrücklich gewählten Online-Modus über den eigenen Game4M3-Relay anbinden; keine fremden Spieldienste, Konten, Tracking, Schriftarten oder fremden Skripte hinzufügen. „Teilen“ wählt in 2D und 3D die aktuelle Partie mit Spielstand und Spieleinstellungen voraus. Bei einem offenen Zug kein stiller Wechsel zum allgemeinen Seitenlink. „Nur das Spiel teilen“ wählt den Seitenlink ausdrücklich.
- Neue Regelvarianten als klar getrennte Spieloptionen ergänzen und mit `node --test rules.test.js` abdecken. `npm test` führt alle Tests aus, `npm run check` prüft die Syntax. Wird eine gemeinsam geladene Datei geändert, ihre `?v=`-Nummer in allen Seiten und Workern gleich erhöhen; ein Test prüft das. Offline-fähige Spielzüge und die Suche im Web Worker nicht blockieren. Beim Neustart laufende Computerzüge abbrechen.
- Hilfetexte liegen unter `docs/help/topics.json`, optionale Bilder unter `docs/help/images/`. Hilfetexte erst beim Öffnen laden.
- Auf Handy und Desktop beide Modi prüfen: Start, Züge, Gewinn, Neustart und Spielwechsel während des Computerzugs. Veröffentlichte Bedienung an der echten Pages-URL prüfen.

- Bei der Drehvariante immer zuerst den gelegten Stein auf einen Sieg prüfen, dann nur nach ausdrücklichem Klick auf „Brett drehen“ um 180° drehen und Steine setzen lassen. Blockiere bis dahin weitere Würfe und Computerzüge, behalte aber die bestätigte Rücknahme und den Neustart bei. Nach der Drehung beide Farben prüfen. Der Computer muss dieselbe Transition auswerten. Rücknahme darf weder die Drehung noch einen noch wartenden Computerzug zurücklassen.

- Spielmodus, Spielvariante und Schwierigkeit bleiben nach dem Neuladen lokal gespeichert. Defekte oder unzulässige gespeicherte Werte fallen auf sichere Standards zurück. In der aktuellen gemeinsamen Spielansicht dürfen sich Spielstand und Zugliste im selben Tab nach dem Neuladen wiederherstellen lassen; nicht dauerhaft und nicht auf anderen Geräten.

- Die spezialisierte Suche der Drehvariante liegt in `rotation.js`. Die schnellen kompakten Brettdarstellungen müssen bei legalen Zügen dasselbe Ergebnis liefern wie die öffentliche Spiellogik aus `rules.js`. Deckungsgleiche Übergänge, Gewinn vor/nach Drehen, gegnerischer Gewinn und Remis durch beide Reihen testen. Klassische KI nicht ändern, wenn nur die Drehstrategie angepasst wird.

- Für das Abräumen Vorrang von Viererreihen, Reihenpunkte, Punkteziel und Schwerkraft nach jedem Übergang mit Regeln und UI testen. Die KI mit Abräumen muss echte Regelübergänge und Punktstände durchsuchen; die feste kompakte KI ohne Abräumen dafür nicht verwenden. Runde über 42 Gesamtzüge darf Suche/Anzeige nicht beenden.

- Im Computermodus ist der Starter eine lokale Auswahl, keine Farbzuordnung. Startet der Computer, warte in der Drehvariante auch nach seinem Eröffnungswurf auf „Brett drehen“. Rücknahme darf erst nach einem eigenen Zug greifen und muss die Computer-Eröffnung stehen lassen.

- Beim Reihenräumen bleibt zunächst der unveränderte volle Brettzustand sichtbar und nur die wirklich gefüllten Reihen sind markiert. Erst „Reihe räumen“ bestätigt Schwerkraft und Punkte; bis dahin keine weiteren Würfe, Computerzüge oder Rotation. Rücknahme und Neustart dürfen aus der Wartestufe zurückführen.

- 90° tauscht Spalten und Reihen, 180° behält beides. Bestehende Steine durch Koordinatenrotation und Schwerkraft erhalten, nie dafür resetten. Optional drehen statt werfen verbraucht eine Spieleraktion, ohne einen Stein hinzuzufügen. Der klassische Modus und die optimierte Pflichtdrehung bei 180° behalten ihre ursprüngliche KI. Neue Fälle durchsuchen vollständige Aktionen und bestätigen die gewählte Computer-Drehrichtung sichtbar.

- Ziel einer Partie sind genau die angebotenen 3, 4 oder 5 in einer Reihe, Standard 4; längere Reihen zählen mit. Das Brett startet unabhängig davon mit 7 × 6. Nur Ziel 4 nutzt die auf vier passende Bitboard-KI. Bei Ziel 5 dürfen volle Reihen Vierergruppen enthalten, die beim Räumen 32 Punkte geben.

- Zurück/Vor arbeiten mit bereits erreichten Ständen einschließlich offener Bestätigung, Punktestand, Orientierung und Brettmaßen. Ein erneuter Zug verwirft den Vorwärtsverlauf. Beim Computer gehört die bereits gespielte Antwort zur gleichen Rücknahmeeinheit; weder Computer-Eröffnung noch Wiederherstellung dürfen heimlich neu ausgespielt werden. Der Zugverlauf gehört zum gespeicherten Spielstand, nicht in die Profile oder in eine separate Nutzungsstatistik.
- Im eigenständigen Offline-Dokument Hilfe, Worker-Code und Ziel für Teilen über die eingebettete VierOffline-Schnittstelle verwenden. Offline keine zusätzliche Datei zum Start benötigen und den Download-Knopf dort ausblenden.

## Würfelmodus

- Halte die reine Ansichtsdrehung und das physische Kippen getrennt. Nur Kippen darf den Spielzustand und die Schwerkraft ändern. Prüfe Gewinnreihen in allen 13 eindeutigen Richtungen, Kollisionen, Fall und Tastatur-/Touch-Bedienung. Die Offline-Datei und die lokale/QR-/Messenger-Browserpartie dürfen keine Spielserveranfragen senden.


- Bei neuen Würfelregeln müssen Vorschau, Computer und Linkformat denselben Zug abbilden. Volle Ebenen vor dem Abräumen sichtbar lassen. Alte Partielinks weiterhin lesen und neue Regelwerte in den Export aufnehmen.


## Sprachen

Deutsch bleibt die Ausgangssprache; `?lang=en` öffnet 2D oder Würfel auf Englisch. Beim Umschalten bleiben laufende Partie und URL-Fragment erhalten. Übersetze statische Texte und Beschriftungen in `language.js`, dynamische Meldungen am Aufruf von `VierLanguage.t` sowie beide 2D-Hilfedateien. Teste beide Sprachrichtungen, eine weitergespielte Partie, Partielinks und Offline-Dateien auf Handy und Desktop.


## Dialoge

- Die [gemeinsamen Dialogregeln im 4M3-Hauptrepo](https://github.com/4m3projects/4m3projects.github.io/blob/main/docs/4m3-projektstandard.md) gelten für alle Dialoge: Einstellungen, Hilfe, Teilen und Offline-Download.
- Verwende einen festen Kopf mit Titel und sichtbarem × oben rechts (mindestens 44 × 44 CSS-Pixel, lokalisierter zugänglicher Name „Schließen“/„Close“). Nur der Inhalt darunter scrollt, nicht der Kopf und nicht die dahinterliegende Seite.
- Escape schließt, der Fokus kehrt zur auslösenden Schaltfläche zurück. Beim Öffnen liegt der Fokus auf ×. Prüfe lange Inhalte und Kontraste mobil sowie am Desktop in Hell und Dunkel, auf Deutsch und Englisch und im Offline-Download.

## Zugcode-Modus

- Bei „Gemeinsam spielen“ ist pro Gerät eine Rolle fest vergeben. Ein Partielink weist der anderen Person die Gegenrolle zu; alte Links ohne Sitzangabe bleiben lesbar. Direkte Aktionen (einschließlich Kippen/Drehen, Räumen und Siegansagen) nur für die eigene Rolle. Eingehende Codes nur für die andere Rolle und über dieselbe Spiellogik übernehmen. Keine Regeländerung, Rücknahme oder Neustart ohne Verlassen des Codespiels. Teste mit zwei Browserkontexten, vertauschten Rollen und mit den Offline-Dateien.

## Startkonfiguration und Dreiermodus

- Einrichtung und laufende Partie sind getrennte Ansichten. Regeln nur vor dem Start ändern; beim Spielen nur nötige Aktionen und ggf. Zugcodes anzeigen. Das Verlassen gibt die unveränderten Regelwerte zur erneuten Auswahl frei.
- Die Dreierpartie hat eigene Zustandsübergänge in `three-rules.js` und benutzt Geometrie/Schwerkraft aus den gemeinsamen Regeldateien. Ein Spieler behält seine Rolle; gleiche Codes in derselben Reihenfolge führen auf allen drei Geräten zum gleichen Stand. Geprüfte Codes binden an den bisherigen Stand; eine ansagbare Linie gehört dem Spieler des Zuges. Änderungen in 2D/3D, offline, mobil und mit drei Browserkontexten prüfen.

## Gemeinsamer Einstieg „Vier4m3“

- Öffentlich liegen die gemeinsamen 2D-/3D-Reiter und die Konfiguration (2–4 Sitze, davon höchstens alle bis auf einer mit Computer) in `spiel.html`. Öffentliche Einstiegsseiten werden mit `scripts/build-entry.cjs` gebaut. Zwei-Spieler-Links mit `#partie=` werden auf die passende Kompatibilitätsansicht umgeleitet. Alte Dreierlinks `#drei=` bleiben lesbar.
- Regelgrenzen stehen in `fourme-rules.js`; die Oberfläche muss dieselben Grenzen anwenden. Im Gruppenspiel gehören CPU-Aktionen ausschließlich zum Gerät des Spielleiters. Empfänger führen die eingebetteten Codes nach vollständiger Prüfung aus, berechnen aber keine Computerzüge. QR-/Messenger-Partien verwenden keinen Internetserver. Serverpartien benutzen die getrennte, freiwillige Game4M3-Verbindung. 2D und 3D, lokale und geteilte Partien, alte Einstiege und Offline-Build abnehmen.

- Neuladen in `spiel.html`: Partie, Rolle, ausstehende/zuletzt gesendete Codes und lokales Vor/Zurück nur im selben Tab und zum selben Navigationseintrag wiederherstellen. Eine neue Einladung hat Vorrang. „Partie beenden“ löscht die Wiederherstellung. Keine Spielstände in LocalStorage. Für gespeicherte Partien gilt der gemeinsame IndexedDB-Standard; Online-Zugangsdaten bleiben getrennt im Tab und werden nie exportiert.
 
## Gemeinsames Spielerprofil

- Lies den [zentralen Profilstandard](https://github.com/4m3projects/4m3projects.github.io/blob/main/docs/4m3-projektstandard.md#7-gemeinsames-spielerprofil). „Mein Spielerprofil“ in den Einstellungen öffnet den gemeinsamen 4M3-Editor. Lege kein zusätzliches Vier4m3-Profil an.
- In Vier4m3 ist der gemeinsame Name ein Vorschlag für einen leeren ersten menschlichen Platz. Aktiv gewählte Namen, Spielstände, Einladungen und Zugcodes bleiben unverändert. Lieblingsfiguren gehören nicht in die Vier4m3-Zugcodes oder in die Offline-HTML. Das Online-Profil ist in der Offline-Datei nicht verfügbar.

## Lokale Mitspieler

- Nutze für reine Mehrspielerpartien an einem Gerät die gemeinsamen lokalen Voreinstellungen `4m3-local-players-v1` aus der [4M3-Spieleübersicht](https://4m3projects.github.io/infos/projekte/spiele/#lokale-spieler). Nur aktiv geänderte Felder menschlicher Plätze beim Start einer lokalen Partie speichern. Unbenutzte Plätze, Zwischenplätze und Figuren-IDs beibehalten; Vier4m3 nutzt eigene Stein- und Kugeldarstellungen.
- Preset-Namen sind Vorschläge, keine Namen für Messenger-Partien. Erst bei leerem Preset auf Platz 1 den persönlichen Profilnamen vorschlagen. Beim Tabwechsel offen getippte Felder erhalten. Computer, Einladungen, Neuladen und die Offline-Datei schreiben nicht in die gemeinsame Ablage.

- Wiederverwendbare Profile aus `4m3-local-player-profiles-v1` sind eine freiwillige Auswahl pro menschlichem Platz vor einer Partie auf einem Gerät, ohne Computer. „Mein Profil“ liest `4m3-player-profile-v1`. Das Spiel zeigt nur den Namen; keine Profilfigur ersetzt den Spielstein/die Kugel. Auswahl und Änderungen für die aktuelle Partie schreiben weder das Profil noch die Nummernvoreinstellung. Beim Import oder Wechsel in eine Messenger-/Computerpartie keine lokal ausgewählten Profile weitergeben.
- Werte die optionale Profilreihenfolge `order` aus. Fehlende Plätze verwenden die Nummernvoreinstellung. Vorgeschlagene Profile oder ihre Reihenfolge gehören nicht in die Regeln, Profil-Daten bleiben unverändert.
- Das Namensfeld steht oberhalb des Buttons, der die antippbare 4M3-Profilliste öffnet, ohne die Bildschirmtastatur zu öffnen. Dieselbe Profil-ID darf nur einmal pro lokaler Aufstellung verwendet werden, auch bei automatischer Zuteilung. „Kein Profil“ gibt den Platz frei. Gleichlautende manuelle Namen sind davon unabhängig.


## Gemeinsamer Spielaufbau und Online-Modus

- `shared/` ist eine unveränderte Kopie von [`brettspiel4m3/shared`](https://github.com/4m3projects/brettspiel4m3/tree/main/shared) (Relay, Einladungen, Profile, Spielstände, lokale Mitspieler, QR). Nicht hier ändern; die CI bricht bei Abweichungen ab. Regeln dazu stehen in der AGENTS.md von Brettspiel4M3.
- Mehrere Geräte starten wie in Brettspiel4M3 über „Auf mehreren Geräten“ mit der Wahl zwischen Game4M3 und QR-/Zugcodes. Unter den Spielerfeldern stehen lokaler Start, mehrere Geräte und Spielstand fortsetzen.

- Nutze den [4M3-Spielaufbau](https://github.com/4m3projects/4m3projects.github.io/blob/main/docs/4m3-projektstandard.md#11-gemeinsamer-spielaufbau), insbesondere die Leiste mit 4M3, Einstellungen, Download links und Vollbild, QR-Scanner, Teilen rechts. Verlauf und Beenden stehen während einer Partie oben links. Verwende wiederverwendbare Komponenten; bestehende Offline-, QR- und Messenger-Einstiege erhalten.
- Online gilt der [öffentliche Game4M3-Standard](https://github.com/4m3projects/4m3projects.github.io/blob/main/docs/game4m3-spielintegration.md). Online-bezogene Verbindungen erst nach aktiver Bestätigung; Deutsch und Englisch auf den spezifischen Datenschutzhinweis verlinken. Keine Konten, keine Änderung an der Serverimplementierung. Spielbezogenen Namen und Figuren-ID wie bei Brettspiel4M3 verschlüsseln; Spielsteine und Kugeln behalten ihre Farben.
- „Spielstand fortsetzen“ nutzt den [gemeinsamen Speicherstandard](https://github.com/4m3projects/4m3projects.github.io/blob/main/docs/4m3-projektstandard.md#6-gemeinsame-speicherverwaltung-für-spiele). `saved-games.js` ist der gebündelte gemeinsame Baustein von Brettspiel4M3. Beim Aktualisieren aus dessen Repository übernehmen, nicht separat weiterentwickeln. `fourme-save.js` validiert und beschreibt Archivformat 1. Der eigenständige Offline-Download verwendet eine getrennte Datenbank. Keine Token in diese Datenbanken, Sicherungen oder Verläufe schreiben.
- Hinterlege Einzelstufen nur bei unterschiedlichen Spielstärken; bestehende Regeln ohne Einzelwerte behalten die gemeinsame Stufe. Die Computer-Suche kennt die Stufe des aktiven Computers. Anzeigenamen, Farbrollen und Profildaten nicht mit Netzwerkplätzen verwechseln.

## Online über Game4M3

- Folge dem [öffentlichen Game4M3-Spielstandard](https://github.com/4m3projects/4m3projects.github.io/blob/main/docs/game4m3-spielintegration.md) und dem [Datenschutz-/Dialogstandard](https://github.com/4m3projects/4m3projects.github.io/blob/main/docs/game4m3-datenschutz.md). Kein Servercode, keine privaten Einstellungen und keine Zugangsdaten ins Spielrepository.
- Game4M3 nur nach Bestätigung im Start-, Beitritts- oder Fortsetzen-Dialog ansprechen. Die Online-Einladung enthält die technischen Startregeln, nicht den bisherigen Spielstand. Profile transportieren nur Anzeigenamen und Figurenkennung mit separatem AES-GCM-Partienschlüssel; sie beeinflussen weder Zugprüfung noch Figuren oder Farben auf dem Brett. Die Spielleitung berechnet ggf. Computerzüge.
- Züge vor dem Senden, Eingänge vor dem ACK speichern. Empfangsprüfung bindet jede Aktion an Regeln, bisherigen Spielstand und zuständigen Spielerplatz. Manuelle Siegansagen dürfen sich nicht mit einem Zug des nächsten Geräts überschneiden. Für die Revanche und ein reguläres Ende alle Ergebnisbestätigungen abwarten. Ende/Abbruch entfernt die Sitzung im Tab.
- Einladungen im Link oder als QR, keine Serveranfragen vor Bestätigung, Zugversand samt Wiederholung, Spielstand beim Neuladen und Räume mit mehr als zwei Geräten prüfen. Den Offline-Download ohne Online-Steuerelemente und ohne Zugriff auf Game4M3 prüfen.

Für öffentliche Einstiege und Weiterleitungen gelten die [4M3-Regeln für Vorschaubilder beim Teilen](https://github.com/4m3projects/4m3projects.github.io/blob/main/docs/4m3-projektstandard.md#12-vorschaubilder-beim-teilen).

## Nur zuschauen

- Die Spielleitung kann separat in der Online-Einladung nach ausdrücklicher Freigabe einen Zuschauerlink und QR-Code erzeugen. Das bleibt während der Partie möglich, ohne einen Spielerbeitritt zu öffnen. Der Lesezugang hält bis zum Schließen des Onlineraums, einschließlich Revanchen im selben Raum. Keine einzelne Sperre vortäuschen.
- `game4m3-spectator.js` entspricht dem gleichnamigen Transport von Brettspiel4M3; nur gemeinsam aktualisieren. Die Spieladapter verschlüsseln einen streng begrenzten, separaten Stand: Brettbelegung, Farben und Nummern, Zugphase, Punkte und Ergebnis, keine Namen, Profilbilder, Zugliste, Profilschlüssel oder privaten Einstellungen. Rohmeldungen auf der Zuschauer-Seite nicht auswerten.
- Offline ohne Zuschaueroption und ohne Serverzugriff. Zuschauer verbinden erst nach Bestätigung, belegen keinen Sitz und können nicht spielen. Vor der Freigabe getrennte Browserkontexte, einen Beitritt mitten in der Partie, 2D, Würfel, Handy, Desktop und beide Sprachen prüfen.

## Mobiles Spiellayout

Den [Handy-Standard für Hoch- und Querformat](https://github.com/4m3projects/4m3projects.github.io/blob/main/docs/4m3-projektstandard.md#handy-im-hochformat-und-querformat) in 2D und im 3D-Würfel prüfen. Auf kleinen Querformaten muss der Zug samt Spalten-/Ebenenauswahl möglich bleiben; Drehen darf die laufende Partie und den offenen Zug nicht verändern.
