# Sitzungsprotokolle

[← Startseite](../../README.md)

Hier werden tatsächliche Teamtermine nachvollziehbar dokumentiert. Entwicklungsprotokolle und technische Arbeitsnachweise unten sind keine Teamtermine. Fehlende Termine und Beschlüsse dürfen nur anhand tatsächlicher Aufzeichnungen nachgetragen werden.

## Neues Protokoll erstellen

1. [Vorlage](VORLAGE.md) öffnen und den Markdown-Inhalt kopieren.
2. Im Ordner `docs/protokolle/` über **Add file → Create new file** eine Datei `JJJJ-MM-TT-teamtermin.md` anlegen; bei mehreren Terminen einen Zusatz verwenden.
3. Datum, Teilnehmende, Ergebnisse, Beschlüsse und konkrete Folgeaufgaben ausfüllen. Nicht besprochene Punkte als offen kennzeichnen.
4. Unter „Commit changes“ einen neuen Branch wählen und einen Pull Request erstellen. Eine teilnehmende Person liest gegen.
5. Nach dem Review Status und Freigabe im Protokoll ergänzen und den Eintrag unten verlinken. Folgeaufgaben als Issues anlegen.

Korrekturen nach Freigabe als datierten Nachtrag festhalten. Wichtige Beschlüsse zusätzlich im [Entscheidungsprotokoll](../entscheidungen.md) verlinken. Keine privaten Kontaktdaten eintragen: Das Repository ist öffentlich.

## Verzeichnis

| Datum | Thema / Protokoll | Protokollführung | Status |
| :--- | :--- | :--- | :--- |
| 10.11.2026 | [Glaskastensitzung · Teamprojekt App](2026-11-10-teamtermin-glaskasten.md) | Emir (mit ChatGPT-Unterstützung) | Entwurf – Review ausstehend |
| 03.11.2026 | [Vorstellung bei Bürgy](2026-11-03-teamtermin.md) | Nicht erfasst | Freigegeben durch Felix Döring am 10.11.2026 |

Status: Entwurf → im Review → freigegeben. Die Vorlage wird nicht als Sitzung gezählt.

## Technische Arbeitsberichte · neueste zuerst

Diese Einträge dokumentieren Entwicklungsarbeit und zählen nicht als Teamtermine. Für den aktuellen Gesamtstand und die Reihenfolge der jüngsten Änderungen siehe [CHANGELOG](../../CHANGELOG.md). Ältere Berichte bleiben als damalige Arbeitsnachweise erhalten.

- [04.12.2026 · Statusbericht für den Termin mit dem Professor](../statusbericht-2026-12-04.md) – Stand und Änderungen seit 6.11.2026 nach Themen, offene Punkte und Vorschlag für die Vorführung. Kein Teamtermin.

- [01.12.2026 · Darstellung, Raumklima-Verlauf und Heat Map](2026-12-01-darstellung-raumklima-heatmap.md) – Dark-Mode-Kacheln, wählbare Schriftart, Verlauf mit Zeitraum-Auswahl, Heat-Map-Werte ohne Kasten, Übersicht ohne Doppelung, „Keine Daten“ und D21-Verlauf behoben (#323, #324, #327, #328, #332, #334, #335). Kein Teamtermin.

- [01.12.2026 · nala-Logos in App-Farben](2026-12-01-vincent-nala-logos.md) – vollständiges Logo und separates Gebäudesymbol in Oliv/Schwarz; Einbindung im Seitenkopf zur Prüfung per Pull Request vorbereitet.

- [17.11.2026 · Landingpage im Webapp-Design](2026-11-17-vincent-landingpage-webapp-design.md) – Projektname „KI trifft Gebäude“, neues Layout und Browserprüfung.

- [17.11.2026 · Raum-Popups und Sensoren im Web-BIM-Viewer](2026-11-17-raum-popups-sensoren.md) – Sensorwerte als Klick-Popups je Raum, Umbenennen per Doppelklick, automatische Sensorzuordnung mit Nachfrage, Cache-Korrektur (#205, #207, #208, #209, #212). Kein Teamtermin.

- [16.11.2026 · Technischer Arbeitsabschluss](2026-11-16-technischer-arbeitsabschluss.md) – Dashboard-Domain, Account-Anmeldung, App-Quellstand, Sensor-/Planprozess und verbleibende Prüfungen. Kein Teamtermin.

- [10.11.2026 · Farbpalette für Building Sentinel](2026-11-10-vincent-building-sentinel-farbpalette.md) – Landingpage auf Dunkelblau und Pink abgestimmt.

- [10.11.2026 · Building Sentinel auf der Landingpage](2026-11-10-vincent-building-sentinel-logo.md) – Logo im Seitenkopf eingebunden.

- [04.11.2026 · Echte Daten, vereinfachte App und Lampenassistent](../app-echte-daten-lampenassistent.md) – Version 1.0.89 installiert; Kontofreigabe, echte Lampen, Prüfstand und Grenzen.

- [04.11.2026 · Kontoweite KI-Einstellung und Live-Sprachassistent](../iphone-live-sprachassistent.md) – technischer Erststand; neueste Installation und Lampensteuerung siehe Änderungsverlauf.

- [04.11.2026 · Private Home-Assistant-Lampendemo](../homeassistant-lampen-demo.md) – technische Anbindung einer ausdrücklich freigegebenen echten Lampe.

- [04.11.2026 · Gebäude-/Raumzuordnung, RGB und BIM-Kartenumgebung](../geraete-raeume-rgb-karten.md).

- [03.11.2026 · Vincents Landingpage](2026-11-03-vincent-landingpage.md)

- [03.11.2026 · Teamvorstellung und Projekttitel der Landingpage](2026-11-03-vincent-teamvorstellung.md) – bestätigte Namen und Rollen; Umsetzung, Ergebnisse und Fazit bleiben offen.

- [03.11.2026 · Geschütztes Server-Verwaltungsportal](2026-11-03-serververwaltung.md)

- [03.11.2026 · Gerätebereich und einfachere iPhone-Abläufe](2026-11-03-ios-geraete.md)

- [03.11.2026 · iPhone-Dashboard, Demo und datenbezogene Gemini-Auswertung](2026-11-03-iphone-dashboard-demo-ki.md)

- [03.11.2026 · Gebäudekarten, Chatlöschung und ElevenLabs](2026-11-03-karten-chat-elevenlabs.md)

- [WhatsApp-Projekt-Bot vorbereiten, 02.11.2026](2026-11-02-whatsapp-bot-prototyp.md)

- [n8n: GitHub-Meldungen und Erreichbarkeit, 02.11.2026](2026-11-02-n8n-automatisierungen.md)

- [Kontakte, Gebäudefreigaben und Chat, 02.11.2026](2026-11-02-kontakte-freigaben-chat.md)

- [Gemini-Gebäude-Assistent, 02.11.2026](2026-11-02-gemini-gebaeudeassistent.md)

- [IFC-Modellbefehle, 02.11.2026](2026-11-02-ifc-modellbefehle.md)

- [Gemeinsame Modellansicht und KI-Chat, 02.11.2026](2026-11-02-gemeinsame-modellansicht-ki-chat.md)

- [02.11.2026 · Projektpflege und Testprioritäten](2026-11-02-projektpflege-nachmittag.md) – Repository-Statusprüfung; kein Team-Sitzungsprotokoll.

- [Web-BIM-Viewer mit iPhone-Anbindung, 30.10.2026](2026-10-30-web-bim-viewer.md)

- [29.10.2026 · Claude-Zugänge, Baupläne und Campus-Heatmap](2026-10-29-projektstand-claude-heatmap.md) – Rückmeldung und Zuordnung dokumentiert; Einladung und Abrechnung offen.

- [IFC-Interaktion und Smart Home, 29.10.2026](2026-10-29-ifc-interaktion-smart-home.md)

- [29.10.2026 · Revit-EG-Arbeitsstand und IFC4-Prüfung](../revit-planrekonstruktion.md) – technischer Arbeitsnachweis mit 50 Wänden, 28 IFC-Räumen und dokumentierten offenen Abweichungen; kein freigegebenes Gebäudemodell.

- [28.10.2026 · iOS-Startbildschirm mit Projektlogo](2026-10-28-entwicklung-startbildschirm.md) – Umsetzung veröffentlicht; visuelle Abnahme offen.

- [28.10.2026 · Geführte Gebäudeanlage und Gebäudemappe](2026-10-28-gebaeudemappe.md) – Implementierung und lokale Prüfung.

- [28.10.2026 · Passwort-Wiederherstellung und Mail](2026-10-28-passwort-mail.md) – technische Vorbereitung; Absenderkonto fehlt.

- [28.10.2026 · IFC-Viewer und Serverablage](2026-10-28-ifc-viewer.md) – lokale 3D-Ansicht und zentrale Dokumentablage.

- [28.10.2026 · IFC-Modellbibliothek](2026-10-28-ifc-modellbibliothek.md) – Modellkarten, Suche und Fehlerwiederholung; Tests und Screenshots.

- [28.10.2026 · App-Symbol](2026-10-28-app-symbol.md) – Entwurf und Überarbeitung mit Glasoptik.

- [27.10.2026 · Einrichtung der gemeinsamen GitHub-/Server-Codeverwaltung](../protokoll-2026-10-27.md) – vorhandener technischer Arbeitsbericht von Benni; kein belegtes Team-Sitzungsprotokoll.
