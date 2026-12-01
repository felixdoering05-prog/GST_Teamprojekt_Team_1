# Nala: nachvollziehbare Antworten und Messwertanalysen

Stand: 01.12.2026. Chat und Messwertanalyse verwenden die bestehenden Gemini-Endpunkte, Live-Sprache den bestehenden ElevenLabs-Agenten. Kein Modellwechsel und kein Training.

## Verhalten

- Direkt auf die Frage antworten, Nachfragen im gleichen Raum-/Modellkontext fortführen.
- Raumverzeichnis mit `building_rooms` auch ohne IFC nachlesen. App-Räume und IfcSpace-Einträge ausdrücklich unterscheiden; keine Zahlen zwischen Modellen addieren.
- Daten zuerst über vorhandene lesende Werkzeuge prüfen. Fehler beim Abruf konkret benennen, keine pauschale Behauptung fehlenden Datenzugriffs.
- Beobachtungen mit Quelle, Zeitpunkt und Grenzen verbinden. Mögliche Ursachen bleiben Hypothesen mit überprüfbarem nächsten Schritt.
- Das gemeinsame Antwortverhalten bleibt auch dann erhalten, wenn Lampensteuerung verfügbar ist. Aktionsvalidierung, ausdrückliche Schaltbitte und Ergebnisbestätigung bleiben unverändert.

## Serverseitige Evidenz

`measurement-evidence.js` wird sowohl von der freigegebenen Messwertanalyse als auch vom Chat-Werkzeug verwendet. Es berechnet Anzahl, Min/Max/Mittel, Zeitfenster, Warn-/kritische Messpunktzahlen und größte beobachtete Messabstände. Trends werden nur innerhalb desselben Sensors berechnet; bei mehreren Sensoren gibt es keinen gemeinsamen Trend. Die begrenzte Liste priorisiert auffällige Sensoren und meldet ausgelassene Einträge (Analyse bis 20, Chat bis 10 je Messgröße). Nicht interpretieren als Dauer einer Überschreitung, vollständige Zeitabdeckung, Raumbelegung oder Prognose.

Nur endliche Werte mit Qualität `ok` und gültigem, nicht mehr als fünf Minuten zukünftigem Zeitstempel gehen ein. Quelle `real` bedeutet importiert, nicht unabhängig verifiziert; `demo` bleibt getrennt. Zeitstempel werden relativ zur beim Modellaufruf übergebenen Serverzeit eingeordnet. Im datensparsamen Analysemodus stehen anstelle interner Sensor-IDs lediglich nummerierte Sensorgruppen; keine zusätzlichen Raum-/Personennamen.

Der bestehende Ausschnitt (maximal 500 zuletzt gespeicherte Messpunkte) bleibt erhalten. Mittelwerte sind messpunktgewichtet und können unterschiedliche Sensoren enthalten; sie sind keine flächengewichteten Gebäudewerte. Ein großer Messabstand belegt keinen Ausfall ohne bekannte Abtastrate. Raumchat-Abfragen für Messwerte und aktuelles Raumklima bleiben auf die serverseitig validierte Raum-ID begrenzt.

## Sprache und Betrieb

Der Sprachkontext enthält dieselben Antwortprinzipien und die Serverzeit. Raumklima bleibt an die vorhandene App-Anforderung und Leserechte gebunden. Die versionierte Agentenvorlage enthält Nala-Begrüßung und Hinweise zur Verwendung vorhandener IFC-Zahlen und Klimawerte. Der auf ElevenLabs verwaltete Agent muss separat mit einem gezielten Prompt-Update aktualisiert werden; eine reine Serververöffentlichung ändert diese Anbietereinstellung nicht. Andere Agenten-, Sprach-, Geräte-, Kosten- und Datenschutzeinstellungen nicht überschreiben.

Berechtigungen, Konto-KI-Freigabe, Datei-Einwilligung, Anfragekontingente, Werkzeugrunden, Aktionsvalidierung und Anfrage-Wiederholungsschutz bleiben erhalten. Keine Änderung der Datenbankstruktur. Veröffentlichung über PR und `d21-deploy` mit Datenbanksicherung. Die serverseitigen Verbesserungen werden von bestehenden Web- und iPhone-Clients genutzt.

## Prüfung

Regressionen: gemischte konstante Sensoren statt falschem steigenden Gebäudetrend; Einzeltrend bei unsortierten Zeitpunkten; Messabstände und Warn-/kritische Messpunktzahlen; verdächtige/ungültige/zukünftige Werte; unbekannte Sensoridentität; begrenzte Ergebnislisten; App-Raumverzeichnis ohne IFC; getrennte Gebäude, Demo und Raumkontexte; unveränderte KI-Freigabe und Gerätesteuerung. Modellantworten bleiben probabilistisch; erfolgreiche Vertragstests ersetzen keine fachliche Prüfung realer Gebäudediagnosen.

Zwei synthetische direkte Gemini-Proben bestätigten: keine Erwärmungsbehauptung aus zwei konstanten unterschiedlichen Sensoren und keine aktuelle Luftqualitätsbewertung aus einem alten Temperaturwert ohne CO₂-/Feuchtemessung. Daraufhin wurde der Stil weiter von technischen Feldnamen und Standardvorreden bereinigt. Es wurden keine realen Gebäudedaten für diese Anbieterproben übertragen.
