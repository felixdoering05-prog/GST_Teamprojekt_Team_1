# Darstellung, Raumklima-Verlauf und Heat Map · 1. Dezember 2026

Technischer Arbeitsnachweis, kein Teamtermin und keine fachliche Abnahme. Beauftragt von Benjamin, umgesetzt mit Claude. Anwendungsstand nach dem letzten Deployment: `b29a271` ([#335](../../pull/335)).

[← Protokollverzeichnis](README.md)

## Umgesetzt und veröffentlicht

| PR | Inhalt | Gemergt / deployt (MEZ) |
| :--- | :--- | :--- |
| [#323](../../pull/323) | **Raumkacheln im Dark Mode lesbar.** Die Messwert-Kacheln unter „Deine Räume“ blieben im Dark Mode hellgrau, die helle Schrift war kaum lesbar. Ursache: Die Dark-Mode-Ersetzung in `titan.css` erfasste `bg-slate-50` nur ohne Transparenz, nicht `bg-slate-50/60` und `/70`. Kontrast jetzt 11:1 für Werte, 6,4:1 für Beschriftungen. Profitieren auch Tabellenköpfe, Zeilen-Hover und Kennzahlenleisten. | 10:16 / 10:18 |
| [#324](../../pull/324) | **Schriftart wählbar.** Unter Einstellungen → Darstellung: Standard (Inter), Atkinson Hyperlegible, Lexend oder Source Serif 4. Die Schriften stehen unter der SIL Open Font License und kommen über `@fontsource` mit der Website, ohne Anfrage an fremde Server; geladen wird nur die gewählte. Gespeichert im Konto, neue Spalte `app_ui_preferences.font_family` (nur `ADD COLUMN IF NOT EXISTS`, Vorgabe `standard`). | 10:31 / 10:32 |
| [#327](../../pull/327) | **Raumklima-Verlauf mit wählbarem Zeitraum.** Statt fester 14 Stunden: 12 Std, 24 Std (Vorgabe), 7 Tage, 30 Tage, Max. Längere Zeiträume werden gröber gemittelt (Stunde, 2 Std, 6 Std, Tag), Lücken bleiben sichtbar. `Measurement/dashboard` nimmt das optionale Feld `range` an; ohne Feld bleibt es bei 14 Stunden. Ein Wechsel lädt nur das Diagramm still nach, die Auswahl merkt sich der Browser. | 10:47 / 10:50 |
| [#332](../../pull/332) | **Übersicht ohne doppelte Raumklimadaten.** Messwertverlauf und „Deine Räume“ stehen nur noch im Reiter Raumklima, auch in selbst gespeicherten Layouts. Die kleine Karte „Raumklima“ (Durchschnitt) bleibt in der Übersicht. | 11:06 / 11:24 (automatisch) |
| [#334](../../pull/334) | **„Keine Daten“ trotz Live-Wert.** Die Raumkarte wertete fehlende Messgrößen als schlechtesten Status. D21 hat nur Temperatur (Vilisto), daher stand dort „Keine Daten“. Der Status bewertet jetzt nur vorhandene Werte. | 11:18 / 11:24 (automatisch) |
| [#335](../../pull/335) | **D21: Verlauf über mehr als einen Tag.** Alle Thermostatwerte liegen im Vilisto-Archiv (29.628 seit 29.11.), die Anzeige hält aber nur die neuesten 6.000, bei 171 Thermostaten etwa einen Tag. Der Raumklima-Verlauf liest ältere Werte jetzt aus dem Archiv, ohne doppelt zu zählen. Keine Datenbankänderung. | 11:30 / 11:36 (automatisch) |
| [#328](../../pull/328) | **Heat Map: Raumwerte ohne Kasten.** Raumnummer und Temperatur stehen im Grundriss frei im Raum. Weil die Zahl auf der Heat-Farbe des Raums liegt, wählt sie ihre Schriftfarbe danach (dunkel auf hellen Tönen, weiß auf dunklem Blau und Rot); eine feste Farbe wäre im Dark Mode bei 20–24 °C kaum lesbar gewesen. Baut auf dem parallel gemergten [#325](../../pull/325) (Heatmap-Schrift) auf und macht ihn nicht rückgängig. | 10:54 / 10:57 |

Gemergt wurden #327, #328, #332 und #334 über Benjamins Konto, bevor Claude den Merge ausführte. #323 bis #328 hat Claude deployt. Ab #332 übernahm das automatische Deployment aus `main` (Workflow „Deploy production“, ebenfalls mit Datenbanksicherung). Die iPhone-App wurde nicht verändert.

## Prüfungen

- Jeder PR: alle sechs GitHub-Prüfungen erfolgreich (Backend Node und Python, Deployment guards, Home Assistant, IFC-Viewer, iOS-Simulator-Build).
- Lokal: Backend-Tests zuletzt 331, davon 329 bestanden und 2 wie bisher übersprungen; Frontend-Tests 65 bestanden; ESLint und Website-Build fehlerfrei.
- Neue Tests: Schriftart speichern und ungültige Werte ablehnen; alle Zeiträume, Ausrichtung der Zeitabschnitte, Max ab dem ersten Messwert, ungültige Zeiträume; gröbere Zeitabschnitte im Diagramm und Obergrenze der Punkte; Schriftfarbe je Heat-Farbe.
- Browser:
  - #323: Kontrast einer nachgebauten Kachel im Dark Mode gemessen.
  - #324: Alle drei Schriften laden lokal und greifen in Text und Überschriften; Auswahlfeld mit einem lokalen Testkonto.
  - #327: Lokale Test-API mit In-Memory-Datenbank und 40 Tagen Testmesswerten samt Lücke. Alle Zeiträume, Neuladen, 375 px Breite. Dabei behoben: Auswahl brach auf dem Handy in eine zweite Zeile um; bei 7 Tagen stand dasselbe Datum mehrfach an der Achse.
  - #328: Alle Heat-Farben von 16 bis 30 °C im hellen und dunklen Modus.
- Zusätzlich vor dem Merge von #324: Datenbankänderung an einer Tabelle wie in Produktion mit bestehender Zeile getestet; eine Server-Antwort mit dem neuen Feld durch den Code der iPhone-App dekodiert; Paketinstallation und Build in einer sauberen Kopie wie beim Deployment.
- #332: Im Browser geprüft: Übersicht ohne Verlauf und Räume; ein gespeichertes Layout mit den alten Widgets zeigt nur noch die Durchschnittskarte; Reiter Raumklima unverändert.
- #335: Ursache vorher in Produktion nur lesend geprüft (171 Thermostate, Archiv seit 29.11., Anzeige auf 6.000 Werte begrenzt). Neuer Test: Archivwert erscheint im 7-Tage-Verlauf, nicht im 24-Stunden-Verlauf, nicht doppelt; „Max“ beginnt beim ältesten Wert.
- Bei #328: `ios/ifc-viewer` lokal neu gebaut, weil die App `room-heat-colors.js` einbindet. Die gebündelten `IFCAssets` blieben unverändert.
- Betrieb: vor jedem Deployment Datenbanksicherung auf dem Server mit Prüfung (`BACKUP_VERIFIED`). Veröffentlichung ausschließlich über `d21-deploy`. Nach jedem Deployment: Website liefert die neue Version aus, neue Endpunkte ohne Anmeldung mit 401 abgewiesen, bei #324 die drei Schriftdateien abrufbar und alle vorhandenen Einstellungen auf `standard`.

## Weitere Punkte

| Thema | Stand |
| :--- | :--- |
| Teameinladung | Eine Einladung ins Team „Sensor Experimental“ schlug laut Benjamin fehl. Auf dem Server waren die Voraussetzungen erfüllt (Teamleitung, eigene Gebäude, bestätigter Kontakt). Vermutete Ursache: zwei ähnlich benannte Konten, von denen nur eines bestätigter Kontakt ist. Nur gelesen, nichts geändert; die Fehlermeldung wurde nicht reproduziert. |
| ESP32 zuhause | Bei der Suche nach der Ursache für D21 gefunden: Das Konto von Benjamin steht bei 19.996 von 20.000 Datensätzen, seit 27.11. 06:34 lehnt der Server die Werte beider ESP32 ab. Ein Archiv dafür war vorbereitet, wurde auf Benjamins Wunsch aber nicht umgesetzt. |
| iOS-Prüfungen in der Warteschlange | Bei #324 standen die beiden iOS-Prüfungen etwa zehn Minuten in der Warteschlange, weil der eigene Mac-Runner `xcode-27` keine Aufträge annahm. Danach liefen sie normal. Der Runner-Status ist für Benjamins Konto nicht einsehbar. |

## Noch offen

| Thema | Stand |
| :--- | :--- |
| Echte Daten im Browser | Keine der Änderungen wurde mit Produktivkonto und echten Sensordaten im Browser angesehen. Benjamin hat #323 im Dark Mode bestätigt. |
| Schriftart in der iPhone-App | Nicht umgesetzt. Die App ignoriert das neue Feld und behält die im Web gewählte Schrift beim Speichern bei. |
| Schriftschnitte | Atkinson Hyperlegible gibt es nur normal und fett; halbfette Stellen erscheinen normal oder fett. Lexend läuft breiter, lange Namen in der Seitenleiste werden eher abgeschnitten. |
| Tagesmittel bei „Max“ | Ausgerichtet auf UTC-Mitternacht, also eine Stunde (Sommer: zwei) neben der deutschen Tagesgrenze. |
