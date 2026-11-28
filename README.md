# NetQuest REKO 🌐

Lern-Webapp fürs Testat **Rechnernetze und Kommunikationssysteme** (HTWG, VL 1–8).
Du baust ein Firmennetz auf. Jedes Thema schaltet ein Gerät frei (Switch, Router, Firewall …), und mit mehr Wissen baust du es auf ★★★ aus.

## Spielmodi
| Modus | Was trainiert wird |
|---|---|
| ⚡ Quiz-Arena | 156 Multiple-Choice-Fragen, Combo-Bonus, falsche Fragen kommen öfter wieder (Leitner-System) |
| 📝 Testat-Simulator | 22 Freitextfragen im Altklausur-Stil, Musterlösung + Checkliste zur Selbstbewertung, Probetestat mit 60-Min-Timer |
| 🗂️ Schichten-Sortierer | Protokolle/Geräte/Begriffe den OSI-Schichten zuordnen (Tap oder Drag & Drop) |
| 📦 Paket-Reise | Zufallsszenarien: Ports → IP → MAC → Bits, inkl. 2. Hop über den Router |
| 🧩 Ablauf-Puzzle | 13 Abläufe: TCP-Handshake/-Abbau, DHCP (DORA), DNS, ARP, Encapsulation … |
| ⏱️ Speed-Runde | 60 Sekunden Ports, Schichten, Abkürzungen, CIDR, Statuscodes |
| 🧮 Subnetz-Labor | Netzadresse/Broadcast/Hosts berechnen mit Binär-Erklärung, „Gleiches Netz?“ |

## Technik
- Reines HTML/CSS/JS ohne Build-Schritt und ohne Abhängigkeiten, PWA (offline nutzbar, installierbar)
- Fortschritt liegt in `localStorage`, Übertragung auf andere Geräte per Export/Import unter „Fortschritt“
- Inhalte: `js/content.js` (Fragen, Testat, Sortierer, Abläufe). Generatoren: `js/gen.js`

### Fragen ergänzen
In `js/content.js` beim passenden Array einen Eintrag ergänzen. Bei Multiple-Choice ist `a[0]` **immer** die richtige Antwort, die Reihenfolge wird beim Anzeigen gemischt:
```js
{ id:'i99', t:'l3', q:'Frage?', a:['richtig','falsch 1','falsch 2','falsch 3'], ex:'Erklärung' }
```

## Lokal starten
```bash
python3 -m http.server 8000   # dann http://localhost:8000
```

## Deployment (GitHub Pages)
Settings → Pages → Source: **Deploy from a branch** → `main` / `/ (root)`.
