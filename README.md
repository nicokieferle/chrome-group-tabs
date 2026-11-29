# Tabgruppen · Once

Persönlicher MIT-lizenzierter Fork von [loilo/auto-group-tabs](https://github.com/loilo/auto-group-tabs), ursprünglich auf Version 0.0.24 (`c354e34`) aufgebaut. Diese Erweiterung ordnet **neue, ungruppierte Tabs einmalig** einer nativen Chrome-Gruppe zu. Bereits vorhandene oder geerbte Gruppen haben immer Vorrang vor URL-Regeln. Danach bleiben Navigation und manuelles Verschieben ohne automatische Neuzuordnung. Eine Ausnahme ist das Zusammenführen gleichfarbiger Kopien dauerhaft offener Gruppen innerhalb desselben Fensters.

## Einstellungen ab Version 0.2.0

Version **0.3.6** prüft gleichfarbige Kopien in jedem offenen Fenster separat. Werden gespeicherte Gruppen nacheinander geöffnet, werden passende Kopien nach dem Öffnen im jeweiligen Fenster zusammengeführt – auch wenn die gebundene Hauptgruppe in einem anderen Fenster liegt oder ihr ursprüngliches Fenster bereits geschlossen wurde. Die Hauptgruppe behält ihre Bindung und ihre Mitglieder-Fingerabdrücke. Diese zusätzliche Prüfung öffnet keine Gruppen oder Platzhalter und verschiebt keine Tabs zwischen Fenstern. Bereits gespeicherte, geschlossene Chrome-Gruppen werden nicht automatisch geöffnet oder durchsucht; berücksichtigt werden ihre geöffneten Kopien. Alle neun Farben werden unterstützt, sofern die Farbe genau einer konfigurierten dauerhaft offenen Gruppe zugeordnet ist.

Version **0.3.5** erkennt dauerhaft offene Gruppen zusätzlich an ihrer Farbe, wenn diese Farbe in genau einer konfigurierten Regel verwendet wird. Auch namenlose, umbenannte und eingeklappte Gruppen zählen. Gleichfarbige Kopien werden innerhalb desselben Fensters zusammengeführt; eine vorhandene Gruppe mit normalen Tabs hat Vorrang vor einer reinen Platzhaltergruppe. Name, Farbe und Einklappzustand der Zielgruppe bleiben erhalten. Normale Tabs werden weder geschlossen noch dupliziert. Sind normale Tabs vorhanden, verschwindet der Platzhalter; ansonsten bleibt höchstens ein eigener Platzhalter. Andere Fenster, private Kontexte, geteilte Gruppen und Gruppen mit erkennbarer anderer Regelzuordnung werden nicht zusammengeführt. Verwenden mehrere Regeln dieselbe Farbe, bleibt die bisherige Identitätsprüfung maßgeblich.

Version **0.3.4** hält dauerhaft offene Gruppen an ihr bisheriges Fenster gebunden. Wird dieses Fenster geschlossen, bleiben seine Gruppen für den Rest der Browsersitzung geschlossen; andere offene oder später geöffnete Fenster übernehmen sie nicht automatisch. Ein bewusster Klick auf „Öffnen“ kann die Gruppe wieder öffnen und neu binden. Ein vollständiger Chrome-Neustart beginnt eine neue Sitzung. Manuell in ein anderes Fenster verschobene Gruppen werden weiterhin dort wiedererkannt.

Version **0.3.3** verwendet den Start-Tab nur noch als Platzhalter für eine sonst leere Gruppe. Sobald normale Tabs vorhanden sind, wird er entfernt; nach dem Schließen oder Herausziehen des letzten normalen Tabs wird wieder ein Platzhalter angelegt. Die Zuordnung wird unabhängig vom sichtbaren Platzhalter gespeichert.

Version **0.3.2** repariert losgelöste Start-Tabs, erkennt Gruppen zuerst anhand ihres Start-Tabs und verzichtet bei mehrdeutigen Treffern auf eine neue Gruppe. Automatische Zuordnungen bleiben immer im Fenster des neuen Tabs, auch bei alten Regeln mit aktivierter fensterübergreifender Zuordnung.

Version **0.3.1** behebt den ungültigen Tab-Index beim Öffnen von Gruppen und beim Erstellen ihrer Start-Tabs. Der Aufruf von `tabs.create` lässt die optionale Position jetzt weg; die Tests prüfen die Chrome-Vorgabe, dass ein ausdrücklich angegebener Index eine ganze Zahl ab null sein muss.

Version **0.3.0** ergänzt namenlose Gruppen, manuelle Gruppen ohne URL-Regel, „Dauerhaft offen halten“ und ein neues Tabgruppen-Icon für Toolbar, Einstellungen und Start-Tabs.

### Manuelle und dauerhaft offene Gruppen

- **Name optional:** Ein leeres Namensfeld erzeugt eine native Chrome-Gruppe ohne Text, nur mit dem Farbpunkt. „Ohne Namen“ ist lediglich die Beschriftung in der Erweiterung.
- **Gruppe ohne Regel:** Mit „+ Gruppe ohne Regel“ eine manuelle Gruppe anlegen. Sie fängt keine URLs ab. „Neue Tabs automatisch zuordnen“ kann pro Gruppe separat ein- oder ausgeschaltet werden. Automatische Gruppen benötigen weiterhin mindestens ein gültiges URL-Muster.
- **Dauerhaft offen halten:** Nur wenn eine Gruppe sonst leer wäre, erhält sie einen Platzhalter. Sobald mindestens ein normaler Tab in der Gruppe vorhanden ist, entfernt die Erweiterung ihren Platzhalter. Nach dem Schließen oder Herausziehen des letzten normalen Tabs ergänzt sie wieder einen Platzhalter, solange ihr bisheriges Fenster offen bleibt. Eine von Chrome bereits geschlossene leere Gruppe wird dabei im selben Fenster neu angelegt. Das Schließen des gesamten Fensters beendet das automatische Offenhalten seiner Gruppen für diese Browsersitzung, auch nach dem Aufwachen des Hintergrundprozesses. Andere Fenster übernehmen sie nicht automatisch, auch nicht durch neu geöffnete Tabs mit passender URL. „Öffnen“ kann eine geschlossene Gruppe ausdrücklich an ein neues Fenster binden. Es werden keine zusätzlichen Browserfenster erzeugt. Das Ausschalten der Option oder das Entfernen der Konfiguration beendet das Offenhalten, ohne die vorhandenen Tabs zu schließen. Neue manuelle Gruppen haben diese Option zunächst eingeschaltet.
- **Öffnen:** Nach dem Speichern lässt sich jede Gruppe in Einstellungen oder Popup mit „Gruppe öffnen“ bzw. „Öffnen“ öffnen. Eine bereits offene Gruppe wird wiederverwendet und in den Vordergrund geholt. Änderungen im Entwurf werden erst nach dem Speichern verwendet.
- **Stabile Identität:** Bei leeren Gruppen trägt der Platzhalter die Konfigurations-ID. Bei gefüllten Gruppen merkt sich die Erweiterung die Sitzungsbindung und für normale Fenster zusätzlich lokale URL-Fingerabdrücke der Mitglieder. Beim Browserneustart können eindeutige Mitglieder-Fingerabdrücke die Gruppe wiedererkennen. Bei dauerhaft offenen Gruppen dient zusätzlich eine nur einmal konfigurierte Farbe zur Wiedererkennung und zum Zusammenführen gleichfarbiger Kopien im selben Fenster. Weitere Fenster erzeugen keine Kopien. Normale und private Gruppen bleiben getrennt; eine private Gruppe wird nur auf ausdrückliche Anforderung geöffnet.
- **Manuelle Änderungen:** Bereits zugeordnete Nutzer-Tabs werden weiterhin nie automatisch umsortiert. Wird der Start-Tab entgruppiert, kann die Erweiterung ihn bei aktivem Offenhalten im selben Fenster wieder einhängen. Ist Chrome noch mit der Wiederherstellung beschäftigt, wartet sie kurz auf die Gruppierung. Anschließend repariert sie den eigenen Start-Tab bei Bedarf auch dann, wenn er noch nicht geladen ist. Manuell umbenannte Gruppen behalten ihren nativen Namen. Name und Farbe in den Einstellungen gelten beim Anlegen einer neuen Gruppe.

Der Start-Tab bietet ein Adressfeld: Eine eingegebene Adresse oder Google-Suche öffnet sich in einem neuen Tab derselben Gruppe. Sobald der neue normale Tab zur Gruppe gehört, wird der nun überflüssige Platzhalter entfernt. Bis zu einer solchen Nutzeraktion sendet die Oberfläche keine externen Netzwerkanfragen.

Gruppen, Konfigurations-IDs und Sicherungen aus älteren Versionen bleiben erhalten. Das bestehende Backupformat akzeptiert nun auch leere Gruppennamen und leere Matcher-Listen; `options.keepOpen` ist optional und bei alten Regeln ausgeschaltet.

### Bisherige Korrekturen

Version **0.2.3** schützt bereits zugeordnete Tabs konsequent. Ein ChatGPT-Tab in **Coding** bleibt in Coding, auch wenn eine passende GPT-Regel und eine eigene GPT-Gruppe vorhanden sind. Das gilt auch bei geerbter oder verzögert gemeldeter Gruppenzugehörigkeit und beim Aufwachen des Hintergrundprozesses. Sobald eine Gruppierung beobachtet wird, endet die automatische Erstzuordnung. Alte offene Entscheidungen, die bereits gruppierte Tabs akzeptiert hatten, werden verworfen.

Version **0.2.2** verhindert zusätzliche Gruppenkopien durch neue Fenster. Leere Tabs warten auf den ersten Seitenaufruf. Jede Regel bindet sich innerhalb der Browsersitzung an eine feste native Gruppen-ID, getrennt für normale und private Fenster. Seit 0.3.2 ist die automatische Verschiebung in andere Fenster abgeschaltet. Bereits vorhandene doppelte Gruppen werden nicht automatisch zusammengeführt.

Version **0.2.1** korrigiert zusätzlich die Zuordnung des Tabs, der einen schlafenden Hintergrundprozess aufweckt. Dieser neue Tab darf beim Aufwachen nicht versehentlich als bereits verarbeiteter Bestand geschützt werden. Der Neustartschutz bleibt unverändert.

Popup und Einstellungsseite wurden für den Once-Ablauf neu aufgebaut. Die Oberfläche ist durchgehend deutsch. Die frühere Regelerstellung im Popup, „Exakt“, verschachtelte Originaldialoge und „Neu laden erzwingen“ werden nicht mehr verwendet. Die vorhandenen Komponenten des Originals gehören nicht mehr zum Oberflächen-Einstiegspunkt.

- **Popup:** Übersicht der gespeicherten Regeln und Schaltfläche „Einstellungen öffnen“.
- **Eigene Einstellungsseite:** Gruppenname, Farbe neuer Gruppen, URL-Muster und Titel-Ausnahmen werden direkt an der jeweiligen Regel bearbeitet.
- **Reihenfolge:** Die erste passende Regel gewinnt. Pfeiltasten an jeder Karte verschieben Regeln nach oben oder unten. Eine Auffangregel mit `*` steht üblicherweise zuletzt; andernfalls erscheint ein Hinweis.
- **Explizites Speichern:** Bearbeitung, Import, Löschen und Einsetzen der Standardregeln verändern zunächst nur den Entwurf. „Änderungen speichern“ übernimmt ihn. „Änderungen verwerfen“ lädt den gespeicherten Stand.
- **Vorschau:** Eine Adresse und ein Tabtitel zeigen die Zuordnung gemäß dem Entwurf. Dafür wird derselbe Matcher wie im Hintergrund verwendet; kein Tab wird verschoben.
- **Sicherung:** Exportiert wird der gespeicherte Stand als versionierte JSON-Datei. Der Import akzeptiert diese Datei sowie die Array-Exporte früherer Versionen.

Bereits gespeicherte Gruppen, IDs, Farben, Muster und Titel-Ausnahmen werden übernommen. Es gibt keine automatische Migration beim Öffnen der Einstellungen. Die alten Optionen `strict` und `merge` haben in Once keine Wirkung und werden beim Speichern auf `false` gesetzt.

Änderungen aus einem zweiten Fenster überschreiben keinen offenen Entwurf automatisch. Vor dem Speichern wird der zuletzt gelesene Stand erneut verglichen. Ein erkannter Konflikt verlangt das bewusste Neuladen. Dies ist keine atomare Transaktion zwischen exakt gleichzeitigen Speichervorgängen.

## Standardverhalten

1. Neue, ungruppierte ChatGPT-Tabs (`https://chatgpt.com/*`, `https://chat.openai.com/*`) kommen in **GPT**. Die automatische Zuordnung bleibt im Fenster des neuen Tabs. Ein Tab, der bereits in Coding, Default oder einer anderen Gruppe liegt, bleibt dort. Auch neue Tabs mit geerbter Gruppenzugehörigkeit werden nicht umsortiert.
2. Andere neue, ungruppierte Seiten werden **Default** zugeordnet. Ist die jeweilige Zielgruppe in einem anderen Fenster offen, bleibt der neue Tab im eigenen Fenster ungruppiert. Die Erweiterung legt dort keine Kopie der Zielgruppe an.
3. Leere Tabs (`chrome://newtab/`, `about:blank` oder noch ohne Adresse) erzeugen keine Gruppe und werden nicht in ein anderes Fenster verschoben. Sie warten auch über das Einschlafen des Hintergrundprozesses hinweg auf den ersten Seitenaufruf.
4. URL und Titel werden nach dem ersten Laden geprüft, sobald sie kurz stabil sind; bei dauerhaftem Laden spätestens zwölf Sekunden nach der ersten Zieladresse. Danach wird der Tab nicht erneut einsortiert. Spätere Navigation und manuelles Verschieben bleiben unverändert.

Eine Titel-Ausnahme greift, wenn der **erste Tabtitel** einen eingetragenen Begriff enthält, unabhängig von Groß-/Kleinschreibung. Dann wird die nächste Regel geprüft. Es geht nicht um Lesezeichen- oder Gruppennamen. Ein Titel, den die Website später ändert, wird nicht erneut geprüft.

Jede Regel verwendet eine feste Zielgruppe pro normalem bzw. privatem Kontext. Ein vorhandener Platzhalter weist die Konfigurations-ID nach. Bei einer bereits gefüllten Gruppe bleibt eine gültige Sitzungsbindung auch nach dem Entfernen des Platzhalters maßgeblich. Nach einem vollständigen Browserneustart können lokale Mitglieder-Fingerabdrücke die Gruppe wiedererkennen. Bei dauerhaft offenen Gruppen wird eine eindeutig konfigurierte Farbe im bisherigen Fenster ebenfalls übernommen, unabhängig von Namen und Einklappzustand. Mehrere passende Gruppen dieser Farbe werden im selben Fenster zusammengeführt. Ein geschlossenes Besitzerfenster wird dadurch nicht durch ein anderes Fenster ersetzt. Verwenden mehrere Regeln dieselbe Farbe, gelten weiterhin Platzhalter, Sitzungsbindung, Mitglieder-Fingerabdrücke und eindeutige Namen als Identitätsmerkmale; mehrdeutige Zuordnungen erzeugen keine weitere Gruppe.

„Gruppe öffnen“ im Popup oder in den Einstellungen holt auf ausdrücklichen Klick das Fenster der Gruppe nach vorne. Automatische Zuordnungen tun das nie. Normale und private Fenster bleiben getrennt. Angeheftete Tabs, Split-Views und Popup-Fenster bleiben unverändert. Gleichfarbige Kopien dauerhaft offener Gruppen dürfen im selben Fenster zusammengeführt werden, wenn ihre Farbe eindeutig konfiguriert ist. Dafür wird jedes Fenster einzeln geprüft, auch beim späteren Öffnen weiterer gespeicherter Kopien. Die dadurch geleerte Quellgruppe entfernt Chrome automatisch; normale Tabs bleiben erhalten. Vollständig geschlossene, nur in Chrome gespeicherte Gruppen werden erst nach dem Öffnen berücksichtigt; eingeklappte Gruppen mit weiterhin vorhandenen Tabs werden bereits erfasst.

## Neustartschutz

Chrome meldet auch wiederhergestellte Tabs über `tabs.onCreated`. Der Hintergrund schützt deshalb die Startphase, bis drei Sekunden lang kein weiterer Tab erstellt wurde. Während dieser Phase selbst neu geöffnete Tabs bleiben ebenfalls unverändert. Bereits verworfene oder nicht geladene Wiederherstellungstabs bleiben auch bei späteren Meldungen geschützt.

Tab- und Gruppen-IDs gelten nur innerhalb einer Browsersitzung. Nach einem vollständigen Neustart bleibt die von Chrome wiederhergestellte Gruppierung maßgeblich; alte numerische IDs und Zielgruppen-Bindungen werden nicht weiterverwendet. Leere Gruppen mit Platzhalter werden über dessen Konfigurations-ID wiedererkannt. Gefüllte Gruppen können anhand ihrer lokal gespeicherten Mitglieder-Fingerabdrücke und Gruppenmetadaten wiedererkannt werden. Dauerhaft offene Gruppen können anschließend über ihre eindeutig konfigurierte Farbe erkannt und gleichfarbige Kopien im selben Fenster zusammengeführt werden. Andere Zuordnungen verwenden einen eindeutigen Namen. Ein ungewöhnlich spät wiederhergestellter, bereits geladener Tab ist von einem tatsächlich neuen Tab nicht sicher unterscheidbar. Die Pause ist keine dauerhafte Identitätsgarantie. Nutzer-Seiten werden weder dupliziert noch aus eigenen Kopien wiederhergestellt; nur ausdrücklich dauerhaft offene Gruppen erhalten bei Bedarf einen neuen eigenen Start-Tab.

## Installation und Update

1. ZIP entpacken und dauerhaft aufbewahren. Eine installierte Original-Erweiterung vorher deaktivieren.
2. Unter `chrome://extensions` den Entwicklermodus aktivieren.
3. „Entpackte Erweiterung laden“ wählen und **den Ordner auswählen, in dem `manifest.json` direkt liegt**. Bei einem eigenen Build ist das `extension-chromium`.

**Update einer bestehenden Installation:** Chrome geöffnet lassen. Die entpackten Erweiterungsdateien aus dem neuen ZIP in den bisher geladenen Erweiterungsordner kopieren und ersetzen. Bei derselben Erweiterung unter `chrome://extensions` auf **Neu laden** klicken. Keine zweite Installation anlegen: So bleiben die vorhandenen Regeln erhalten. Danach kurz warten, bis der Startschutz vorbei ist.

## Berechtigungen und Daten

Unverändert: `tabs`, `tabGroups`, `storage`. Keine zusätzlichen Berechtigungen, Host-Freigaben oder Content-Skripte. Die neue Oberfläche verwendet keine externen Dienste, Schriftserver oder Netzwerkanfragen. Regeln liegen weiterhin komprimiert in Chrome-Sync; der Sitzungsstatus enthält Tab-IDs, Zielgruppen-IDs mit konfigurierten Gruppennamen und den Startschutz. Für dauerhaft offene Gruppen in normalen Fenstern speichert Chrome-Local zusätzlich SHA-256-Fingerabdrücke der Mitglieds-URLs sowie Namen und Farbe der nativen Gruppe. URLs und Seitentitel werden nicht im Klartext gespeichert und diese Fingerabdrücke werden nicht synchronisiert. Für private Gruppen werden keine solchen dauerhaften Fingerabdrücke gespeichert. Ausschalten des Offenhaltens oder Löschen der Konfiguration entfernt deren gespeicherten Fingerabdruck bei der nächsten Verarbeitung. Die vorhandene MIT-Lizenz bleibt erhalten.

## Entwicklung und Prüfung

Node.js 24 und `npm ci`. `npm run dev` startet die lokale Oberfläche auf Port 6655; `/?context=options` öffnet die Einstellungsseite, `/?context=popup` das Popup. Ohne Erweiterung wird für die Entwicklung `localStorage` verwendet.

- `npm run test:unit`: Zuordnung, Neustartschutz, Übernahme alter Regeln, Import/Export, Vorschau und Speicherfehler.
- `npm run test:types` und `npm run test:lint`: Typen und Lint.
- `npx playwright install chromium`, anschließend `npm run test:browser`: Oberfläche, Speichern und Wiederladen, Ausnahmen, Priorität, Import, Popup und schmale Fenster.
- `npm run build:chromium`: vollständige Prüfungen und Chrome-Build.

Der Chrome-Build liegt anschließend in `extension-chromium`. Ein Merge oder eine Veröffentlichung im Chrome Web Store sind eigene Schritte.

In eingeschränkten Testumgebungen kann Playwright über `PW_CHROMIUM_EXECUTABLE_PATH` einen bereits vorhandenen Chromium-Browser verwenden. `PW_CHROMIUM_ARGS` nimmt bei Bedarf ein JSON-Array zusätzlicher Startargumente auf. Diese Optionen betreffen ausschließlich den Testbrowser, nicht die ausgelieferte Erweiterung.
