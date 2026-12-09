# Sternenflucht

Ein Weltraum-Roguelike im Browser: Steuere ein kleines Raumschiff samt Crew durch sechs Sektoren, während die Flotte der Hegemonie dich jagt. Echtzeit-Gefechte mit Pause, Energieverteilung, Crew-Management, Entern und dauerhafte Freischaltungen.

## Starten

Einfach `index.html` im Browser öffnen – kein Build, keine Abhängigkeiten.
(Optional über einen lokalen Server: `python3 -m http.server` und dann `http://localhost:8000` aufrufen.)

## Inhalte

- **6 Schiffe**: Aurora, Bastion, Hammer, Konstrukt, Phantom, Schwarmträger – jeweils mit eigenem Grundriss, Systemen, Waffen und Startcrew. Weitere Schiffe werden mit Sternenstaub freigeschaltet.
- **6 Völker** mit eigenen Stärken: Mensch (lernt schneller), Kryll (Nahkampf, schnell), Sylphe (Regeneration, Reparatur), Voltari (+1 Energie für das System im Raum), Golemit (robust, feuerfest), Mechanoid (braucht keinen Sauerstoff).
- **6 Fertigkeiten** pro Crewmitglied (Steuern, Antrieb, Waffen, Schilde, Reparatur, Kampf), die durch Benutzung steigen.
- **9 Systeme**: Schilde, Antrieb, Waffen, Sauerstoff, Krankenstation, Teleporter, Tarnfeld, Cockpit, Sensoren – aufrüstbar in der Werft.
- **14 Waffen** in fünf Typen: Laser, Ionen, Raketen, Strahlen, Splitter.
- **10 Module** mit passiven Boni.
- **20 Ereignisse** mit Sonderoptionen für bestimmte Völker und Systeme, Läden, Kapitulationsangebote, fliehende Gegner, Enterkommandos und ein zweiphasiges Flaggschiff als Endgegner.
- **Dauerhafter Fortschritt**: Sternenstaub nach jedem Flug für Forschung (Rumpf, Reaktor, Startkapital, Veteranen, Rabatte …), neue Schiffe und Völker. Gespeichert im `localStorage` des Browsers.

## Neu: Schwierigkeit, Routen, Varianten, Boss

- **Schwierigkeitsgrade** Leicht, Normal, Schwer – im Hangar wählbar.
- **Routenwahl**: Am Ausgang jedes Sektors wählst du zwischen zwei Sektortypen (z. B. Kryll-Brutwelten, Orun-Nebel, Freihändlerzone, Asteroidengürtel …).
- **Schiffsvarianten**: Jedes der 6 Schiffe hat zwei weitere Varianten (B, C), freigeschaltet über Quests.
- **Endgegner in zwei Gefechten**: Nach Phase 1 flieht das Flaggschiff zu einem anderen Leuchtfeuer und kämpft dort frisch bemannt mit neuer Bewaffnung.

## Android-App

Im Ordner `android/` liegt ein Android-Projekt (WebView-Hülle, Querformat, Vollbild). Bei jedem Push baut der GitHub-Workflow `.github/workflows/android-apk.yml` automatisch eine APK und veröffentlicht sie als Release (`apk-<Nummer>`) – herunterladen und auf dem Handy installieren (Installation aus unbekannten Quellen erlauben).
Lokal bauen: `android/build-apk.sh` (benötigt JDK 17, Gradle ≥ 8.7 und Android-SDK).

## Grafik

Alle Grafiken werden prozedural im Browser erzeugt – ohne externe Bilddateien:
Nebel und Sternenfelder je Sektor, Planeten mit Atmosphäre und Ringen, Schiffsrümpfe mit Panzerplatten, Flügeln, Triebwerken und Cockpitkanzel, eingerichtete Räume mit animierten Systemen, drehbare Geschütztürme, Crew-Figuren je Volk mit Laufanimation, Schildblasen mit Treffereffekten, Partikel-Explosionen, Feuer, Rauch, Hüllenbrüche und zerbrechende Wracks. Die Oberfläche nutzt eigene Vektor-Icons und rendert scharf auf hochauflösenden Displays.

## Steuerung

| Eingabe | Aktion |
|---|---|
| Leertaste | Pause (Befehle gehen auch pausiert) |
| Linksklick Crew / Rahmen ziehen | Crew auswählen (Shift: mehrere) |
| Klick auf Raum | ausgewählte Crew dorthin schicken |
| Linksklick / Rechtsklick System | Energie zuweisen / entziehen |
| Klick auf Waffe, dann Feindraum | Waffe einschalten und Ziel wählen (Tasten 1–4) |
| J / U | Sternenkarte / Schiff aufrüsten |
| C / T | Tarnfeld / Entern |
| F | doppelte Geschwindigkeit |

## Projektstruktur

```
index.html, style.css
js/util.js     Hilfsfunktionen
js/data.js     Völker, Fertigkeiten, Systeme, Waffen, Module, Schiffe, Sektoren
js/meta.js     dauerhafte Fortschritte
js/ship.js     Schiffs- und Crewsimulation, Crew-KI
js/combat.js   Waffen, Treffer, Gegnergenerierung, Entern, Endgegner
js/events.js   Textereignisse
js/map.js      Sternenkarte und Sektoren
js/icons.js    Vektor-Icons (Canvas und HTML)
js/gfx.js      prozedurale Grafik: Nebel, Planeten, Schiffsrümpfe, Crew-Figuren
js/render.js   Canvas-Darstellung, Effekte, Partikel
js/ui.js       HUD, Dialoge, Laden, Werft, Menüs
js/main.js     Spielzustand, Hauptschleife, Eingabe, Ton
```
