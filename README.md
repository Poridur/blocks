<p align="center">
  <img src="icons/icon-192.png" width="96" alt="Blocks-Logo">
</p>

<h1 align="center">Blocks</h1>

<p align="center">
  Einfaches Block-Puzzle-Spiel ohne Werbung – auch offline spielbar.<br>
  Läuft im Browser – auf iPad und iPhone ab iOS 12, Android, Mac, Windows und Linux –<br>
  und lässt sich wie eine App installieren.
</p>

<p align="center">
  <img src="docs/screenshot.jpg" width="360" alt="Bildschirmfoto des Spiels">
</p>

## Spielen

Einfach die Seite im Browser öffnen. Als App installiert startet das Spiel wie jede andere App und läuft danach komplett offline:

| Gerät | So installieren |
|---|---|
| iPad / iPhone | in Safari: Teilen → **Zum Home-Bildschirm** |
| Android | in Chrome: Menü ⋮ → **App installieren** (bzw. „Zum Startbildschirm hinzufügen“) |
| Mac / Windows / Linux | in Chrome oder Edge: Installieren-Symbol in der Adressleiste; in Safari (Mac): Ablage → **Zum Dock hinzufügen** |

Nach der Installation die App einmal mit Internetverbindung starten – ab dann wird kein Internet mehr gebraucht.

## Regeln

- Ziehe die Teile aus der Ablage auf das 10×10-Feld. Es liegen immer drei Teile bereit; nach jedem Ablegen kommt sofort ein neues nach.
- Volle Reihen und Spalten verschwinden.
- Die Teile werden fair gelost: höchstens ein 3×3-Block und höchstens zwei große Teile gleichzeitig.
- Das Spiel endet, wenn keines der drei Teile mehr passt.

**Punkte**

| | |
|---|---|
| Jedes gesetzte Feld | 10 |
| Reihen/Spalten gleichzeitig abgeräumt | 1 → +100 · 2 → +300 · 3 → +600 · 4 → +1000 … |
| Combo (abschaltbar): Abräumen in direkt aufeinanderfolgenden Zügen | +100, +200, +300 … |
| Leeres Brett (abschaltbar) | +1000 |

## Funktionen

- **Ohne Werbung, ohne Tracking, ohne Konto** – alle Daten bleiben auf dem Gerät
- **Offline:** lädt sich einmal komplett herunter; das Internet wird nur benutzt, wenn man in den Einstellungen „Nach Updates suchen“ antippt
- **Bestenliste** mit den zehn besten Ergebnissen (Pokal oder Punktestand antippen)
- Bisheriger Highscore lässt sich beim allerersten Start einmalig übernehmen
- Sparsam: im Ruhezustand wird nichts gezeichnet und nichts berechnet

## Entwicklung

Reines HTML, CSS und JavaScript – kein Build-Schritt, keine Laufzeit-Abhängigkeiten.

```sh
npm test          # Spiellogik testen
npm run serve     # lokal starten: http://localhost:8080
npm install       # einmalig, nur für die Icons nötig
npm run icons     # App-Icons aus tools/icon.html erzeugen (braucht Google Chrome)
```

Spielregeln und Punkte stehen in `src/logic.js`, das Zeichnen in `src/render.js` und `src/main.js`.

**Neue Version veröffentlichen**

1. Änderungen machen; neue Dateien in `version.json` unter `files` eintragen
2. `version` in `version.json` erhöhen und pushen
3. In der App: Einstellungen → „Nach Updates suchen“

`sw.js` möglichst unverändert lassen – sonst sucht der Browser selbstständig nach Updates.

## Lizenz

Copyright © 2026 Poridur

Dieses Programm ist freie Software: Du kannst es unter den Bedingungen der
[GNU General Public License, Version 3](LICENSE) oder (nach deiner Wahl) jeder späteren Version
weitergeben und/oder verändern. Es wird ohne jede Gewährleistung bereitgestellt.
