# Projektstatus – ioBroker.roidmi

Stand: 02.01.2027 · Adapterversion **0.1.101** · Branch **`main`**

Dies ist die einzige Statusdatei des Projekts. Sie beschreibt den aktuellen Stand, nicht den Weg dorthin.
Die Entwicklungsgeschichte steht im Git-Log und in den Versionshinweisen (`io-package.json` → `common.news`).

## Kurzüberblick

- Ein Adapter für zwei Roboter, beide unabhängig aktivierbar und mit eigenem Polling:
  - **Roidmi EVE Plus** (`roidmi.vacuum.v60`) unter `roidmi.0.evePlus.*`
  - **Xiaomi Robot Vacuum X20+** (`xiaomi.vacuum.c102gl`) unter `roidmi.0.x20Plus.*`
- Installation in ioBroker: Admin → Adapter → „Aus eigener Quelle installieren“ → GitHub → `Apropo1710/ioBroker.roidmi` (Branch `main`).
- HomePilot (Android-App) nutzt die Datenpunkte des Adapters für Status, Steuerung, Räume und Zeitpläne.
- Automatisierte Prüfung: `npm run lint`, `npm test`, `npm run build` laufen in der CI bei jedem Push auf `main`.
- Abhängigkeiten: Dependabot prüft monatlich npm und GitHub Actions (`.github/dependabot.yml`). Kleine npm-Updates (Patch, bei Entwicklungswerkzeugen auch Minor) übernimmt die CI nach grünen Tests automatisch; große Updates und GitHub Actions bleiben als Pull Request offen. Automatische Übernahme bestätigt (02.01.2027, `@types/node`).

## Funktionsstand übergreifend

| Funktion | Stand |
|---|---|
| Objektbaum (0.1.98): eigener Kanal je EVE-Plus-Raum mit Raumnamen, Status-Kanäle mit Roboternamen; beides auch bei bestehenden Installationen, selbst vergebene Namen bleiben | implementiert, in ioBroker noch nicht bestätigt |
| Neustart-Erkennung über den Handshake-Zähler, Einstufung von Ausfällen im Log (0.1.70) | bestätigt (X20+-Neustart 23.11. als Info gemeldet; EVE-Plus-Ausfall ohne Neustart als Warnung) |
| `info.connection` auf Instanzebene für die Admin-Anzeige (0.1.71) | bestätigt |
| Token nach WLAN-Wechsel aus der Xiaomi-Cloud übernehmen: Knopf in den Instanzeinstellungen (0.1.74) oder `<roboter>.control.refreshToken` (0.1.73) | bestätigt (beide Roboter nach dem WLAN-Wechsel am 23.11.) |
| Ersteinrichtung ohne Token: Cloud-Anmeldung ohne Roboter-Token, Token-Knopf findet den Roboter ohne DID über die IP und ergänzt die DID (0.1.75); Einstellungsseite in der Reihenfolge der Einrichtung: 1. Xiaomi-Konto, 2. Roboter, 3. Optionen (0.1.76) | implementiert, Test einer Ersteinrichtung ausstehend |
| Abgelaufene Xiaomi-Cloud-Anmeldung: automatische Erneuerung mit dem gespeicherten passToken; scheitert sie, nennt das Log Schritt und Grund und bittet um neue Anmeldung (0.1.99) | Meldung implementiert, am Gerät nicht beobachtet; Erneuerung am 02.01.2027 gescheitert, siehe offene Punkte |
| Räume aus der Xiaomi-Cloud laden: automatisch einmal am Tag und nach jeder Cloud-Anmeldung (0.1.101), sofort per Knopf je Roboter in den Instanzeinstellungen (0.1.100). Nach einem Fehler folgt der nächste Versuch einen Tag später | implementiert, in ioBroker noch nicht bestätigt |
| Verbindungsstatistik je Roboter über gleitende Fenster (24 h / 7 Tage): `info.timeouts…`, `failedPolls…`, `restarts…`, `lastRestart` (0.1.72) | bestätigt; ein Ausfall durch Neustart zählt auch bei `failedPolls` und `timeouts` mit |

## Funktionsstand Roidmi EVE Plus

| Funktion | Stand |
|---|---|
| Lokale Verbindung, Status-Polling (gebündelt, max. 6 Properties pro RPC) | bestätigt |
| Start, Pause, Rückkehr zur Station | bestätigt |
| Fortsetzen (`resume`) | implementiert, nicht separat bestätigt |
| Statusabfrage einmalig 5 s und 15 s nach angenommenem Steuerbefehl (Start, Pause, Station, Stop, Raumreinigung; 0.1.84) | implementiert, nicht am Gerät bestätigt |
| Raumreinigung (einzeln/mehrere Räume, SIID 14 / AIID 1) | bestätigt |
| Karte und Räume über Xiaomi Cloud (`control.refreshMap`) | bestätigt |
| Raumprofile (Saugstärke/Wasser pro Raum) aus den Kartendaten lesen | bestätigt – geändert werden sie bewusst nur in der Xiaomi-App |
| Zeitpläne lesen (SIID 8 / PIID 6) | bestätigt |
| Bestehende Zeitpläne bearbeiten (`control.updateSchedule`, mit Readback) | bestätigt |
| Automatischer Zeitplanabruf (optional, Standard aus) | implementiert |

## Funktionsstand Xiaomi X20+

| Funktion | Stand |
|---|---|
| Lokale Verbindung, Status-Polling | bestätigt |
| Start, Pause/Fortsetzen, Rückkehr zur Station | bestätigt (`stop` wurde entfernt, verhielt sich wie Pause) |
| Saugleistung (`suction`), Reinigungsart (`cleaningMode`), Wasserstufe (`mopMode`), jeweils in beide Richtungen mit der Xiaomi-App | bestätigt |
| Schalter „Steuerbefehle über die Xiaomi-Cloud senden“ (0.1.100, Standard ein): ausgeschaltet gehen Start, Pause, Station und Wartungs-Resets lokal, mit demselben Aufruf (`action`) wie die Raumreinigung | implementiert, lokaler Weg für diese Befehle nicht am Gerät getestet |
| Teppich-Boost (`carpetBoost`) | bestätigt |
| Fehlercodes mit Klartext im Log (0.1.97), Hinweise wie 68 „Wischen beendet, Wischpads reinigen“ als „notice“ statt „fault“ | implementiert; Bedeutungen aus der Dreame-Referenz, am Gerät bisher nur Code 68 beobachtet |
| Raumkarte/Räume über Xiaomi Cloud (`control.refreshRooms`) | bestätigt |
| Raumreinigung: einzelne Räume, mehrere Räume (auch mehr als drei, verschiedene Kombinationen) | bestätigt |
| Statusabfrage einmalig 5 s und 15 s nach angenommenem Start, Pause, Station oder Raumreinigung (0.1.84; Anlass: HomePilot zeigte „Reinigung läuft“ erst nach bis zu einer Minute); Startbeobachtung der Raumreinigung über 5 statt 3 Abfragen | implementiert, nicht am Gerät bestätigt |
| Selbstreinigung der Station (`control.stationSelfClean`, 0.1.91): nicht dokumentierte Dreame-Aktion 4/4 mit Parameter 4/10 = „5,1“, nur lokal gesendet und nur, wenn der Roboter in der Station steht (Status 6, 8, 13). Bleibt die Antwort aus, liest der Adapter den Status nach; nur wenn der Roboter noch in der Station steht, sendet er erneut (höchstens drei Versuche), bei unlesbarem Status nicht. Quelle: Tasshack/dreame-vacuum #716. Über die Xiaomi-Cloud mit `-704040005` abgelehnt. | bestätigt (05.12.2026: Roboter fährt raus, Ansage „Selbstreinigung wird gestartet“); Wiederholung nicht am Gerät getestet |
| Selbstreinigung der Station erkennen (0.1.92): Wechsel auf Status 30 → `status.lastStationSelfClean`, Statustext „Selbstreinigung der Station“; jede Selbstreinigung zählt in der Frischwasser-Schätzung mit festen 200 ml (`water.selfCleansSinceRefill`), gelernt wird nur der Verbrauch je m² | Status 30 nachgewiesen (05.12.2026, ein Lauf); Erkennung und Wasserabzug nicht am Gerät getestet; 200 ml am 05.12.2026 vom Nutzer gemessen |
| Wartungs-Resets (Hauptbürste, Seitenbürste, Filter, Mopps); danach wird der Wert des Verschleißteils sofort einmal lokal nachgelesen (0.1.93) | Filter-Reset bestätigt (05.12.2026, Wert erschien erst mit dem 5-Minuten-Poll); Nachlesen nicht am Gerät getestet |
| Raumreinigung in „Saugen vor Wischen“ und „Saugen und Wischen gleichzeitig“ | bestätigt |
| Zeitpläne lesen, automatisch abgleichen, aktivieren/deaktivieren, bestehende bearbeiten | bestätigt |
| Kindersicherung, Fortsetzen nach dem Laden, Orten (`locate`) | implementiert, Live-Test nicht dokumentiert |
| Frischwasser-Schätzung mit Lernen aus Voll-bis-leer-Zyklen (`x20Plus.water`, 0.1.80), Knopf `water.refilled` für Nachfüllen vor der Leer-Meldung (0.1.81) | bestätigt: erste Leer-Meldung am 02.12.2026 erkannt, gelernter Verbrauch 17,2 ml/m² nach 232,5 m² (gewichtet); Anzeige in HomePilot korrekt; nach dem Nachfüllen setzte die Schätzung von selbst auf voll zurück, sobald die Station die Leer-Meldung aufhob (03.12.2026, ohne Reinigung) |
| Verbrauch je m² getrennt je Wasserstufe (0.1.95): Fläche wird mit der beim Wischen gelesenen Stufe verbucht; Ausgleichsrechnung über die letzten sechs Voll-bis-leer-Zyklen, schwach zum Verhältnis 75 : 100 : 125 gezogen (`water.mlPerSquareMeterLow/Medium/High`, `water.learnedAreaLow/Medium/High`). Rest bei der Leer-Meldung fest 400 ml (0.1.96): gelernt wird nur das Wasser bis zur Meldung, die Schätzung zeigt bei der Meldung 10 % | bestätigt: zweiter Zyklus am 28.12.2026 erkannt und gelernt (130 m² Mittel, 48 m² Hoch); Rest bei der Meldung 400 ml vom Nutzer gemessen (Tank vorher bis Max-Linie gefüllt, keine Selbstreinigung). Ergebnis mit Rest: Mittel 20,4, Hoch 19,4 ml/m² – beide nahezu gleich, die angenommenen 125 % für Hoch stimmen nicht; Niedrig ist nicht gemessen und folgt weiter dem Verhältnis. Offen: ob der Rest bei der Meldung konstant ist (die App meldet „nicht ausreichend für diese Reinigung“, Hypothese: abhängig von der geplanten Reinigung). Im Einsatz gibt es keine abweichenden Wasserstufen je Raum |

## Offene Punkte

1. **MIoT-Timeouts – Ursachen geklärt, Beobachtung läuft** (Auswertung Adapter-Debuglog + Dauer-Ping, 20.–22.11.2026):
   - **Nächtlicher Neustart des X20+:** Der Roboter startet jede Nacht zwischen etwa 3 und 5 Uhr neu und ist dabei rund 30 s nicht erreichbar (belegt über den Gerätezähler im Handshake: 19.11. ca. 04:12, 20.11. 04:49, 21.11. 03:04, 22.11. 03:42). Alle nächtlichen Warnungen fallen darauf. Auch der EVE Plus startet gelegentlich selbst neu.
   - **Paketverlust im WLAN:** Die Fritzbox (unten, beim X20+) und der UniFi-AP Büro (oben, mit dem der X20+ verbunden ist) sendeten beide auf 2,4-GHz-Kanal 1. Nach der Kanaltrennung am 21.11. sank der Ping-Verlust zum X20+ von 0,41 % auf 0,16 %, abends von bis zu 1 % auf praktisch 0; die ersten Fehlversuche des X20+ gingen von 24 in 34 h auf 4 in 21 h zurück.
   - **Seit 0.1.70** erkennt der Adapter Neustarts am Handshake-Zähler und meldet einen dadurch verursachten Ausfall als Info. **Seit 0.1.79** warnt er bei beiden Robotern erst, wenn ein Roboter 5 Minuten am Stück nicht erreichbar ist; kürzere Aussetzer stehen nur im Debug-Log und in den Zählern `<roboter>.info.timeouts24h/7d` und `failedPolls24h/7d`. Begründung: Solche Aussetzer fallen in den Original-Apps nicht auf. **Seit 0.1.94** gilt dieselbe 5-Minuten-Schwelle auch für `<roboter>.info.connection` (vorher setzte schon eine gescheiterte Abfrage „getrennt“, HomePilot zeigte dann „Nicht verbunden“, während die Xiaomi-App über die Cloud normal lief), und nach Fehlern wird spätestens nach 1 Minute erneut abgefragt (vorher bis zu 5 Minuten). Am Gerät noch nicht beobachtet.
   - WLAN-Zuordnung seit 23.11.: Beide Roboter hingen über Kreuz am WLAN der anderen Etage und wurden über die App ohne Zurücksetzen umgestellt (Token dabei jeweils neu, siehe 0.1.73). Ergebnis nach 24 h: EVE Plus am UniFi-AP Büro 3 Timeouts / 1 gescheiterte Abfrage (vorher 14–30 Timeouts), deutlich besser. X20+ an der Fritzbox 157 Timeouts / 16 gescheiterte Abfragen (vorher am UniFi rund 4 Timeouts in 21 h), deutlich schlechter; die Fritzbox zeigt für ihn ↑1 Mbit/s. Der Handshake wird dabei immer beantwortet, nur einzelne Antworten auf Anfragen fehlen. Entscheidung: Der X20+ bleibt an der Fritzbox, solange es im Alltag nicht stört; ausgefallene Abfragen holt der nächste Poll nach.
2. **Statusbedeutungen EVE Plus:** Die Texte für Status 5/6 und Ladestatus 1/2 sind empirisch und vorläufig (siehe `docs/PROTOCOL_NOTES.md`).
3. **Firmware-Stand** der Testgeräte ist nicht dokumentiert. Bitlagen (z. B. X20+-Wasserstufe) sind nur für die getesteten Geräte belegt.
4. **Mögliche Erweiterungen**, nicht begonnen: Reinigungsverlauf; Umbenennung des Adapters (der Name passt seit dem X20+ nicht mehr ganz; ändert alle Datenpunkt-IDs, erfordert Neueinrichtung der Instanz und Anpassung von HomePilot), sinnvoll spätestens bei Aufnahme ins offizielle ioBroker-Repository. Zonenreinigung wird nicht benötigt.
5. **Aufteilung von `src/main.ts`** (rund 2.100 Zeilen) pro Roboter, wenn größere Erweiterungen anstehen.
6. **Erneuerung der Xiaomi-Cloud-Anmeldung scheitert:** Am 02.01.2027 wurden Startbefehle des EVE Plus über die Cloud mit HTTP 401 abgelehnt, obwohl der Adapter die Anmeldung selbst erneuern soll. Nachgewiesen (Test): Bis 0.1.98 blieb eine abgelehnte Erneuerung unbemerkt, der abgelaufene serviceToken wurde weiterverwendet. Ursache der Ablehnung offen, zwei Hypothesen: Xiaomi hat den passToken verworfen (Log ab 0.1.99: „account check: passToken rejected“), oder beim Abruf des serviceToken fehlt die Signatur `clientSign` (Log: „service token request: … HTTP 401“; MiService sendet sie, go2rtc nicht). Nächster Schritt: Meldung beim nächsten Ablauf auswerten.

## Sammelliste fürs nächste Update (wird gebündelt umgesetzt)

Hier stehen Wünsche und kleine Mängel, die kein eigenes Update wert sind. Sie werden beim nächsten ohnehin anstehenden Update alle mit eingebaut und danach hier gelöscht.

- Umzug der alten flachen Datenpunkte entfernen (`migrateLegacyStateTree`, `lib/object-tree-migration.ts` samt Test und Eintrag in `docs/ARCHITECTURE.md`): Die Installation ist längst umgezogen, trotzdem läuft die Suche bei jedem Start und meldet „Legacy Roidmi/Xiaomi object tree migration completed“.
- Log-Meldung nach dem Laden der X20+-Räume verständlicher formulieren: „4 rooms loaded, 3 map areas without a room ignored“ statt „filtered 3 false-positive segments“; `x20Plus.rooms.mapStatus` ebenso.

## Verbindliche Projektregeln

- Zielgeräte sind Roidmi EVE Plus und Xiaomi X20+ – nicht mit anderen Modellen (z. B. Mova) verwechseln.
- So wenige MIoT-RPCs wie möglich: keine zusätzlichen Poller für einzelne Datenpunkte, keine überlappenden Polls, Diagnose aus vorhandenen Antworten ableiten. Einzige Ausnahme: nach einem angenommenen Steuerbefehl genau zwei einmalige Status-Polls (5 s, 15 s, `lib/follow-up-poll.ts`); ein neuer Befehl ersetzt sie, nichts wiederholt sich von selbst.
- Nur geänderte States schreiben; langsam veränderliche Werte seltener abfragen.
- Adapter und Original-App müssen dieselben Einstellungen sehen (keine adaptereigenen Profile oder Kopien).
- Beide Roboter bleiben unabhängig: Ein Fehler beim einen darf den anderen nicht beeinflussen.
- Keine Payloads auf Verdacht an ein Gerät senden; erst Ursache belegen, dann ändern. Nachgewiesenes, Hypothesen und Vermutungen klar trennen.
- Zugangsdaten, Tokens, DIDs und Sitzungsdaten nie in Git, Issues, Screenshots oder Logs.
- CI-Erfolg ist kein Hardware-Nachweis. Ein Punkt gilt erst nach Live-Test am Gerät als „bestätigt“.

## Pflege dieser Datei

- Bei jeder Änderung, die den Funktionsstand oder die offenen Punkte betrifft, diese Datei im selben Commit anpassen.
- Keine Commit-Hashes, Run-IDs oder Uhrzeiten eintragen – die stehen im Git-Log und in GitHub Actions.
- Keine zweite Status-, Plan- oder Übergabedatei anlegen; die CI schlägt sonst fehl. Technische Details gehören nach `docs/PROTOCOL_NOTES.md`.
- Arbeitsregeln für Menschen und KI-Werkzeuge stehen in `AGENTS.md` (`CLAUDE.md` verweist darauf).
