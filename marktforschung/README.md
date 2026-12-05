# Marktforschung – KI trifft Gebäude

## 05.12.2026 – openMAINT: Open-Source-CAFM und IFC

Quellenabruf 05.12.2026. Neu im geprüften Vergleich, keine heutige Markteinführung oder Preisänderung belegt. openMAINT 2.4 (CMDBuild 4.2) bietet Anlagenregister, vorbeugende und korrektive Wartung, Kosten- und Energieverwaltung, IFC-3D-Viewer und konfigurierbare IFC-Synchronisation (u. a. aus Revit). Zielgruppen: Gebäudebetreiber, Hochschulen, öffentliche Einrichtungen, Industrie. Web-Kern unter AGPL kostenlos verfügbar; mobile App, Self-Service-Portal und bestimmte Integrationsconnectoren sind nicht Open Source, kommerzielle Subscription auf Anfrage. Eigenbetrieb erfordert laut Hersteller mindestens 4 Kerne, 16 GB RAM und 150 GB Speicher. Native KI-Sprache, Live-GA und konkrete Energieoptimierung nicht bestätigt.

Quellen: [Module](https://www.openmaint.org/en/product/modules), [BIM](https://www.openmaint.org/en/product/modules/gis-bim-support), [Version](https://www.openmaint.org/en/download/latest-version), [Lizenz](https://www.openmaint.org/en/download/license), [Services](https://www.openmaint.org/en/services).

**Nala-Abgleich:** [Statusbericht auf main](../docs/statusbericht-2026-12-04.md) (Datenstand 01.12., Blob 2647f8c337bacc31c15a487818133f4174b33551) dokumentiert IFC, Gemini/ElevenLabs, 171 lesend angebundene Vilisto-Thermostate, Wartung und Energie; automatische Revit-Server-Synchronisation offen. [PR #337](../../pull/337) am 05.12. offen, D21-AR-Validierung ausstehend. Keine eigenen Laufzeittests. **Chance:** mobiler IFC-Raum–Messwert–Sprachdialog als messbarer Bedienvorteil. **Risiko:** kostenloser CAFM-Kern und etablierte IFC-Synchronisation; Selbsthosting kein USP. Pilot: identischen IFC-Import, Modelländerung, Wartungsauftrag und Raumabfrage vergleichen; Einrichtungszeit und Vollkosten inklusive Support, KI und Mobilzugang erfassen. Exklusiver USP nicht belegt.


## 02.12.2026, morgens – SkySpark und Messwertqualität

**SkyFoundry SkySpark** (neu im geprüften Vergleich, keine bestätigte Neueinführung): Gebäudebetreiber, FM, Energie- und Systemintegratoren; regelbasierte Analytik (Axon), über 500 Analysefunktionen laut Anbieter, semantische Project-Haystack-Tags, Zeitreihen, Energie-/Fehlerberichte, lokale/Edge-/Cloud-Installation. IFC-/Revit-Nativviewer und Sprachassistent nicht bestätigt. [Produkt](https://skyfoundry.com/product/), [EULA, Abschnitt 4](https://skyfoundry.com/file/125/SkySpark-EULA-Updated-2016-02-01.pdf): Lizenz nach Datenpunkten, nicht Geräten. [US-Händler](https://www.energycontrol.com/Shop-Categories/Building-Automation-and-Controls/SkySpark-Point-Pack): 100 Punkte 400 USD, 1.000 Punkte 3.200 USD; separates gehostetes Erstjahresangebot für 100 Punkte 2.650 USD. Keine deutschen Listenpreise, Steuern, Wartung oder vollständige Integrationskosten bestätigt. [UKGBC, Mai 2021](https://ukgbc.org/resources/analytics-to-detect-anomalies-with-smart-devices-and-building-equipment/) bestätigt historisch kapazitätsbasierte Dauerlizenz bzw. SaaS. Keine aktuelle Preisänderung belegt. Abruf aller Quellen 02.12.2026.

**Nala-Abgleich:** [Antwortqualität](https://github.com/felixdoering05-prog/GST_Teamprojekt_Team_1/blob/main/docs/nala-antwortqualitaet.md), Blob 00c75e2df2104c45ba681588fe64cd05750556bb, direkt gelesen: serverseitige Messwertevidenz, sensorbezogene Trends statt vermischter Gebäudetrends, Qualitätsfilter, maximal 500 letzte Messpunkte, begrenzte Ergebnislisten (20 Analyse/10 Chat je Messgröße). Zwei synthetische Gemini-Proben laut Dokumentation; keine eigenen Laufzeittests. ElevenLabs-Agent muss separat aktualisiert werden. [vilisto-Doku](https://github.com/felixdoering05-prog/GST_Teamprojekt_Team_1/blob/main/docs/vilisto-anbindung.md), Blob eaf1ec9c8cd20d1fd994049e192b12f626e554f1: lesender Abruf, 171 Thermostate laut Team, Zeitstempelsemantik offen. Bei zwei separat lizenzierten Datenpunkten je Thermostat wären hypothetisch 342 Punkte zu kalkulieren; keine SkySpark-Integration getestet.

**Chance:** IFC-Raumkontext mit überprüfbaren Messwerten und verständlichen Prüfhinweisen verbinden. **Risiko:** etablierte regelbasierte Analytik und lokale Installation sind nicht exklusiv; Datenpunktkosten, Tagging, Wartung und KI-Kosten in TCO aufnehmen. Pilot: gleiche Messreihen und Fehlerfälle, Datenqualität, Fehlalarmquote und Zeit bis zur nachvollziehbaren Antwort vergleichen. Kein belegter USP oder Preisvorteil.


## 01.12.2026, abends – Heizungsdiagnostik / FDD

**Clockworks Analytics** (neu im Vergleich, keine bestätigte Neueinführung): FDD-Plattform für Hochschulen, Gewerbe, Krankenhäuser und FM-Dienstleister; liest bestehende Gebäudeautomation, priorisiert Auffälligkeiten, liefert mögliche Ursachen und Handlungsempfehlungen. Laut Anbieter keine Änderung von Sollwerten oder Regelungssequenzen. Preis und Lizenzdetails nicht öffentlich bestätigt; IFC-/Revit-Viewer und Sprachbedienung nicht nachgewiesen. [Hersteller-FAQ](https://clockworksanalytics.com/clockworks-answers/) (Abruf 01.12.2026; keine unabhängige Validierung).

**Autodesk Tandem:** IFC/Revit-Import, räumliche Heatmaps, historische Daten, Grenzwerte und Anlagenverfolgung; Free-Einstieg und kapazitätsbasierte Abos statt Nutzerlizenzen. Aktueller konkreter Preis nicht verifiziert, keine Preisänderung belegt. [Funktionen](https://www.autodesk.com/products/tandem/product-details), [Lizenzmodell](https://www.autodesk.com/products/Tandem/buy), Abruf 01.12.2026.

**Nala-Abgleich:** [room-heating.js](../dashboard/backend/src/room-heating.js), Blob de7ff903a529a38ba3fb42bb3f9df8f851e33ee3, direkt gelesen: Prüfhinweis bei mindestens 1 K Sollwertdefizit, mindestens 120 Minuten und drei Messungen, maximal 0,3 K Anstieg innerhalb der betrachteten Folge; maximal 75 Minuten Messlücke bzw. Messwertalter. Gleicher Sollwert, reale aktive Sensoren, keine Demo-Räume; widersprechende Thermostate unterdrücken den Hinweis. Kein Nachweis einer tatsächlichen hydraulischen Ursache, Energieeinsparung oder produktiven Abnahme. Haupt-README dokumentiert IFC, SwiftUI, Gemini, ElevenLabs und private Home-Assistant-Anbindung; automatisierter Revit-Prozess und D21-Freigabe dort offen. Keine eigenen Laufzeittests.

**Chance:** räumlich nachvollziehbarer Prüfhinweis mit Messwerten, Zeitstempeln und mobiler Bedienung für kleine Betreiber. **Risiko:** professionelle FDD bietet bereits Ursachenanalyse; Heatmaps und BIM+IoT sind ebenfalls nicht exklusiv. **Nächster Schritt:** D21-Fälle mit Fachpersonal klassifizieren, Fehlalarme und Erkennungsquote erfassen, alternative Ursachen (Fenster, Vorlauf, Ventil) prüfen. Kein belegter USP oder Preisvorteil.

**GitHub:** Vorheriger [PR #305](../../pull/305) am 01.12.2026 um 10:01 UTC gemergt; neue Recherche auf separatem Branch ab main.


## 01.12.2026, morgens – Wärmevisualisierung und Heizungsdiagnostik

Quellenabruf 01.12.2026; keine heutige Markteinführung oder Preisänderung belegt.

- [BimEx BIM-IoT](https://www.bimex.co/de/services/iot): Integrationsdienstleister für Betreiber und BIM-Teams; Anbieterreferenzen beschreiben IFC/GLB-Webviewer, Live-Sensoren, Raumluftqualitäts-Heatmaps und Anlagenzwillinge. Kein öffentlicher Preis oder standardisiertes Lizenzmodell in der geprüften Quelle; Sprachassistent nicht bestätigt. Neu im geprüften Vergleich, kein unabhängig getestetes Produkt.
- [Nemetschek dTwin](https://www.nemetschek-dtwin.com/pricing): bestehender Preisanker erneut bestätigt, Visualisierung ab 3.500 EUR/Jahr, Echtzeitintegration ab 5.000 EUR/Jahr, Enterprise individuell; jährliche Abrechnung, abhängig von Fläche und Speicher. Keine Preisänderung belegt.
- [Siemens Building X Versionshinweise](https://www.siemens.com/de-de/products/building-x/release-notes/): Release Juni 2026 mit laut Hersteller ISO-50001-zertifiziertem Energy Manager und KI-gestützten Nachhaltigkeitsabläufen. Keine Zertifizierung von Nala oder garantierte Energieeinsparung ableitbar.

**Nala-Abgleich:** [Commitvergleich](https://github.com/felixdoering05-prog/GST_Teamprojekt_Team_1/compare/a6109ae34fae2aacda7165b0ddeff3ddfa20cdf9...main) ergibt 17 Commits seit Referenzstand. [room-heating.js](https://github.com/felixdoering05-prog/GST_Teamprojekt_Team_1/blob/main/dashboard/backend/src/room-heating.js), Blob de7ff903a529a38ba3fb42bb3f9df8f851e33ee3, direkt gelesen: Prüfhinweis bei mindestens 1 K Soll-Ist-Abweichung über mindestens 120 Minuten, mindestens drei Messungen, maximal 75 Minuten Abstand, gleichbleibendem Sollwert und höchstens 0,3 K Temperaturanstieg gemäß implementierter Heuristik. Kein Nachweis eines hydraulischen Fehlers, keine Regelung. [RoomHeatInspector.jsx](https://github.com/felixdoering05-prog/GST_Teamprojekt_Team_1/blob/main/dashboard/base44-frontend/src/components/bim/RoomHeatInspector.jsx), Blob d45bd5b2f3e6303d033a8f113b2596781634ad64: 24-h-/7-Tage-Verläufe und explizite Datenlücken. Keine eigenen Laufzeit- oder D21-Tests.

**Chance:** nachvollziehbare raumbezogene Heizungsprüfhinweise mit Messwertverlauf und IFC-Kontext. **Risiko:** falsche Ursacheninterpretation (Fenster, Belegung, Vorlauf, Heizzeiten); Heatmaps allein kein USP. Pilot: Hinweise gegen Vor-Ort-Befunde prüfen, Fehlalarmquote und Einrichtungszeit erfassen, Vollkosten gegen dTwin vergleichen. Exklusiver USP nicht belegt.


## 29.11.2026, abends – Wärmemanagement und API-Abhängigkeit

Quellenabruf 29.11.2026; neu im geprüften Recherchebranch, keine heutige Markteinführung oder Preisänderung belegt.

- [vilisto](https://www.vilisto.de/) – Nichtwohngebäude, Kommunen, Hochschulen; selbstlernende Thermostate, zentrale Portfolioverwaltung und adaptiver hydraulischer Abgleich. Kein öffentlicher Listenpreis in der geprüften Quelle. Integrationspartner und funktionaler Teilwettbewerber, nicht als vollständiger BIM-Zwilling belegt. Hersteller-Einsparversprechen nicht als eigener Nachweis übernommen.
- [tado°](https://www.tado.com/de/products/smart-thermostats) – Haushalte und kleine Büros; Raumregelung, Sprachassistenten-Integration, kostenlose Basis-App mit Hardware, AI Assist 3,99 EUR/Monat oder 29,99 EUR/Jahr. [Shop](https://shop.tado.com/products/smart-thermostat): zusätzliches verkabeltes Thermostat 149,99 EUR inkl. MwSt., kein Komplettsystempreis. [Ankündigung vom 22.04.2026](https://www.tado.com/de/press/tado-enables-customers-to-manage-multiple-homes-or-offices-under-one-account): bis fünf Einheiten pro Konto angekündigt, tatsächlicher Rollout nicht geprüft. [API-Hinweis vom 27.01.2026](https://support.tado.com/de/articles/12165739-begrenzte-nutzung-der-rest-api): 100 REST-Anfragen/Tag ohne Abo, 20.000 mit Auto-/AI Assist; REST offiziell nicht unterstützt, lokale Alternativen HomeKit/Matter. 15-Minuten-Polling ergibt 96 Abrufe/Tag vor weiteren Aufrufen. IFC/Revit bei beiden nicht bestätigt.

**Nala-Abgleich:** [vilisto-Anbindung auf main](https://github.com/felixdoering05-prog/GST_Teamprojekt_Team_1/blob/main/docs/vilisto-anbindung.md), Blob 594f4e8901c82b7119332c40db9a55645f7fbca4, direkt gelesen: erster echter Abruf am 29.11. laut Teamdokumentation mit 171 Thermostaten und Temperaturwerten; nicht selbst wiederholt. Nur lesend, Standardintervall 15 Minuten, Raumzuordnung manuell bzw. bei eindeutigen Namen, keine Sollwertsteuerung. Messzeitsemantik, Einheit, D21-Zugehörigkeit aller Geräte offen. Telemetrie und Grenzwertautomationen auf 100 Sensoren begrenzt; iPhone-3D-Viewer auf 50 Räume mit Werten. Kein Nachweis vollständiger Campusabdeckung oder Heizenergieeinsparung.

**Chance:** Herstellerübergreifende IFC-Raumzuordnung und nachvollziehbare Messwert-Herkunft als Integrationsleistung. **Risiko:** API-Limits, Zeitstempelqualität, Skalierung und Abhängigkeit von Herstellern. Pilot: 171 Geräte inventarisieren, Raumzuordnung und Aktualität prüfen, Anzeigegrenzen testen, keine Regelungs- oder Einsparversprechen ohne Messnachweis. Kein belegter exklusiver USP.


## 28.11.2026, abends – BIMData und ioFM-Preispräzisierung

Quellen geprüft am 28.11.2026 (öffentlich abrufbare Anbieterangaben, keine eigenen Tests; keine heutige Markteinführung oder Preisänderung nachgewiesen).

- [BIMData Plattform](https://bimdata.io/en/bimdata-platform/) und [deutsche Tarife](https://bimdata.io/de/tarife-bimdata-io/): neu im geprüften Vergleich; BIM-Teams und Softwareintegratoren. Browserviewer für IFC/DWG/PDF/Punktwolken, BCF-Kommentare, Revit-Plugin zur IFC-Aktualisierung, IFC-Editor im Professional-Tarif. Kostenloser Einstieg, Professional 45 EUR/Monat bzw. 540 EUR/Jahr, API ab 5.500 EUR/Jahr; [englische Preisseite](https://bimdata.io/en/pricing-bimdata/) nennt auch ein separates Viewer-Angebot ab 5.500 EUR/Jahr, jeweils netto. On-premise auf Anfrage. Abweichende Free-Speicherangaben (DE 300 MB, EN 500 MB) vor Vertrag klären. Live-GA, Energieoptimierung und Sprachassistent nicht bestätigt.
- [ioFM](https://iofm.ch/): bereits erfasster Anbieter, jetzt konkreter Preisanker für Bestandsgebäude/FM: Modellierung ab 4,50 EUR je Raum, App S 199 EUR/Monat (ein Gebäude, bis 10.000 m², zehn Nutzer), M 399 EUR/Monat, L 1.499 EUR/Monat. S rechnerisch 2.388 EUR/Jahr plus Modellierung; Steuerstatus und Zusatzleistungen nicht bestätigt.

**Nala-Abgleich:** README auf main direkt gelesen (Dokumentationsstand 26.11.); PRs [#295](../../pull/295), [#299](../../pull/299), [#300](../../pull/300) direkt als gemergt bestätigt: Raumkarte mit Messwertquelle/Zeitpunkt, QR, Fotomeldung und KI-Raumkontext; mobile Home-Assistant-Live-Energie; Fälligkeiten und Rollen. Reproduzierbare Revit-Server-Anbindung und echter freigegebener D21-Datenpunkt laut README offen. Keine eigenen Geräte-/Produktionstests.

**Chance:** IFC-Raum, Messwert, Rechte und KI in einem kleinen Betreiberpilot verbinden. **Risiko:** Revit-IFC-Aktualisierung und preiswerte BIM-Kollaboration sind bereits verfügbar; ioFM bietet transparente Einstiegskosten. Kein belegter USP oder Kostenvorteil. Vergleichstest: Modellaktualisierung mit stabiler GlobalId, Raum-Sensor-Zuordnung, Export und jährliche Vollkosten einschließlich Hosting/KI/Integration.


## 28.11.2026, morgens – Know My Building, Metrikus und Spacewell

Quellenabruf 28.11.2026; neu im geprüften Vergleich, keine heutige Markteinführung oder Preisänderung belegt. Anbieterangaben, keine eigenen Produkttests.

- [Know My Building – Preisrechner](https://www.knowmybuilding.co.uk/pricing/): Gebäudebetreiber, insbesondere Schul-/Estate-Teams; digitale Gebäudeabbilder, Grundrisse, Anlagenregister und physische Asset-Tags. Einrichtung ab 3.500 GBP, Software ab 100 GBP je Gebäude/Monat, zehn Tags inklusive, weitere 10 GBP je Tag. Ein Gebäude/12 Monate rechnerisch ab 4.700 GBP ohne zusätzliche Modellvermessung; deren Preis ist flächenabhängig. Native IFC-/Revit-Funktionen, Live-GA und KI-Sprache nicht bestätigt. Keine Anbieter-Einsparprognosen übernommen.
- [Metrikus API](https://www.metrikus.io/solutions/metrikus-api) und [Plattform](https://www.metrikus.io/why-metrikus): Workplace-Teams, Entwickler und Beratungen; vereinheitlichte Belegungs-, Raumklima-, Strom-, Gas- und Wasserdaten, KI-gestützte Erkenntnisse. Öffentlicher Preis und Lizenzumfang in diesen Quellen nicht bestätigt; IFC-/Revit-Viewer und Sprachsteuerung ebenfalls nicht bestätigt.
- [Spacewell MCS](https://spacewell.com/company/news/spacewell-achieves-vision-of-bim-enabled-fm/) (Ankündigung 31.08.2020): OpenBIM, IoT, Bimplus-Integration und Arbeitsaufträge für FM. [Spacewell Energy im britischen G-Cloud-14-Katalog](https://www.applytosupply.digitalmarketplace.service.gov.uk/g-cloud/services/368612606860260): KI-Energieanalyse, Prognosen, Alarme, Baselines; 1.750–5.000 GBP je Lizenz/Monat, Bildungspreise verfügbar, Betrag nicht genannt. Kein deutscher Preis und kein Gesamtpreis für BIM plus Energie; Sprachsteuerung nicht bestätigt.

**Nala-Abgleich:** [README/main](../README.md) (Stand 26.11., Blob f05c38f) und am 28.11. erneut direkt als gemergt geprüfte [#295](../../pull/295), [#299](../../pull/299), [#300](../../pull/300): mobile Raumkarten mit Messwertquelle/Zeitpunkt, QR-Link, Foto-Mängelmeldung und KI-Raumkontext; HA-Live-Energie, fällige Aufgaben und Rollen. Simulator-/Vorschautests laut PRs, nicht selbst wiederholt; echter Server-/Kameratest, gezielter iPhone-3D-Raumfokus, freigegebene D21-Livedaten und reproduzierbare Revit-Synchronisation nicht nachgewiesen. Keine belegte gleichwertige Energieprognose oder IPMVP-Einsparvalidierung.

**Chance:** Hochschulpilot mit transparenten Einrichtungskosten und messbarer Zeit bis zum ersten realen Raum-Messwert; Vergleich von Modellpflege, Datenintegration, KI-Kosten und Support. **Risiko:** etablierte Anbieter decken BIM+IoT+FM bzw. KI-Energieanalyse bereits ab; kein exklusiver USP oder Preisvorteil nachgewiesen. Preise verschiedener Leistungsumfänge und Länder nicht direkt gleichsetzen.

---

## 27.11.2026, abends – Mobile Betriebsprozesse und Live-Zwillinge

Quellenabruf 27.11.2026; Anbieterangaben, keine eigenen Produkttests. FotoEstate ist neu im dokumentierten Vergleich, Dalux bereits seit 21.11. enthalten. Keine heutige Markteinführung oder Preisänderung bestätigt.

- [FotoEstate – IoT-Integration](https://fotoestate.de/leistungen/iot-smart-building-integration): projektbezogene Dienstleistung für Gebäudebetreiber und FM; verknüpft 3D-/BIM-Modelle mit IoT-Daten, MQTT/REST, Raumklima, Belegung und Energie sowie CAFM. Einstieg **999 EUR pro Projekt zzgl. MwSt.**; Umfang, laufende Kosten, native IFC-/Revit-Bearbeitung und KI-Sprachfunktionen nicht bestätigt. Kein vergleichbarer SaaS-Tarif.
- [Dalux FM](https://www.dalux.com/de-ch/produkte/dalux-fm/) und [BIM-Dokumentation](https://www.dalux.com/de-at/produkte/dalux-fm/bim-dokumentation/): Cloud-CAFM für Betreiber, FM und Dienstleister, Web/iOS/Android, IFC/Revit, QR-Meldungen, Wartung und Lieferantenportal; 14 Tage Test, regulärer Preis nicht bestätigt. [Release 2026.6 vom 29.09.2026](https://support.dalux.com/hc/de/articles/29797937108892-FM-Versionshinweise-2026-5-und-2026-6): zusätzliche SLA-Kennzahlen für Reaktionszeit, Bearbeitungsdauer und Fristeinhaltung sowie standortbasierter Lieferanten-Check-in. Keine bestätigte native KI-Sprachsteuerung oder Live-GA in diesen Quellen.

**Nala-Abgleich:** Haupt-README auf main (Stand 26.11.) und direkt als gemergt geprüfte [#295](../../pull/295), [#299](../../pull/299), [#300](../../pull/300) vom 27.11.: iPhone-Raumkarte mit QR-Link, Foto-Mängelmeldung, Raumkontext für KI und Messwert-Herkunft; Live-Energie mit HA, Dokumente, Adminübersicht; fällige Aufgaben und gemeinsame Rollen. Laut PRs Simulator-/Vorschautests, nicht selbst wiederholt; echter Kamerascan, produktive Universal Links, gezielter 3D-Raumfokus auf iPhone und echter Servertest offen. D21-Livewert und reproduzierbare Revit-Synchronisation nicht nachgewiesen. Dalux-gleichwertiger SLA-/Lieferantenprozess nicht belegt.

**Chance:** mobiler Ablauf QR → Raum → Messwert mit Herkunft → KI-Abfrage → Mängelmeldung; Zeitbedarf, Datenqualität und Rechte mit identischem Referenzfall messen. **Risiko:** mobile BIM-Wartung und räumliche Live-Daten sind etablierte Angebote; weder USP noch Preisvorteil nachgewiesen. Für Kostenvergleich einmalige Einrichtung, Modellpflege, Hosting, KI, Hardware und Support getrennt erfassen.

---


## 26.11.2026, 19:00 MEZ – Energiemanagement: evcc und HEMSight

Neu im geprüften Vergleich, keine bestätigte heutige Markteinführung. Anbieter-/Projektquellen, Abruf 26.11.2026:

| Angebot / Zielgruppe | Funktionen laut Projekt | Preis / Lizenz |
| --- | --- | --- |
| [evcc](https://docs.evcc.io/) – Haushalte, PV-/Wallbox-Betreiber, Integratoren | PV-Überschussladen, dynamische Tarife, Speicherkoordination, Lastmanagement, Home Assistant, REST/MQTT und MCP für KI-Assistenten; lokaler Betrieb | Selbsthosting möglich; konkrete Sponsorbedingungen und Preise nicht in dieser Quelle bestätigt |
| [HEMSight](https://hemsight.de/en/) – Smart-Home-/PV-Haushalte | Prognosebasierte Planung für PV, Speicher, Wallbox und Verbraucher; lokale Docker-/HA-Installation, Freigaben und Rücklesung vor Schaltaktionen | Laut Anbieter kostenlos, frühe Beta; konkrete Lizenzbedingungen und Hardwarekosten nicht bestätigt |

**Nala-Abgleich:** [PR #291](https://github.com/felixdoering05-prog/GST_Teamprojekt_Team_1/pull/291) direkt als gemergt geprüft: Strom-/Wasseransichten, HA-Livewerte, PV-Plan/3D, Speicherstand, rechnerische Notstromreserve, Tarife, Abrechnung und CSV. Laut PR 56 Viewer-, 33 Backend-, acht HA- und zwei lokale Browsertests (synthetische Werte); nicht selbst ausgeführt. Haupt-README auf main weiterhin 20.11.; IFC, Gemini, ElevenLabs und private HA-Anbindung dokumentiert. Echte D21-Daten, produktive Revit-Synchronisation und automatische tarifoptimierte Speichersteuerung nicht nachgewiesen. Bei beiden Energieangeboten nativer IFC-/Revit-Viewer und BIM-Sprachkontext nicht aus den geprüften Quellen belegt.

**Chance:** BIM-gebundene Energie- und Anlagenübersicht mit nachvollziehbarer Datenherkunft; evcc als mögliche Integrationsschicht prüfen. **Risiko:** PV-Flüsse, Tarife, lokale Steuerung und KI-Schnittstellen sind keine exklusiven Funktionen; Visualisierung ist keine Optimierung. **Test:** identische 24h-Messreihe mit Netzbezug/Einspeisung, Speicherstand, Tarifwechsel und fehlenden Werten; Kostenrechnung gegen Referenz prüfen. Keine Einsparung oder USP nachgewiesen.

---

**Beginn:** 13. November 2026 · **Pflege:** zweimal täglich (09:00 und 19:00 Uhr, Europe/Berlin).

Dieser Ordner dokumentiert nachvollziehbar, welche bestehenden Produkte mit unserem Projekt **KI trifft Gebäude** konkurrieren oder ähnliche Funktionen anbieten. Neue Erkenntnisse werden mit Datum, Quellen und Abgrenzung zum tatsächlich implementierten Projektstand festgehalten.

## Fragestellung

Welche am Markt angebotenen Lösungen verbinden digitale Gebäudemappen, BIM/IFC-Modelle, Sensordaten, Gebäudeautomation, KI-Assistenz und mobile Bedienung? Welche Funktionen, Lizenzmodelle und Zielgruppen unterscheiden sich von unserem Prototyp?

## Untersuchungsfelder

| Marktsegment | Zu vergleichende Merkmale |
| :--- | :--- |
| BIM- und IFC-Viewer | IFC-Import, Bauteilauswahl, Geschosse, Mobilgeräte, Zusammenarbeit |
| Digitale Zwillinge / CAFM | Gebäudedaten, Anlagenstruktur, Betriebsprozesse, Schnittstellen |
| Gebäudeautomation / Smart Home | KNX, Home Assistant, MQTT, Gerätesteuerung, Berechtigungen |
| Energie- und Sensordaten | Live-Messwerte, Zeitreihen, Dashboards, Analyse, Datenexport |
| KI- und Sprachassistenten | Datenfreigabe, Kontext, Aktionsbestätigung, Datenschutz |
| Revit-/BIM-Integration | Import/Export, Synchronisierung, Änderungsmanagement |

## Recherchestandard

1. Für jede Lösung **Anbieter, Produkt, offizielle URL, Abrufdatum, Zielgruppe, Funktionen und Preis-/Lizenzangaben** festhalten.
2. Fakten von Werbeversprechen und eigener Bewertung trennen; fehlende Preise als **nicht öffentlich bestätigt** kennzeichnen.
3. Nur Funktionen mit konkreten Quellen vergleichen. Beim eigenen Projekt zwischen **implementiert**, **getestet**, **simuliert** und **geplant** unterscheiden.
4. Neue Erkenntnisse in [Wettbewerbsvergleich](wettbewerbsvergleich.md) und [Recherchejournal](recherchejournal.md) dokumentieren; neue Einträge im Journal oben.
5. Bei Änderungen eigene Branches und Pull Requests nutzen; keine ungeprüften Produktbehauptungen oder fiktiven Preise eintragen.

**Projektquellen:** [Haupt-README](../README.md) · [Issues](../../issues) · [Pull Requests](../../pulls).

> Dieser Startstand ist die Recherche-Struktur, noch **keine abgeschlossene Marktanalyse**.

## Aktueller Kurzüberblick · 15.11.2026

**Neu beobachtet:** [Twiniti Lexi](https://lexi.twiniti.ai/) (kostenloser KI-Chat über 3D-Modell, bezahlte Plus-Stufe auf Warteliste) und [Scope3D](https://scope3d.com/) (Anbieter wirbt mit IFC/Revit/PDF → 3D-Twin, KI-Copilot und Betrieb; veröffentlichter Einstieg ab 750 USD einmalig + 59 USD/Monat). Beides sind **Herstellerangaben**, keine unabhängigen Produkt- oder Preisprüfungen. Weitere Details und Projektabgleich im [Wettbewerbsvergleich](wettbewerbsvergleich.md).

**Aktueller Projektabgleich:** [README](../README.md) nennt IFC-/Web-/iPhone-Prototyp, Gemini- und Sprachfunktionen sowie private Home-Assistant-Lampen. [PR #165](../../pull/165) (README) und [#166](../../pull/166) (Marktforschung) sind inzwischen in `main` gemergt. [#163](../../pull/163) (Mängelmelder) ist offen und nicht als ausgeliefertes Feature zu werten; ein echter D21-Sensordatenpunkt ist nicht belegt. Einzigartigkeit oder Preisvorteil sind **nicht nachgewiesen**.

## Ergänzung · 15.11.2026, 19:00 MEZ

**Weitere relevante Bestandsanbieter:** [Archibus Digital Twins](https://help.archibus.com/user_en/Subsystems/webc/Content/web_user/bim_viewer/bim_viewer.htm) (Revit-/Autodesk-Construction-Cloud-BIM-Viewer, SaaS und Non-SaaS; kostenpflichtige Digital-Twins-Lizenz) sowie [BuildingMinds](https://buildingminds.com/de/daten) (Digital Building Twin, API-Konnektoren für BMS, IoT und Energiemanagement). Für beide wurde **kein belastbarer öffentlicher EUR-Listenpreis** gefunden. Neu in dieser Vergleichsrunde, nicht zwingend neu am Markt. Quellen und Projektgrenzen stehen im [Wettbewerbsvergleich](wettbewerbsvergleich.md) und [Journal](recherchejournal.md).

## Ergänzung · 16.11.2026 – KI-Betriebsassistent und Lizenzmigration

**Neu im Wettbewerbsradar:** [Tacit Twin](https://tacitwin.ai/) (UCL-Spinout) bewirbt einen natürlichsprachlichen Gebäudeassistenten, gemeinsame BMS-/BIM-/IoT-Daten, erklärbare Fehlerdiagnosen und priorisierte Energiekosten. Öffentlich belastbarer Listenpreis und unabhängige Produktvalidierung fehlen. [realvirtual.io](https://realvirtual.io/en) bietet einen KI-gestützten industriellen Digital-Twin-Editor mit MCP-Server und AGPL-3.0-Kern; eher angrenzender Technologieanbieter als direkter Gebäudebetriebs-SaaS-Wettbewerber.

**Lizenzrisiko Autodesk:** Autodesk dokumentiert seit **09.02.2026** den Übergang auf kapazitätsbasierte Tandem-Abos. Legacy-Free-Konten wurden nicht automatisch migriert; laut Autodesk-Support konnten alte Konten gesperrt und Datenpipelines deaktiviert werden. [Nutzungsbedingungen](https://www.autodesk.com/company/terms-of-use/de/offering-types-and-benefits), [Support 19.05.2026](https://www.autodesk.com/support/technical/article/caas/sfdcarticles/sfdcarticles/Autodesk-Tandem-Moves-to-Capacity-Based-Subscription-Model-Prompting-Account-Action.html), [Support 22.08.2026](https://www.autodesk.com/support/technical/article/caas/sfdcarticles/sfdcarticles/This-account-is-no-longer-supported-and-is-locked-when-accessing-Tandem-connect.html). **Kein neues Ereignis vom 16.11.**, sondern neu aufgenommene, offiziell belegte Migrationsfolgen.

## 25.11.2026, 19:00 MEZ – Kamerafreie Raumbelegung als Wettbewerbsfeld

Neu im Vergleich, nicht als neue Markteinführung bestätigt. Herstellerquellen geprüft am 25.11.2026:

| Angebot / Zielgruppe | Funktionen laut Anbieter | Preis / Lizenz |
| --- | --- | --- |
| [Aqusense](https://aqusense.com/) – Gebäudeeigentümer, FM, Campus, Integratoren | WLAN-basierte Raum-/Zonenbelegung und Bewegung, PoE-Sensoren, Dashboards, APIs und Gebäudeintegrationen | Kein öffentlicher Preis auf geprüfter Seite; Vertragsmodell nicht bestätigt |
| [Origin Wireless](https://www.originwirelessai.com/wifi-sensing/) – Netzwerk- und IoT-Anbieter | CSI-basierte Bewegungs- und Belegungserkennung auf kompatibler Netzwerktechnik, konfigurierbare Haltezeit, eingebettete/hybride/cloudgestützte Architektur | Kein öffentlicher Lizenzpreis bestätigt |
| [Aqara FP2](https://www.aqara.com/de/product/presence-sensor-fp2/) – Smart Home | mmWave-Radar (nicht WLAN-CSI), bis 40 m², bis 30 Zonen, bis fünf Personen laut Hersteller, beste Ergebnisse bis drei; Home Assistant über HomeKit | [EU-Shop](https://eu.aqara.com/de-eu/products/aqara-presence-sensor-fp2) zeigt 82,99 EUR je Gerät; mögliche Zusatzabos für neue Funktionen laut [Produktseite](https://www.aqara.com/en/product/presence-sensor-fp2) |

**Projektabgleich:** RuView experimentell dokumentiert; Hardwarevalidierung und D21-Freigabe offen. Details im [Vergleich](wettbewerbsvergleich.md) und [Journal](recherchejournal.md).
