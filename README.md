# ioBroker Roidmi Adapter

ioBroker-Adapter zur Steuerung und Überwachung von zwei Saugrobotern in einer Instanz:

- **Roidmi EVE Plus** (MIoT-Modell `roidmi.vacuum.v60`)
- **Xiaomi Robot Vacuum X20+** (MIoT-Modell `xiaomi.vacuum.c102gl`)

Status und Steuerung laufen lokal über miIO/MIoT (UDP 54321). Die Xiaomi Cloud ist optional und wird für Karten/Räume, die Zeitpläne des X20+ und auf Wunsch für Steuerbefehle verwendet.

Aktueller Funktions- und Teststand: [STATUS.md](STATUS.md).

> Der Adapter ist nicht im offiziellen ioBroker-Repository gelistet und wird direkt aus GitHub installiert. Vor Installation oder Update ein ioBroker-Backup erstellen.

## Installation

1. ioBroker Admin öffnen und zum Reiter **Adapter** wechseln.
2. **Aus eigener Quelle installieren** (Octocat-Symbol) → **Von GitHub**.
3. Repository `Apropo1710/ioBroker.roidmi` eintragen und installieren (Branch `main`).
4. Instanz **Roidmi** hinzufügen und konfigurieren.

Bei der Installation aus GitHub wird der TypeScript-Code automatisch gebaut (`prepare`-Skript).

## Konfiguration

Die Instanzeinstellungen führen in drei Reitern durch die Einrichtung:

**1. Xiaomi-Konto**
- Anmeldung mit dem Konto aus der Xiaomi-Home- bzw. Roidmi-App: Benutzername, Passwort und Server-Region (für Deutschland meist Europa).
- „Code anfordern“: Xiaomi schickt einen Bestätigungscode per E-Mail oder SMS. Ihn eintragen und „Code prüfen und anmelden“ klicken.
- Die Sitzung wird gespeichert; die Anmeldung ist nur einmal nötig (wieder, falls Xiaomi die Sitzung beendet). Ein Roboter-Token ist dafür nicht nötig.

**2. Roboter**
- Je Roboter: aktivieren, **IP-Adresse** eintragen (siehe Geräteliste des Routers, am besten fest zuweisen) und **„Token und DID aus der Xiaomi-Cloud holen“** klicken. Der Adapter findet den Roboter über die IP-Adresse und trägt Token und DID ein. Danach speichern.
- **„Räume aus der Xiaomi-Cloud laden“** je Roboter: nach der Einrichtung und nach Änderungen an Räumen in der App. Aus Skripten: `evePlus.control.refreshMap` bzw. `x20Plus.control.refreshRooms`.
- **Abfrageintervall** in Sekunden (Standard 30, zulässig 5–3600).
- Ohne gültige Daten startet der Adapter, der jeweilige Roboter bleibt aber getrennt; der Grund steht in `<roboter>.info.connectionText`.

**3. Optionen**
- Zeitpläne je Roboter automatisch abrufen (Intervall 5–1440 Minuten, Standard: aus, 60 Minuten). Der EVE Plus liest lokal (SIID 8 / PIID 6), der X20+ über die Xiaomi-Cloud.
- EVE Plus: Laden von Karte und Räumen aus der Xiaomi-Cloud erlauben.
- Steuerbefehle je Roboter über die Xiaomi-Cloud senden. EVE Plus (Standard: aus): alle Befehle einschließlich Raumreinigung. X20+ (Standard: ein): Start, Pause, Station und Wartungs-Resets; Raumreinigung und Einstellungen laufen immer lokal. Statusabfragen bleiben lokal.

### Token und DID

- Token und DID holt der Adapter wie oben beschrieben selbst. Alternativ funktioniert weiterhin der [Xiaomi Cloud Tokens Extractor](https://github.com/PiotrMachowski/Xiaomi-cloud-tokens-extractor).
- Der Token ist ein Geheimnis: nie in Chats, Screenshots, GitHub oder Logs veröffentlichen.
- **Nach einem WLAN-Wechsel** des Roboters (in der Xiaomi- bzw. Roidmi-App) vergibt Xiaomi meist einen neuen Token. Der Roboter beantwortet dann nur noch den Handshake, nicht die Anfragen. Abhilfe: im Reiter „2. Roboter“ erneut **„Token und DID aus der Xiaomi-Cloud holen“** und speichern. Alternativ, etwa aus einem Skript: `<roboter>.control.refreshToken` drücken; dann speichert der Adapter den Token selbst und startet neu, das Ergebnis steht in `<roboter>.control.refreshTokenStatus`.

## Objektbaum

```text
roidmi.0
├── info
│   └── connection true, wenn alle aktivierten Roboter erreichbar sind (Anzeige im Admin)
├── evePlus
│   ├── info       Verbindung, letzter Poll, Poll-Zähler, Verbindungsstatistik
│   ├── status     Roboterstatus, Akku, Fehler, schreibbare Einstellungen (Saugstärke, Wasser …)
│   ├── control    Start, Pause, Fortsetzen, Station, Stopp, Wartungs-Resets, Raumreinigung, Kartenabruf, Zeitpläne
│   ├── map        Cloud-Anmeldung, Karte, Raumliste, Raumprofile
│   ├── rooms      ein Unterordner je Raum mit Name, Reinigungs-Button und Raumprofil
│   └── timing     Zeitpläne (roh, dekodiert, Zusammenfassung)
└── x20Plus
    ├── info       Verbindung, letzter Poll, Poll-Zähler, Verbindungsstatistik, Rohwert der Reinigungseinstellungen
    ├── status     Roboterstatus, Akku, Verbrauchsmaterial, Einstellungen
    ├── control    Start, Pause, Station, Saugleistung, Reinigungsart, Wasserstufe, Teppich-Boost, Raumreinigung, Zeitpläne
    ├── rooms      Raumliste aus der Cloud-Karte
    ├── timing     Zeitpläne (roh, dekodiert, Zusammenfassung, Status)
    └── water      Frischwasser der Station (Schätzung)
```

**Frischwasser-Schätzung (X20+):** Die Station hat keinen Füllstandssensor. Der Adapter schätzt den Stand des 4-Liter-Tanks aus der gewischten Fläche, getrennt nach der Wasserstufe, die beim Wischen eingestellt war; reines Saugen zählt nicht. Bis zum ersten Lernen gilt Xiaomis Angabe (4 l für bis zu 280 m², etwa 14 ml/m² bei mittlerer Stufe; Niedrig 75 %, Hoch 125 % davon). Meldet die Station den Tank als leer, lernt der Adapter daraus den tatsächlichen Verbrauch; verschwindet die Meldung wieder, gilt der Tank als aufgefüllt. Wer nachfüllt, bevor die Station „leer“ meldet, drückt `water.refilled` – den Knopf kann man auch per Sprachbefehl auslösen (z. B. im iot-Adapter als Gerät freigeben oder über eine Alexa-Routine mit einem Skript). Gelernt wird aus jedem Zyklus von „aufgefüllt“ (Knopf oder verschwundene Leer-Meldung) bis zur Leer-Meldung; dafür den Tank beim Nachfüllen ganz füllen. Der Verbrauch wird für Niedrig, Mittel und Hoch getrennt gelernt (Ausgleichsrechnung über die letzten sechs Zyklen), auch wenn die Stufe innerhalb einer Tankfüllung wechselt. Eine Stufe, die in den gelernten Zyklen kaum benutzt wurde, folgt den gemessenen im Verhältnis 75 : 100 : 125. Ein ganzer Zyklus überwiegend auf einer Stufe legt deren Wert am schnellsten fest; danach kann man wieder jederzeit vor der Leer-Meldung nachfüllen. Jede Selbstreinigung der Station (auch über die Xiaomi-App gestartet) zählt mit festen 200 ml (am X20+ gemessen). Die Leer-Meldung („zu wenig Wasser“) kommt, wenn noch etwa 400 ml im Tank sind (am X20+ gemessen); gelernt wird nur das Wasser bis dahin, und bei der Meldung zeigt die Schätzung diesen Rest (10 %). Vorher fällt die Schätzung nicht unter diesen Wert.

| Datenpunkt | Bedeutung |
|---|---|
| `water.percent` / `water.liters` | geschätzter Füllstand |
| `water.remainingArea` | geschätzte noch wischbare Fläche bei der aktuellen Wasserstufe |
| `water.mlPerSquareMeterLow` / `Medium` / `High` | Verbrauch je m² je Wasserstufe (gelernt oder aus dem Verhältnis abgeleitet) |
| `water.learnedAreaLow` / `Medium` / `High` | gewischte Fläche je Stufe in den gelernten Zyklen; 0 = Stufe noch nicht gemessen |
| `water.learned`, `water.learnCycles` | ob gelernt, aus wie vielen Zyklen insgesamt |
| `water.areaSinceRefill` | gewischte Fläche seit dem letzten Auffüllen |
| `water.selfCleansSinceRefill` | Selbstreinigungen der Station seit dem letzten Auffüllen |
| `water.empty`, `water.lastRefill` | Leer-Meldung der Station, letztes erkanntes Auffüllen |
| `water.refilled` | Knopf: Tank wurde aufgefüllt, Schätzung auf voll setzen |

**Verbindungsstatistik** je Roboter (gleitende Zeitfenster, zählt ohne zusätzliche Abfragen):

| Datenpunkt | Bedeutung |
|---|---|
| `info.timeouts24h` / `info.timeouts7d` | Anfragen mit Zeitüberschreitung in den letzten 24 Stunden / 7 Tagen, auch solche, die der zweite Versuch aufgefangen hat – Maß für die WLAN-Qualität |
| `info.failedPolls24h` / `info.failedPolls7d` | Abfragen, die auch im zweiten Versuch gescheitert sind |
| `info.restarts24h` / `info.restarts7d` | erkannte Neustarts des Roboters |
| `info.lastRestart` | Zeitpunkt des letzten erkannten Neustarts |

Ältere Installationen mit flachen Datenpunkten (`battery`, `control.*`, `xiaomi.*` …) werden beim Start automatisch in diese Struktur verschoben.

## Raumreinigung

- **EVE Plus:** Räume über `evePlus.control.refreshMap` aus der Cloud laden; danach je Raum `evePlus.rooms.<id>.clean` oder mehrere Räume über `evePlus.control.cleanRooms` mit `{"mapId":123456,"roomIds":[1,3]}`.
- **X20+:** Räume über `x20Plus.control.refreshRooms` laden; Reinigung über `x20Plus.control.cleanRooms` mit z. B. `{"rooms":[{"segmentId":1},{"segmentId":4}]}`. Die Reinigungsart aus `x20Plus.control.cleaningMode` wird vor dem Start gesetzt und geprüft.
- **X20+, Selbstreinigung der Station:** `x20Plus.control.stationSelfClean` drücken, solange der Roboter in der Station steht. Er verlässt die Station, die Station füllt die Waschschale; Schale und Pad-Reiniger säubern, nach etwa 3 Minuten pumpt die Station ab, dann den Roboter zurückstellen. Antwortet der Roboter nicht und steht noch in der Station, versucht es der Adapter bis zu zweimal erneut. Während der Selbstreinigung meldet der Roboter Status 30; den Zeitpunkt jeder erkannten Selbstreinigung speichert der Adapter in `x20Plus.status.lastStationSelfClean`.

Details: [docs/ROOM_IMPORT.md](docs/ROOM_IMPORT.md).

## Last und Sicherheit

- Status wird gebündelt abgefragt (wenige Properties pro RPC), Polls überlappen nicht, bei Fehlern verlängert sich das Intervall automatisch.
- Nur geänderte Werte werden in ioBroker geschrieben.
- Karten werden nie im normalen Polling abgerufen.
- Schreibende Aktionen auf Einstellungen und Zeitpläne werden gezielt zurückgelesen und erst danach übernommen.
- Zugangsdaten, Tokens und Cloud-Sitzung werden verschlüsselt gespeichert und nicht protokolliert.

## Dokumentation

- [STATUS.md](STATUS.md) – aktueller Funktionsstand, offene Punkte, Projektregeln
- [AGENTS.md](AGENTS.md) – Arbeitsregeln für dieses Repository (auch für KI-Werkzeuge)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – Aufbau des Codes
- [docs/PROTOCOL_NOTES.md](docs/PROTOCOL_NOTES.md) – MIoT-Zuordnungen und Datenformate beider Roboter
- [docs/ROOM_IMPORT.md](docs/ROOM_IMPORT.md) – Räume laden und reinigen

## Entwicklung

Voraussetzungen: Node.js 22 oder neuer (getestet mit 22 und 24), js-controller 6.0.11 oder neuer, Admin 7.6.20 oder neuer.

```bash
npm install
npm run lint
npm test
npm run build
```

Bei jedem Push auf `main` laufen Lint, Tests und Build in GitHub Actions; anschließend werden die kompilierten Dateien in `build/` automatisch aktualisiert. Ein installierbares Testpaket lässt sich bei Bedarf manuell über den Workflow „Test and build adapter“ erzeugen.
