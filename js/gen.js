/* =========================================================
   Generatoren: Subnetze, Paket-Reise, Speed-Runde
   ========================================================= */
(function () {
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const uniq = arr => [...new Set(arr)];

  const ipToInt = o => (((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3]) >>> 0;
  const intToIp = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  const maskInt = p => (p === 0 ? 0 : (0xFFFFFFFF << (32 - p)) >>> 0);
  const bin8 = n => n.toString(2).padStart(8, '0');

  /* ---------- Subnetting ---------- */
  function subnet() {
    const p = pick([24, 25, 26, 26, 27, 27, 28, 28, 29, 30, 23, 22, 20]);
    const base = pick(['10', '172', '192']);
    let o;
    if (base === '10') o = [10, rnd(0, 255), rnd(0, 255), rnd(1, 254)];
    else if (base === '172') o = [172, rnd(16, 31), rnd(0, 255), rnd(1, 254)];
    else o = [192, 168, rnd(0, 255), rnd(1, 254)];
    const ip = ipToInt(o), m = maskInt(p);
    const net = (ip & m) >>> 0, bc = (net | (~m >>> 0)) >>> 0;
    const hosts = Math.pow(2, 32 - p) - 2;
    // Interessantes Oktett = das, in dem die Maske „bricht“
    const oi = Math.min(3, Math.floor(p / 8));
    const mo = (m >>> (24 - oi * 8)) & 255;
    const io = o[oi];
    const block = 256 - mo;
    return {
      ip: o.join('.'), prefix: p, mask: intToIp(m), net: intToIp(net), bc: intToIp(bc),
      first: intToIp(net + 1), last: intToIp(bc - 1), hosts,
      explain: {
        octetIndex: oi + 1, ipOct: io, maskOct: mo, block,
        ipBin: bin8(io), maskBin: bin8(mo), netBin: bin8(io & mo), netOct: io & mo
      }
    };
  }

  function sameNet() {
    const p = pick([24, 25, 26, 27, 28]);
    const third = rnd(0, 20);
    const a = [192, 168, third, rnd(1, 254)];
    const b = Math.random() < 0.5 ? [192, 168, third, rnd(1, 254)] : [192, 168, third + (Math.random() < 0.3 ? 1 : 0), rnd(1, 254)];
    const m = maskInt(p);
    const same = ((ipToInt(a) & m) >>> 0) === ((ipToInt(b) & m) >>> 0);
    return { a: a.join('.'), b: b.join('.'), prefix: p, mask: intToIp(m), same,
      netA: intToIp((ipToInt(a) & m) >>> 0), netB: intToIp((ipToInt(b) & m) >>> 0) };
  }

  /* ---------- Paket-Reise ---------- */
  const hex4 = () => { const h = '0123456789abcdef'; let s = ''; for (let i = 0; i < 4; i++) s += h[rnd(0, 15)]; return s; };
  const SERVICES = [
    { name: 'HTTPS', port: 443, req: 'GET https://shop.example.de', host: 'shop.example.de' },
    { name: 'HTTP', port: 80, req: 'GET http://intranet.example.de', host: 'intranet.example.de' },
    { name: 'SSH', port: 22, req: 'ssh admin@server.example.de', host: 'server.example.de' },
    { name: 'SMTP', port: 25, req: 'Mail an mail.example.de senden', host: 'mail.example.de' },
    { name: 'FTP', port: 21, req: 'ftp files.example.de', host: 'files.example.de' }
  ];

  function packet() {
    const svc = pick(SERVICES);
    const lan3 = rnd(1, 50);
    const lanPre = pick([[192, 168, lan3], [10, rnd(0, 20), lan3]]);
    const pc = { ip: [...lanPre, rnd(10, 99)].join('.'), mac: hex4() };
    const gw = { ip: [...lanPre, 1].join('.'), macA: hex4(), macB: hex4() };
    const remote = Math.random() < 0.7;
    let srv;
    if (remote) srv = { ip: [pick([175, 85, 141, 93]), rnd(1, 250), rnd(0, 250), rnd(2, 250)].join('.'), mac: hex4() };
    else srv = { ip: [...lanPre, rnd(100, 250)].join('.'), mac: hex4() };
    const sport = rnd(49152, 65000);
    const lanNet = [...lanPre, 0].join('.') + '/24';
    const otherPorts = uniq(shuffle([80, 443, 22, 25, 21, 53, 123, 23]).filter(p => p !== svc.port)).slice(0, 3);
    const steps = [];

    steps.push({ layer: 4, title: 'Transportschicht',
      q: `Welcher Zielport kommt in den TCP-Header? (Dienst: ${svc.name})`,
      opts: [String(svc.port), ...otherPorts.map(String)],
      ex: `${svc.name} läuft auf Port ${svc.port}. Der Zielport adressiert den Dienst/Prozess auf dem Server.` });
    steps.push({ layer: 4, title: 'Transportschicht',
      q: 'Und welcher Quellport?',
      opts: [String(sport), String(svc.port), '1023', '0'],
      ex: `Der Quellport ist zufällig aus dem dynamischen Bereich (ab 49152), hier ${sport}. IP + Port = Socket.` });
    steps.push({ layer: 4, title: 'Transportschicht', addHeader: { L: 4, label: 'TCP', fields: [`Src-Port ${sport}`, `Dst-Port ${svc.port}`, 'SEQ/ACK, Flags'] },
      q: 'Wie heißt die Dateneinheit jetzt?', opts: ['Segment', 'Paket', 'Frame', 'Bits'],
      ex: 'Schicht 4: Daten + TCP-Header = Segment.' });
    steps.push({ layer: 3, title: 'Vermittlungsschicht',
      q: `Welche Ziel-IP trägt der PC ein? (DNS hat ${svc.host} → ${srv.ip} aufgelöst)`,
      opts: uniq([srv.ip, gw.ip, pc.ip, '255.255.255.255']),
      ex: 'Die Ziel-IP ist immer das ENDZIEL – auch wenn das Paket zuerst zum Router geht.' });
    steps.push({ layer: 3, title: 'Vermittlungsschicht', addHeader: { L: 3, label: 'IP', fields: [`Src ${pc.ip}`, `Dst ${srv.ip}`, 'TTL 64'] },
      q: `Liegt ${srv.ip} im eigenen Netz ${lanNet}?`,
      opts: remote ? ['Nein → Paket geht ans Default Gateway', 'Ja → direkt zustellen'] : ['Ja → direkt zustellen', 'Nein → Paket geht ans Default Gateway'],
      ex: remote ? `Netzanteil (erste 24 Bit) unterscheidet sich → anderes Netz → Default Gateway ${gw.ip}.`
                 : `Netzanteil (erste 24 Bit) ist gleich → gleiches Netz → direkt per ARP die MAC des Ziels auflösen.` });
    steps.push({ layer: 2, title: 'Sicherungsschicht',
      q: remote ? `Welche Ziel-MAC kommt in den Ethernet-Header? (Gateway-MAC: ${gw.macA}, Server-MAC: ${srv.mac})`
                : `Welche Ziel-MAC kommt in den Ethernet-Header? (Gateway-MAC: ${gw.macA}, Ziel-MAC laut ARP: ${srv.mac})`,
      opts: remote ? [gw.macA, srv.mac, 'ff:ff:ff:ff:ff:ff', pc.mac] : [srv.mac, gw.macA, 'ff:ff:ff:ff:ff:ff', pc.mac],
      ex: remote ? 'MAC = nächster Hop. Das Ziel liegt in einem anderen Netz → nächster Hop ist der Router (Default Gateway). Die MAC des Servers kennt der PC gar nicht.'
                 : 'Ziel im eigenen Netz → MAC des Ziels (per ARP ermittelt) direkt eintragen.' });
    steps.push({ layer: 2, title: 'Sicherungsschicht', addHeader: { L: 2, label: 'ETH', fields: [`Src ${pc.mac}`, `Dst ${remote ? gw.macA : srv.mac}`, 'Type 0800', '+ FCS'] },
      q: 'Was hängt Schicht 2 zusätzlich ans ENDE des Frames?',
      opts: ['FCS (CRC-Prüfsumme)', 'TTL', 'Zielport', 'Subnetzmaske'],
      ex: 'Die Frame Check Sequence dient der Fehlererkennung. PDU heißt jetzt Frame.' });
    steps.push({ layer: 1, title: 'Bitübertragung', addHeader: { L: 1, label: 'PHY', fields: ['Präambel + SFD', '→ Bits/Signale'] },
      q: 'Was passiert auf Schicht 1?',
      opts: ['Präambel/SFD davor, Übertragung als Bits/Signale über das Medium', 'IP-Adresse wird geprüft', 'Port wird geöffnet', 'DNS-Anfrage wird gestellt'],
      ex: 'Schicht 1 übergibt die Bits an das Übertragungsmedium (Kupfer, Glasfaser, Funk).' });
    if (remote) {
      steps.push({ layer: 'R', title: 'Router (2. Hop)',
        q: `Der Router (Netz-B-Seite MAC ${gw.macB}) leitet weiter. Welche Ziel-MAC hat der Frame jetzt?`,
        opts: [srv.mac, gw.macA, gw.macB, pc.mac],
        ex: 'Neuer Hop → neuer L2-Header. Ziel-MAC ist jetzt die des Servers (sofern direkt im Netz des Routers).' });
      steps.push({ layer: 'R', title: 'Router (2. Hop)', replaceL2: { L: 2, label: 'ETH', fields: [`Src ${gw.macB}`, `Dst ${srv.mac}`, 'Type 0800', '+ FCS'] },
        q: 'Und welche Quell-MAC?', opts: [gw.macB, gw.macA, pc.mac, srv.mac],
        ex: 'Quell-MAC = das ausgehende Interface des Routers.' });
      steps.push({ layer: 'R', title: 'Router (2. Hop)',
        q: 'Was passiert mit den IP-Adressen und der TTL?',
        opts: ['IP-Adressen bleiben gleich, TTL wird um 1 verringert', 'Ziel-IP wird zur Router-IP', 'Beide IPs werden getauscht', 'TTL wird auf 64 zurückgesetzt'],
        ex: 'MAC = Hop-to-Hop, IP = End-to-End. (Bei NAT würde der Router die Quell-IP ändern.)' });
    }
    return { svc, pc, gw, srv, remote, sport, lanNet, steps };
  }

  /* ---------- Speed-Runde ---------- */
  const PORTS = { 'HTTP': '80', 'HTTPS': '443', 'SSH': '22', 'Telnet': '23', 'FTP': '20/21', 'SMTP': '25', 'NTP': '123', 'DNS': '53', 'DHCP': '67/68', 'MQTT': '1883', 'OpenVPN': '1194', 'MSSQL': '1433' };
  const ABBR = {
    'ARP': 'Address Resolution Protocol', 'DHCP': 'Dynamic Host Configuration Protocol', 'DNS': 'Domain Name System',
    'NAT': 'Network Address Translation', 'TTL': 'Time To Live', 'MTU': 'Maximum Transmission Unit', 'MSS': 'Maximum Segment Size',
    'FCS': 'Frame Check Sequence', 'VLAN': 'Virtual Local Area Network', 'DMZ': 'Demilitarized Zone', 'ICMP': 'Internet Control Message Protocol',
    'CIDR': 'Classless Inter-Domain Routing', 'VLSM': 'Variable Length Subnet Mask', 'SMTP': 'Simple Mail Transfer Protocol',
    'IMAP': 'Internet Mail Access Protocol', 'POP3': 'Post Office Protocol', 'MQTT': 'Message Queuing Telemetry Transport',
    'SPF': 'Sender Policy Framework', 'DKIM': 'DomainKey Identified Mail', 'EDR': 'Endpoint Detection & Response', 'PoE': 'Power over Ethernet',
    'PAT': 'Port Address Translation', 'IANA': 'Internet Assigned Numbers Authority', 'FQDN': 'Fully Qualified Domain Name', 'SLAAC': 'Stateless Address Autoconfiguration'
  };
  const STATUS = { '200': 'OK (Erfolg)', '301': 'Moved Permanently (Umleitung)', '404': 'Not Found (Clientfehler)', '503': 'Service Unavailable (Serverfehler)' };
  const RECORDS = { 'A': 'Hostname → IPv4', 'AAAA': 'Hostname → IPv6', 'MX': 'Mailserver der Domain', 'CNAME': 'Alias auf anderen Eintrag', 'NS': 'Verweis auf Nameserver' };
  const PDU = { 'Schicht 4': 'Segment', 'Schicht 3': 'Paket', 'Schicht 2': 'Frame', 'Schicht 1': 'Bits' };

  function mc(q, correct, pool, tag) {
    const wrong = shuffle(uniq(pool.filter(x => x !== correct))).slice(0, 3);
    return { q, correct, opts: shuffle([correct, ...wrong]), tag };
  }
  function speed() {
    const type = pick(['port', 'port', 'portR', 'layer', 'layer', 'cidr', 'hosts', 'abbr', 'abbr', 'status', 'rec', 'pdu']);
    switch (type) {
      case 'port': { const k = pick(Object.keys(PORTS)); return mc(`Port von ${k}?`, PORTS[k], Object.values(PORTS), 'l4'); }
      case 'portR': { const k = pick(Object.keys(PORTS)); return mc(`Welcher Dienst nutzt Port ${PORTS[k]}?`, k, Object.keys(PORTS), 'l4'); }
      case 'layer': {
        const it = pick(window.SORT_ITEMS.filter(i => i.L.length === 1));
        const c = 'L' + it.L[0];
        return mc(`Schicht von „${it.l}“?`, c, ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'], 'osi');
      }
      case 'cidr': { const p = rnd(20, 30); return mc(`/${p} als Subnetzmaske?`, intToIp(maskInt(p)), [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30].map(x => intToIp(maskInt(x))), 'l3'); }
      case 'hosts': { const p = rnd(22, 30); const h = n => String(Math.pow(2, 32 - n) - 2); return mc(`Nutzbare Hosts in /${p}?`, h(p), [22, 23, 24, 25, 26, 27, 28, 29, 30].map(h).concat([String(Math.pow(2, 32 - p))]), 'l3'); }
      case 'abbr': { const k = pick(Object.keys(ABBR)); return mc(`${k} = ?`, ABBR[k], Object.values(ABBR), 'grundlagen'); }
      case 'status': { const k = pick(Object.keys(STATUS)); return mc(`HTTP ${k} = ?`, STATUS[k], Object.values(STATUS), 'anwendungen'); }
      case 'rec': { const k = pick(Object.keys(RECORDS)); return mc(`DNS-Record ${k}?`, RECORDS[k], Object.values(RECORDS), 'dienste'); }
      case 'pdu': { const k = pick(Object.keys(PDU)); return mc(`PDU auf ${k}?`, PDU[k], Object.values(PDU), 'osi'); }
    }
  }

  window.GEN = { subnet, sameNet, packet, speed, shuffle, pick, rnd };
})();
