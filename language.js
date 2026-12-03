"use strict";

(() => {
  // German is the canonical URL. An explicit English query is carried between
  // views and shared links, without replacing an in-progress board.
  const text = Object.freeze({
    "1 · Zufall":"1 · Random","180° kippen":"Tilt 180°","2 · Leicht":"2 · Easy","2D-Spiel":"2D game",
    "3 in einer Reihe":"3 in a row","3 · Mittel":"3 · Medium","3D-Würfel":"3D cube",
    "4 in einer Reihe":"4 in a row","4 · Schwer":"4 · Hard","4M3 SPIELE":"4M3 GAMES",
    "4M3 SPIELE · 3D":"4M3 GAMES · 3D","4M3-Startseite":"4M3 home","4M3: Spiele":"4M3: Games",
    "5 in einer Reihe":"5 in a row","5 · Stärkster Zug":"5 · Strongest move",
    "90° links":"90° left","90° nach links drehen":"Rotate 90° left",
    "90° nach rechts drehen":"Rotate 90° right","90° rechts":"90° right",
    "Aktuelle Partie":"Current match","Aktuelle Spielaktionen":"Available game actions","Alle Ebenen":"All layers",
    "Ansicht":"View","Ansicht nach links drehen":"Rotate view left","Ansicht nach rechts drehen":"Rotate view right",
    "Ansicht und Kippen":"Camera and tilting","Beginnt":"Starts","Blau und Orange":"Blue and orange",
    "Brett drehen":"Rotate board","Bring 4 Steine in eine Reihe.":"Get 4 pieces in a row.",
    "Bring deine Kugeln aneinander angrenzend in eine gerade Reihe. Waagerechte, senkrechte, Ebenen- und Raumdiagonalen zählen.":"Line up adjacent balls in a straight line. Horizontal, vertical and diagonal lines count, both within a layer and across the cube.",
    "Bring deine Kugeln zu einer geraden Reihe im Raum zusammen.":"Line up your balls to make a straight line in 3D.",
    "Bring drei, vier oder fünf Steine in eine Reihe. Spiele gegen den Computer oder zu zweit am selben Gerät.":"Get three, four or five pieces in a row. Play against the computer or with a friend on one device.",
    "Brotkrümel":"Breadcrumbs","Computer beginnt":"Computer starts","Computer spielen lassen":"Let the computer play",
    "Computer und Verlauf":"Computer and move history","Computer weiterspielen lassen":"Resume computer play",
    "Darstellung":"Appearance","Der Partielink enthält deinen Spielstand und die Regeln.":"The match link includes your position and rules.",
    "Die Ebenenansicht ändert nur, welche Kugeln hervorgehoben sind.":"The layer view only changes which balls are highlighted.",
    "Die Option markiert vollständig gefüllte waagerechte Ebenen. Erst mit „Ebene räumen“ verschwinden sie und die Kugeln darüber fallen nach. Es gibt dafür keine Punkte. Eine fertige Gewinnreihe hat bei automatischer Siegprüfung Vorrang. Mit „Sieg selbst ansagen“ kannst du vor dem Räumen oder Kippen noch deine eigene Reihe ansagen.":"This option marks filled horizontal layers. Select “Clear layer” to remove them and let the balls above fall. No points are awarded. With automatic win detection, a winning line takes priority. If “Claim wins manually” is enabled, you can still claim your own line before clearing or tilting.",
    "Die Steine bleiben am Kreis und an der Raute erkennbar.":"The circle and diamond distinguish the pieces independently of colour.",
    "Diese Einstellungen gelten auch für das 2D-Spiel.":"These settings also apply to the 2D game.",
    "Drehregel":"Rotation rule","Drehwinkel":"Rotation angle","Du bist dran.":"Your turn.",
    "Du lädst eine einzelne HTML-Datei herunter. Du kannst sie später ohne Internet im Browser öffnen und auch gegen den Computer spielen. Dein aktuelles Spiel wird nicht mitgespeichert.":"Download one HTML file, then open it in a browser to play offline, including against the computer. Your current match is not saved with the file.",
    "Du lädst eine einzelne HTML-Datei herunter. Öffne sie anschließend im Browser, um den Würfel auch ohne Internet zu spielen. Deine laufende Partie wird nicht mitgespeichert.":"Download one HTML file and open it in a browser to play the cube offline. Your current match is not saved with the file.",
    "Dunkel":"Dark","Ebene ansehen":"View layer","Ebene räumen":"Clear layer","Einstellungen":"Settings",
    "Gegen Computer":"Vs computer","Gegen den Computer gibt es fünf Schwierigkeitsstufen. Das Spiel läuft ohne Anmeldung im Browser. Unter der Partie kannst du Züge zurücknehmen und wieder vorholen.":"There are five difficulty levels against the computer. Play in your browser without signing in. Use the controls below the game to undo and redo moves.",
    "Hell":"Light","Hell, Dunkel und System gelten auch für andere 4M3-Seiten in diesem Browser.":"Light, Dark and System also apply to other 4M3 pages in this browser.",
    "Hilfe":"Help","Hilfe öffnen":"Open help","Ich":"Me","Ich beginne":"I start",
    "Im Vollbild findest du unten Vor und Zurück sowie die gerade verfügbaren Aktionen zum Kippen, Räumen, Einwerfen und Sieg ansagen. Die Pfeile unter „Ansicht“ drehen nur den Blick auf den Würfel. Im Vollbild sind sie ebenfalls in der unteren Leiste. „Kippen“ ändert dagegen die Lage der Kugeln.":"Full screen puts Undo, Redo and any available tilt, clear, drop and claim actions in the bottom bar. The “View” arrows only rotate the camera and also move to the bottom bar. Tilting, on the other hand, changes the position of the balls.",
    "In der Kippvariante kann der Würfel um 90° in vier Richtungen oder um 180° auf den Kopf gekippt werden. „Statt Wurf“ bedeutet: Du wirfst eine Kugel ein oder kippst. Bei „Nach jedem Wurf“ bleibt dieselbe Person am Zug, bis das Kippen bestätigt ist. Anders als beim Drehen der Ansicht fallen dabei die Kugeln neu.":"In tilt mode the cube can tilt 90° in four directions or flip upside down by 180°. “Instead of dropping” lets you either drop a ball or tilt. With “After every drop”, the same player remains active until the tilt is confirmed. Unlike rotating the camera, tilting moves the balls under gravity.",
    "Ist die Option eingeschaltet, zeigt das Spiel keine fertige Reihe an. Sobald du geworfen oder gekippt hast, kannst du mit „Sieg ansagen“ prüfen, ob du eine eigene passende Reihe hast. Sobald jemand den nächsten gültigen Zug macht, ist diese Gelegenheit vorbei. Während des Räumens oder des Pflichtkippens gehört der Zug noch derselben Person. Gegen den Computer gibst du den Zug mit „Computer spielen lassen“ frei. Der Computer kann seinen eigenen Sieg ebenfalls ansagen.":"With this option on, the game won’t highlight completed lines. Use “Claim win” after dropping or tilting to check whether you have a matching line of your own. The chance to claim ends with the next valid move. Clearing or a required tilt is still the same player’s turn. Select “Let the computer play” to pass; the computer can claim its own win too.",
    "Jetzt herunterladen":"Download now","Kantenlänge":"Cube size","Kippen":"Tilt","Kippen bestätigen":"Confirm tilt",
    "Kippvariante":"With tilting","Kippwinkel":"Tilt angle","Klassisch":"Classic","Kugel einwerfen":"Drop ball",
    "Kugelfarben":"Ball colours","Lautstärke":"Volume","Link kopieren":"Copy link","Mit Drehung":"With rotation",
    "Nach jedem Wurf":"After every drop","Nach oben oder unten ziehen":"Drag up or down","Neues Spiel":"New game",
    "Nur das Spiel teilen":"Share game only","Oben tippen: Spalte wählen · ziehen oder Pfeile halten: drehen":"Tap the top to select a column · drag or hold an arrow to rotate",
    "Offline herunterladen":"Download for offline use","Offline-Datei herunterladen":"Download offline file",
    "Partie über einen Link weiterspielen":"Continue a match using a link",
    "Per Nachricht weiterspielen: Schick den Partielink nach deinem Zug. Die andere Person spielt ihren Zug und schickt dir einen neuen Link zurück.":"Play by message: Send the match link after your move. The other person opens it, makes their move and sends a new link back.",
    "Punkte und Punktsieg":"Points and points victory","Punkte und Ziel":"Points and target",
    "Raster als Alternative: Tippe auf A1, B1 usw., um direkt in diese Spalte einzuwerfen.":"Or use the grid: select A1, B1 and so on to drop straight into that column.",
    "Regel":"Rule","Reihe räumen":"Clear row","Schließen":"Close","Schnellauswahl":"Quick choices",
    "Schwierigkeit":"Difficulty","Sieg ansagen":"Claim win","Sieg selbst ansagen":"Claim wins manually","So spielst du im Würfel":"How to play the cube",
    "Spalte zum Einwerfen wählen":"Choose a column to drop into","Spiel teilen":"Share game",
    "Spielansicht":"Game view","Spiele":"Games","Spielfarben":"Piece colours","Spielform":"Game view","Spielmodus":"Game mode","Spielpunkte":"Score",
    "Spielton":"Game sound","Spielton an/aus · Lautstärke: lange drücken oder Pfeil nach unten":"Toggle sound · Volume: hold or press Down Arrow",
    "Spielvariante":"Game variant","Statt Wurf":"Instead of dropping","Statt eines Wurfs":"Instead of dropping","Statt einzuwerfen: Würfel kippen":"Tilt the cube instead of dropping",
    "Teilen":"Share","Tippe auf den Lautsprecher neben der Sprachauswahl, um den Landeton an- oder auszuschalten. Halte ihn gedrückt oder drücke bei fokussiertem Symbol Pfeil nach unten, um die Lautstärke einzustellen.":"Tap the speaker at the top to toggle the landing sound. Hold it, or focus it and press Down Arrow, to adjust the volume.",
    "Tippe auf eine Spalte, um deinen Stein einzuwerfen.":"Select a column to drop your piece.",
    "Tippe eine Spalte auf der Oberseite des Würfels an.":"Select a column on top of the cube.",
    "Tippe oben auf die Spalte im Würfel. Du siehst vor dem Einwurf die Fallbahn und den Landeplatz. Bestätige mit „Kugel einwerfen“. Alternativ kannst du im Raster direkt einwerfen. Die Kugel landet auf dem tiefsten freien Platz der Spalte.":"Select a column on top of the cube to preview the path and landing spot. Confirm with “Drop ball”, or drop directly using the grid. The ball falls to the lowest empty spot in the column.",
    "Türkis und Violett":"Turquoise and purple","Türkis: 0":"Turquoise: 0","Vier4M3 im Würfel spielen":"Play Vier4M3 in the cube",
    "Vier4M3 im Würfel: Wirf Kugeln ein und finde Reihen im Raum.":"Vier4M3 in a cube: Drop balls and line them up in 3D.",
    "Vier4M3 offline speichern":"Save Vier4M3 for offline play","Vier4M3 spielen":"Play Vier4M3","Vier4M3 | 4M3 Spiele":"Vier4M3 | 4M3 Games",
    "Vier4M3 · Würfel":"Vier4M3 · Cube","Violett: 0":"Purple: 0","Vollbild":"Full screen","Vollbild beenden":"Exit full screen","Vollbild verlassen":"Exit full screen",
    "Volle Ebenen räumen":"Clear full layers","Volle Reihen räumen":"Clear full rows","Volle waagerechte Ebenen räumen":"Clear full horizontal layers",
    "Wann kippen?":"When to tilt?","Was möchtest du teilen?":"What would you like to share?","Weitergeben …":"More apps…","Weiß und Schwarz":"White and black",
    "Wer beginnt?":"Who starts?","Werkzeuge und Spielaktionen":"Tools and game actions","Wurfspalten":"Drop columns",
    "Wähle unten „Teilen“ und kopiere den Link zur aktuellen Partie. Die andere Person öffnet den Link, spielt ihren Zug und sendet dir ihren neuen Partielink zurück. Das ist kein Live-Mehrspielermodus. Die aktuelle Partie ist vorausgewählt. Der Partielink enthält Spielstand und Spielregeln, keinen Zugverlauf. Mit „Nur das Spiel teilen“ verschickst du den allgemeinen Link.":"Select “Share” below and copy the current match link. The other person opens it, makes a move and sends their new link back. This is not live multiplayer. The current match is selected by default. A match link includes the position and rules, but not move history. Select “Share game only” for the general page link.",
    "Wähle unter „Kantenlänge“, wie viele Plätze der Würfel pro Kante hat, und unter „Zum Sieg“ das Reihenziel.":"Use “Cube size” to set the number of spaces along each edge, and “To win” to choose the required line length.",
    "Würfel":"Cube","Würfel kippen":"Tilt cube","Würfel nach hinten kippen":"Tilt cube backward","Würfel nach links kippen":"Tilt cube left",
    "Würfel nach rechts kippen":"Tilt cube right","Würfel nach vorn kippen":"Tilt cube forward","Würfel offline spielen":"Play the cube offline",
    "Würfel teilen":"Share cube game","Würfel um 180 Grad kippen":"Tilt cube 180 degrees","Würfel von weiter oben ansehen":"View cube from higher up",
    "Würfel von weiter unten ansehen":"View cube from lower down","Würfelansicht drehen; Pfeiltasten zum Drehen, Pos1 zum Zurücksetzen":"Rotate cube view; use arrow keys to turn, Home to reset",
    "Ziehe das Würfelbild in eine beliebige Richtung, um es von anderen Seiten zu sehen. Du kannst die vier Pfeile kurz antippen oder zum fortlaufenden Drehen gedrückt halten. Auch die Pfeiltasten funktionieren, wenn die Gruppe „Würfelansicht drehen“ den Fokus hat. Pos1 setzt die Ansicht zurück. Nach jedem Zug kehrt sie automatisch in die Ausgangslage zurück. Die Kugeln bleiben dabei an ihrem Platz. Mit „Ebene ansehen“ hebst du eine waagerechte Schicht hervor.":"Drag the cube in any direction to see its other sides. Tap the four arrows, or hold one to keep turning. When the cube view controls are focused, use the keyboard arrow keys to turn and Home to reset. The camera resets after each move without moving any balls. Use “View layer” to highlight a horizontal layer.",
    "Ziel um zehn Punkte erhöhen":"Raise target by ten points","Ziel um zehn Punkte senken":"Lower target by ten points","Ziel: 300":"Target: 300",
    "Zielpunkte":"Target points","Zu zweit":"Two players","Zug vor":"Redo move","Zug zurück":"Undo move","Zugverlauf":"Move history",
    "Zum Sieg":"To win","Zum Spielen muss JavaScript im Browser aktiviert sein.":"Enable JavaScript in your browser to play.",
    "Zur 4M3-Hilfeübersicht":"4M3 help overview","Zur Spieleübersicht":"Back to games","rechts →":"right →",
    "Änderungen an den Regeln starten eine neue Partie.":"Changing the rules starts a new match.","← links":"← left","↑ hinten":"↑ backward","↓ vorn":"↓ forward"
  });

  // Capture static, site-authored text before the game scripts render. No
  // observer is needed: later game messages use the explicit t(de, en) helper.
  const staticText = [];
  const nodes = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return !node.parentElement.closest("script, style") && Object.hasOwn(text, node.data.trim())
        ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }
  });
  for (let node; (node = nodes.nextNode());) {
    const de = node.data, translated = text[de.trim()];
    staticText.push([node, de, de.replace(de.trim(), () => translated)]);
  }
  const attrs = [];
  for (const el of document.querySelectorAll("[aria-label],[title],meta[name=description]")) {
    for (const key of ["aria-label","title","content"]) {
      const de = el.getAttribute(key);
      if (de && Object.hasOwn(text,de)) attrs.push([el,key,de,text[de]]);
    }
  }
  const catalog = "https://4m3projects.github.io";
  const deHome = catalog + "/";
  const deGames = catalog + "/infos/projekte/spiele/";
  const deHelp = catalog + "/infos/projekte/hilfe/";
  const links = Array.from(document.querySelectorAll("a[href]"), a => [a,a.getAttribute("href")]);
  const chooser = document.querySelector(".language-control");
  const trigger = chooser.querySelector("summary");
  let language = new URL(location.href).searchParams.get("lang") === "en" ? "en" : "de";
  function withLanguage(input, locale = language) {
    const url = new URL(input, location.href);
    if (locale === "en") url.searchParams.set("lang", "en");
    else url.searchParams.delete("lang");
    return url;
  }
  function apply() {
    const en = language === "en";
    document.documentElement.lang = language;
    for (const [node,de,english] of staticText) node.data = en ? english : de;
    for (const [el,key,de,english] of attrs) el.setAttribute(key, en ? english : de);
    for (const [a,href] of links) {
      if (a.closest(".language-control")) continue;
      const absolute = new URL(href, location.href).href;
      if (absolute === deHome) a.setAttribute("href", en ? catalog+"/en/" : href);
      else if (absolute === deGames) a.setAttribute("href", en ? catalog+"/en/projects/#games" : href);
      else if (absolute === deHelp) a.setAttribute("href", en ? catalog+"/en/help/" : href);
      else if (a.closest(".game-view-switch,.crumbs") && href !== "#") {
        a.setAttribute("href", en ? withLanguage(href).href : href);
      }
    }
    trigger.setAttribute("aria-label",en?"Language · EN":"Sprache · DE");
    trigger.title = en?"Language":"Sprache";
    trigger.querySelector("[data-language-flag]").textContent = en?"🇬🇧":"🇩🇪";
    trigger.querySelector("[data-language-code]").textContent = en?"EN":"DE";
    for (const a of chooser.querySelectorAll("[hreflang]")) {
      a.href = withLanguage(location.href, a.hreflang).href;
      if (a.hreflang === language) a.setAttribute("aria-current","true");
      else a.removeAttribute("aria-current");
    }
  }
  chooser.addEventListener("click", event => {
    const link = event.target.closest("a[hreflang]");
    if (!link || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    chooser.open = false;
    trigger.focus({preventScroll:true});
    if (language === link.hreflang) return;
    language = link.hreflang;
    try { history.replaceState(history.state,"",withLanguage(location.href)); } catch {}
    apply();
    document.dispatchEvent(new Event("vier-language-change"));
  });
  chooser.addEventListener("keydown", event => {
    if (event.key === "Escape" && chooser.open) {
      event.preventDefault();
      event.stopPropagation();
      chooser.open = false;
      trigger.focus({preventScroll:true});
    }
  });
  document.addEventListener("click", event => { if (!chooser.contains(event.target)) chooser.open = false; });
  globalThis.VierLanguage = Object.freeze({
    t: (de, en) => language === "en" ? en : de,
    url: withLanguage,
    get current() {return language;}
  });
  apply();
})();
