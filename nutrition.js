/* Coach nutrition: USDA SR28 food lookup, plain-text meal parser and daily targets.
   Food values: USDA National Nutrient Database for Standard Reference, Release 28 (public domain), per 100 g.
   foods.json rows: [id, name, kcal, protein, carbs, fat, fiber, w1, d1, w2, d2]  (w = grams of household measure d) */
(function (root) {
  'use strict';

  // Everyday names -> USDA SR28 food id. `per` = default serving when no unit is typed: [label, grams].
  // `units` = extra named servings. Serving grams come from the SR28 measures for that food unless marked otherwise.
  const ALIASES = [
    { n: ['egg', 'whole egg', 'raw egg', 'fried egg', 'scrambled egg', 'omelette egg', 'anda'], id: '01123', per: ['large egg', 50], units: { large: 50, 'extra large': 56 } },
    { n: ['boiled egg', 'hard boiled egg', 'hardboiled egg', 'hard-boiled egg'], id: '01129', per: ['large egg', 50] },
    { n: ['egg white', 'egg whites'], id: '01124', per: ['large egg white', 33] },
    { n: ['whole wheat bread', 'wheat bread', 'brown bread', 'whole-wheat bread', 'ww bread'], id: '18075', per: ['slice', 32] },
    { n: ['white bread', 'bread'], id: '18069', per: ['slice', 29] },
    { n: ['multigrain bread', 'multi grain bread', 'multi-grain bread'], id: '28397', per: ['slice', 26] },
    { n: ['roti', 'chapati', 'chapathi', 'phulka', 'plain roti'], id: '28306', per: ['piece (68 g, store-bought size)', 68] },
    { n: ['whole wheat roti', 'whole wheat chapati', 'frozen roti'], id: '28285', per: ['piece', 43] },
    { n: ['naan', 'nan'], id: '28307', per: ['piece', 90] },
    { n: ['whole wheat naan'], id: '28287', per: ['piece', 106] },
    { n: ['rice', 'white rice', 'cooked rice', 'basmati rice', 'basmati', 'chawal'], id: '20045', per: ['cup cooked', 158] },
    { n: ['brown rice'], id: '20037', per: ['cup cooked', 202] },
    { n: ['oats', 'rolled oats', 'dry oats', 'quick oats'], id: '08120', per: ['cup dry', 81] },
    { n: ['oatmeal', 'cooked oats', 'porridge'], id: '08121', per: ['cup cooked', 234] },
    { n: ['milk', 'whole milk', 'full fat milk', 'doodh'], id: '01077', per: ['cup', 244] },
    { n: ['2% milk', 'reduced fat milk', 'low fat milk'], id: '01079', per: ['cup', 244] },
    { n: ['skim milk', 'nonfat milk', 'fat free milk', 'toned milk'], id: '01085', per: ['cup', 245] },
    { n: ['soy milk', 'soymilk'], id: '16139', per: ['cup', 243] },
    { n: ['almond milk', 'unsweetened almond milk'], id: '14091', per: ['cup', 262] },
    { n: ['yogurt', 'yoghurt', 'curd', 'dahi', 'plain yogurt'], id: '01116', per: ['container (6 oz)', 170] },
    { n: ['greek yogurt', 'greek yoghurt'], id: '01256', per: ['container', 170] },
    { n: ['cottage cheese'], id: '01012', per: ['4 oz', 113] },
    { n: ['cheddar', 'cheddar cheese', 'cheese slice', 'cheese'], id: '01270', per: ['slice', 21] },
    { n: ['mozzarella'], id: '01026', per: ['oz', 28.35] },
    { n: ['banana', 'bananas'], id: '09040', per: ['medium banana', 118], src: 'USDA standard medium banana' },
    { n: ['apple'], id: '09003', per: ['medium apple', 182], src: 'USDA standard medium apple' },
    { n: ['orange'], id: '09200', per: ['orange (2-5/8" dia)', 131], src: 'USDA standard orange' },
    { n: ['mango'], id: '09176', per: ['cup pieces', 165] },
    { n: ['grapes', 'grape'], id: '09132', per: ['cup', 151] },
    { n: ['strawberries', 'strawberry'], id: '09316', per: ['cup halves', 152] },
    { n: ['blueberries', 'blueberry'], id: '09050', per: ['cup', 148] },
    { n: ['watermelon'], id: '09326', per: ['cup', 154] },
    { n: ['papaya'], id: '09226', per: ['cup pieces', 145] },
    { n: ['pomegranate'], id: '09286', per: ['half cup arils', 87] },
    { n: ['avocado'], id: '09037', per: ['cup cubes', 150] },
    { n: ['dates', 'date', 'medjool date', 'khajur'], id: '09421', per: ['date, pitted', 24] },
    { n: ['raisins', 'kishmish'], id: '09298', per: ['cup', 145] },
    { n: ['chia seeds', 'chia', 'chia seed'], id: '12006', per: ['oz', 28.35] },
    { n: ['flaxseed', 'flax seeds', 'flaxseeds', 'flax'], id: '12220', per: ['tbsp', 10.3] },
    { n: ['pumpkin seeds'], id: '12014', per: ['oz', 28.35] },
    { n: ['almonds', 'almond', 'badam'], id: '12061', per: ['almond', 1.2], units: { almond: 1.2 }, src: 'USDA: 1 almond = 1.2 g' },
    { n: ['cashews', 'cashew', 'kaju'], id: '12087', per: ['oz', 28.35] },
    { n: ['walnuts', 'walnut'], id: '12155', per: ['cup chopped', 117] },
    { n: ['peanuts', 'peanut', 'groundnuts'], id: '16087', per: ['oz', 28.35] },
    { n: ['peanut butter', 'pb'], id: '16098', per: ['2 tbsp', 32] },
    { n: ['ghee', 'clarified butter'], id: '01003', per: ['tbsp', 12.8] },
    { n: ['butter'], id: '01001', per: ['pat', 5] },
    { n: ['olive oil'], id: '04053', per: ['tbsp', 13.5] },
    { n: ['oil', 'cooking oil', 'vegetable oil', 'soybean oil'], id: '04044', per: ['tbsp', 13.6] },
    { n: ['canola oil'], id: '04582', per: ['tbsp', 14] },
    { n: ['honey'], id: '19296', per: ['tbsp', 21] },
    { n: ['sugar', 'white sugar'], id: '19335', per: ['tsp', 4.2] },
    { n: ['brown sugar'], id: '19334', per: ['tsp', 3] },
    { n: ['dal', 'daal', 'dhal', 'lentils', 'lentil', 'masoor dal', 'toor dal', 'lentil curry'], id: '16070', per: ['cup cooked', 198], note: 'plain boiled lentils, no oil or tadka' },
    { n: ['moong dal', 'mung dal', 'moong', 'mung beans', 'green gram'], id: '16081', per: ['cup cooked', 202] },
    { n: ['chana', 'chickpeas', 'chole', 'garbanzo', 'kabuli chana'], id: '16057', per: ['cup cooked', 164] },
    { n: ['rajma', 'kidney beans'], id: '16028', per: ['cup cooked', 177] },
    { n: ['black beans'], id: '16015', per: ['cup cooked', 172] },
    { n: ['besan', 'gram flour', 'chickpea flour'], id: '16157', per: ['cup', 92] },
    { n: ['atta', 'whole wheat flour', 'wheat flour'], id: '20080', per: ['cup', 120] },
    { n: ['sooji', 'suji', 'rava', 'semolina'], id: '20066', per: ['cup', 167] },
    { n: ['tofu', 'firm tofu'], id: '16126', per: ['half cup', 126] },
    { n: ['chicken', 'chicken breast', 'grilled chicken', 'roast chicken'], id: '05064', per: ['3 oz cooked', 85.05], src: '3 oz = 85.05 g' },
    { n: ['chicken thigh'], id: '05094', per: ['thigh with skin', 137] },
    { n: ['chicken drumstick', 'drumstick'], id: '05074', per: ['drumstick, no bone or skin', 46] },
    { n: ['salmon'], id: '15237', per: ['3 oz cooked', 85] },
    { n: ['tuna', 'canned tuna'], id: '15121', per: ['oz', 28.35] },
    { n: ['shrimp', 'prawns', 'prawn'], id: '15271', per: ['3 oz', 85] },
    { n: ['tilapia', 'fish'], id: '15262', per: ['fillet', 87] },
    { n: ['ground beef', 'beef patty'], id: '23568', per: ['patty', 77] },
    { n: ['potato', 'potatoes', 'aloo', 'boiled potato'], id: '11365', per: ['potato (2-1/2" dia)', 136] },
    { n: ['baked potato'], id: '11674', per: ['large potato', 299] },
    { n: ['sweet potato'], id: '11508', per: ['large', 180] },
    { n: ['spinach', 'palak'], id: '11457', per: ['cup raw', 30] },
    { n: ['broccoli'], id: '11090', per: ['cup chopped', 91] },
    { n: ['onion', 'onions'], id: '11282', per: ['cup chopped', 160] },
    { n: ['tomato', 'tomatoes'], id: '11529', per: ['cup chopped', 180] },
    { n: ['cucumber'], id: '11205', per: ['cucumber (8-1/4")', 301] },
    { n: ['carrot', 'carrots'], id: '11124', per: ['cup chopped', 128] },
    { n: ['green peas', 'peas', 'matar'], id: '11305', per: ['cup cooked', 160] },
    { n: ['okra', 'bhindi'], id: '11279', per: ['half cup cooked', 80] },
    { n: ['cauliflower', 'gobi'], id: '11135', per: ['cup chopped', 107] },
    { n: ['cabbage'], id: '11109', per: ['cup chopped', 89] },
    { n: ['mushrooms', 'mushroom'], id: '11260', per: ['cup', 70] },
    { n: ['corn', 'sweet corn', 'corn on the cob'], id: '11168', per: ['medium ear', 103] },
    { n: ['lettuce', 'romaine'], id: '11251', per: ['cup shredded', 47] },
    { n: ['quinoa'], id: '20137', per: ['cup cooked', 185] },
    { n: ['pasta', 'spaghetti', 'noodles'], id: '20121', per: ['cup cooked', 124] },
    { n: ['tortilla', 'flour tortilla'], id: '18970', per: ['tortilla', 49] },
    { n: ['corn tortilla'], id: '18449', per: ['tortilla', 26] },
    { n: ['bagel'], id: '18001', per: ['bagel', 99] },
    { n: ['hummus'], id: '16158', per: ['tbsp', 15] },
    { n: ['dark chocolate'], id: '19904', per: ['oz', 28.35] },
    { n: ['orange juice', 'oj'], id: '09206', per: ['cup', 248] },
    { n: ['whey', 'whey protein', 'protein powder', 'protein shake'], id: '14066', per: ['1/3 cup scoop', 32], note: 'generic whey. Add your brand under My foods for exact values' },
    { n: ['heavy cream', 'cream'], id: '01053', per: ['cup', 238] },
    { n: ['water'], id: '14555', per: ['cup', 237] }
  ];

  const WORDNUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, half: 0.5, quarter: 0.25, dozen: 12 };
  const UNICODE_FRAC = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
  const MASS = { g: 1, gm: 1, gms: 1, gram: 1, grams: 1, gr: 1, kg: 1000, kgs: 1000, kilo: 1000, oz: 28.3495, ounce: 28.3495, ounces: 28.3495, lb: 453.592, lbs: 453.592, pound: 453.592, pounds: 453.592 };
  const VOL = { cup: 1, cups: 1, glass: 1, glasses: 1, bowl: 1, bowls: 1, katori: 1, katoris: 1, tbsp: 1 / 16, tablespoon: 1 / 16, tablespoons: 1 / 16, tbs: 1 / 16, tsp: 1 / 48, teaspoon: 1 / 48, teaspoons: 1 / 48, ml: 1 / 236.588, l: 1000 / 236.588, liter: 1000 / 236.588, litre: 1000 / 236.588, 'fl oz': 1 / 8 };
  const VOL_LABEL = { glass: 'glass = 1 cup', glasses: 'glass = 1 cup', bowl: 'bowl = 1 cup', bowls: 'bowl = 1 cup', katori: 'katori = 1 cup', katoris: 'katori = 1 cup' };
  const COUNT = ['slices', 'slice', 'pieces', 'piece', 'pcs', 'pc', 'scoops', 'scoop', 'large', 'medium', 'small', 'containers', 'container', 'cans', 'can', 'bars', 'bar', 'packets', 'packet', 'servings', 'serving', 'fillets', 'fillet', 'patties', 'patty', 'pats', 'pat', 'leaves', 'leaf', 'ears', 'ear', 'thighs', 'thigh', 'breasts', 'breast', 'drumsticks'];

  let FOODS = null, BYID = null, ALIAS_MAP = null;
  function setFoods(rows) {
    FOODS = rows.map(r => ({ id: r[0], name: r[1], kcal: r[2], p: r[3], c: r[4], f: r[5], fib: r[6] || 0, m: [[r[7], r[8]], [r[9], r[10]]].filter(x => x[0]) }));
    BYID = {}; FOODS.forEach(f => { BYID[f.id] = f; f.lc = f.name.toLowerCase(); });
    ALIAS_MAP = {};
    ALIASES.forEach(a => a.n.forEach(n => { ALIAS_MAP[n] = a; }));
  }
  function loaded() { return !!FOODS; }

  const singular = w => w.replace(/(ies)$/, 'y').replace(/(oes|ches|shes|ses)$/, m => m.slice(0, -2)).replace(/([^s])s$/, '$1');
  const norm = s => s.toLowerCase().replace(/[^a-z0-9%\s-]/g, ' ').replace(/\s+/g, ' ').trim();

  // grams per one "unit" of a food measure description, e.g. "2 tbsp" -> 16 g per tbsp
  function measureFor(food, word) {
    for (const [w, d] of food.m) {
      const m = d.toLowerCase().match(/^\s*([\d.\/]+)?\s*(.*)$/);
      const n = m[1] ? Number(m[1]) || 1 : 1;
      if ((' ' + m[2] + ' ').indexOf(' ' + word + ' ') >= 0 || m[2].startsWith(word)) return { g: w / n, label: d };
    }
    return null;
  }
  function cupGrams(food) {
    for (const [w, d] of food.m) {
      const m = d.toLowerCase().match(/^\s*([\d.]+)?\s*(cup|tbsp|tablespoon|tsp|teaspoon|fl oz)\b/);
      if (m) { const n = m[1] ? Number(m[1]) : 1; const f = { cup: 1, tbsp: 1 / 16, tablespoon: 1 / 16, tsp: 1 / 48, teaspoon: 1 / 48, 'fl oz': 1 / 8 }[m[2]]; return w / (n * f); }
    }
    return null;
  }

  function search(q, limit) {
    if (!FOODS) return [];
    const words = norm(q).split(' ').filter(w => w.length > 1).map(singular);
    if (!words.length) return [];
    const scored = [];
    for (const f of FOODS) {
      let s = 0;
      for (const w of words) { const i = f.lc.indexOf(w); if (i < 0) { s = -1; break; } s += i === 0 ? 3 : (f.lc[i - 1] === ' ' || f.lc[i - 1] === ',' ? 2 : 1); }
      if (s < 0) continue;
      if (/\braw\b|cooked|boiled|roasted/.test(f.lc)) s += 0.5;
      if (/babyfood|campbell|kellogg|quaker|general mills|post |usda commodity|restaurant|fast food/.test(f.lc)) s -= 2;
      s -= f.lc.length / 200;
      scored.push([s, f]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    return scored.slice(0, limit || 8).map(x => x[1]);
  }

  // Match a food phrase: custom foods first, then aliases, then USDA search.
  function match(phrase, custom) {
    const p = norm(phrase);
    const tries = [p, p.split(' ').map(singular).join(' ')];
    for (const t of tries) { const c = (custom || []).find(x => norm(x.name) === t || singular(norm(x.name)) === t); if (c) return { kind: 'custom', custom: c }; }
    const wantsRaw = /\b(raw|dry|dried|uncooked)\b/.test(p);
    const okAlias = a => !(wantsRaw && /cooked|boiled/.test(BYID[a.id].lc));
    for (const t of tries) if (ALIAS_MAP[t] && okAlias(ALIAS_MAP[t])) return { kind: 'alias', alias: ALIAS_MAP[t], food: BYID[ALIAS_MAP[t].id] };
    // longest alias contained in the phrase ("homemade whole wheat bread")
    let best = null;
    for (const k in ALIAS_MAP) if ((' ' + tries[1] + ' ').indexOf(' ' + k + ' ') >= 0 || (' ' + p + ' ').indexOf(' ' + k + ' ') >= 0) { if (!best || k.length > best.length) best = k; }
    if (best && okAlias(ALIAS_MAP[best])) return { kind: 'alias', alias: ALIAS_MAP[best], food: BYID[ALIAS_MAP[best].id], loose: true };
    const hits = search(p, 6);
    if (hits.length) return { kind: 'usda', food: hits[0], others: hits, loose: true };
    return null;
  }

  function parseQty(s) {
    s = s.trim();
    let m = s.match(/^(\d+)\s+(\d+)\/(\d+)\s*(.*)$/); if (m) return [Number(m[1]) + m[2] / m[3], m[4]];
    m = s.match(/^(\d+)\/(\d+)\s*(.*)$/); if (m) return [m[1] / m[2], m[3]];
    m = s.match(/^(\d+)?\s*([½¼¾⅓⅔])\s*(.*)$/); if (m) return [(m[1] ? Number(m[1]) : 0) + UNICODE_FRAC[m[2]], m[3]];
    m = s.match(/^(\d*\.?\d+)\s*(.*)$/); if (m) return [Number(m[1]), m[2]];
    m = s.match(/^([a-z]+)\s+(.*)$/i);
    if (m && WORDNUM[m[1].toLowerCase()] !== undefined) {
      let q = WORDNUM[m[1].toLowerCase()], rest = m[2];
      if (/^half\b/i.test(m[1]) === false && /^and a half\s+/i.test(rest)) { q += 0.5; rest = rest.replace(/^and a half\s+/i, ''); }
      if (m[1].toLowerCase() === 'half' && /^(a|an)\s+/i.test(rest)) rest = rest.replace(/^(a|an)\s+/i, '');
      return [q, rest];
    }
    return [null, s];
  }

  function parseUnit(rest) {
    const r = rest.toLowerCase().trim();
    let m = r.match(/^(fl oz)\b\.?\s*(of\s+)?(.*)$/); if (m) return { unit: 'fl oz', kind: 'vol', rest: m[3] };
    m = r.match(/^([a-z]+)\b\.?\s*(of\s+)?(.*)$/);
    if (m) {
      const u = m[1];
      if (MASS[u] !== undefined) return { unit: u, kind: 'mass', rest: m[3] };
      if (VOL[u] !== undefined) return { unit: u, kind: 'vol', rest: m[3] };
      if (COUNT.indexOf(u) >= 0 && m[3]) return { unit: singular(u), kind: 'count', rest: m[3] };
    }
    return { unit: null, kind: null, rest: r.replace(/^of\s+/, '') };
  }

  // Parse one item: "4 eggs", "30g chia seeds", "2 slices whole wheat bread", "1 cup rice"
  function parseItem(text, custom) {
    const raw = text.trim(); if (!raw) return null;
    const [q0, rest0] = parseQty(raw);
    const u = parseUnit(rest0);
    const qty = q0 === null ? 1 : q0;
    const name = u.rest.replace(/\b(cooked|of)\b\s*$/, '').trim() || u.rest;
    const mt = match(name, custom);
    const it = { text: raw, qty, unit: u.unit, name, status: 'ok', note: '' };
    if (!mt) { it.status = 'missing'; it.note = 'Not found. Add it under My foods.'; return it; }
    if (mt.kind === 'custom') {
      const c = mt.custom; it.food = { id: 'my:' + c.name, name: c.name, src: 'My foods' };
      let servings = qty;
      if (u.kind === 'mass') { if (!c.g) { it.status = 'missing'; it.note = 'Add a serving weight in grams to ' + c.name + ' to use grams.'; return it; } servings = qty * MASS[u.unit] / c.g; }
      it.grams = c.g ? Math.round(servings * c.g * 10) / 10 : null;
      it.serving = servings + ' × ' + (c.serving || 'serving');
      ['kcal', 'p', 'c', 'f', 'fib'].forEach(k => { it[k] = (c[k] || 0) * servings; });
      return it;
    }
    const f = mt.food; const a = mt.alias;
    it.food = { id: f.id, name: f.name, src: 'USDA SR28 #' + f.id };
    it.others = mt.others || (mt.loose ? search(name, 6) : null);
    if (mt.kind === 'usda') { it.status = 'check'; it.note = 'Best USDA match. Tap to check.'; }
    else if (mt.loose) { it.status = 'check'; it.note = 'Read "' + name + '" as ' + a.n[0] + '. Tap to check.'; }
    if (a && a.note) it.note = a.note;
    let grams = null, label = '';
    if (u.kind === 'mass') { grams = qty * MASS[u.unit]; label = qty + ' ' + u.unit; }
    else if (u.kind === 'vol') {
      const cg = cupGrams(f);
      if (cg) { grams = qty * VOL[u.unit] * cg; label = qty + ' ' + u.unit + (VOL_LABEL[u.unit] ? ' (' + VOL_LABEL[u.unit] + ')' : ''); }
      else { grams = qty * VOL[u.unit] * 236.588; label = qty + ' ' + u.unit; it.status = 'check'; it.note = 'No USDA cup weight; used 1 ml = 1 g.'; }
    } else if (u.kind === 'count') {
      const g = (a && a.units && a.units[u.unit]) || (a && a.per && a.per[0].indexOf(u.unit) >= 0 && a.per[1]);
      const mm = g ? { g } : measureFor(f, u.unit);
      if (mm) { grams = qty * mm.g; label = qty + ' ' + u.unit; }
      else if (a && a.per) { grams = qty * a.per[1]; label = qty + ' × ' + a.per[0]; it.status = 'check'; it.note = 'Used ' + a.per[0] + ' for "' + u.unit + '".'; }
      else { it.status = 'missing'; it.note = 'No USDA weight for "' + u.unit + '". Type grams instead.'; }
    } else {
      if (a && a.per) { grams = qty * a.per[1]; label = qty + ' × ' + a.per[0]; }
      else if (f.m.length) { const [w, d] = f.m[0]; const n = Number((d.match(/^\s*([\d.]+)/) || [])[1]) || 1; grams = qty * w / n; label = qty + ' × ' + d.replace(/^\s*[\d.]+\s*/, ''); it.status = 'check'; }
      else { it.status = 'missing'; it.note = 'Type an amount in grams, e.g. "150g ' + name + '".'; }
    }
    if (grams !== null) {
      it.grams = Math.round(grams * 10) / 10; it.serving = label;
      const k = it.grams / 100;
      it.kcal = f.kcal * k; it.p = f.p * k; it.c = f.c * k; it.f = f.f * k; it.fib = f.fib * k;
    }
    return it;
  }

  function splitItems(text) {
    return text.split(/\n|,|;|\+|\s&\s|\band\b(?!\s+a\s+half)/i).map(s => s.trim()).filter(Boolean);
  }
  function parse(text, custom) { return splitItems(text).map(t => parseItem(t, custom)).filter(Boolean); }

  // Recompute one parsed item for a different USDA food (picked from the list) keeping its amount.
  function swapFood(it, foodId, custom) {
    const f = BYID[foodId]; if (!f) return it;
    const fake = Object.assign({}, it);
    const k = (it.grams || 100) / 100;
    if (!it.grams) { fake.grams = 100; fake.serving = '100 g'; }
    fake.food = { id: f.id, name: f.name, src: 'USDA SR28 #' + f.id };
    fake.kcal = f.kcal * k; fake.p = f.p * k; fake.c = f.c * k; fake.f = f.f * k; fake.fib = f.fib * k;
    fake.status = 'ok'; fake.note = '';
    return fake;
  }

  // Daily targets: Mifflin–St Jeor BMR × activity + surplus to hit the goal by the goal date.
  function targets(s, weightKg, todayKey) {
    const bmr = 10 * weightKg + 6.25 * s.heightCm - 5 * s.age + (s.sex === 'female' ? -161 : 5);
    const tdee = bmr * s.activity;
    const goal = new Date(s.goalDate + 'T00:00:00');
    const today = new Date(todayKey + 'T00:00:00');
    const weeks = Math.max(1, Math.round((goal - today) / 864e5) / 7);
    const ratePerWeek = (s.goalKg - weightKg) / weeks;           // kg per week needed
    const surplus = ratePerWeek * 7700 / 7;                       // ~7700 kcal per kg of body weight
    const kcal = tdee + surplus;
    const protein = s.proteinPerKg * weightKg;
    const fat = kcal * s.fatPct / 9;
    const carbs = (kcal - protein * 4 - fat * 9) / 4;
    const fiber = 14 * kcal / 1000;
    return { bmr, tdee, ratePerWeek, surplus, kcal, protein, fat, carbs, fiber, weeks };
  }

  const api = { setFoods, loaded, parse, parseItem, search, swapFood, targets, ALIASES, byId: id => BYID && BYID[id] };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CoachNutrition = api;
})(typeof self !== 'undefined' ? self : this);
