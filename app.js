/* Coach — strict personal time coach. All data stays on the phone (localStorage). */
(function () {
  'use strict';
  const S = window.CoachSchedule;
  const N = window.CoachNutrition;
  const KEY = 'coach.v1';
  const $app = document.getElementById('app');
  const $sheet = document.getElementById('sheet');

  // ---------- storage ----------
  const DEFAULTS = {
    v: 1,
    firstDay: null,
    days: {},
    weights: [],            // [{date, kg}]
    dumps: [],              // [{t, text}]
    owed: [],               // [{title, from, kind}]
    myFoods: [],            // [{name, serving, g, kcal, p, c, f, fib, recipe?}]
    settings: { protein: 132, fiber: 38, water: 3.0, startKg: 66.22, goalKg: 75.0, goalDate: '2027-06-14', heightCm: 175.26,
      age: 24, sex: 'male', activity: 1.55, proteinPerKg: 2.0, fatPct: 0.25, autoTargets: true, kcal: 2917, carbs: 415, fat: 81, retinolDays: [1, 3, 5] }
  };
  let db;
  function load() {
    try { db = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { db = null; }
    if (!db) db = JSON.parse(JSON.stringify(DEFAULTS));
    db.settings = Object.assign({}, DEFAULTS.settings, db.settings || {});
    ['days', 'weights', 'dumps', 'owed', 'myFoods'].forEach(k => { if (!db[k]) db[k] = JSON.parse(JSON.stringify(DEFAULTS[k])); });
    Object.values(db.days).forEach(d => { ['kcal', 'carbs', 'fat', 'protein', 'fiber', 'water'].forEach(k => { if (typeof d[k] !== 'number') d[k] = 0; }); if (!d.foods) d.foods = []; });
    // One-time cleanup (asked for on Dec 14): delete the setup night, Sun Dec 13. Anything logged after midnight
    // that landed on it (before the 6:45 AM day start) moves to Mon Dec 14 so no real log is lost.
    if (!db.cleanup1) {
      const old = db.days['2026-12-13'];
      if (old) {
        const midnight = new Date(2026, 11, 14).getTime();
        const keep = (old.foods || []).filter(f => (f.t || 0) >= midnight);
        if (keep.length) {
          const d = day('2026-12-14');
          keep.forEach(f => {
            d.foods.push(f);
            if (typeof f.kcal === 'number') { d.kcal += f.kcal; d.carbs += f.c || 0; d.fat += f.f || 0; d.fiber += f.fib || 0; }
            else d.fiber += f.f || 0;
            d.protein += f.p || 0;
          });
        }
        delete db.days['2026-12-13'];
      }
      db.weights = (db.weights || []).map(w => w.date === '2026-12-13' ? { date: '2026-12-14', kg: w.kg } : w)
        .filter((w, i, a) => a.findIndex(x => x.date === w.date) === i);
      db.owed = (db.owed || []).filter(o => o.from !== '2026-12-13');
      const keys = Object.keys(db.days).sort(); db.firstDay = keys[0] || null;
      if (db.startDay === '2026-12-13') delete db.startDay;
      db.cleanup1 = true;
    }
    if (!db.startDay) db.startDay = db.firstDay || S.appDayKey(new Date());
  }
  // Daily nutrition targets: auto from body stats + goal, or manual from Settings.
  function T(key) {
    const st = db.settings;
    if (st.autoTargets) {
      const t = N.targets(st, weightNow(), key || S.appDayKey(new Date()));
      return { kcal: Math.round(t.kcal), protein: Math.round(t.protein), carbs: Math.round(t.carbs), fat: Math.round(t.fat), fiber: Math.round(t.fiber), water: st.water, detail: t };
    }
    return { kcal: st.kcal, protein: st.protein, carbs: st.carbs, fat: st.fat, fiber: st.fiber, water: st.water };
  }
  // Day tracking counts from: days before it never show as missed.
  function startKey() { return db.startDay || db.firstDay || S.appDayKey(new Date()); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* storage full or blocked */ } }
  function day(key) {
    if (!db.days[key]) db.days[key] = { st: {}, at: {}, apps: 0, water: 0, kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, meals: [], foods: [], skin: { am: false, pm: false }, review: null };
    if (!db.firstDay || key < db.firstDay) db.firstDay = key;
    return db.days[key];
  }

  // ---------- helpers ----------
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r2 = n => (Math.round(n * 100) / 100).toFixed(2);
  const r1 = n => (Math.round((n || 0) * 10) / 10).toString();
  const pct = (a, b) => Math.max(0, Math.min(100, Math.round(a / b * 100)));
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDay = d => WD[d.getDay()] + ', ' + MON[d.getMonth()] + ' ' + d.getDate();
  function nowMin(key, now) {
    const base = S.fromKey(key).getTime();
    return Math.floor((now.getTime() - base) / 60000);
  }
  function dur(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') : String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  function inWords(min) { const h = Math.floor(min / 60), m = min % 60; return h ? h + ' h ' + String(m).padStart(2, '0') + ' m' : m + ' min'; }

  // ---------- coach voice ----------
  const PUSH = {
    apps: 'Resumes are ready in your folder. Phone down, no charts, no Reels until all 15 are sent.',
    gym: '75 minutes. Progressive overload. Phone only for the rest timer.',
    meal: 'Eat now, not later. Protein first, then log it. 10 seconds.',
    sleep: 'Lights off. Phone face down across the room. Muscle is built while you sleep.',
    trade: 'Trade your plan, not your mood. Hard stop at 1:30 AM. No "one more trade".',
    work: 'Office mode. Deep work. No side projects, no charts.',
    routine: 'Just do it. It takes less time than thinking about it.',
    project: 'One project only this block. Finish one small thing.',
    free: 'You earned this. Enjoy it without guilt.'
  };
  const SKIP = {
    apps: 'Moved to the Saturday 10:00 AM make-up block. You still owe 15.',
    gym: 'That costs you 15 points and your streak. Tomorrow at 5:30 PM, no excuses.',
    sleep: 'Cutting sleep is how bad days start. Logged.',
    trade: 'No trading tonight. Good call. Take the extra sleep.',
    meal: 'Skipping meals won\'t get you to 75 kg. Eat something with protein now.',
    work: 'Logged.',
    routine: 'Skipped. Logged. The next block starts on time.',
    project: 'Skipped. Logged. Don\'t let it become a habit.',
    free: 'Fine.'
  };

  // ---------- scoring ----------
  function stopOnTime(key, d) {
    const at = d.at && d.at.trade; if (!at || d.st.trade !== 'done') return false;
    return nowMin(key, new Date(at)) <= S.STOP + 10;
  }
  function habitMet(key) {
    const d = db.days[key]; const h = S.habitsFor(S.fromKey(key));
    if (!d) return null;
    return {
      gym: h.gym ? d.st.gym === 'done' : null,
      apps: d.apps >= 15,
      skin: d.skin.am && d.skin.pm,
      stop: h.stop ? stopOnTime(key, d) : null,
      sleep: d.review && typeof d.review.sleepH === 'number' ? d.review.sleepH >= 7 : false
    };
  }
  function score(key) {
    const d = db.days[key]; if (!d) return 0;
    const dt = S.fromKey(key), bl = S.blocksFor(dt), h = S.habitsFor(dt), st = db.settings;
    const counted = bl.filter(b => b.kind !== 'sleep');
    const doneN = counted.filter(b => d.st[b.id] === 'done').length;
    let s = doneN / counted.length * 30;
    s += Math.min(d.apps, 15) / 15 * 20;
    s += h.gym ? (d.st.gym === 'done' ? 15 : 0) : 15;
    const tg = T(key);
    s += Math.min(d.kcal / tg.kcal, 1) * 7;
    s += Math.min(d.protein / tg.protein, 1) * 5;
    s += Math.min(d.fiber / tg.fiber, 1) * 3;
    s += Math.min(d.water / tg.water, 1) * 5;
    s += ((d.skin.am ? 1 : 0) + (d.skin.pm ? 1 : 0)) / 2 * 5;
    s += h.stop ? (stopOnTime(key, d) ? 10 : 0) : 10;
    return Math.round(s);
  }
  const HABITS = [['gym', 'Gym'], ['apps', '15 job apps'], ['skin', 'Skincare 2x'], ['stop', 'Stop 1:30'], ['sleep', 'Sleep 7 h']];
  function streak(hab, todayKey) {
    let n = 0, cur = S.fromKey(todayKey);
    const todayMet = habitMet(todayKey);
    if (!(todayMet && todayMet[hab] === true)) cur = S.addDays(cur, -1);
    for (let i = 0; i < 400; i++) {
      const k = S.dateKey(cur);
      if (k < startKey()) break;
      const m = habitMet(k);
      if (!m) break;
      if (m[hab] === null) { cur = S.addDays(cur, -1); continue; }
      if (m[hab]) { n++; cur = S.addDays(cur, -1); } else break;
    }
    return n;
  }
  function skipsThisWeek(todayKey) {
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const d = db.days[S.dateKey(S.addDays(S.fromKey(todayKey), -i))];
      if (d) n += Object.values(d.st).filter(v => v === 'skipped').length;
    }
    return n;
  }

  // ---------- state ----------
  let tab = 'now';
  let todayOffset = 0;
  let flash = null; // {kind:'ok'|'bad', title, text, key, id}

  function ctx() {
    const now = new Date();
    const key = S.appDayKey(now);
    const dt = S.fromKey(key);
    const blocks = S.blocksFor(dt);
    const m = nowMin(key, now);
    const d = day(key);
    let cur = blocks.find(b => m >= b.start && m < b.end) || null;
    const next = blocks.find(b => b.start > m && !d.st[b.id]) || null;
    return { now, key, dt, blocks, m, d, cur, next };
  }

  function mark(key, id, status) {
    const d = day(key);
    const bl = S.blocksFor(S.fromKey(key)).find(b => b.id === id);
    if (!status) { delete d.st[id]; delete d.at[id]; save(); return; }
    d.st[id] = status; d.at[id] = Date.now();
    if (status === 'done' && bl) {
      if (bl.skin) d.skin[bl.skin] = true;
      if (bl.meal && d.meals.indexOf(bl.meal) < 0) d.meals.push(bl.meal);
      if (bl.kind === 'apps') d.apps = Math.max(d.apps, 15);
      if (id === 'makeup') db.owed = [];
    }
    if (status === 'skipped' && bl && bl.kind === 'apps') {
      const sent = d.apps; db.owed.push({ title: (15 - Math.min(15, sent)) + ' job applications', from: key, kind: 'apps' });
    }
    save();
  }

  // ---------- views ----------
  function viewNow() {
    const c = ctx();
    const st = c.d.st;
    const sc = score(c.key);
    let b = c.cur;
    let early = false;
    const flashed = flash && flash.key === c.key ? c.blocks.find(x => x.id === flash.id) : null;
    if (flashed) b = flashed;
    else if (!b || st[b.id]) { b = c.next; early = true; }
    let html = `
    <div class="row between" style="margin-bottom:16px">
      <div class="col"><span class="g" style="font-weight:700;font-size:22px;letter-spacing:-.5px">Coach</span><span class="small muted">${fmtDay(c.dt)}</span></div>
      <button class="row" data-act="tab" data-v="score" style="gap:8px;background:var(--card);border:1px solid var(--line);border-radius:99px;padding:8px 14px;color:var(--text)">
        <span class="tiny muted">Score</span><span class="g lime" style="font-weight:700;font-size:16px">${sc}</span></button>
    </div><div class="stack">`;
    ['am', 'pm'].forEach(k => {
      const di = dryInfo(c.d, k);
      if (di) html += `<button class="msg ok" style="text-align:left;color:var(--text);width:100%" data-act="skinopen" data-v="${k}"><b class="lime">${di.left ? 'Minoxidil drying' : 'Minoxidil is dry. Beard oil now.'}</b>${di.left ? `Beard oil in <span class="g" id="drybanner" data-t="${di.ready}">${dur(di.left / 1000)}</span> (${clockOf(di.ready)}–${clockOf(di.latest)}).` : `Best by ${clockOf(di.latest)}. Tap to finish.`}</button>`;
    });
    if (db.owed.length) {
      html += `<div class="msg bad"><b class="orange">You owe: ${db.owed.map(o => esc(o.title)).join(', ')}</b>Due at the Saturday 10:00 AM make-up block.</div>`;
    }
    if (!b) {
      html += `<div class="card stack"><span class="label lime">DAY COMPLETE</span><h1 class="hero">Nothing left today.</h1><p class="muted" style="margin:0">Score ${sc}. Sleep. Tomorrow starts at the first block.</p></div>`;
    } else {
      const idx = c.blocks.indexOf(b) + 1;
      const startsIn = (b.start - c.m) * 60 - c.now.getSeconds();
      const leftSec = (b.end - c.m) * 60 - c.now.getSeconds();
      const isApps = b.kind === 'apps';
      const owedHere = b.id === 'makeup' && db.owed.length;
      const fl = flash && flash.key === c.key && flash.id === b.id ? flash : null;
      html += `<div class="card stack">
        <div class="row between"><span class="label lime">${early ? 'UP NEXT' : 'NOW'} · ${S.fmtMin(b.start)}–${S.fmtMin(b.end)}</span><span class="tiny muted">Block ${idx} of ${c.blocks.length}</span></div>
        <h1 class="hero">${esc(owedHere ? 'Make-up: ' + db.owed.map(o => o.title).join(', ') : b.title)}</h1>
        <div class="row" style="align-items:baseline;gap:8px"><span class="clock" id="clock" data-t="${c.now.getTime() + (early ? startsIn : leftSec) * 1000}">${early ? dur(startsIn) : dur(leftSec)}</span><span class="small muted">${early ? 'until start' : 'left'}</span></div>`;
      if (isApps) {
        html += `<div class="stack" style="gap:8px"><div class="row between"><span class="small" style="color:var(--soft)"><b style="color:var(--text)">${c.d.apps}</b> / 15 sent</span>
          <div class="row" style="gap:8px"><button class="btn chip" data-act="apps" data-v="-1" aria-label="Remove one">−1</button><button class="btn chip" data-act="apps" data-v="1">+1 sent</button></div></div>
          <div class="bar"><i style="width:${pct(c.d.apps, 15)}%"></i></div></div>`;
      }
      if (b.skin && !c.d.skin[b.skin]) html += `<button class="btn chip" style="width:100%" data-act="skinopen" data-v="${b.skin}">${b.skin === 'am' ? '☀️ Start morning skincare' : '🌙 Start night skincare'}</button>`;
      if (fl) {
        html += `<div class="msg ${fl.kind}"><b class="${fl.kind === 'ok' ? 'lime' : 'orange'}">${esc(fl.title)}</b><span style="color:var(--soft)">${esc(fl.text)}</span></div>
          <button class="btn ghost" data-act="undo" data-id="${b.id}">Undo</button>`;
      } else {
        html += `<p style="margin:0;font-size:14px;line-height:1.45;color:var(--soft)">${early ? 'Ahead of schedule? Start it now.' : PUSH[b.kind] || ''}</p>
          <div class="row"><button class="btn primary" style="flex:1" data-act="done" data-id="${b.id}">Done</button><button class="btn" style="flex:1" data-act="skip" data-id="${b.id}">Skip</button></div>`;
      }
      html += `</div>`;
      const after = c.blocks.filter(x => x.start > b.start && !st[x.id])[0];
      if (after) {
        html += `<div class="card row" style="padding:14px 16px;gap:14px"><div class="col" style="flex:1;gap:2px"><span class="tiny muted">NEXT · ${S.fmtMin(after.start)}</span><span style="font-weight:600">${esc(after.title)}</span></div><span class="small muted">in ${inWords(Math.max(0, after.start - c.m))}</span></div>`;
      }
    }
    html += `<div class="row"><button class="btn tile" data-act="sheet" data-v="dump">Brain dump</button><button class="btn tile" data-act="sheet" data-v="meal">Log meal</button></div>
      <button class="btn ghost" data-act="sheet" data-v="settings">Settings · reminders · backup</button></div>`;
    return html;
  }

  function viewToday() {
    const base = S.appDayKey(new Date());
    const dt = S.addDays(S.fromKey(base), todayOffset);
    const key = S.dateKey(dt);
    const d = db.days[key] || { st: {} };
    const bl = S.blocksFor(dt);
    const isToday = todayOffset === 0;
    const m = isToday ? nowMin(key, new Date()) : -1;
    const done = bl.filter(b => d.st[b.id] === 'done').length;
    let html = `<div class="row between" style="margin-bottom:14px;align-items:flex-end">
      <div class="col"><h1 style="margin:0;font-size:28px;letter-spacing:-.8px">${isToday ? 'Today' : fmtDay(dt)}</h1><span class="small muted">${done} of ${bl.length} blocks done${S.hasMarketNight(dt) ? '' : ' · no market tonight'}</span></div>
      <div class="col" style="align-items:flex-end"><span class="tiny muted">Sleep planned</span><span class="g lime" style="font-weight:700">${inWords(S.sleepPlanned(bl))}</span></div></div>
      <div class="row" style="margin-bottom:12px"><button class="btn chip" style="flex:1" data-act="dayoff" data-v="-1">‹ Prev</button><button class="btn chip" style="flex:1" data-act="dayoff" data-v="0">Today</button><button class="btn chip" style="flex:1" data-act="dayoff" data-v="1">Next ›</button></div>
      <div class="col" style="gap:4px">`;
    bl.forEach(b => {
      const s = d.st[b.id];
      const isNow = isToday && m >= b.start && m < b.end && !s;
      const cls = s === 'done' ? 'done' : s === 'skipped' ? 'skipped' : isNow ? 'now' : '';
      const tag = s === 'done' ? 'DONE' : s === 'skipped' ? 'SKIPPED' : isNow ? 'NOW' : '';
      html += `<button class="blk ${cls}" data-act="cycle" data-key="${key}" data-id="${b.id}"><span class="t">${S.fmtMin(b.start)}</span><span class="n">${esc(b.title)}</span><span class="s">${tag}</span></button>`;
    });
    html += `</div><p class="tiny muted" style="margin-top:12px">Tap a block to mark it done, tap again for skipped, again to clear.</p>`;
    return html;
  }

  function weightNow() { return db.weights.length ? db.weights[db.weights.length - 1].kg : db.settings.startKg; }
  function viewBody() {
    const c = ctx(), d = c.d, st = db.settings;
    const kg = weightNow(), lb = kg / 0.45359237;
    const toGo = st.goalKg - kg;
    const goal = S.fromKey(st.goalDate);
    const weeksLeft = Math.max(0.1, (goal - S.fromKey(c.key)) / (7 * 864e5));
    const perWeek = toGo / weeksLeft;
    const prog = pct(kg - st.startKg, st.goalKg - st.startKg);
    const planned = c.blocks.filter(b => b.meal).map(b => [b.meal, b]);
    const tg = T(c.key);
    let html = `<div class="col" style="margin-bottom:14px"><h1 style="margin:0;font-size:28px;letter-spacing:-.8px">Food &amp; body</h1><span class="small muted">Goal ${r2(st.goalKg)} kg by ${fmtDay(goal)}</span></div><div class="stack">
    <div class="card stack" style="gap:10px">
      <div class="row between" style="align-items:baseline"><div class="row" style="align-items:baseline;gap:6px"><span class="g" style="font-weight:700;font-size:34px;letter-spacing:-1px">${r2(kg)}</span><span class="small muted">kg · ${lb.toFixed(1)} lb</span></div>
      <span class="small lime" style="font-weight:600">${toGo > 0 ? r2(toGo) + ' kg to go' : 'Goal reached'}</span></div>
      <div class="bar"><i style="width:${prog}%"></i></div>
      <div class="row between tiny muted"><span>Needed: ${toGo > 0 ? r2(perWeek) : '0.00'} kg / week</span><button class="btn chip" style="height:36px;font-size:13px" data-act="sheet" data-v="weight">+ Weigh-in</button></div>
    </div>
    <div class="card stack" style="gap:12px">
      <div class="row between" style="align-items:baseline"><div class="row" style="align-items:baseline;gap:6px"><span class="g" style="font-weight:700;font-size:30px;letter-spacing:-1px">${Math.round(d.kcal)}</span><span class="small muted">/ ${tg.kcal} kcal</span></div>
        <span class="small ${d.kcal >= tg.kcal ? 'lime' : 'orange'}" style="font-weight:600">${d.kcal >= tg.kcal ? 'Target hit' : (tg.kcal - Math.round(d.kcal)) + ' kcal to go'}</span></div>
      <div class="bar" style="height:10px"><i style="width:${pct(d.kcal, tg.kcal)}%"></i></div>
      ${macro('Protein', d.protein, tg.protein, 'g')}
      ${macro('Carbs', d.carbs, tg.carbs, 'g')}
      ${macro('Fat', d.fat, tg.fat, 'g')}
      ${macro('Fiber', d.fiber, tg.fiber, 'g')}
      <div class="row"><div style="flex:1">${macro('Water', d.water, tg.water, 'L', true)}</div><button class="btn chip" data-act="water">+0.25 L</button></div>
      <button class="btn primary" data-act="sheet" data-v="meal">+ Log food</button>
    </div>
    <div class="card" style="padding:12px 18px">
      <div class="row between" style="height:36px"><span class="label">MEALS &amp; SKINCARE</span><button class="btn primary" style="height:34px;border-radius:10px;font-size:13px;padding:0 12px" data-act="sheet" data-v="meal">+ Log food</button></div>`;
    planned.forEach(([name, b]) => {
      const on = d.meals.indexOf(name) >= 0;
      html += `<button class="chk" data-act="meal" data-v="${esc(name)}"><span class="box ${on ? 'on' : ''}"></span><span style="flex:1;font-size:14px;color:${on ? '#8A8F98' : 'var(--text)'}">${esc(name)}</span><span class="tiny" style="color:${on ? 'var(--dim)' : 'var(--orange)'}">${on ? 'done' : S.fmtMin(b.start)}</span></button>`;
    });
    [['am', 'AM skincare'], ['pm', 'PM skincare']].forEach(([k, n]) => {
      const on = d.skin[k];
      const prog = (d.skinStep && d.skinStep[k]) || 0, tot = skinSteps(k, c.key).length;
      html += `<div class="row" style="border-top:1px solid #1F2227"><button class="chk" style="border:0;flex:1" data-act="skinopen" data-v="${k}"><span class="box ${on ? 'on' : ''}"></span><span style="flex:1;font-size:14px;color:${on ? '#8A8F98' : 'var(--text)'}">${n}${k === 'pm' && retinolTonight(c.key) ? ' · retinol night' : ''}</span><span class="tiny" style="color:${on ? 'var(--dim)' : 'var(--orange)'}">${on ? 'done' : prog ? 'step ' + (prog + 1) + ' of ' + tot : 'start ›'}</span></button>
        <button class="btn ghost" style="height:36px;padding:0 8px" data-act="skin" data-v="${k}" aria-label="Mark ${n} ${on ? 'not done' : 'done'} without the guide">${on ? 'Undo' : '✓'}</button></div>`;
    });
    if (d.foods.length) {
      html += `<div class="label" style="margin-top:12px">LOGGED</div>`;
      d.foods.forEach((f, i) => {
        const line = typeof f.kcal === 'number' ? `${Math.round(f.kcal)} kcal · ${r1(f.p)} g P` : `${r1(f.p)} g P · ${r1(f.f)} g fiber`;
        html += `<div class="row between dump" style="gap:8px"><span style="flex:1">${esc(f.name)}${f.serving ? `<br><span class="tiny muted">${esc(f.serving)}</span>` : ''}</span><span class="small muted" style="white-space:nowrap">${line}</span><button class="btn ghost" style="height:30px;padding:0 6px" data-act="delfood" data-v="${i}" aria-label="Remove ${esc(f.name)}">✕</button></div>`;
      });
    }
    html += `</div></div>`;
    return html;
  }
  function macro(name, v, t, unit, two) {
    return `<div class="col" style="gap:6px"><div class="row between small"><span style="font-weight:600">${name}</span><span style="color:var(--soft)">${two ? r2(v) : Math.round(v)} / ${two ? r2(t) : t} ${unit}</span></div><div class="bar"><i style="width:${pct(v, t)}%;${name === 'Water' ? 'background:var(--blue)' : ''}"></i></div></div>`;
  }

  function viewScore() {
    const c = ctx();
    const sc = score(c.key);
    const yk = S.dateKey(S.addDays(c.dt, -1));
    const ys = db.days[yk] && yk >= startKey() ? score(yk) : null;
    let html = `<div class="row between" style="margin-bottom:14px;align-items:flex-end"><div class="col"><h1 style="margin:0;font-size:28px;letter-spacing:-.8px">Score</h1><span class="small muted">Today so far${ys !== null ? ' · yesterday ' + ys : ''}</span></div>
      <div class="row" style="align-items:baseline;gap:4px"><span class="g lime" style="font-weight:700;font-size:48px;letter-spacing:-2px">${sc}</span><span class="muted">/100</span></div></div><div class="stack">
      <div class="grid2">`;
    [['gym', 'Gym streak', 'day'], ['apps', '15 apps streak', 'day'], ['skin', 'Skincare 2x', 'day'], ['stop', 'Stopped at 1:30', 'night']].forEach(([h, label, u]) => {
      const n = streak(h, c.key);
      html += `<div class="tile"><div class="v">${n} ${u}${n === 1 ? '' : 's'}</div><div class="small muted">${label}</div></div>`;
    });
    html += `</div><div class="card"><div class="week tiny muted"><span style="text-align:left;font-weight:600;letter-spacing:1px">THIS WEEK</span>`;
    const days = []; for (let i = 6; i >= 0; i--) days.push(S.addDays(c.dt, -i));
    days.forEach((d, i) => { html += `<span style="${i === 6 ? 'color:var(--lime);font-weight:700' : ''}">${WD[d.getDay()][0]}</span>`; });
    const misses = {};
    HABITS.forEach(([h, label]) => {
      html += `<span class="small" style="text-align:left;color:var(--soft)">${label}</span>`;
      days.forEach((d, i) => {
        const k = S.dateKey(d); const m = habitMet(k);
        let cls = '';
        if (k < startKey()) cls = 'na';
        else if (m && m[h] === null) cls = 'na';
        else if (m && m[h]) cls = 'met';
        else if (i < 6) { cls = 'miss'; misses[h] = (misses[h] || 0) + 1; }
        html += `<span class="cell ${cls}"></span>`;
      });
    });
    html += `</div><div class="row tiny muted" style="gap:14px;margin-top:12px"><span class="row" style="gap:5px"><span class="cell met" style="width:10px;height:10px"></span>Done</span><span class="row" style="gap:5px"><span class="cell miss" style="width:10px;height:10px"></span>Missed</span><span class="row" style="gap:5px"><span class="cell" style="width:10px;height:10px"></span>Not yet</span><span class="row" style="gap:5px"><span class="cell na" style="width:10px;height:10px"></span>Off</span></div></div>`;
    html += `<div class="msg bad"><b class="orange" style="font-size:12px;letter-spacing:1.2px">COACH VERDICT</b>${esc(verdict(misses, c.key))}</div>`;
    const rv = c.d.review;
    html += `<button class="btn primary" data-act="sheet" data-v="review">${rv ? 'Edit review' : 'Start 2-min review'}</button>`;
    if (rv) html += `<div class="card small" style="color:var(--soft)">Slept ${rv.sleepH} h · energy ${rv.energy}/5${rv.note ? ' · ' + esc(rv.note) : ''}</div>`;
    html += sleepEnergy(c.dt) + `</div>`;
    return html;
  }
  function verdict(misses, key) {
    const prior = startKey() < key;
    if (!prior) return 'Day 1. No history yet. Your score starts counting today, so make it a strong one.';
    const order = Object.entries(misses).sort((a, b) => b[1] - a[1]);
    if (!order.length) return 'Clean week so far. Don\'t get comfortable. Same standard tomorrow.';
    const [h, n] = order[0];
    const lines = {
      gym: `Weak spot: gym, missed ${n} time${n > 1 ? 's' : ''} this week. 5:30 PM is not negotiable.`,
      apps: `Weak spot: job applications, missed ${n} day${n > 1 ? 's' : ''}. 15 a day is the deal. Start at 4:15 sharp.`,
      skin: `Weak spot: skincare, missed ${n} day${n > 1 ? 's' : ''}. It's 5 minutes. No excuse.`,
      stop: `Weak spot: you traded past 1:30 AM ${n} night${n > 1 ? 's' : ''}. That is what wrecks the next day. Stop at 1:30 tonight.`,
      sleep: `Weak spot: under 7 h of sleep on ${n} day${n > 1 ? 's' : ''}. Take sleep block 1 seriously.`
    };
    return lines[h];
  }
  function sleepEnergy(dt) {
    const rows = [];
    for (let i = 6; i >= 0; i--) { const k = S.dateKey(S.addDays(dt, -i)); const r = db.days[k] && db.days[k].review; if (r) rows.push([S.fromKey(k), r]); }
    if (!rows.length) return '';
    let h = `<div class="card"><div class="label" style="margin-bottom:10px">SLEEP VS ENERGY</div>`;
    rows.forEach(([d, r]) => {
      h += `<div class="row small" style="gap:10px;margin:6px 0"><span style="width:34px" class="muted">${WD[d.getDay()]}</span><div class="bar" style="flex:1"><i style="width:${pct(r.sleepH, 9)}%;background:${r.sleepH >= 7 ? 'var(--lime)' : 'var(--orange)'}"></i></div><span style="width:44px;text-align:right">${r.sleepH} h</span><span style="width:52px;text-align:right" class="muted">E ${r.energy}/5</span></div>`;
    });
    return h + `</div>`;
  }

  // ---------- sheets ----------
  function openSheet(kind) {
    const c = ctx(), st = db.settings;
    let h = '';
    if (kind === 'dump') {
      h = `<h2 style="margin:0 0 6px">Brain dump</h2><p class="small muted" style="margin:0 0 12px">Get it out of your head. Park it. Go back to the block.</p>
      <textarea class="inp" id="f-dump" placeholder="What's looping in your head?"></textarea>
      <div class="row" style="margin-top:12px"><button class="btn" style="flex:1" data-act="close">Cancel</button><button class="btn primary" style="flex:1" data-act="savedump">Park it</button></div>`;
      if (db.dumps.length) {
        h += `<div class="label" style="margin-top:18px">PARKED</div>`;
        db.dumps.slice().reverse().slice(0, 20).forEach((x, i) => {
          const d = new Date(x.t);
          h += `<div class="dump row between" style="align-items:flex-start"><span>${esc(x.text)}<br><span class="tiny muted">${fmtDay(d)} · ${S.fmtMin(d.getHours() * 60 + d.getMinutes())}</span></span><button class="btn ghost" style="height:30px" data-act="deldump" data-v="${db.dumps.length - 1 - i}" aria-label="Delete">✕</button></div>`;
        });
      }
    } else if (kind === 'meal') {
      h = mealSheet();
    } else if (kind === 'weight') {
      h = `<h2 style="margin:0 0 12px">Weigh-in</h2><p class="small muted" style="margin:0 0 12px">Same time each week: Monday morning, after the bathroom, before food.</p><div class="stack">
      <div class="grid2"><div class="field"><label for="f-w">Weight</label><input class="inp" id="f-w" type="number" inputmode="decimal" step="0.1"></div>
      <div class="field"><label for="f-wu">Unit</label><select class="inp" id="f-wu"><option value="lb">lb</option><option value="kg">kg</option></select></div></div>
      <div class="row"><button class="btn" style="flex:1" data-act="close">Cancel</button><button class="btn primary" style="flex:1" data-act="saveweight">Save</button></div></div>`;
      if (db.weights.length) {
        h += `<div class="label" style="margin-top:18px">HISTORY</div>`;
        db.weights.slice().reverse().forEach(w => { h += `<div class="dump row between"><span>${fmtDay(S.fromKey(w.date))}</span><span>${r2(w.kg)} kg · ${(w.kg / 0.45359237).toFixed(1)} lb</span></div>`; });
      }
    } else if (kind === 'review') {
      const rv = c.d.review || { sleepH: '', energy: 3, note: '' };
      h = `<h2 style="margin:0 0 6px">2-minute review</h2><p class="small muted" style="margin:0 0 12px">Honest answers only. Apple Watch shows your sleep in the Health app.</p><div class="stack">
      <div class="field"><label for="f-sl">Total sleep in the last 24 h (hours)</label><input class="inp" id="f-sl" type="number" inputmode="decimal" step="0.25" min="0" max="16" value="${rv.sleepH}"></div>
      <div class="field"><label>Energy today</label><div class="seg" style="grid-template-columns:repeat(5,1fr)" id="f-en">${[1, 2, 3, 4, 5].map(n => `<button data-act="energy" data-v="${n}" class="${rv.energy === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div class="field"><label for="f-nt">What went wrong or right? One line.</label><input class="inp" id="f-nt" value="${esc(rv.note || '')}"></div>
      <div class="row"><button class="btn" style="flex:1" data-act="close">Cancel</button><button class="btn primary" style="flex:1" data-act="savereview">Save</button></div></div>`;
    } else if (kind === 'skin') {
      h = skinSheet();
    } else if (kind === 'settings') {
      h = `<h2 style="margin:0 0 12px">Settings</h2><div class="stack">
      <div class="card stack" style="gap:8px"><span class="label">REMINDERS · PHONE + APPLE WATCH</span>
        <span class="small" style="color:var(--soft);line-height:1.45">Open the link below in Safari, tap <b>Add All</b>. Every block start then alerts your iPhone and Apple Watch, even when Coach is closed.</span>
        <a class="btn primary" style="display:flex;align-items:center;justify-content:center;text-decoration:none" href="reminders.ics">Add reminders to Calendar</a></div>
      ${targetsCard()}
      <div class="grid2">
        <div class="field"><label for="s-age">Age</label><input class="inp" id="s-age" type="number" value="${st.age}"></div>
        <div class="field"><label for="s-h">Height (cm)</label><input class="inp" id="s-h" type="number" step="0.01" value="${st.heightCm}"></div>
        <div class="field" style="grid-column:1/-1"><label for="s-act">Activity</label><select class="inp" id="s-act">${[[1.375, 'Light: desk job, exercise 1–3 days'], [1.55, 'Moderate: desk job + gym 3–5 days'], [1.725, 'Very active: hard training 6–7 days']].map(([v, l]) => `<option value="${v}" ${Number(st.activity) === v ? 'selected' : ''}>${l} (×${v})</option>`).join('')}</select></div>
        <div class="field"><label for="s-ppk">Protein (g per kg)</label><input class="inp" id="s-ppk" type="number" step="0.1" value="${st.proteinPerKg}"></div>
        <div class="field"><label for="s-fp">Fat (% of calories)</label><input class="inp" id="s-fp" type="number" step="1" value="${Math.round(st.fatPct * 100)}"></div>
        <div class="field" style="grid-column:1/-1"><label for="s-auto">Targets</label><select class="inp" id="s-auto"><option value="1" ${st.autoTargets ? 'selected' : ''}>Automatic (recalculated after each weigh-in)</option><option value="0" ${st.autoTargets ? '' : 'selected'}>Manual (use the numbers below)</option></select></div>
        <div class="field"><label for="s-k">Manual calories</label><input class="inp" id="s-k" type="number" value="${st.kcal}"></div>
        <div class="field"><label for="s-p">Manual protein (g)</label><input class="inp" id="s-p" type="number" value="${st.protein}"></div>
        <div class="field"><label for="s-cb">Manual carbs (g)</label><input class="inp" id="s-cb" type="number" value="${st.carbs}"></div>
        <div class="field"><label for="s-ft">Manual fat (g)</label><input class="inp" id="s-ft" type="number" value="${st.fat}"></div>
        <div class="field"><label for="s-f">Manual fiber (g)</label><input class="inp" id="s-f" type="number" value="${st.fiber}"></div>
        <div class="field"><label for="s-w">Water target (L)</label><input class="inp" id="s-w" type="number" step="0.25" value="${st.water}"></div>
        <div class="field"><label for="s-g">Goal weight (kg)</label><input class="inp" id="s-g" type="number" step="0.1" value="${st.goalKg}"></div>
        <div class="field"><label for="s-s">Start weight (kg)</label><input class="inp" id="s-s" type="number" step="0.01" value="${st.startKg}"></div>
        <div class="field"><label for="s-d">Goal date</label><input class="inp" id="s-d" type="date" value="${st.goalDate}"></div>
      </div>
      <div class="field"><label>Retinol nights</label><div class="seg" style="grid-template-columns:repeat(7,1fr)" id="s-ret">${[0, 1, 2, 3, 4, 5, 6].map(n => `<button type="button" data-act="retday" data-v="${n}" class="${(st.retinolDays || [1, 3, 5]).indexOf(n) >= 0 ? 'on' : ''}">${WD[n][0]}</button>`).join('')}</div></div>
      <button class="btn primary" data-act="savesettings">Save settings</button>
      <button class="btn" data-act="restart">Start tracking from today</button>
      <span class="tiny muted" style="margin-top:-6px">Scores, streaks and the verdict count from ${fmtDay(S.fromKey(startKey()))}. Earlier days are kept but never shown as missed.</span>
      <div class="row"><button class="btn" style="flex:1" data-act="export">Back up data</button><label class="btn" style="flex:1;display:flex;align-items:center;justify-content:center">Restore<input type="file" accept="application/json" id="f-imp" style="display:none"></label></div>
      <button class="btn ghost" data-act="close">Close</button></div>`;
    }
    $sheet.innerHTML = `<div class="sheet-bg" data-act="bgclose"><div class="sheet" role="dialog" aria-modal="true">${h}</div></div>`;
    const imp = document.getElementById('f-imp');
    if (imp) imp.addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      file.text().then(t => { try { const x = JSON.parse(t); if (x && x.days) { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch (er) { /* blocked */ } load(); closeSheet(); render(); } else alertBox('That file is not a Coach backup.'); } catch (err) { alertBox('That file is not a Coach backup.'); } });
    });
  }

  function targetsCard() {
    const t = T(); const d = t.detail;
    let h = `<div class="card stack" style="gap:6px"><span class="label">DAILY FOOD TARGETS</span>
      <span class="g lime" style="font-weight:700;font-size:22px">${t.kcal} kcal</span>
      <span class="small" style="color:var(--soft)">Protein ${t.protein} g · Carbs ${t.carbs} g · Fat ${t.fat} g · Fiber ${t.fiber} g</span>`;
    if (d) h += `<span class="tiny muted" style="line-height:1.5">Body burns ${Math.round(d.bmr)} kcal at rest (Mifflin–St Jeor, ${r2(weightNow())} kg, ${db.settings.heightCm} cm, age ${db.settings.age}) × ${db.settings.activity} activity = ${Math.round(d.tdee)} kcal. To gain ${r2(d.ratePerWeek)} kg/week (goal by ${db.settings.goalDate}) add ${Math.round(d.surplus)} kcal/day. Fiber = 14 g per 1,000 kcal.</span>`;
    else h += `<span class="tiny muted">Manual targets.</span>`;
    return h + `</div>`;
  }

  // ---------- skincare guide ----------
  // Zones: FACE (cleanse), BEARD AREA (cheeks + chin), HANDS, SCALP, UPPER FACE, WAIT, BEARD OIL.
  const SKIN = {
    am: {
      title: '☀️ Morning routine',
      line: 'Clean Men Make Coffee, Never Skip Sunscreen. Wait… Beard.',
      key: ['Cleanse', 'Minoxidil beard', 'Minoxidil scalp', 'Vitamin C', 'Niacinamide', 'Snail mucin', 'SPF', 'Wait', 'Beard oil'],
      steps: [
        { z: 'FACE', t: 'Cleanse', d: 'Cleanse your face and pat it completely dry.' },
        { z: 'CHEEKS + CHIN', t: 'Minoxidil, beard area', d: 'About 0.5 mL on the cheeks and chin.', then: 'Wash your hands now.' },
        { z: 'SCALP', t: 'Minoxidil, scalp', d: '1 mL on a dry scalp.' },
        { z: 'UPPER FACE', t: 'Vitamin C', d: 'Upper face only.' },
        { z: 'UPPER FACE', t: 'Niacinamide', d: 'Upper face only.' },
        { z: 'UPPER FACE', t: 'Snail mucin', d: 'Upper face only.' },
        { z: 'UPPER FACE', t: 'SPF', d: 'Upper face only. Always the last thing on your face in the morning.' },
        { z: 'WAIT', t: 'Let minoxidil dry', d: 'Wait 30–60 minutes. Coach starts a timer. Get dressed, eat breakfast, start work.', wait: true },
        { z: 'CHEEKS + CHIN', t: 'Beard oil', d: 'Beard oil on the cheeks and chin, only on dry minoxidil.' }
      ]
    },
    pm: {
      title: '🌙 Night routine',
      line: 'Clean Men Make Rotis, Snacks, Meals. Wait… Beard.',
      key: ['Cleanse', 'Minoxidil beard', 'Minoxidil scalp', 'Retinol*', 'Snail mucin', 'Moisturizer', 'Wait', 'Beard oil'],
      steps: [
        { z: 'FACE', t: 'Cleanse', d: 'Cleanse your face and pat it completely dry.' },
        { z: 'CHEEKS + CHIN', t: 'Minoxidil, beard area', d: 'About 0.5 mL on the cheeks and chin.', then: 'Wash your hands now.' },
        { z: 'SCALP', t: 'Minoxidil, scalp', d: '1 mL. At least 2 hours before bed.', bedCheck: true },
        { z: 'UPPER FACE', t: 'Retinol', d: 'Upper face only.', retinol: true },
        { z: 'UPPER FACE', t: 'Snail mucin', d: 'Upper face only.' },
        { z: 'UPPER FACE', t: 'Moisturizer', d: 'Upper face only.' },
        { z: 'WAIT', t: 'Let minoxidil dry', d: 'Wait 30–60 minutes. Coach starts a timer.', wait: true },
        { z: 'CHEEKS + CHIN', t: 'Beard oil', d: 'Beard oil on the cheeks and chin, only on dry minoxidil.' }
      ]
    }
  };
  const ZONE_COLOR = { 'FACE': '#7CC4FF', 'CHEEKS + CHIN': '#FF9F5A', 'SCALP': '#C9A7FF', 'UPPER FACE': '#C8F25A', 'WAIT': '#9CA1AA' };
  let skinFlow = null; // { kind, i }
  function retinolTonight(key) { return (db.settings.retinolDays || [1, 3, 5]).indexOf(S.fromKey(key).getDay()) >= 0; }
  function skinSteps(kind, key) { return SKIN[kind].steps.filter(st => !(st.retinol && !retinolTonight(key))); }
  function bedAfter(key, now) {
    const bl = S.blocksFor(S.fromKey(key)); const m = nowMin(key, now);
    const sl = bl.filter(b => b.kind === 'sleep' && b.start > m && b.start > 18 * 60)[0];
    return sl ? sl.start - m : null;
  }
  function dryInfo(d, kind) {
    const t0 = d.dry && d.dry[kind]; if (!t0 || d.skin[kind]) return null;
    const ready = t0 + 30 * 60000, latest = t0 + 60 * 60000, now = Date.now();
    return { t0, ready, latest, now, left: Math.max(0, ready - now) };
  }
  function clockOf(ms) { const d = new Date(ms); return S.fmtMin(d.getHours() * 60 + d.getMinutes()); }
  function skinSheet() {
    const c = ctx(); const k = skinFlow.kind; const R = SKIN[k]; const steps = skinSteps(k, c.key);
    const i = Math.min(skinFlow.i, steps.length - 1); const st = steps[i];
    const col = ZONE_COLOR[st.z] || 'var(--lime)';
    let h = `<div class="row between" style="margin-bottom:6px"><h2 style="margin:0">${R.title}</h2><span class="small muted">${i + 1} / ${steps.length}</span></div>
      <p class="small" style="margin:0 0 12px;color:var(--soft);font-style:italic">"${esc(R.line)}"</p>
      <div class="row" style="gap:4px;margin-bottom:14px">${steps.map((x, j) => `<span style="flex:1;height:6px;border-radius:9px;background:${j < i ? 'var(--lime)' : j === i ? col : 'var(--chip)'}"></span>`).join('')}</div>
      <div class="card stack" style="gap:10px;border-color:${col}">
        <span class="label" style="color:${col}">${st.z}</span>
        <h1 class="hero" style="font-size:30px">${esc(st.t)}</h1>
        <p style="margin:0;font-size:16px;line-height:1.45;color:var(--soft)">${esc(st.d)}</p>`;
    if (st.then) h += `<div class="msg bad" style="padding:10px 12px"><b class="orange" style="margin:0">${esc(st.then)}</b></div>`;
    if (k === 'pm' && i === steps.findIndex(x => x.t === 'Snail mucin') && !retinolTonight(c.key)) h += `<span class="tiny muted">No retinol tonight, so it's skipped. Retinol nights: ${retinolNames()}.</span>`;
    if (st.bedCheck) {
      const mins = bedAfter(c.key, c.now);
      if (mins !== null) h += `<span class="small ${mins >= 120 ? 'lime' : 'orange'}">${mins >= 120 ? '✓ ' : ''}Bed at ${S.fmtMin(nowMin(c.key, c.now) + mins)}, ${inWords(mins)} from now${mins >= 120 ? '.' : '. Less than 2 hours, so skip the scalp tonight or go to bed later.'}</span>`;
    }
    if (st.wait) {
      const di = dryInfo(c.d, k);
      if (di) h += `<div class="clock" id="dryclock" data-t="${di.ready}" style="font-size:44px">${dur(di.left / 1000)}</div><span class="small muted">Beard oil from ${clockOf(di.ready)}, best by ${clockOf(di.latest)}. You can close this. Coach shows the timer on the Now screen.</span>`;
    }
    h += `</div>`;
    const last = i === steps.length - 1;
    h += `<div class="row" style="margin-top:14px">
      <button class="btn" style="flex:1" data-act="skback" ${i === 0 ? 'disabled' : ''}>Back</button>
      <button class="btn primary" style="flex:2" data-act="sknext">${last ? 'Done · routine complete' : st.wait ? (dryInfo(c.d, k) ? 'Minoxidil is dry → Beard oil' : 'Start drying timer') : 'Done → Next'}</button></div>
      <details style="margin-top:14px"><summary class="small muted">Full order (cheat sheet)</summary><ol class="small" style="color:var(--soft);line-height:1.7;padding-left:20px">${steps.map(x => `<li>${esc(x.t)} <span class="tiny muted">${x.z}</span></li>`).join('')}</ol></details>
      <button class="btn ghost" style="width:100%" data-act="close">Close (keeps your place)</button>`;
    return h;
  }
  function retinolNames() { return (db.settings.retinolDays || [1, 3, 5]).map(n => WD[n]).join(', '); }
  // ---------- food logging ----------
  let meal = { tab: 'type', text: '', items: [], pick: -1, q: '', rc: { name: '', serving: 'bowl', n: '4', text: '' }, rcItems: [] };
  let foodsLoading = null;
  function ensureFoods() {
    if (N.loaded()) return Promise.resolve();
    if (!foodsLoading) foodsLoading = fetch('foods.json').then(r => r.json()).then(rows => { N.setFoods(rows); }).catch(() => { foodsLoading = null; });
    return foodsLoading;
  }
  const nums = it => `${Math.round(it.kcal)} kcal · P ${r1(it.p)} · C ${r1(it.c)} · F ${r1(it.f)} · Fib ${r1(it.fib)}`;
  function sumItems(items) {
    const t = { kcal: 0, p: 0, c: 0, f: 0, fib: 0, g: 0 };
    items.forEach(i => { if (typeof i.kcal === 'number') { t.kcal += i.kcal; t.p += i.p; t.c += i.c; t.f += i.f; t.fib += i.fib; t.g += i.grams || 0; } });
    return t;
  }
  function itemRows(items, prefix) {
    let h = '';
    items.forEach((it, i) => {
      const col = it.status === 'ok' ? 'var(--lime)' : it.status === 'check' ? 'var(--orange)' : '#FF6B6B';
      h += `<button class="chk" style="align-items:flex-start;padding:10px 0" data-act="${prefix}pick" data-v="${i}">
        <span style="width:8px;height:8px;border-radius:50%;background:${col};margin-top:7px;flex-shrink:0"></span>
        <span style="flex:1;display:flex;flex-direction:column;gap:2px">
          <span style="font-size:15px;font-weight:600">${esc(it.text)}</span>
          ${it.food ? `<span class="tiny muted">${esc(it.food.name)}</span>` : ''}
          ${it.serving ? `<span class="tiny" style="color:var(--soft)">${esc(it.serving)}${it.grams ? ' = ' + r1(it.grams) + ' g' : ''}</span>` : ''}
          ${typeof it.kcal === 'number' ? `<span class="tiny" style="color:var(--soft)">${nums(it)}</span>` : ''}
          ${it.note ? `<span class="tiny" style="color:${col}">${esc(it.note)}</span>` : ''}
        </span></button>`;
      if (prefix === 'm' && meal.pick === i) {
        const alts = meal.q ? N.search(meal.q, 8) : (it.others && it.others.length ? it.others : N.search(it.name || it.text, 8));
        h += `<div class="card" style="padding:12px;margin:4px 0 8px;background:#101215"><div class="label" style="margin-bottom:8px">PICK THE RIGHT FOOD</div>
          <div class="row" style="margin-bottom:8px"><input class="inp" id="f-mq" placeholder="Search USDA foods" value="${esc(meal.q)}" style="height:44px"><button class="btn chip" data-act="msearch">Search</button></div>`;
        alts.forEach(f => { h += `<button class="chk" style="min-height:40px;font-size:13px" data-act="mswap" data-v="${i}" data-id="${f.id}"><span style="flex:1">${esc(f.name)}</span><span class="tiny muted">${Math.round(f.kcal)}/100 g</span></button>`; });
        h += `<div class="row" style="margin-top:8px"><button class="btn ghost" style="flex:1" data-act="mremove" data-v="${i}">Remove item</button><button class="btn ghost" style="flex:1" data-act="mpickclose">Done</button></div></div>`;
      }
    });
    return h;
  }
  function mealSheet() {
    const tabs = `<div class="seg" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px">${[['type', 'Type it'], ['my', 'My foods'], ['recipe', 'Recipe']].map(([k, l]) => `<button data-act="mtab" data-v="${k}" class="${meal.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    let h = `<h2 style="margin:0 0 12px">Log food</h2>` + tabs;
    if (!N.loaded()) {
      ensureFoods().then(() => { if ($sheet.innerHTML) openSheet('meal'); });
      return h + `<p class="muted">Loading the USDA food list…</p><button class="btn ghost" style="width:100%" data-act="close">Close</button>`;
    }
    if (meal.tab === 'type') {
      h += `<div class="field"><label for="f-mt">What did you eat? Separate items with commas.</label>
        <textarea class="inp" id="f-mt" placeholder="4 eggs, 3 whole wheat bread, 30g chia seeds">${esc(meal.text)}</textarea></div>
        <p class="tiny muted" style="margin:6px 0 10px">Works with counts (2 roti), grams (150g chicken), cups/tbsp/tsp, ml, oz, and bowl, glass or katori (each = 1 cup).</p>
        <button class="btn primary" style="width:100%" data-act="mcalc">Calculate</button>`;
      if (meal.items.length) {
        const t = sumItems(meal.items);
        const skipped = meal.items.filter(i => typeof i.kcal !== 'number').length;
        h += `<div style="margin-top:14px">${itemRows(meal.items, 'm')}</div>
          <div class="card" style="margin-top:10px;padding:14px"><div class="row between"><span class="label">TOTAL</span><span class="g lime" style="font-weight:700;font-size:20px">${Math.round(t.kcal)} kcal</span></div>
          <div class="small" style="color:var(--soft);margin-top:4px">Protein ${r1(t.p)} g · Carbs ${r1(t.c)} g · Fat ${r1(t.f)} g · Fiber ${r1(t.fib)} g</div>
          ${skipped ? `<div class="tiny" style="color:#FF6B6B;margin-top:6px">${skipped} item${skipped > 1 ? 's' : ''} without numbers won't be added.</div>` : ''}</div>
          <p class="tiny muted">Orange = please check the match. Tap any item to change the food.</p>
          <div class="row" style="margin-top:10px"><button class="btn" style="flex:1" data-act="close">Cancel</button><button class="btn primary" style="flex:1" data-act="madd">Add to today</button></div>`;
      } else h += `<button class="btn ghost" style="width:100%;margin-top:8px" data-act="close">Close</button>`;
    } else if (meal.tab === 'my') {
      h += `<p class="small muted" style="margin:0 0 10px">For packaged food, copy the numbers from the label for one serving. Coach then knows it by name, e.g. "2 scoops my whey".</p>
        <div class="stack" style="gap:10px">
        <div class="field"><label for="mf-n">Name</label><input class="inp" id="mf-n" placeholder="e.g. Paneer, Fairlife milk, my whey"></div>
        <div class="grid2"><div class="field"><label for="mf-s">Serving name</label><input class="inp" id="mf-s" placeholder="scoop, cup, 100 g"></div>
        <div class="field"><label for="mf-g">Serving weight (g)</label><input class="inp" id="mf-g" type="number" inputmode="decimal" placeholder="optional"></div>
        <div class="field"><label for="mf-k">Calories</label><input class="inp" id="mf-k" type="number" inputmode="decimal"></div>
        <div class="field"><label for="mf-p">Protein (g)</label><input class="inp" id="mf-p" type="number" inputmode="decimal"></div>
        <div class="field"><label for="mf-c">Carbs (g)</label><input class="inp" id="mf-c" type="number" inputmode="decimal"></div>
        <div class="field"><label for="mf-f">Fat (g)</label><input class="inp" id="mf-f" type="number" inputmode="decimal"></div>
        <div class="field"><label for="mf-fb">Fiber (g)</label><input class="inp" id="mf-fb" type="number" inputmode="decimal"></div></div>
        <button class="btn primary" data-act="mfsave">Save to My foods</button></div>`;
      if (db.myFoods.length) {
        h += `<div class="label" style="margin-top:16px">MY FOODS</div>`;
        db.myFoods.forEach((f, i) => { h += `<div class="dump row between" style="gap:8px"><span style="flex:1">${esc(f.name)}<br><span class="tiny muted">1 ${esc(f.serving || 'serving')}${f.g ? ' (' + r1(f.g) + ' g)' : ''} · ${Math.round(f.kcal)} kcal · P ${r1(f.p)} · C ${r1(f.c)} · F ${r1(f.f)}${f.recipe ? ' · recipe' : ''}</span></span><button class="btn ghost" style="height:30px" data-act="mfdel" data-v="${i}" aria-label="Delete ${esc(f.name)}">✕</button></div>`; });
      }
      h += `<button class="btn ghost" style="width:100%;margin-top:8px" data-act="close">Close</button>`;
    } else {
      const rc = meal.rc;
      h += `<p class="small muted" style="margin:0 0 10px">For home-cooked dishes. Type what went into the whole pot, and how many servings it makes. Then log it like "1 bowl my dal".</p>
        <div class="stack" style="gap:10px">
        <div class="field"><label for="rc-n">Dish name</label><input class="inp" id="rc-n" placeholder="e.g. my dal" value="${esc(rc.name)}"></div>
        <div class="grid2"><div class="field"><label for="rc-s">Serving name</label><input class="inp" id="rc-s" value="${esc(rc.serving)}"></div>
        <div class="field"><label for="rc-c">Servings in the pot</label><input class="inp" id="rc-c" type="number" inputmode="decimal" value="${esc(rc.n)}"></div></div>
        <div class="field"><label for="rc-t">Ingredients (raw / dry amounts)</label><textarea class="inp" id="rc-t" placeholder="1 cup lentils raw, 2 tbsp ghee, 1 onion, 2 tomatoes">${esc(rc.text)}</textarea></div>
        <button class="btn primary" data-act="rccalc">Calculate recipe</button></div>`;
      if (meal.rcItems.length) {
        const t = sumItems(meal.rcItems), n = Number(rc.n) || 1;
        h += `<div style="margin-top:12px">${itemRows(meal.rcItems, 'r')}</div>
          <div class="card" style="margin-top:10px;padding:14px"><div class="label">PER ${esc(rc.serving.toUpperCase())} (1 of ${n})</div>
          <div class="g lime" style="font-weight:700;font-size:20px;margin-top:4px">${Math.round(t.kcal / n)} kcal</div>
          <div class="small" style="color:var(--soft)">Protein ${r1(t.p / n)} g · Carbs ${r1(t.c / n)} g · Fat ${r1(t.f / n)} g · Fiber ${r1(t.fib / n)} g</div></div>
          <button class="btn primary" style="width:100%;margin-top:10px" data-act="rcsave">Save as "${esc(rc.name || 'recipe')}"</button>`;
      }
      h += `<button class="btn ghost" style="width:100%;margin-top:8px" data-act="close">Close</button>`;
    }
    return h;
  }
  function addFoods(d, items) {
    items.forEach(it => {
      if (typeof it.kcal !== 'number') return;
      d.foods.push({ name: it.text, serving: (it.serving || '') + (it.grams ? ' = ' + r1(it.grams) + ' g' : '') + (it.food && it.food.src !== 'My foods' ? ' · ' + it.food.name : ''), kcal: it.kcal, p: it.p, c: it.c, f: it.f, fib: it.fib, src: it.food ? it.food.src : '', t: Date.now() });
      d.kcal += it.kcal; d.protein += it.p; d.carbs += it.c; d.fat += it.f; d.fiber += it.fib;
    });
  }
  function readMealInputs() {
    const a = document.getElementById('f-mt'); if (a) meal.text = a.value;
    const q = document.getElementById('f-mq'); if (q) meal.q = q.value;
    const rn = document.getElementById('rc-n'); if (rn) { meal.rc = { name: rn.value, serving: val('rc-s') || 'serving', n: val('rc-c') || '1', text: val('rc-t') }; }
  }
  function saveSkin(d) { d.skinStep = d.skinStep || {}; d.skinStep[skinFlow.kind] = skinFlow.i; save(); }
  function closeSheet() { $sheet.innerHTML = ''; }
  function alertBox(t) { $sheet.innerHTML = `<div class="sheet-bg" data-act="bgclose"><div class="sheet"><p>${esc(t)}</p><button class="btn primary" style="width:100%" data-act="close">OK</button></div></div>`; }
  const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  const num = id => { const v = parseFloat(val(id)); return isFinite(v) ? v : 0; };

  // ---------- actions ----------
  let reviewEnergy = null;
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act]'); if (!t) return;
    const act = t.dataset.act, v = t.dataset.v;
    if (act === 'bgclose') { if (e.target === t) closeSheet(); return; }
    const c = ctx();
    switch (act) {
      case 'tab': setTab(v); return;
      case 'done': {
        mark(c.key, t.dataset.id, 'done');
        const b = c.blocks.find(x => x.id === t.dataset.id);
        flash = { kind: 'ok', key: c.key, id: t.dataset.id, title: 'Done. Score ' + score(c.key) + '.', text: b && b.kind === 'apps' ? 'Good. Snack and change now. Gym starts 5:30, not 5:35.' : 'Good. Next block starts on time.' };
        break;
      }
      case 'skip': {
        const b = c.blocks.find(x => x.id === t.dataset.id);
        mark(c.key, t.dataset.id, 'skipped');
        const n = skipsThisWeek(c.key);
        const good = b && b.kind === 'trade';
        const txt = b && b.kind === 'apps' ? 'Moved to the Saturday 10:00 AM make-up block. You still owe ' + (15 - Math.min(15, c.d.apps)) + '.' : SKIP[b ? b.kind : 'routine'];
        flash = { kind: good ? 'ok' : 'bad', key: c.key, id: t.dataset.id, title: good ? 'Skipped trading.' : 'Skipped. ' + ordinal(n) + ' skip this week.', text: txt };
        break;
      }
      case 'undo': {
        const d = day(c.key);
        if (d.st[t.dataset.id] === 'skipped') db.owed = db.owed.filter(o => !(o.from === c.key && o.kind === 'apps'));
        mark(c.key, t.dataset.id, null); flash = null; break;
      }
      case 'apps': {
        c.d.apps = Math.max(0, Math.min(15, c.d.apps + Number(v)));
        if (c.d.apps >= 15) { const ab = c.blocks.find(b => b.kind === 'apps'); if (ab) { mark(c.key, ab.id, 'done'); flash = { kind: 'ok', key: c.key, id: ab.id, title: '15 / 15 sent.', text: 'That\'s the standard. Snack and change, gym at 5:30.' }; } }
        save(); break;
      }
      case 'cycle': {
        const k = t.dataset.key, id = t.dataset.id, d = day(k);
        const s = d.st[id];
        mark(k, id, !s ? 'done' : s === 'done' ? 'skipped' : null);
        if (s === 'skipped') db.owed = db.owed.filter(o => !(o.from === k && o.kind === 'apps'));
        save(); break;
      }
      case 'dayoff': todayOffset = v === '0' ? 0 : todayOffset + Number(v); break;
      case 'water': c.d.water = Math.min(c.d.water + 0.25, 10); save(); break;
      case 'meal': { const i = c.d.meals.indexOf(v); if (i >= 0) c.d.meals.splice(i, 1); else c.d.meals.push(v); save(); break; }
      case 'skin': c.d.skin[v] = !c.d.skin[v]; save(); break;
      case 'delfood': {
        const f = c.d.foods.splice(Number(v), 1)[0];
        if (f) {
          if (typeof f.kcal === 'number') { c.d.kcal = Math.max(0, c.d.kcal - f.kcal); c.d.carbs = Math.max(0, c.d.carbs - f.c); c.d.fat = Math.max(0, c.d.fat - f.f); c.d.fiber = Math.max(0, c.d.fiber - f.fib); }
          else c.d.fiber = Math.max(0, c.d.fiber - (f.f || 0));
          c.d.protein = Math.max(0, c.d.protein - (f.p || 0));
        }
        save(); break;
      }
      case 'mtab': readMealInputs(); meal.tab = v; meal.pick = -1; openSheet('meal'); return;
      case 'mcalc': readMealInputs(); meal.items = N.parse(meal.text, db.myFoods); meal.pick = -1; meal.q = ''; openSheet('meal'); return;
      case 'mpick': readMealInputs(); meal.pick = meal.pick === Number(v) ? -1 : Number(v); meal.q = ''; openSheet('meal'); return;
      case 'rpick': return;
      case 'mpickclose': meal.pick = -1; meal.q = ''; openSheet('meal'); return;
      case 'msearch': readMealInputs(); openSheet('meal'); return;
      case 'mswap': { const i = Number(v); meal.items[i] = N.swapFood(meal.items[i], t.dataset.id); meal.pick = -1; meal.q = ''; openSheet('meal'); return; }
      case 'mremove': meal.items.splice(Number(v), 1); meal.pick = -1; openSheet('meal'); return;
      case 'madd': { readMealInputs(); addFoods(c.d, meal.items); save(); meal.items = []; meal.text = ''; closeSheet(); break; }
      case 'mfsave': {
        const name = val('mf-n').trim(); if (!name) return;
        db.myFoods = db.myFoods.filter(x => x.name.toLowerCase() !== name.toLowerCase());
        db.myFoods.push({ name, serving: val('mf-s').trim() || 'serving', g: num('mf-g') || null, kcal: num('mf-k'), p: num('mf-p'), c: num('mf-c'), f: num('mf-f'), fib: num('mf-fb') });
        save(); openSheet('meal'); return;
      }
      case 'mfdel': db.myFoods.splice(Number(v), 1); save(); openSheet('meal'); return;
      case 'rccalc': readMealInputs(); meal.rcItems = N.parse(meal.rc.text, db.myFoods); openSheet('meal'); return;
      case 'rcsave': {
        readMealInputs();
        const n = Number(meal.rc.n) || 1, tt = sumItems(meal.rcItems), name = (meal.rc.name || 'recipe').trim();
        db.myFoods = db.myFoods.filter(x => x.name.toLowerCase() !== name.toLowerCase());
        db.myFoods.push({ name, serving: meal.rc.serving, g: null, kcal: tt.kcal / n, p: tt.p / n, c: tt.c / n, f: tt.f / n, fib: tt.fib / n, recipe: meal.rc.text });
        save(); meal.rcItems = []; meal.tab = 'my'; openSheet('meal'); return;
      }
      case 'sheet': reviewEnergy = c.d.review ? c.d.review.energy : 3; openSheet(v); return;
      case 'close': closeSheet(); break;
      case 'savedump': { const x = val('f-dump').trim(); if (x) { db.dumps.push({ t: Date.now(), text: x }); save(); } closeSheet(); break; }
      case 'deldump': db.dumps.splice(Number(v), 1); save(); openSheet('dump'); return;
      case 'saveweight': {
        const w = num('f-w'); if (!w) return;
        const kg = val('f-wu') === 'lb' ? w * 0.45359237 : w;
        db.weights = db.weights.filter(x => x.date !== c.key); db.weights.push({ date: c.key, kg: Math.round(kg * 100) / 100 });
        db.weights.sort((a, b) => a.date < b.date ? -1 : 1); save(); closeSheet(); break;
      }
      case 'energy': reviewEnergy = Number(v); document.querySelectorAll('#f-en button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); return;
      case 'savereview': { c.d.review = { sleepH: num('f-sl'), energy: reviewEnergy || 3, note: val('f-nt').trim() }; save(); closeSheet(); break; }
      case 'savesettings': {
        Object.assign(db.settings, { protein: num('s-p') || 132, fiber: num('s-f') || 41, water: num('s-w') || 3, goalKg: num('s-g') || 75, startKg: num('s-s') || 66.22, goalDate: val('s-d') || '2027-06-14',
          age: num('s-age') || 24, heightCm: num('s-h') || 175.26, activity: Number(val('s-act')) || 1.55, proteinPerKg: num('s-ppk') || 2.0, fatPct: (num('s-fp') || 25) / 100,
          autoTargets: val('s-auto') !== '0', kcal: num('s-k') || 2917, carbs: num('s-cb') || 415, fat: num('s-ft') || 81 });
        save(); closeSheet(); break;
      }
      case 'retday': { const n = Number(v); const r = (db.settings.retinolDays || [1, 3, 5]).slice(); const i = r.indexOf(n); if (i >= 0) r.splice(i, 1); else r.push(n); db.settings.retinolDays = r.sort(); save(); t.classList.toggle('on'); return; }
      case 'restart': db.startDay = c.key; save(); closeSheet(); break;
      case 'skinopen': { const d = c.d; skinFlow = { kind: v, i: (d.skinStep && d.skinStep[v]) || 0 }; if (d.skin[v]) skinFlow.i = 0; openSheet('skin'); return; }
      case 'skback': skinFlow.i = Math.max(0, skinFlow.i - 1); saveSkin(c.d); openSheet('skin'); return;
      case 'sknext': {
        const d = c.d, k = skinFlow.kind, steps = skinSteps(k, c.key), st = steps[skinFlow.i];
        if (st.wait && !dryInfo(d, k)) { d.dry = d.dry || {}; d.dry[k] = Date.now(); saveSkin(d); openSheet('skin'); return; }
        if (skinFlow.i >= steps.length - 1) {
          d.skin[k] = true; if (d.dry) delete d.dry[k]; if (d.skinStep) delete d.skinStep[k]; save(); closeSheet();
          flash = null; break;
        }
        skinFlow.i++; saveSkin(d); openSheet('skin'); return;
      }
      case 'export': {
        const blob = new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'coach-backup-' + c.key + '.json'; a.click(); return;
      }
    }
    render();
  });
  function ordinal(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); }

  document.getElementById('nav').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab); });
  function setTab(t) { tab = t; if (t !== 'today') todayOffset = 0; render(); window.scrollTo(0, 0); }

  function render() {
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    $app.innerHTML = tab === 'now' ? viewNow() : tab === 'today' ? viewToday() : tab === 'body' ? viewBody() : viewScore();
  }

  // live clock: tick every second, re-render when a block boundary passes
  let lastBlockSig = '';
  setInterval(() => {
    document.querySelectorAll('#dryclock,#drybanner').forEach(el => { el.textContent = dur(Math.max(0, Number(el.dataset.t) - Date.now()) / 1000); });
    if ($sheet.innerHTML) return;
    const c = ctx();
    const sig = c.key + '|' + (c.cur ? c.cur.id : '-');
    if (sig !== lastBlockSig) { lastBlockSig = sig; flash = null; render(); return; }
    if (tab !== 'now') return;
    const el = document.getElementById('clock'); if (!el) return;
    el.textContent = dur((Number(el.dataset.t) - Date.now()) / 1000);
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

  load();
  day(S.appDayKey(new Date()));
  save();
  lastBlockSig = (() => { const c = ctx(); return c.key + '|' + (c.cur ? c.cur.id : '-'); })();
  render();
  ensureFoods().then(() => { if (tab === 'body') render(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
