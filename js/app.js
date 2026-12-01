/* =========================================================
   REKO NetQuest – App
   ========================================================= */
(function () {
  'use strict';
  const KEY = 'reko-netquest-v1';
  const TESTAT_DATE = new Date('2026-12-01T08:00:00');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const app = $('#app');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nl2br = s => esc(s).replace(/\n/g, '<br>');
  const { shuffle } = window.GEN;
  const TOPIC = Object.fromEntries(window.TOPICS.map(t => [t.id, t]));

  /* ---------------- State ---------------- */
  const defaults = () => ({ xp: 0, items: {}, streak: { count: 0, last: null }, best: { speed: 0 }, testat: {}, seq: {}, intro: false, days: {} });
  function load() { try { return Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { return defaults(); } }
  let S = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* Speicher voll/gesperrt */ } };

  /* ---------------- Item-Registry & Mastery ---------------- */
  const ITEMS = {};
  window.MC.forEach(q => ITEMS[q.id] = q.t);
  window.TESTAT.forEach(q => ITEMS[q.id] = q.t);
  window.SEQUENCES.forEach(s => ITEMS['seq:' + s.id] = s.t);
  window.SORT_ITEMS.forEach(s => ITEMS['sort:' + s.l] = 'osi');
  ['gen:paket4|l4', 'gen:paket3|l3', 'gen:paket2|l2', 'gen:subnet|l3', 'gen:samenet|l3'].forEach(x => { const [k, t] = x.split('|'); ITEMS[k] = t; });
  window.TOPICS.forEach(t => ITEMS['gen:speed:' + t.id] = t.id);
  const topicItems = t => Object.keys(ITEMS).filter(k => ITEMS[k] === t);

  function mastery(t) {
    const box = id => (S.items[id] && S.items[id].b) || 0;
    const ids = topicItems(t);
    // Die vielen Sortierer-Begriffe zählen gebündelt (wie 4 Fragen), sonst dominieren sie das OSI-Thema
    const sortIds = ids.filter(id => id.startsWith('sort:'));
    const vals = ids.filter(id => !id.startsWith('sort:')).map(box);
    if (sortIds.length) { const avg = sortIds.reduce((s, id) => s + box(id), 0) / sortIds.length; vals.push(avg, avg, avg, avg); }
    if (!vals.length) return 0;
    return vals.reduce((s, v) => s + v, 0) / (vals.length * 5);
  }
  const STAR_T = [0.12, 0.4, 0.7];
  const stars = t => { const m = mastery(t); return STAR_T.filter(x => m >= x).length; };
  const overall = () => window.TOPICS.reduce((s, t) => s + mastery(t.id), 0) / window.TOPICS.length;

  const LEVELS = [
    [0, 'Praktikant:in'], [120, 'Azubi'], [300, 'Helpdesk'], [550, 'Junior-Admin'], [900, 'Netzwerk-Admin'],
    [1350, 'Senior-Admin'], [1900, 'Netzwerk-Architekt:in'], [2600, 'Packet Whisperer'], [3500, 'Firewall-Bändiger:in'],
    [4500, 'Routing-Profi'], [5600, 'Subnetz-Zauberer:in'], [6800, 'Protokoll-Detektiv:in'], [8100, 'Security-Engineer'],
    [9500, 'Network Engineer'], [11000, 'Backbone-Betreiber:in'], [12600, 'Core-Router'], [14300, 'Internet-Pionier:in'],
    [16100, 'RFC-Autor:in'], [18000, 'Internet-Legende'], [20000, 'Testat-Legende']
  ];
  // Ab Level 20 (Maximum) gibt es keinen nächsten Schwellwert mehr – die XP-Leiste läuft dann in 2000er-Schritten weiter.
  function levelInfo(xp = S.xp) {
    let i = 0; while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1][0]) i++;
    const cur = LEVELS[i][0], next = LEVELS[i + 1] ? LEVELS[i + 1][0] : cur + 2000;
    return { lvl: i + 1, name: LEVELS[i][1], pct: Math.min(1, (xp - cur) / (next - cur)), next, cur };
  }

  function today() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function touchStreak() {
    const t = today();
    if (S.streak.last === t) return;
    const y = new Date(); y.setDate(y.getDate() - 1);
    const ys = y.getFullYear() + '-' + (y.getMonth() + 1) + '-' + y.getDate();
    S.streak.count = S.streak.last === ys ? S.streak.count + 1 : 1;
    S.streak.last = t;
  }

  function addXP(n) {
    if (n <= 0) return;
    const before = levelInfo().lvl;
    S.xp += Math.round(n);
    S.days[today()] = (S.days[today()] || 0) + Math.round(n);
    touchStreak();
    const after = levelInfo();
    if (after.lvl > before) toast(`🎉 Level ${after.lvl}: <b>${esc(after.name)}</b>`, 'level');
    if (isLocked()) setTimeout(route, 1500); // kurz die Level-Meldung zeigen, dann sperren
    save(); renderTop();
  }

  /* ---------------- Sound: Störgeräusch bei richtigen Antworten ---------------- */
  let actx = null, lastNoise = 0;
  function noise(dur = 0.6) {
    const now = Date.now();
    if (now - lastNoise < 200) return;           // nicht mehrfach gleichzeitig
    lastNoise = now;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = actx || new AC();
      if (actx.state === 'suspended') actx.resume();
      const sr = actx.sampleRate, len = Math.floor(sr * dur);
      const buf = actx.createBuffer(1, len, sr), d = buf.getChannelData(0);
      // Rauschen mit zufälligen Knackser-Bursts → klingt nach kaputtem Funk
      let burst = 1;
      for (let i = 0; i < len; i++) {
        if (i % Math.floor(sr / 40) === 0) burst = Math.random() < 0.35 ? 0.15 : 1;
        d[i] = (Math.random() * 2 - 1) * burst * (Math.random() < 0.002 ? 3 : 1);
      }
      const src = actx.createBufferSource(); src.buffer = buf;
      const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.6;
      const g = actx.createGain();
      const t = actx.currentTime;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.01);   // laut, aber gedeckelt (Kopfhörer!)
      g.gain.setValueAtTime(0.5, t + dur - 0.08);
      g.gain.linearRampToValueAtTime(0, t + dur);
      const comp = actx.createDynamicsCompressor();   // verhindert Übersteuern
      src.connect(bp).connect(g).connect(comp).connect(actx.destination);
      src.start(t); src.stop(t + dur);
    } catch (e) { /* kein Audio verfügbar */ }
  }

  function grade(id, ok) {
    if (ok) noise();
    const t = ITEMS[id];
    const before = t ? stars(t) : 0;
    const it = S.items[id] || (S.items[id] = { b: 0, s: 0, c: 0, w: 0 });
    it.s++;
    if (ok) { it.c++; it.b = Math.min(5, it.b + 1); } else { it.w++; it.b = Math.max(0, it.b - 2); }
    it.last = Date.now();
    save();
    if (t) {
      const after = stars(t);
      if (after > before) {
        const tp = TOPIC[t];
        if (before === 0) toast(`🔓 <b>${esc(tp.device)}</b> freigeschaltet! Dein Netzwerk wächst.`, 'unlock');
        else toast(`⭐ <b>${esc(tp.device)}</b> auf Stufe ${after} ausgebaut!`, 'unlock');
      }
    }
  }

  /* ---------------- UI helpers ---------------- */
  function toast(html, kind = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + kind; el.innerHTML = html;
    $('#toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 3200);
    setTimeout(() => el.remove(), 3700);
  }
  function floatXP(n, anchor) {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'xpfloat'; el.textContent = '+' + n + ' XP';
    el.style.left = (r.left + r.width / 2) + 'px'; el.style.top = (r.top + window.scrollY) + 'px';
    document.body.appendChild(el); setTimeout(() => el.remove(), 1000);
  }
  const shake = el => { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); };
  const starStr = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  const pct = x => Math.round(x * 100) + '%';
  const daysLeft = () => Math.ceil((TESTAT_DATE - new Date()) / 86400000);

  function renderTop() {
    const L = levelInfo();
    $('#lvl').textContent = 'Lv ' + L.lvl;
    $('#lvlname').textContent = L.name;
    $('#xpbar').style.width = pct(L.pct);
    $('#xptxt').textContent = S.xp + ' XP';
    $('#streak').textContent = S.streak.count || 0;
    const d = daysLeft();
    $('#countdown').textContent = d > 1 ? `Testat in ${d} Tagen` : d === 1 ? 'Testat morgen!' : d === 0 ? 'Testat heute – viel Erfolg!' : 'Testat geschafft';
    $$('.nav a').forEach(a => a.classList.toggle('active', (location.hash || '#/').split('/')[1] === a.dataset.r));
  }

  /* ---------------- Netzwerk-Karte ---------------- */
  const NODES = {
    internet: { x: 700, y: 52, always: true, label: 'Internet', icon: 'cloud' },
    schutz: { x: 580, y: 118 }, anwendungen: { x: 690, y: 238 }, l3: { x: 450, y: 170 },
    l2: { x: 320, y: 262 }, osi: { x: 190, y: 190 }, grundlagen: { x: 72, y: 300 },
    l4: { x: 330, y: 392 }, dienste: { x: 480, y: 340 }, geraete: { x: 175, y: 390 }
  };
  const LINKS = [['grundlagen', 'osi'], ['osi', 'l2'], ['l2', 'l3'], ['l3', 'schutz'], ['schutz', 'internet'], ['schutz', 'anwendungen'], ['l2', 'l4'], ['l2', 'dienste'], ['l2', 'geraete'], ['geraete', 'grundlagen', 'wifi']];
  const COLORS = { grundlagen: '#94a3b8', osi: '#f472b6', l2: '#a78bfa', l3: '#38bdf8', l4: '#f59e0b', dienste: '#34d399', anwendungen: '#fb923c', geraete: '#22d3ee', schutz: '#f87171', internet: '#e2e8f0' };

  function icon(name) {
    const s = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
    switch (name) {
      case 'pc': return `<g ${s}><rect x="-13" y="-11" width="26" height="17" rx="2"/><path d="M-5 11h10M0 6v5"/></g>`;
      case 'patch': return `<g ${s}><rect x="-15" y="-8" width="30" height="16" rx="2"/></g><g fill="currentColor">${[-10, -4, 2, 8].map(x => `<rect x="${x}" y="-4" width="4" height="4" rx="1"/>`).join('')}</g>`;
      case 'switch': return `<g ${s}><rect x="-16" y="-7" width="32" height="14" rx="3"/><path d="M-9 -1h18M5 -4l4 3-4 3M-5 2l-4 3"/></g>`;
      case 'router': return `<g ${s}><circle r="13"/><path d="M0 -8v16M-8 0h16M0 -8l-3 3M0 -8l3 3M0 8l-3-3M0 8l3-3M-8 0l3-3M-8 0l3 3M8 0l-3-3M8 0l-3 3"/></g>`;
      case 'server': return `<g ${s}><rect x="-10" y="-14" width="20" height="28" rx="2"/><path d="M-6 -7h12M-6 0h12M-6 7h5"/></g>`;
      case 'db': return `<g ${s}><ellipse cx="0" cy="-9" rx="11" ry="4"/><path d="M-11 -9v18c0 2 5 4 11 4s11-2 11-4V-9M-11 0c0 2 5 4 11 4s11-2 11-4"/></g>`;
      case 'web': return `<g ${s}><circle r="13"/><path d="M-13 0h26M0 -13c-6 6-6 20 0 26M0 -13c6 6 6 20 0 26"/></g>`;
      case 'ap': return `<g ${s}><rect x="-11" y="4" width="22" height="8" rx="2"/><path d="M-8 -2a11 11 0 0 1 16 0M-12 -7a17 17 0 0 1 24 0M-4 2a5 5 0 0 1 8 0"/></g>`;
      case 'firewall': return `<g ${s}><rect x="-14" y="-11" width="28" height="22" rx="2"/><path d="M-14 -4h28M-14 4h28M-4 -11v7M6 -4v8M-6 4v7M4 4v7"/></g>`;
      case 'cloud': return `<g ${s}><path d="M-12 8a8 8 0 0 1 0-16 11 11 0 0 1 21 3 7 7 0 0 1 3 13z"/></g>`;
      case 'lock': return `<g ${s}><rect x="-7" y="-2" width="14" height="11" rx="2"/><path d="M-4 -2v-4a4 4 0 0 1 8 0v4"/></g>`;
    }
    return '';
  }

  function networkSVG() {
    const st = {}; window.TOPICS.forEach(t => st[t.id] = stars(t.id)); st.internet = 3;
    const on = id => st[id] > 0;
    let links = '', packets = '';
    LINKS.forEach(([a, b, kind], i) => {
      const A = NODES[a], B = NODES[b], active = on(a) && on(b);
      links += `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" class="lnk ${active ? 'on' : ''} ${kind || ''}"/>`;
      if (active) {
        const col = COLORS[a === 'internet' ? b : a];
        const dur = (2.2 + (i % 4) * 0.5).toFixed(1);
        packets += `<circle r="4" fill="${col}" class="pkt"><animateMotion dur="${dur}s" repeatCount="indefinite" path="M${A.x},${A.y} L${B.x},${B.y}"/></circle>`;
        packets += `<circle r="3" fill="${COLORS[b === 'internet' ? a : b]}" class="pkt"><animateMotion dur="${(+dur + 0.7).toFixed(1)}s" repeatCount="indefinite" path="M${B.x},${B.y} L${A.x},${A.y}"/></circle>`;
      }
    });
    let nodes = '';
    Object.entries(NODES).forEach(([id, n]) => {
      const tp = TOPIC[id];
      const s = st[id];
      const col = COLORS[id];
      const label = n.label || tp.device;
      if (s === 0) {
        nodes += `<g class="node locked" data-topic="${id}" transform="translate(${n.x},${n.y})" tabindex="0" role="button" aria-label="${esc(label)} gesperrt – Thema ${esc(tp.short)}">
          <circle r="27" class="lockring"/><g class="ico" style="color:#5b6788">${icon('lock')}</g>
          <text y="44" class="nlabel">${esc(label)}</text><text y="57" class="nsub">lerne ${esc(tp.short)}</text></g>`;
      } else {
        nodes += `<g class="node s${s}" data-topic="${id === 'internet' ? '' : id}" transform="translate(${n.x},${n.y})" style="--c:${col}" ${id === 'internet' ? '' : 'tabindex="0" role="button"'} aria-label="${esc(label)}">
          ${s === 3 && id !== 'internet' ? `<circle r="36" class="halo"/>` : ''}
          <rect x="-27" y="-27" width="54" height="54" rx="14" class="nbox"/>
          <g class="ico" style="color:${col}">${icon(n.icon || tp.icon)}</g>
          <text y="44" class="nlabel">${esc(label)}</text>
          ${id === 'internet' ? '' : `<text y="58" class="nstars">${starStr(s)}</text>`}</g>`;
      }
    });
    const dmz = on('anwendungen') ? 'on' : '';
    return `<svg viewBox="0 0 780 450" class="netmap" role="img" aria-label="Dein Netzwerk">
      <defs><pattern id="grid" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M26 0H0V26" fill="none" stroke="rgba(148,163,184,.07)"/></pattern></defs>
      <rect width="780" height="450" fill="url(#grid)"/>
      <rect x="628" y="188" width="128" height="104" rx="14" class="zone ${dmz}"/><text x="740" y="205" class="zonelbl" text-anchor="end">DMZ</text>
      <rect x="28" y="140" width="580" height="296" rx="18" class="zone lan"/><text x="44" y="160" class="zonelbl">LAN</text>
      ${links}${packets}${nodes}</svg>`;
  }

  /* ---------------- Views ---------------- */
  const views = {};

  views.home = () => {
    const unlocked = window.TOPICS.filter(t => stars(t.id) > 0).length;
    const d = daysLeft();
    app.innerHTML = `
      <section class="hero card">
        <div class="hero-head">
          <div>
            <h1>Dein Firmennetz</h1>
            <p class="muted">Jedes Thema schaltet ein Gerät frei. Mit mehr Wissen baust du es zu ★★★ aus, und mehr Pakete fließen durch dein Netz.</p>
          </div>
          <div class="hero-stats">
            <div class="stat"><b>${unlocked}/9</b><span>Geräte online</span></div>
            <div class="stat"><b>${pct(overall())}</b><span>Gesamtwissen</span></div>
            ${d >= 0 ? `<div class="stat accent"><b>${d}</b><span>Tage bis Testat</span></div>` : ''}
          </div>
        </div>
        <div class="mapwrap">${networkSVG()}</div>
        <p class="hint">Tipp: Tippe auf ein Gerät, um sein Thema zu üben<span class="mobonly"> · Karte seitlich wischbar</span>.</p>
      </section>
      <section>
        <div class="sec-head"><h2>Schnellstart</h2></div>
        <div class="quick">
          <a class="qbtn" href="#/quiz/mix"><span class="qi">⚡</span><b>Mix-Quiz</b><small>10 Fragen aus allen Themen</small></a>
          <a class="qbtn" href="#/testat"><span class="qi">📝</span><b>Testat-Simulator</b><small>Fragen im Altklausur-Stil</small></a>
          <a class="qbtn" href="#/paket"><span class="qi">📦</span><b>Paket-Reise</b><small>Header Schicht für Schicht</small></a>
          <a class="qbtn" href="#/quiz/weak"><span class="qi">🎯</span><b>Schwachstellen</b><small>${weakIds().length} Fragen zum Wiederholen</small></a>
        </div>
      </section>
      <section>
        <div class="sec-head"><h2>Themen</h2></div>
        <div class="topics">${window.TOPICS.map(topicCard).join('')}</div>
      </section>`;
    bindNodes();
    const mw = $('.mapwrap'); if (mw && mw.scrollWidth > mw.clientWidth) mw.scrollLeft = (mw.scrollWidth - mw.clientWidth) / 2;
  };

  function topicCard(t) {
    const m = mastery(t.id), s = stars(t.id);
    return `<button class="tcard ${s ? '' : 'locked'}" data-topic="${t.id}" style="--c:${COLORS[t.id]}">
      <div class="tc-top"><span class="tc-ico"><svg viewBox="-20 -20 40 40" width="30" height="30" style="color:${COLORS[t.id]}">${icon(t.icon)}</svg></span>
      <span class="tc-stars">${starStr(s)}</span></div>
      <b>${esc(t.name)}</b><small>${esc(t.device)}</small>
      <div class="bar"><i style="width:${pct(m)}"></i></div><small class="muted">${pct(m)} gemeistert</small></button>`;
  }

  function bindNodes() {
    $$('[data-topic]').forEach(el => {
      if (!el.dataset.topic) return;
      const go = () => openTopic(el.dataset.topic);
      el.addEventListener('click', go);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }

  function openTopic(id) {
    const t = TOPIC[id], s = stars(id), m = mastery(id);
    const tq = window.TESTAT.filter(q => q.t === id);
    const seqs = window.SEQUENCES.filter(q => q.t === id);
    const nextT = STAR_T[s];
    modal(`
      <div class="mhead" style="--c:${COLORS[id]}"><svg viewBox="-20 -20 40 40" width="44" height="44" style="color:${COLORS[id]}">${icon(t.icon)}</svg>
        <div><h2>${esc(t.device)}</h2><p class="muted">${esc(t.name)}</p></div><span class="tc-stars big">${starStr(s)}</span></div>
      <p>${esc(t.desc)}</p>
      <div class="bar big"><i style="width:${pct(m)}"></i></div>
      <p class="muted small">${pct(m)} gemeistert${nextT ? ` · nächste Stufe bei ${pct(nextT)}` : ' · voll ausgebaut 🎉'}</p>
      <div class="mactions">
        <a class="btn primary" href="#/quiz/${id}">Quiz starten</a>
        ${tq.length ? `<a class="btn" href="#/testat/t/${id}">${tq.length} Testat-Fragen</a>` : ''}
        ${seqs.map(q => `<a class="btn" href="#/seq/${q.id}">🧩 ${esc(q.title)}</a>`).join('')}
        ${id === 'l3' ? '<a class="btn" href="#/subnet">🧮 Subnetz-Labor</a>' : ''}
        ${id === 'osi' ? '<a class="btn" href="#/sort">🗂️ Schichten-Sortierer</a>' : ''}
      </div>`);
  }

  function modal(html) {
    const m = $('#modal');
    m.innerHTML = `<div class="mback" data-close></div><div class="mbox" role="dialog" aria-modal="true"><button class="mclose" data-close aria-label="Schließen">×</button>${html}</div>`;
    m.hidden = false;
    $$('[data-close]', m).forEach(b => b.onclick = closeModal);
    $$('a', m).forEach(a => a.addEventListener('click', closeModal));
    document.addEventListener('keydown', escClose);
  }
  function escClose(e) { if (e.key === 'Escape') closeModal(); }
  function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; document.removeEventListener('keydown', escClose); }

  /* ---------------- Spiele-Hub ---------------- */
  views.spiele = () => {
    const modes = [
      ['#/quiz/mix', '⚡', 'Quiz-Arena', 'Multiple Choice mit Combo-Bonus. Falsch beantwortete Fragen kommen öfter.', 'Alle Themen'],
      ['#/sort', '🗂️', 'Schichten-Sortierer', 'Protokolle, Geräte & Begriffe der richtigen OSI-Schicht zuordnen.', 'OSI-Modell'],
      ['#/paket', '📦', 'Paket-Reise', 'Ein Paket von Schicht 4 bis 1 verpacken und über den Router schicken.', 'Layer 2–4'],
      ['#/seq', '🧩', 'Ablauf-Puzzle', 'Handshake, DHCP, DNS & Co. in die richtige Reihenfolge bringen.', `${window.SEQUENCES.length} Abläufe`],
      ['#/speed', '⏱️', 'Speed-Runde', '60 Sekunden: Ports, Schichten, Abkürzungen, Subnetzmasken.', `Rekord: ${S.best.speed || 0}`],
      ['#/subnet', '🧮', 'Subnetz-Labor', 'Netzadresse, Broadcast & Hosts berechnen – mit Binär-Erklärung.', 'Layer 3'],
      ['#/testat', '📝', 'Testat-Simulator', 'Freitext wie in der Klausur, dann mit Musterlösung selbst bewerten.', `${window.TESTAT.length} Fragen`]
    ];
    app.innerHTML = `<div class="sec-head"><h1>Spiele</h1></div>
      <div class="modes">${modes.map(m => `<a class="mode" href="${m[0]}"><span class="mi">${m[1]}</span><div><b>${m[2]}</b><p>${m[3]}</p><small>${esc(m[4])}</small></div></a>`).join('')}</div>
      <div class="sec-head"><h2>Quiz nach Thema</h2></div>
      <div class="chips">${window.TOPICS.map(t => `<a class="chip" style="--c:${COLORS[t.id]}" href="#/quiz/${t.id}">${esc(t.short)} <small>${starStr(stars(t.id))}</small></a>`).join('')}</div>`;
  };

  /* ---------------- Quiz ---------------- */
  function weakIds() {
    return window.MC.filter(q => { const it = S.items[q.id]; return it && it.w > 0 && it.b <= 2; }).map(q => q.id);
  }
  function pickQuestions(pool, n) {
    const scored = pool.map(q => {
      const it = S.items[q.id];
      const b = it ? it.b : -1;               // ungesehen zuerst
      return { q, k: b * 10 + Math.random() * 14 };
    });
    scored.sort((a, b) => a.k - b.k);
    return shuffle(scored.slice(0, n).map(x => x.q));
  }

  views.quiz = (arg) => {
    let pool, title;
    if (arg === 'weak') { const w = weakIds(); pool = window.MC.filter(q => w.includes(q.id)); title = 'Schwachstellen'; }
    else if (TOPIC[arg]) { pool = window.MC.filter(q => q.t === arg); title = TOPIC[arg].name; }
    else { pool = window.MC; title = 'Mix-Quiz'; }
    if (!pool.length) {
      app.innerHTML = `<div class="card center"><h2>Keine Schwachstellen 🎉</h2><p class="muted">Du hast noch keine Fragen falsch beantwortet – oder alle schon wieder sicher drauf.</p><a class="btn primary" href="#/quiz/mix">Mix-Quiz starten</a></div>`;
      return;
    }
    const qs = pickQuestions(pool, Math.min(10, pool.length));
    let i = 0, right = 0, combo = 0, xp = 0; const wrong = [];

    function show() {
      const q = qs[i];
      const order = shuffle([0, 1, 2, 3].slice(0, q.a.length));
      app.innerHTML = `
        <div class="qhead"><a href="#/spiele" class="back">←</a><span>${esc(title)}</span><span class="combo ${combo >= 2 ? 'hot' : ''}">${combo >= 2 ? '🔥 ' + combo + 'er Combo' : ''}</span><span>${i + 1}/${qs.length}</span></div>
        <div class="prog"><i style="width:${pct(i / qs.length)}"></i></div>
        <div class="card qcard">
          <span class="tag" style="--c:${COLORS[q.t]}">${esc(TOPIC[q.t].short)}</span>
          <h2 class="q">${esc(q.q)}</h2>
          <div class="opts">${order.map((k, j) => `<button class="opt" data-k="${k}"><span class="key">${j + 1}</span><span>${esc(q.a[k])}</span></button>`).join('')}</div>
          <div class="fb" hidden></div>
        </div>`;
      $$('.opt').forEach(b => b.onclick = () => answer(+b.dataset.k, b));
    }
    function answer(k, btn) {
      if ($('.opts').classList.contains('done')) return;
      $('.opts').classList.add('done');
      const q = qs[i], ok = k === 0;
      $$('.opt').forEach(b => { if (+b.dataset.k === 0) b.classList.add('right'); });
      if (!ok) { btn.classList.add('wrong'); shake(btn); combo = 0; wrong.push(q); }
      else { right++; combo++; const g = 10 + Math.min(combo - 1, 5) * 2; xp += g; addXP(g); floatXP(g, btn); }
      grade(q.id, ok);
      const fb = $('.fb'); fb.hidden = false;
      fb.className = 'fb ' + (ok ? 'ok' : 'no');
      fb.innerHTML = `<b>${ok ? 'Richtig!' : 'Leider falsch.'}</b> ${q.ex ? esc(q.ex) : ''}<div class="fbact"><button class="btn primary" id="next">${i + 1 < qs.length ? 'Weiter' : 'Auswertung'} <kbd>↵</kbd></button></div>`;
      $('#next').onclick = next; $('#next').focus();
    }
    function next() { i++; if (i < qs.length) show(); else end(); }
    function end() {
      const ratio = right / qs.length;
      app.innerHTML = `<div class="card center result">
        <div class="big-emoji">${ratio === 1 ? '🏆' : ratio >= 0.7 ? '🎉' : ratio >= 0.4 ? '💪' : '📚'}</div>
        <h1>${right} / ${qs.length} richtig</h1><p class="muted">+${xp} XP · ${esc(title)}</p>
        <div class="ractions"><button class="btn primary" id="again">Nochmal</button><a class="btn" href="#/">Zum Netzwerk</a></div></div>
        ${wrong.length ? `<div class="sec-head"><h2>Das solltest du dir nochmal ansehen</h2></div>
        <div class="review">${wrong.map(q => `<div class="card rv"><b>${esc(q.q)}</b><p class="ok-t">✓ ${esc(q.a[0])}</p>${q.ex ? `<p class="muted small">${esc(q.ex)}</p>` : ''}</div>`).join('')}</div>` : ''}`;
      $('#again').onclick = () => views.quiz(arg);
    }
    keyHandler = e => {
      if (!$('.qcard')) return;
      if (/^[1-4]$/.test(e.key)) { const b = $$('.opt')[+e.key - 1]; if (b) b.click(); }
      if (e.key === 'Enter' && $('#next')) { e.preventDefault(); $('#next').click(); }
    };
    show();
  };
  let keyHandler = null;
  document.addEventListener('keydown', e => { if (keyHandler && $('#modal').hidden) keyHandler(e); });

  /* ---------------- Testat ---------------- */
  views.testat = (arg, arg2) => {
    if (arg === 'q') return testatQuestion(arg2);
    if (arg === 'probe') return testatProbe();
    const filter = arg === 't' ? arg2 : null;
    const list = window.TESTAT.filter(q => !filter || q.t === filter);
    const groups = {};
    list.forEach(q => (groups[q.t] = groups[q.t] || []).push(q));
    app.innerHTML = `<div class="sec-head"><h1>Testat-Simulator</h1></div>
      <div class="card probe">
        <div><h2>📝 Probetestat (60 Min.)</h2><p class="muted">Zufällige Fragen mit ca. 40 Punkten, Timer läuft mit. Erst schreiben, dann mit Musterlösung und Checkliste selbst bewerten – wie im echten Testat: „Nennen“ und „Beschreiben“, eher breit als tief.</p></div>
        <a class="btn primary" href="#/testat/probe">Probetestat starten</a></div>
      ${filter ? `<p><a href="#/testat">← alle Themen anzeigen</a></p>` : ''}
      ${Object.entries(groups).map(([t, qs]) => `<div class="sec-head"><h2 style="color:${COLORS[t]}">${esc(TOPIC[t].name)}</h2></div>
        <div class="tlist">${qs.map(q => { const r = S.testat[q.id]; return `<a class="card titem" href="#/testat/q/${q.id}">
          <div><small class="muted">${esc(q.src)}</small><p>${esc(q.q)}</p></div>
          <div class="tpts"><b>${r ? r.best : '–'}</b><small>/ ${q.pts} P.</small></div></a>`; }).join('')}</div>`).join('')}`;
  };

  function selfGradeHTML(q, prefix) {
    return `<div class="grade" data-q="${q.id}">
      <h3>Musterlösung</h3><div class="model">${nl2br(q.model)}</div>
      <h3>Bewertung – was steht in deiner Antwort?</h3>
      <div class="checks">${q.check.map((c, j) => `<label class="chk"><input type="checkbox" data-pts="${(q.pts / q.check.length).toFixed(3)}" name="${prefix}${q.id}-${j}"><span>${esc(c)}</span></label>`).join('')}</div>
      <p class="pts-live"><b class="pl">0</b> / ${q.pts} Punkte</p></div>`;
  }
  function bindGrade(root) {
    $$('.grade', root).forEach(g => {
      const upd = () => { g.querySelector('.pl').textContent = fmtPts(sumGrade(g)); };
      $$('input', g).forEach(i => i.onchange = upd);
    });
  }
  const sumGrade = g => $$('input:checked', g).reduce((s, i) => s + parseFloat(i.dataset.pts), 0);
  const fmtPts = x => (Math.round(x * 2) / 2).toString().replace('.', ',');
  function recordTestat(q, pts) {
    const r = S.testat[q.id] || (S.testat[q.id] = { best: 0, tries: 0 });
    r.tries++; r.best = Math.max(r.best, Math.round(pts * 2) / 2);
    const frac = pts / q.pts;
    grade(q.id, frac >= 0.6);
    if (frac >= 0.85) grade(q.id, true); // sehr gut → doppelt zählen
    addXP(Math.round(pts * 6));
    save();
  }

  function testatQuestion(id) {
    const q = window.TESTAT.find(x => x.id === id);
    if (!q) return go('#/testat');
    app.innerHTML = `<div class="qhead"><a href="#/testat" class="back">←</a><span>${esc(TOPIC[q.t].name)}</span><span>${q.pts} Punkte</span></div>
      <div class="card">
        <small class="muted">${esc(q.src)}</small>
        <h2 class="q">${esc(q.q)}</h2>
        <textarea id="ans" rows="9" placeholder="Schreib deine Antwort so, wie du sie im Testat schreiben würdest …"></textarea>
        <div class="row"><button class="btn primary" id="reveal">Musterlösung & Bewertung</button></div>
        <div id="gr"></div>
      </div>`;
    $('#reveal').onclick = () => {
      $('#reveal').remove();
      $('#gr').innerHTML = selfGradeHTML(q, 's') + `<div class="row"><button class="btn primary" id="save">Punkte eintragen</button></div>`;
      bindGrade($('#gr'));
      $('#save').onclick = () => {
        const p = sumGrade($('.grade'));
        recordTestat(q, p);
        const others = window.TESTAT.filter(x => x.id !== q.id);
        const nxt = others[Math.floor(Math.random() * others.length)];
        $('#gr').insertAdjacentHTML('beforeend', `<div class="fb ${p / q.pts >= 0.6 ? 'ok' : 'no'}"><b>${fmtPts(p)} / ${q.pts} Punkte.</b> ${p / q.pts >= 0.85 ? 'Stark – das sitzt!' : p / q.pts >= 0.6 ? 'Solide. Schau dir die fehlenden Punkte nochmal an.' : 'Diese Frage kommt bald wieder. Lies die Musterlösung laut durch und versuch es später erneut.'}
          <div class="fbact"><a class="btn primary" href="#/testat/q/${nxt.id}">Nächste Frage</a><a class="btn" href="#/testat">Übersicht</a></div></div>`);
        $('#save').remove();
      };
    };
  }

  let probeTimer = null;
  function testatProbe() {
    const pool = shuffle(window.TESTAT);
    const sel = []; let sum = 0;
    // Altklausur-Kernfragen bevorzugen
    const core = shuffle(['T1', 'T2', 'T3', 'T4', 'T5', 'T6']).slice(0, 3);
    core.forEach(id => { const q = window.TESTAT.find(x => x.id === id); sel.push(q); sum += q.pts; });
    for (const q of pool) { if (sum >= 40) break; if (sel.includes(q)) continue; if (sum + q.pts > 46) continue; sel.push(q); sum += q.pts; }
    const end = Date.now() + 60 * 60 * 1000;
    app.innerHTML = `<div class="qhead sticky"><a href="#/testat" class="back">←</a><span>Probetestat · ${sum} Punkte</span><span class="timer" id="timer">60:00</span></div>
      <div class="probelist">${sel.map((q, i) => `<div class="card pq" data-id="${q.id}"><div class="pqh"><b>Aufgabe ${i + 1}</b><span class="muted">${q.pts} P. · ${esc(TOPIC[q.t].short)}</span></div>
        <p class="q2">${esc(q.q)}</p><textarea rows="6" placeholder="Deine Antwort …"></textarea><div class="pg"></div></div>`).join('')}</div>
      <div class="row center"><button class="btn primary big" id="submit">Abgeben & bewerten</button></div>`;
    clearInterval(probeTimer);
    probeTimer = setInterval(() => {
      const el = $('#timer'); if (!el) return clearInterval(probeTimer);
      const r = Math.max(0, end - Date.now()); const m = Math.floor(r / 60000), s = Math.floor(r / 1000) % 60;
      el.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      el.classList.toggle('warn', r < 10 * 60000);
      if (r === 0) { clearInterval(probeTimer); toast('⏰ Zeit ist um – jetzt bewerten!'); }
    }, 1000);
    $('#submit').onclick = () => {
      clearInterval(probeTimer); $('#timer').textContent = 'Bewertung';
      $$('.pq').forEach(card => {
        const q = window.TESTAT.find(x => x.id === card.dataset.id);
        $('textarea', card).readOnly = true;
        $('.pg', card).innerHTML = selfGradeHTML(q, 'p');
      });
      bindGrade(app);
      $('#submit').textContent = 'Ergebnis berechnen';
      $('#submit').onclick = () => {
        let total = 0;
        $$('.pq').forEach(card => { const q = window.TESTAT.find(x => x.id === card.dataset.id); const p = sumGrade($('.grade', card)); total += p; recordTestat(q, p); });
        const r = total / sum;
        $('#submit').parentElement.outerHTML = `<div class="card center result"><div class="big-emoji">${r >= 0.85 ? '🏆' : r >= 0.6 ? '🎉' : r >= 0.4 ? '💪' : '📚'}</div>
          <h1>${fmtPts(total)} / ${sum} Punkte (${pct(r)})</h1><p class="muted">Selbstbewertet anhand der Checklisten. Schwache Aufgaben landen in deinen Wiederholungen.</p>
          <div class="ractions"><a class="btn primary" href="#/testat/probe">Neues Probetestat</a><a class="btn" href="#/">Zum Netzwerk</a></div></div>`;
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      };
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  }

  /* ---------------- Schichten-Sortierer ---------------- */
  views.sort = () => {
    const items = shuffle(window.SORT_ITEMS).slice(0, 12);
    let sel = null, mistakes = 0, placed = 0; const firstTry = {};
    app.innerHTML = `<div class="qhead"><a href="#/spiele" class="back">←</a><span>Schichten-Sortierer</span><span id="sc">0/${items.length}</span></div>
      <p class="muted">Tippe einen Begriff an und dann die passende Schicht – oder zieh ihn per Drag & Drop rüber.</p>
      <div class="pool card" id="pool">${items.map((it, i) => `<button class="sitem" draggable="true" data-i="${i}">${esc(it.l)}</button>`).join('')}</div>
      <div class="layers">${window.LAYERS.map(L => `<div class="layer" data-n="${L.n}" style="--c:var(--L${L.n})">
        <div class="lh"><b>${L.n}</b><div><span>${L.name}</span><small>${L.en}</small></div><em>${L.tcp}</em></div><div class="ldrop"></div></div>`).join('')}</div>`;
    const setSel = el => { $$('.sitem').forEach(x => x.classList.remove('sel')); sel = el; if (el) el.classList.add('sel'); };
    function place(itemEl, layerEl) {
      const it = items[+itemEl.dataset.i], n = +layerEl.dataset.n;
      if (it.L.includes(n)) {
        $('.ldrop', layerEl).appendChild(itemEl); itemEl.classList.remove('sel'); itemEl.classList.add('ok'); itemEl.draggable = false; itemEl.disabled = true;
        itemEl.title = it.ex; placed++; sel = null; noise(0.4);
        if (firstTry[it.l] === undefined) firstTry[it.l] = true;
        $('#sc').textContent = `${placed}/${items.length}`;
        if (placed === items.length) finish();
      } else {
        mistakes++; firstTry[it.l] = false; shake(layerEl); shake(itemEl);
        toast(`✗ „${esc(it.l)}“ gehört nicht auf Schicht ${n}.`);
      }
    }
    $$('.sitem').forEach(el => {
      el.onclick = () => { if (el.classList.contains('ok')) return; setSel(sel === el ? null : el); };
      el.ondragstart = e => { e.dataTransfer.setData('text/plain', el.dataset.i); setSel(el); };
    });
    $$('.layer').forEach(L => {
      L.onclick = () => { if (sel) place(sel, L); };
      L.ondragover = e => { e.preventDefault(); L.classList.add('over'); };
      L.ondragleave = () => L.classList.remove('over');
      L.ondrop = e => { e.preventDefault(); L.classList.remove('over'); const el = $(`.sitem[data-i="${e.dataTransfer.getData('text/plain')}"]`); if (el) place(el, L); };
    });
    function finish() {
      items.forEach(it => grade('sort:' + it.l, !!firstTry[it.l]));
      const g = Math.max(10, items.length * 6 - mistakes * 4); addXP(g);
      $('#pool').outerHTML = `<div class="card center result"><div class="big-emoji">${mistakes === 0 ? '🏆' : mistakes <= 3 ? '🎉' : '💪'}</div>
        <h2>Alle einsortiert – ${mistakes} Fehlversuch${mistakes === 1 ? '' : 'e'}</h2><p class="muted">+${g} XP</p>
        <div class="ractions"><button class="btn primary" id="again">Neue Runde</button><a class="btn" href="#/spiele">Spiele</a></div></div>`;
      $('#again').onclick = () => views.sort();
    }
  };

  /* ---------------- Paket-Reise ---------------- */
  views.paket = () => {
    const P = window.GEN.packet();
    let i = 0, ok = 0; const headers = []; let hop = 1;
    function stackHTML() {
      const by = L => headers.find(h => h.L === L);
      const blk = (h, cls) => h ? `<div class="hblk ${cls}"><b>${h.label}</b>${h.fields.filter(f => !f.startsWith('+')).map(f => `<span>${esc(f)}</span>`).join('')}</div>` : '';
      const eth = by(2);
      return `<div class="stack">${blk(by(1), 'L1')}${blk(eth, 'L2')}${blk(by(3), 'L3')}${blk(by(4), 'L4')}
        <div class="hblk L7"><b>DATA</b><span>${esc(P.svc.name)}</span></div>${eth ? '<div class="hblk L2 fcs"><b>FCS</b></div>' : ''}</div>
        <p class="pdu">${headers.length ? 'PDU: <b>' + (by(1) ? 'Bits' : by(2) ? 'Frame' : by(3) ? 'Paket' : 'Segment') + '</b>' : 'Daten der Anwendung'}</p>`;
    }
    function pathHTML() {
      const pos = hop === 1 ? (i < 8 ? 0 : 1) : 2;
      return `<div class="path">
        <div class="pn ${pos === 0 ? 'cur' : ''}"><b>PC A</b><code>${P.pc.ip}</code><code>MAC ${P.pc.mac}</code></div>
        <div class="pl"></div>
        ${P.remote ? `<div class="pn ${pos === 1 ? 'cur' : ''}"><b>Router</b><code>${P.gw.ip}</code><code>A: ${P.gw.macA} · B: ${P.gw.macB}</code></div><div class="pl"></div>` : ''}
        <div class="pn ${pos === 2 ? 'cur' : ''}"><b>${P.remote ? 'Server' : 'Ziel-Host'}</b><code>${P.srv.ip}</code><code>MAC ${P.srv.mac}</code></div></div>`;
    }
    function show() {
      const s = P.steps[i];
      if (s.layer === 'R') hop = 2;
      app.innerHTML = `<div class="qhead"><a href="#/spiele" class="back">←</a><span>Paket-Reise</span><span>${i + 1}/${P.steps.length}</span></div>
        <div class="prog"><i style="width:${pct(i / P.steps.length)}"></i></div>
        <div class="card scen"><b>Auftrag:</b> <code>${esc(P.svc.req)}</code> <span class="muted">· LAN ${P.lanNet}, Default Gateway ${P.gw.ip}</span></div>
        ${pathHTML()}
        <div class="card">${stackHTML()}</div>
        <div class="card qcard"><span class="tag" style="--c:var(--L${s.layer === 'R' ? 3 : s.layer})">${s.layer === 'R' ? 'Router' : 'Schicht ' + s.layer} · ${esc(s.title)}</span>
          <h2 class="q">${esc(s.q)}</h2>
          <div class="opts">${shuffle(s.opts.map((o, k) => ({ o, k }))).map((x, j) => `<button class="opt mono" data-k="${x.k}"><span class="key">${j + 1}</span><span>${esc(x.o)}</span></button>`).join('')}</div>
          <div class="fb" hidden></div></div>`;
      $$('.opt').forEach(b => b.onclick = () => answer(+b.dataset.k, b));
    }
    function answer(k, btn) {
      if ($('.opts').classList.contains('done')) return;
      $('.opts').classList.add('done');
      const s = P.steps[i], good = k === 0;
      $$('.opt').forEach(b => { if (+b.dataset.k === 0) b.classList.add('right'); });
      if (good) { ok++; addXP(8); floatXP(8, btn); } else { btn.classList.add('wrong'); shake(btn); }
      grade(s.layer === 4 ? 'gen:paket4' : s.layer === 3 ? 'gen:paket3' : 'gen:paket2', good);
      if (s.addHeader) headers.push(s.addHeader);
      if (s.replaceL2) { const ix = headers.findIndex(h => h.L === 2); if (ix >= 0) headers[ix] = s.replaceL2; }
      const fb = $('.fb'); fb.hidden = false; fb.className = 'fb ' + (good ? 'ok' : 'no');
      fb.innerHTML = `<b>${good ? 'Richtig!' : 'Nicht ganz.'}</b> ${esc(s.ex)}<div class="fbact"><button class="btn primary" id="next">${i + 1 < P.steps.length ? 'Weiter' : 'Ankunft!'} <kbd>↵</kbd></button></div>`;
      // Stack sofort aktualisieren
      const st = $('.stack'); if (st) st.parentElement.innerHTML = stackHTML();
      $('#next').onclick = () => { i++; i < P.steps.length ? show() : end(); }; $('#next').focus();
    }
    function end() {
      app.innerHTML = `<div class="card center result"><div class="big-emoji">📬</div><h1>Paket zugestellt!</h1>
        <p>${ok} / ${P.steps.length} Schritte richtig ${P.remote ? '· über den Router ins fremde Netz' : '· direkt im eigenen Netz'}</p>
        <div class="card mini"><b>Merke:</b> Ports adressieren den Dienst, IP-Adressen das Endziel (bleiben gleich), MAC-Adressen den nächsten Hop (ändern sich an jedem Router).</div>
        <div class="ractions"><button class="btn primary" id="again">Neues Paket</button><a class="btn" href="#/spiele">Spiele</a></div></div>`;
      $('#again').onclick = () => views.paket();
    }
    keyHandler = e => {
      if (!$('.qcard')) return;
      if (/^[1-4]$/.test(e.key)) { const b = $$('.opt')[+e.key - 1]; if (b) b.click(); }
      if (e.key === 'Enter' && $('#next')) { e.preventDefault(); $('#next').click(); }
    };
    show();
  };

  /* ---------------- Ablauf-Puzzle ---------------- */
  views.seq = (id) => {
    const s = window.SEQUENCES.find(x => x.id === id);
    if (!s) {
      app.innerHTML = `<div class="qhead"><a href="#/spiele" class="back">←</a><span>Ablauf-Puzzle</span><span></span></div>
        <div class="tlist">${window.SEQUENCES.map(q => { const r = S.seq[q.id]; return `<a class="card titem" href="#/seq/${q.id}">
          <div><span class="tag" style="--c:${COLORS[q.t]}">${esc(TOPIC[q.t].short)}</span><p><b>${esc(q.title)}</b></p><small class="muted">${esc(q.intro)}</small></div>
          <div class="tpts"><b>${r ? (r.perfect ? '★' : '✓') : '–'}</b><small>${q.steps.length} Schritte</small></div></a>`; }).join('')}</div>`;
      return;
    }
    let pos = 0, mistakes = 0;
    const order = shuffle(s.steps.map((t, k) => ({ t, k })));
    app.innerHTML = `<div class="qhead"><a href="#/seq" class="back">←</a><span>${esc(s.title)}</span><span id="mis">0 Fehler</span></div>
      <div class="card"><p>${esc(s.intro)}</p><p class="muted small">Tippe die Schritte in der richtigen Reihenfolge an.</p>
      <ol class="seqdone" id="done"></ol></div>
      <div class="seqpool" id="pool">${order.map(x => `<button class="sstep" data-k="${x.k}">${esc(x.t)}</button>`).join('')}</div>`;
    $$('.sstep').forEach(b => b.onclick = () => {
      if (+b.dataset.k === pos) {
        $('#done').insertAdjacentHTML('beforeend', `<li class="pop">${esc(s.steps[pos])}</li>`);
        b.remove(); pos++; noise(0.4);
        if (pos === s.steps.length) finish();
      } else { mistakes++; $('#mis').textContent = mistakes + ' Fehler'; shake(b); b.classList.add('bad'); setTimeout(() => b.classList.remove('bad'), 500); }
    });
    function finish() {
      const perfect = mistakes === 0;
      grade('seq:' + s.id, perfect);
      const r = S.seq[s.id] || (S.seq[s.id] = {}); r.perfect = r.perfect || perfect; save();
      const g = Math.max(8, s.steps.length * 8 - mistakes * 5); addXP(g);
      const others = window.SEQUENCES.filter(x => x.id !== s.id);
      const nxt = others[Math.floor(Math.random() * others.length)];
      $('#pool').outerHTML = `<div class="card center result"><div class="big-emoji">${perfect ? '🏆' : '🧩'}</div><h2>${perfect ? 'Fehlerfrei!' : 'Geschafft – ' + mistakes + ' Fehler'}</h2>
        ${s.ex ? `<p>${esc(s.ex)}</p>` : ''}<p class="muted">+${g} XP</p>
        <div class="ractions"><a class="btn primary" href="#/seq/${nxt.id}">Nächstes Puzzle</a><button class="btn" id="again">Nochmal</button></div></div>`;
      $('#again').onclick = () => views.seq(s.id);
    }
  };

  /* ---------------- Speed-Runde ---------------- */
  let speedTimer = null;
  views.speed = () => {
    app.innerHTML = `<div class="qhead"><a href="#/spiele" class="back">←</a><span>Speed-Runde</span><span>Rekord: ${S.best.speed || 0}</span></div>
      <div class="card center result"><div class="big-emoji">⏱️</div><h1>60 Sekunden</h1>
      <p class="muted">Ports, Schichten, Abkürzungen, Subnetzmasken, Statuscodes – so viele wie möglich. Richtige Antworten +1, falsche kosten Zeit (−3 s).</p>
      <button class="btn primary big" id="go">Start <kbd>↵</kbd></button></div>`;
    $('#go').onclick = play; $('#go').focus();
    keyHandler = e => { if (e.key === 'Enter' && $('#go')) { e.preventDefault(); play(); } };
  };
  function play() {
    let score = 0, penalty = 0; const missed = []; let cur;
    app.innerHTML = `<div class="qhead"><a href="#/spiele" class="back">←</a><span>Speed-Runde</span><span class="score" id="score">0</span></div>
      <div class="tbar"><i id="tb"></i></div>
      <div class="card qcard speed"><h2 class="q" id="sq"></h2><div class="opts grid2" id="so"></div></div>`;
    function nextQ() {
      if (!$('#sq')) return;
      cur = window.GEN.speed();
      $('#sq').textContent = cur.q;
      $('#so').innerHTML = cur.opts.map((o, j) => `<button class="opt" data-o="${esc(o)}"><span class="key">${j + 1}</span><span>${esc(o)}</span></button>`).join('');
      $$('#so .opt').forEach(b => b.onclick = () => ans(b));
    }
    function ans(b) {
      if (b.disabled) return;
      $$('#so .opt').forEach(x => x.disabled = true);
      const good = b.dataset.o === cur.correct;
      if (good) { score++; $('#score').textContent = score; b.classList.add('right'); grade('gen:speed:' + cur.tag, true); }
      else { penalty += 3; b.classList.add('wrong'); missed.push(cur); grade('gen:speed:' + cur.tag, false); }
      $('.qcard').classList.remove('flash-ok', 'flash-no'); void $('.qcard').offsetWidth;
      $('.qcard').classList.add(good ? 'flash-ok' : 'flash-no');
      setTimeout(nextQ, good ? 160 : 450);
    }
    nextQ();
    const start = Date.now();
    clearInterval(speedTimer);
    speedTimer = setInterval(() => {
      if (!$('#tb')) return clearInterval(speedTimer);
      const remain = Math.max(0, 60 - (Date.now() - start) / 1000 - penalty);
      $('#tb').style.width = pct(remain / 60);
      $('#tb').classList.toggle('low', remain < 10);
      if (remain <= 0) { clearInterval(speedTimer); over(); }
    }, 100);
    function over() {
      const rec = score > (S.best.speed || 0);
      if (rec) S.best.speed = score;
      addXP(score * 4); save();
      app.innerHTML = `<div class="card center result"><div class="big-emoji">${rec ? '🏆' : '⏱️'}</div><h1>${score} Punkte</h1>
        <p class="muted">${rec ? 'Neuer Rekord!' : 'Rekord: ' + S.best.speed} · +${score * 4} XP</p>
        <div class="ractions"><button class="btn primary" id="again">Nochmal <kbd>↵</kbd></button><a class="btn" href="#/spiele">Spiele</a></div></div>
        ${missed.length ? `<div class="sec-head"><h2>Daneben</h2></div><div class="review">${missed.map(m => `<div class="card rv"><b>${esc(m.q)}</b><p class="ok-t">✓ ${esc(m.correct)}</p></div>`).join('')}</div>` : ''}`;
      $('#again').onclick = play;
      keyHandler = e => { if (e.key === 'Enter' && $('#again')) { e.preventDefault(); play(); } };
    }
    keyHandler = e => { if (/^[1-4]$/.test(e.key)) { const b = $$('#so .opt')[+e.key - 1]; if (b) b.click(); } };
  }

  /* ---------------- Subnetz-Labor ---------------- */
  views.subnet = (mode) => {
    const tab = mode === 'same' ? 'same' : 'calc';
    app.innerHTML = `<div class="qhead"><a href="#/spiele" class="back">←</a><span>Subnetz-Labor</span><span></span></div>
      <div class="tabs"><a href="#/subnet" class="${tab === 'calc' ? 'on' : ''}">Netz berechnen</a><a href="#/subnet/same" class="${tab === 'same' ? 'on' : ''}">Gleiches Netz?</a></div>
      <div id="lab"></div>`;
    tab === 'calc' ? calc() : same();
  };
  function calc() {
    const s = window.GEN.subnet();
    $('#lab').innerHTML = `<div class="card">
      <p class="muted">Gegeben:</p><h2 class="mono big-ip">${s.ip}/${s.prefix}</h2>
      <div class="fields">
        ${[['mask', 'Subnetzmaske'], ['net', 'Netzadresse'], ['bc', 'Broadcast'], ['first', 'Erster Host'], ['last', 'Letzter Host'], ['hosts', 'Nutzbare Hosts']].map(([k, l]) =>
          `<label><span>${l}</span><input class="mono" data-k="${k}" inputmode="decimal" autocomplete="off" spellcheck="false"></label>`).join('')}
      </div>
      <div class="row"><button class="btn primary" id="chk">Prüfen</button><button class="btn" id="show">Lösung zeigen</button></div>
      <div id="exp"></div></div>`;
    const norm = v => v.trim().replace(/\s+/g, '').replace(/,/g, '.');
    const check = reveal => {
      let all = true;
      $$('.fields input').forEach(inp => {
        const want = String(s[inp.dataset.k]);
        const good = norm(inp.value) === want;
        if (reveal && !good) { inp.value = want; inp.classList.add('shown'); }
        inp.classList.toggle('good', good); inp.classList.toggle('bad', !good && !reveal);
        if (!good) all = false;
      });
      const e = s.explain;
      $('#exp').innerHTML = `<div class="fb ${all ? 'ok' : 'no'}"><b>${all ? 'Alles richtig! 🎉' : reveal ? 'So geht’s:' : 'Noch nicht alles richtig.'}</b>
        <div class="binx mono">
          <div>/${s.prefix} → Hostanteil ${32 - s.prefix} Bit → ${Math.pow(2, 32 - s.prefix)} Adressen, davon ${s.hosts} nutzbar</div>
          <div>Relevantes Oktett: Nr. ${e.octetIndex} · Blockgröße 256 − ${e.maskOct} = <b>${e.block}</b></div>
          <div class="bx"><span>IP&nbsp;&nbsp;&nbsp;</span><code>${e.ipBin}</code> = ${e.ipOct}</div>
          <div class="bx"><span>Maske</span><code>${e.maskBin}</code> = ${e.maskOct}</div>
          <div class="bx"><span>UND&nbsp;&nbsp;</span><code>${e.netBin}</code> = ${e.netOct} → Netz ${s.net}</div>
          <div>Broadcast = nächstes Netz − 1 → ${s.bc}</div></div></div>
        <div class="row"><button class="btn primary" id="new">Neue Aufgabe</button></div>`;
      $('#new').onclick = calc;
      if (!reveal) { grade('gen:subnet', all); if (all) addXP(25); else addXP(5); }
      else grade('gen:subnet', false);
      $('#chk').disabled = true; $('#show').disabled = true;
    };
    $('#chk').onclick = () => check(false);
    $('#show').onclick = () => check(true);
    keyHandler = e => { if (e.key === 'Enter' && document.activeElement && document.activeElement.tagName === 'INPUT') { const n = $$('.fields input'); const ix = n.indexOf(document.activeElement); if (ix < n.length - 1) n[ix + 1].focus(); else if (!$('#chk').disabled) $('#chk').click(); } };
    $('.fields input').focus();
  }
  function same() {
    const s = window.GEN.sameNet();
    $('#lab').innerHTML = `<div class="card center">
      <p class="muted">Subnetzmaske ${s.mask} (/${s.prefix})</p>
      <h2 class="mono">${s.a}</h2><p>und</p><h2 class="mono">${s.b}</h2>
      <p>Liegen beide im gleichen Netz?</p>
      <div class="row center"><button class="btn primary" data-v="1">Ja</button><button class="btn" data-v="0">Nein → Router nötig</button></div><div id="exp"></div></div>`;
    $$('#lab [data-v]').forEach(b => b.onclick = () => {
      const good = (b.dataset.v === '1') === s.same;
      grade('gen:samenet', good); if (good) addXP(12);
      $$('#lab [data-v]').forEach(x => x.disabled = true);
      $('#exp').innerHTML = `<div class="fb ${good ? 'ok' : 'no'}"><b>${good ? 'Richtig!' : 'Falsch.'}</b> Netz von ${s.a} = <code>${s.netA}</code>, Netz von ${s.b} = <code>${s.netB}</code> → ${s.same ? 'gleich: direkt per ARP/MAC zustellen.' : 'verschieden: Paket geht ans Default Gateway.'}
        <div class="fbact"><button class="btn primary" id="new">Nächste</button></div></div>`;
      $('#new').onclick = same; $('#new').focus();
    });
  }

  /* ---------------- Statistik ---------------- */
  views.stats = () => {
    const weak = window.MC.filter(q => S.items[q.id] && S.items[q.id].w > 0).sort((a, b) => (S.items[b.id].w - S.items[b.id].c) - (S.items[a.id].w - S.items[a.id].c)).slice(0, 12);
    const seen = window.MC.filter(q => S.items[q.id]).length;
    const days = Object.entries(S.days).slice(-14);
    const maxd = Math.max(1, ...days.map(d => d[1]));
    app.innerHTML = `<div class="sec-head"><h1>Fortschritt</h1></div>
      <div class="statgrid">
        <div class="card stat"><b>${S.xp}</b><span>XP gesamt</span></div>
        <div class="card stat"><b>${pct(overall())}</b><span>Gesamtwissen</span></div>
        <div class="card stat"><b>${seen}/${window.MC.length}</b><span>Quizfragen gesehen</span></div>
        <div class="card stat"><b>🔥 ${S.streak.count || 0}</b><span>Tage in Folge</span></div>
      </div>
      <div class="card"><h2>Themen</h2>${window.TOPICS.map(t => `<div class="srow"><span style="color:${COLORS[t.id]}">${esc(t.short)}</span><div class="bar"><i style="width:${pct(mastery(t.id))};background:${COLORS[t.id]}"></i></div><b>${pct(mastery(t.id))}</b><small>${starStr(stars(t.id))}</small></div>`).join('')}</div>
      ${days.length ? `<div class="card"><h2>XP pro Tag</h2><div class="days">${days.map(([d, v]) => `<div class="day"><i style="height:${Math.max(4, v / maxd * 100)}%" title="${v} XP"></i><small>${d.split('-').slice(1).reverse().join('.')}</small></div>`).join('')}</div></div>` : ''}
      <div class="card"><div class="row between"><h2>Häufigste Fehler</h2>${weak.length ? '<a class="btn primary" href="#/quiz/weak">Schwachstellen üben</a>' : ''}</div>
        ${weak.length ? weak.map(q => `<div class="wrow"><p>${esc(q.q)}</p><p class="ok-t small">✓ ${esc(q.a[0])}</p><small class="muted">${S.items[q.id].c}× richtig · ${S.items[q.id].w}× falsch</small></div>`).join('') : '<p class="muted">Noch keine Fehler – leg los!</p>'}</div>
      <div class="card"><h2>Daten</h2><p class="muted small">Dein Fortschritt wird nur lokal in diesem Browser gespeichert. Mit Export/Import kannst du ihn auf ein anderes Gerät übertragen.</p>
        <div class="row"><button class="btn" id="exp">Export</button><button class="btn" id="imp">Import</button><button class="btn danger" id="reset">Zurücksetzen</button></div>
        <textarea id="io" rows="3" hidden></textarea></div>`;
    $('#exp').onclick = () => { const t = $('#io'); t.hidden = false; t.value = btoa(unescape(encodeURIComponent(JSON.stringify(S)))); t.select(); try { navigator.clipboard.writeText(t.value); toast('📋 In die Zwischenablage kopiert'); } catch (e) { } };
    $('#imp').onclick = () => {
      const t = $('#io');
      if (t.hidden) { t.hidden = false; t.value = ''; t.placeholder = 'Export-Code hier einfügen und nochmal auf Import tippen'; t.focus(); return; }
      try { const d = JSON.parse(decodeURIComponent(escape(atob(t.value.trim())))); S = Object.assign(defaults(), d); save(); renderTop(); toast('✅ Fortschritt importiert'); views.stats(); }
      catch (e) { toast('✗ Ungültiger Code'); }
    };
    $('#reset').onclick = () => { if (confirm('Wirklich den gesamten Fortschritt löschen?')) { S = defaults(); S.intro = true; save(); renderTop(); views.stats(); } };
  };

  /* ---------------- Router ---------------- */
  function go(h) { location.hash = h; }
  /* ---------------- Sperre ab 20.000 XP ---------------- */
  const LOCK_XP = 20000;
  const xpLocked = () => S.xp >= LOCK_XP;
  const isLocked = () => xpLocked() || (S.streak && S.streak.count > 5);
  views.locked = () => {
    closeModal();
    app.innerHTML = `<div class="card center result lockscreen"><div class="big-emoji">🔒</div>
      <h1>Gesperrt</h1>
      ${xpLocked() ? `<p>Du hast <b>${S.xp.toLocaleString('de-DE')} XP</b> gesammelt und bist <b>Testat-Legende</b>.</p>
      <p class="muted">Ab ${LOCK_XP.toLocaleString('de-DE')} XP ist NetQuest REKO abgeschlossen. Hier gibt es nichts mehr zu holen.</p>` : ''}</div>`;
  };
  function route() {
    keyHandler = null; clearInterval(speedTimer); clearInterval(probeTimer);
    document.body.classList.toggle('is-locked', isLocked());
    if (isLocked()) { views.locked(); renderTop(); window.scrollTo(0, 0); return; }
    const parts = (location.hash || '#/').slice(2).split('/');
    const v = parts[0] || 'home';
    (views[v] || views.home)(parts[1], parts[2]);
    renderTop();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  function intro() {
    if (S.intro) return;
    modal(`<div class="center"><div class="big-emoji">🌐</div><h2>Willkommen bei NetQuest REKO</h2>
      <p>Du übernimmst ein leeres Firmennetz. <b>Jedes Thema aus dem Testat schaltet ein Gerät frei</b> – vom Switch (Layer 2) über den Router (Layer 3) bis zur Firewall.</p>
      <p class="muted">Quiz, Sortierer, Paket-Reise, Puzzles, Speed-Runde und der Testat-Simulator bringen dir XP und bauen deine Geräte aus (★★★). Falsch beantwortete Fragen kommen automatisch wieder.</p>
      <p class="muted small">Stoff: VL 1–8 (Grundlagen bis HTTP/QUIC). Virtualisierung und Security/Zertifikate sind nicht dabei.</p>
      <div class="mactions"><a class="btn primary big" href="#/quiz/mix">Los geht’s</a></div></div>`);
    S.intro = true; save();
  }

  route();
  if (!isLocked()) intro();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
