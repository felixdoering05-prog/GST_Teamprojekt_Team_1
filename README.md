<div align="center">

# 🏢 Nala Solutions · KI trifft Gebäude

### Digitaler Gebäudezwilling · BIM · Gebäudeautomation · Künstliche Intelligenz

**GST-Teamprojekt 1 · Hochschule Darmstadt · Gebäude D21**

*Gebäude verstehen, Daten verknüpfen und Technik intelligent bedienen – im Browser und auf dem iPhone.*

[**🌐 Dashboard**](https://nala-solutions.de) · [**✨ Projektseite**](https://kitrifftgebäude.de) · [**📋 Aufgaben**](../../issues) · [**📝 Änderungen**](CHANGELOG.md)

<sub>Dashboard: nala-solutions.de · Öffentliche Landingpage: kitrifftgebäude.de · Für das Dashboard ist eine Anmeldung erforderlich.</sub>

</div>

---

## 💡 Die Idee

Ein Gebäude besteht aus mehr als Plänen: Räume, Anlagen, Dokumente, Messwerte und Zuständigkeiten gehören zusammen. **KI trifft Gebäude** führt diese Informationen in einem digitalen Gebäudepass zusammen und verbindet sie mit einem interaktiven **IFC-/BIM-Modell**.

Am Beispiel des Hochschulgebäudes **D21** entwickeln wir einen Prototyp, der Gebäudeinformationen im Web und auf dem iPhone nutzbar macht. KI unterstützt bei der Suche und Bedienung; ESP32- und Home-Assistant-Anbindungen sind implementiert; seit 29.11. sind laut technischem Statusbericht 171 Vilisto-Thermostate in D21 lesend angebunden. Datenrechte und reproduzierbare Revit-Anbindung bleiben gesondert zu prüfen.

## ✨ Funktionen im Überblick

| Bereich | Was der Prototyp bietet |
| :--- | :--- |
| 🏠 **Digitaler Gebäudepass** | Gebäude, Fotos, Dokumente und Pläne zentral verwalten; Zugriff über persönliche Konten und Freigaben |
| 🧊 **BIM & IFC** | 3D-Modelle ansehen, Geschosse und Bauteile auswählen, Ansichten verändern und Modellinformationen abfragen |
| 📱 **Web & iPhone** | React-/Vite-Dashboard und native SwiftUI-App mit gemeinsamer Server-Datenbasis |
| 🌡️ **Sensorik & Energie** | Dashboards, CSV-Import und Auswertungen; reale, simulierte und wetterbasierte Werte werden unterschieden |
| 💡 **Gebäudeautomation** | Erste private Home-Assistant-Lampenanbindung mit Zuordnung zu Gebäuden und IFC-Räumen |
| 🤖 **KI & Sprache** | Gebäudeassistent mit Google Gemini, IFC-Fakten als Kontext und bewusst gestartete Sprachfunktionen mit ElevenLabs |
| 👥 **Zusammenarbeit** | Gebäudefreigaben, Einladungen, gemeinsame Dokumente und Team-Chat; gebäudebezogene Rollen und Zeitplanung im Quellcode ergänzt ([#229](../../pull/229), [#230](../../pull/230)) |
| 🗺️ **Karten & Heatmaps** | Standortbezogene Ansichten, Kartenumgebung und klar gekennzeichnete Wetter-/Simulationsdaten |
| 📐 **Plan → IFC** | Unterstützte Erzeugung **prüfbarer Entwürfe** aus Plänen; keine automatische fachliche Freigabe |

> **Wichtig:** Dies ist ein Entwicklungsprototyp. Eine private Lampensteuerung ist **keine** Anbindung der D21-Gebäudeautomation. Wetter- und Simulationsdaten sind **keine** echten D21-Sensormesswerte. Ein erfolgreicher Build ersetzt keinen Praxistest.

## 🚀 Projektstand

**Dokumentationsstand: 3. Dezember 2026 (gemergter Stand bis 3.12.; kein eigener Geräte- oder Produktionstest).** Für den tagesaktuellen Code- und Freigabestatus gelten die [Pull Requests](../../pulls) und der [Changelog](CHANGELOG.md).

| Thema | Nachgewiesener Stand / Grenze |
| :--- | :--- |
| **iPhone-App** | Aktueller gemergter Quellstand laut Statusbericht **1.0.156**: iPhone-App heißt **Nala**, die Gebäudeassistentin hat einen eigenen Reiter mit überarbeitetem Chat ([#198](../../pull/198), [#200](../../pull/200), [#201](../../pull/201)); zuvor Produktname **Nala Solutions**, zusätzlich Planerkennung aus Fotos/Scans und Korrektur-Editor ([#185](../../pull/185)), gemeinsame Sensor-Raum-Zuordnung ([#187](../../pull/187)), ESP32-/BME280-Raumbezug ([#188](../../pull/188)), Fortschritt und Ebenenwahl beim Planentwurf ([#194](../../pull/194)). Seit Version 1.0.153 sind Teams, Gebäudegruppen, Rollen und Zeitplanung auch in der nativen App ergänzt ([#238](../../pull/238)). Version 1.0.155 ergänzt Team-Kontaktfreigaben, Kontaktanzeige, Einladungen bestätigter Kontakte zu Teamgebäuden sowie das Entfernen von Teams (nur Leitung, nicht Standardteam) und Titeln ([#252](../../pull/252)); Geräteinstallation und produktive Rechteprüfung bleiben gesondert nachzuweisen. Version 1.0.154 verbessert die Raumlicht-Darstellung einschließlich Farbe und Helligkeit ([#240](../../pull/240)); die tatsächliche Gerätesteuerung und iPhone-Installation wurden hier nicht geprüft. Seit Version 1.0.149 vereinheitlicht die App Lampenkarten, verhindert doppelte Home-Assistant-Lampeneinträge und erlaubt die Raumänderung importierter Lampen ([#219](../../pull/219)). Ergänzt sind Wartungsplan, persönliche Messwertregeln sowie eine Energieübersicht aus Home Assistant (#225, #226). Eine Installation dieses Gesamtstands ist nicht nachgewiesen; direkte Installation war zuletzt durch die fehlende Geräteregistrierung im Hochschul-Developer-Team blockiert. |
| **Web & IFC** | **[nala-solutions.de](https://nala-solutions.de)** ist laut Repository-Konfiguration der Dashboard-Zugang mit persönlicher Account-Anmeldung, ohne vorgeschalteten Browser-Passwortdialog ([#193](../../pull/193)). **[kitrifftgebäude.de](https://kitrifftgebäude.de)** bleibt die öffentliche Landingpage. Dashboard-Widgets, gemeinsame Gebäudemappen, IFC-Viewer und Heatmaps sind integriert. Die Webnavigation, Team-/Rechteverwaltung und Zeitplanung wurden im Quellcode überarbeitet ([#229](../../pull/229), [#230](../../pull/230)). [#244](../../pull/244) hat am 19.11. das Dashboard-Layout neu gegliedert (Gebäude, Auswertung, Betrieb, Team & Einstellungen), den Kalender unter Betrieb einsortiert und Formulare übersichtlicher angeordnet. Laut PR nur Layoutänderungen, keine neuen Rechte; lokaler Build und ESLint erfolgreich, kein produktiver Funktionstest belegt. Raum-Popups mit Sensorwerten, Raumumbenennung und eine Sensorzuordnung mit Rückfrage sind im Quellcode dokumentiert ([Arbeitsbericht 17.11.](docs/protokolle/2026-11-17-raum-popups-sensoren.md)); automatische Zuordnung ist nicht mit einer fachlich geprüften D21-Sensorintegration gleichzusetzen. |
| **Teams und Kalender** | Teamdesign, Einladungen, Rollen und Gebäudegruppen sind gemergt ([#236](../../pull/236), [#238](../../pull/238), [#239](../../pull/239)). Ein Wartungskalender mit Wiederholungen und Raum-/Sensorbezug wurde in #239 ergänzt, in [#241](../../pull/241) zeitweise entfernt und in [#242](../../pull/242) wiederhergestellt. **Achtung Datenbestand:** #241 entfernte laut PR-Beschreibung die Tabelle `app_building_schedules`; #242 stellt die Funktion, nicht jedoch bereits gelöschte Termine wieder her. Ob ein produktiver Datenverlust eingetreten ist, ist **nicht bestätigt**; vor Einsatz Datenbankmigration, Backups und Termine prüfen. |
| **Sensorik** | ESP32-Testübertragung, gemeinsame Raumzuordnung und BME280-/IFC-Raum-Schnittstelle implementiert ([#180](../../pull/180), [#187](../../pull/187), [#188](../../pull/188)). Simulation und echte Messungen bleiben getrennt. Laut Statusbericht liefen zwei ESP32 im Testaufbau mehrere Tage; D21-Vilisto-Werte sind seit 29.11. dokumentiert. Unabhängige Prüfung und Freigabe bleiben offen. |
| **Plan → IFC** | Vektorvermessung, Erkennung von Fotos/Scans, Korrektur-Editor und Ebenenwahl sind gemergt. Vorübergehende Gemini-Überlastung wird wiederholt und als vorübergehend gemeldet ([#190](../../pull/190)); Planrahmen-Erkennung korrigiert ([#191](../../pull/191)). Ergebnisse bleiben prüfpflichtige Entwürfe. |
| **KI** | Dokumentinhalte benötigen eine gesonderte Freigabe für die konkret ausgewählte Datei; die bisherigen Apps übertragen im Chat weiterhin keine PDF-/Bildinhalte. Lesende Gemini-Werkzeuge für IFC-Räume, Bauteile, Messwerte, Wetter und Geräte sind gemergt ([#161](../../pull/161)); Mengen, Kollisionshinweise, Elementfilter und Modellvergleich wurden ergänzt ([#164](../../pull/164)). Ergebnisse bleiben fachlich zu prüfen |
| **D21-Messdaten** | 171 Vilisto-Thermostate seit 29.11. laut [Statusbericht](docs/statusbericht-2026-12-04.md) lesend angebunden ([#306](../../pull/306)–[#311](../../pull/311)); Temperatur mit Gerätezeitstempel. Fachliche Freigabe und unabhängige Prüfung bleiben offen. |
| **Revit-Anbindung** | Modell-/IFC-Arbeit vorhanden; reproduzierbarer automatischer Revit→Server-Prozess noch offen |

**Zuletzt geplanter Projekttermin:** 23. November 2026, 14:00 Uhr · Green Office, Gebäude C10. Durchführung und Protokoll noch zu verifizieren ([#246](../../issues/246)); nächster geplanter Professorentermin: 04.12.2026; [Statusbericht und Vorführungsvorschlag](docs/statusbericht-2026-12-04.md), kein Sitzungsprotokoll.  
**Geplante Abgabe:** 5. Februar 2027.

**Web-Update 23.11.:** [#247](../../pull/247) und [#248](../../pull/248) sind gemergt: Teamlogo, direkt verschiebbare und konfigurierbare Widgets, scrollbare Widgetlisten und Gebäudegruppenverwaltung. Laut PRs Build, Lint und 44 Viewer-Tests erfolgreich; #247 meldet weiterhin Typecheck-Fehler. [#249](../../pull/249) (Widgethöhen und einklappbare Teamlisten) wurde am 24.11. gemergt; die Größenoption „Lang“, interne Scrollbereiche und einklappbare Listen sind enthalten. Laut PR Lint, Build und 44 Viewer-Tests erfolgreich. Kein produktiver Funktionstest nachgewiesen.

**Web-Update 25.11.:** Teambezogene Gebäude- und Gruppenfilter ([#269](../../pull/269)) sind im Hauptbranch enthalten. Neu ist die experimentelle WLAN-Präsenz mit RuView: standardmäßig deaktiviert, ESP32-S3-Brücke, Raumzuordnung und geschätzte Belegung; veraltete Werte werden gekennzeichnet. Siehe [Changelog](CHANGELOG.md) und [Brückendokumentation](sensorik/ruview-bridge/README.md). Hardwarevalidierung, Datenschutzfreigabe und produktive Rechteprüfung sind nicht nachgewiesen; keine medizinische oder sicherheitskritische Nutzung. Vor einem Pilotbetrieb Freigaben, Datenminimierung und Löschfristen prüfen.

**Web-Update 26.11.:** [#273](../../pull/273) vereinheitlicht Gebäudeauswahl, Meldungen, IFC-Raumfokus und raumbezogenen KI-Kontext. [#274](../../pull/274) ergänzt Raum-QR-Codes und Fotomeldungen; physischer Smartphone-Scan steht aus. [#275](../../pull/275) ergänzt Wartungsdokumente, IFC-Anlagenverknüpfung und Anlagentrends; #261, #265 und #266 sind geschlossen. Historische Wartungsüberfälligkeit bleibt mangels historischer Statusdaten eingeschränkt. [#289](../../pull/289) ergänzt geschützte Gruppen-/Kalenderanhänge, Wiederholungen, Prioritäten und Raum-/Geschosszuordnung. [#290](../../pull/290) und [#291](../../pull/291) erweitern Strom-/Wasseransichten um Verbrauch, PV, Speicher, Tarife, Abrechnung und CSV-Export. Laut #291 bestanden 56 Viewer-, 33 betroffene Backend- und acht Home-Assistant-Tests sowie lokale Browsertests mit synthetischen Daten. Kein produktiver D21-Messnachweis oder eigener Testlauf. Die iPhone-Angleichung ist in #276–#288 geplant, nicht als umgesetzt nachgewiesen.

**Update 01.12.:** [#330](../../pull/330) verbessert nachvollziehbare KI-Antworten und Sensorbezug; [#331](../../pull/331) und [#333](../../pull/333) integrieren das neue Logo in Web und Landingpage. [#332](../../pull/332) trennt Raumklima von der Übersicht, [#334](../../pull/334) korrigiert den Raumkartenstatus bei fehlenden Einzelwerten und [#335](../../pull/335) liest ältere D21-Messwerte aus dem Vilisto-Archiv. [#336](../../pull/336) ergänzt die Arbeitsdokumentation und den Statusbericht für den 04.12. Laut Bericht ist das Kontolimit von 20.000 Messdatensätzen ein offener Betriebsblocker für ESP32-Daten. Die offenen PRs #337–#339 sind nicht als gemergte Funktionen gewertet.

**Update 03.12.:** [#341](../../pull/341) und [#342](../../pull/342) ergänzen Bodenfeuchte im Web-Dashboard und BIM-Raumpopup (Warnung unter 40 %, kritisch unter 30 % als Standard). Firmware und Tests sind vorhanden; Hardware- und Browserabnahme bleiben offen. App-Endpunkte mit festem Metrik-Enum schließen Bodenfeuchte weiterhin aus. [#343](../../pull/343) behebt das ESP32-Kontolimit im Quellcode durch ein separates Messwertarchiv und eine auf 24 Stunden begrenzte Anzeige mit Erhalt des neuesten Sensorwerts. Laut PR 342 Backend-Tests bestanden, zwei übersprungen. Seit 27.11. abgelehnte Werte sind nicht wiederherstellbar. Produktivmigration, neue Messwertannahme und Archivverlauf sind noch nachzuweisen.

### 🎯 Aktuelle Prioritäten

**Vor der Vorführung am 04.12.:** D21-Livewerte und Archivverlauf, Datenrechte, ESP32-Archivmigration und erneute Messwertannahme nach #343 sowie iPhone-Demo prüfen. Danach Revit-Übergabe, wissenschaftliche Gegenprüfung (M3) und Abgabedokumentation (M4). Fehlende Sitzungsnachweise vom 10.11. (Freigabe) und 23.11. (Durchführung/Absage) bleiben offen, auch wenn zugehörige Issues geschlossen wurden.


1. **P1 · [#243](../../issues/243)** – nach Kalender-Entfernung/Wiederherstellung Produktivmigration, Backups, Terminbestand und Regressionstests nachweisbar prüfen; kein Datenverlust behauptet.
2. **P1 · [#74](../../issues/74)** – Vilisto-Integration mit Datenquelle, Einheit, Zeitstempel, Freigabe und Testnachweis fachlich abnehmen; technische Umsetzung laut Statusbericht vorhanden.
3. **P1 · [#102](../../issues/102)** – Sensoren, Thermostate, Schnittstellen und Datenrechte abstimmen.
4. **P1 · Datenschutz/Freigaben** – [#105](../../issues/105) ist in GitHub geschlossen; der Issue-Text enthält weiterhin ungeprüfte Checklistenpunkte. Abschlussgrund und Freigaben vor einer fachlichen Erledigt-Meldung nachweisen.
5. **P1 · [#101](../../issues/101)** – Hochschul-KI-Infrastruktur und Zugänge prüfen.
6. **P2 · Revit-/IFC-Übergabe** – [#73](../../issues/73) ist in GitHub geschlossen; die dokumentierten offenen Arbeitsschritte und der reproduzierbare Server-Prozess sind getrennt zu verifizieren.
7. **P2 · Protokollprüfung** – [Entwurf 10.11.](docs/protokolle/README.md) durch tatsächlich Beteiligte prüfen und freigeben; keine Anwesenheiten oder Beschlüsse ergänzen, die nicht belegt sind.
8. **P2 · [#189](../../issues/189)** – ESP32-Hardwaretest und reale Sensorübertragung dokumentieren; implementierte Serverbasis ersetzt keinen Hardwaretest.
9. **P2 · Review** – Ideenradar (#220), Landingpage (#221), Marktforschung (#223) und Wartung/Automationen (#225) sind integriert. README-Pflege (#222) und Energie/Dokumente (#226) sind mit Integrationskorrekturen enthalten. Die Dateifreigabe ist serverseitig vorbereitet; eine Auswahl und Freigabeoberfläche in den Apps fehlt noch. Die erweiterte Marktforschung ([#245](../../pull/245)) und das Ideenradar ([#232](../../pull/232)) wurden am 23.11. gemergt. Der aktuelle Status steht in der [Pull-Request-Liste](../../pulls).

Weitere Prioritäten (26.11.): P1 iPhone-Gebäudeauswahl [#288](../../issues/288) als Grundlage der mobilen Angleichung; P2 Gebäudeübersicht #264, Abnahme der Energie-/Kalendererweiterungen #258/#267 (Umfang noch offen); P3 SAP #260 und E-Mail #263 nach Anforderungsklärung. Projektboard nicht direkt verifiziert.

[Alle Issues](../../issues) · [Offene Pull Requests](../../pulls) · [Aufgabenübersicht](docs/aufgabenplan.md)

### 🗒️ Protokolle und Review

**Abgleich 24.11.:** Für den geplanten Termin vom 23.11. fehlt weiterhin ein bestätigtes Protokoll; [#246](../../issues/246) deckt die Verifikation ab. Am 26.11. direkt geprüft: #196 und #246 sind seit 24.11. geschlossen, das Protokollverzeichnis weist jedoch weiterhin den Entwurf vom 10.11. und keinen Eintrag zum 23.11. aus. Freigabe bzw. Durchführung/Absage bleiben fachlich zu belegen.

**Abgleich 20.11.:** Der Teamtermin vom 10.11. bleibt laut Protokollverzeichnis ein Entwurf ([#196](../../issues/196)). Für weitere mögliche Teamtermine liegen hier keine freigegebenen Sitzungsnachweise vor; fehlende Anwesenheiten oder Beschlüsse werden nicht ergänzt. Der historische [Aufgabenplan](docs/aufgabenplan.md) ist ein Planungsvorschlag und nicht automatisch der aktuelle Erledigt-Status. Projektboard-Status und Hardware-/TestFlight-Abnahme sind gesondert zu verifizieren.


Das [Sitzungsprotokoll vom 03.11.](docs/protokolle/README.md) ist freigegeben. Der Termin vom **10.11.** bleibt **Entwurf** und benötigt Gegenprüfung durch Beteiligte. Technische Arbeitsberichte sind keine freigegebenen Teamprotokolle.

Am 18.11. wurden zusätzlich **#228 (Dateifreigabe/Energiewerte), #229 (gebäudebezogene Rollen und Zeitplanung), #230 (Webnavigation und Rollenoberfläche) und #231 (CI-abhängiger Deploy-Workflow)** gemergt. #231 beschreibt einen automatisierten Veröffentlichungsweg, belegt aber ohne Produktionsnachweis keine erfolgreiche Bereitstellung. **#232 (Energiezähler nach Rücksetzung)** wurde am 23.11. gemergt; der synthetische Vergleich ist kein produktiver Messnachweis. **#233 (Team-Branding/Gebäudegruppenrechte)** ist mittlerweile integriert; #236, #238 und #239 belegen nachfolgende Teamfunktionen. Das Kalender-Datenrisiko aus #241/#242 wird in [#243](../../issues/243) untersucht; ein Datenverlust ist nicht nachgewiesen.

Die vormals offenen PRs **#153, #163, #167, #168, #169, #171 und #173 sind inzwischen zusammengeführt**. Sie werden nicht weiter als ausstehende Reviews geführt. Code-Merge, Geräteinstallation, TestFlight-Veröffentlichung und fachliche Abnahme bleiben getrennte Nachweise.

[Arbeitsabschluss 16.11. · veröffentlichter Stand, Prüfungen und nächste Schritte](docs/protokolle/2026-11-16-technischer-arbeitsabschluss.md)

## 🧩 So funktioniert das System

```mermaid
flowchart LR
    R["Revit / IFC"] --> M["Digitales Gebäudemodell"]
    W["Web-Dashboard"] <--> A["API · Node/Express"]
    I["iPhone · SwiftUI"] <--> A
    A <--> D[("PostgreSQL · Gebäude & Dokumente")]
    M --> W
    M --> I
    A --> K["Gemini · KI-Assistent"]
    A --> H["Home Assistant · private Testgeräte"]
    I --> S["ElevenLabs · Sprache"]
    X["D21 · Vilisto lesend"] --> A
```

**Sicherheit und Datenhaltung:** Gebäudezugriffe werden serverseitig geprüft. API-Schlüssel gehören nicht ins Repository. Die ursprünglichen IFC-Dateien bleiben bei Ansichtsänderungen erhalten. KI- und Sprachdienste erhalten nur die jeweils vorgesehenen Daten und Berechtigungen.

[Technische Details](dashboard/README.md) · [iOS-App](ios/README.md) · [IFC-Viewer](docs/web-bim-viewer.md) · [Geräte & Räume](docs/geraete-raeume-rgb-karten.md)

## 👥 Unser Team

| Teammitglied | Schwerpunkt |
| :--- | :--- |
| **Felix** | Projektkoordination, Server, iPhone-App |
| **Emir** | Web-App, Oberfläche und Web-Assistent |
| **Benjamin** | Sensorik, Schnittstellen und Datenintegration |
| **Lukas** | Revit, IFC und Datenschutzthemen |
| **Josef** | Revit-Modellprüfung und KI-Infrastruktur |
| **Vincent** | Landingpage, Dokumentation und Präsentation |

[Ausführliche Verantwortlichkeiten](docs/verantwortlichkeiten.md) · [Zusammenarbeit](CONTRIBUTING.md)

## 📚 Dokumentation

| Thema | Weiterführende Informationen |
| :--- | :--- |
| 📌 **Aktuelle Änderungen** | [CHANGELOG.md](CHANGELOG.md) · [Pull Requests](../../pulls) |
| 🗓️ **Protokolle** | [Sitzungs- und Arbeitsprotokolle](docs/protokolle/README.md) |
| 🧊 **BIM / Revit** | [Revit](revit/README.md) · [IFC im Web](docs/web-bim-viewer.md) · [Modellprüfung](docs/revit-planrekonstruktion.md) |
| 📱 **App / Backend** | [iOS](ios/README.md) · [Dashboard](dashboard/README.md) · [Konten-API](docs/konten-api.md) |
| 🤖 **KI & Sprache** | [Gemini](docs/gemini-gebaeudeassistent.md) · [Live-Sprache](docs/iphone-live-sprachassistent.md) |
| 🧪 **TestFlight** | [Externe Beta – Stand und Grenzen](docs/testflight-externe-beta-100.md) |
| 🔎 **Marktforschung** | [Wettbewerbsvergleich](marktforschung/README.md)  |
| 💡 **Ideenradar** | [Neue Ansätze](docs/ideenradar/README.md) |
| 🗂️ **Projektorganisation** | [Projektsteckbrief](docs/projektsteckbrief.md) · [Aufgabenplan](docs/aufgabenplan.md) |

**Protokollstatus:** 03.11.2026 freigegeben; 10.11.2026 als Entwurf dokumentiert und noch gegenzuprüfen. Technische Arbeitsberichte sind keine freigegebenen Sitzungsprotokolle.

**Private D21-Dateien:** [Projektdateien und Releases](https://github.com/felixdoering05-prog/D21-Projektdateien/releases/latest) – nur für berechtigte Teammitglieder. Keine nicht freigegebenen Pläne im öffentlichen Repository ablegen.

---

<div align="center">

**KI trifft Gebäude** · Hochschule Darmstadt · Gebäudesystemtechnik

*Ein Hochschulprojekt – entwickelt, getestet und Schritt für Schritt verbessert.*

</div>

[Historische Projektpflege vom 13.–14. November](docs/protokolle/2026-11-14-projektpflege-historisch.md) · [Aktuelle Änderungen](CHANGELOG.md)
