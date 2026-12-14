/* Coach schedule engine — shared by the app (browser) and the calendar generator (Node).
   All times are minutes from local midnight of the "app day". Values >= 1440 run into the next morning.
   The device / process timezone must be America/Chicago (Dallas). */
(function (root) {
  'use strict';

  const DAY_START = 6 * 60 + 45; // the app day rolls over at 6:45 AM

  function pad(n) { return String(n).padStart(2, '0'); }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fromKey(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
  function addDays(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; }

  // App day for a moment: before 6:45 AM still belongs to the previous day (trading night + sleep).
  function appDayKey(now) {
    const mins = now.getHours() * 60 + now.getMinutes();
    return dateKey(mins < DAY_START ? addDays(now, -1) : now);
  }

  // Night of local day D has a Nifty session if the next IST date is Mon–Fri, i.e. D is Sun–Thu.
  function hasMarketNight(day) { const w = day.getDay(); return w >= 0 && w <= 4; }

  // Minutes after local midnight of `day` at which NSE opens (9:15 AM IST on the next date).
  function marketOpenMin(day) {
    const next = addDays(day, 1);
    const utc = Date.UTC(next.getFullYear(), next.getMonth(), next.getDate(), 3, 45); // 9:15 IST = 03:45 UTC
    const localMidnight = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    return Math.round((utc - localMidnight) / 60000);
  }

  const T = (h, m) => h * 60 + (m || 0);
  const STOP = T(25, 30); // hard stop 1:30 AM by the clock, all year

  function b(id, start, end, title, kind, extra) {
    return Object.assign({ id, start, end, title, kind }, extra || {});
  }

  function workdayCore() {
    return [
      b('wake', T(6, 45), T(7, 30), 'Wake · AM skincare · breakfast', 'routine', { meal: 'Breakfast', skin: 'am' }),
      b('office1', T(7, 30), T(12, 0), 'Office (remote)', 'work'),
      b('lunch', T(12, 0), T(12, 30), 'Lunch', 'meal', { meal: 'Lunch' }),
      b('office2', T(12, 30), T(16, 0), 'Office (remote)', 'work'),
      b('snack', T(16, 0), T(16, 15), 'Snack · break', 'meal', { meal: 'Snack' }),
      b('apps', T(16, 15), T(17, 15), '15 job applications', 'apps'),
      b('pregym', T(17, 15), T(17, 30), 'Pre-gym snack · change', 'meal', { meal: 'Pre-gym snack' }),
      b('gym', T(17, 30), T(18, 45), 'Gym · 75 min', 'gym'),
      b('dinner', T(18, 45), T(19, 15), 'Shower · dinner', 'meal', { meal: 'Dinner' })
    ];
  }

  function tradingNight(day, sleep1Start) {
    const open = marketOpenMin(day);          // 21:45 in CST, 22:45 in CDT
    const prep = open - 30;
    return [
      b('sleep1', sleep1Start, prep, 'Sleep block 1', 'sleep'),
      b('prep', prep, open, 'PM skincare · light meal · market prep', 'routine', { meal: 'Light meal', skin: 'pm' }),
      b('trade', open, STOP, 'Trading · hard stop 1:30 AM', 'trade'),
      b('wind', STOP, STOP + 15, 'Close charts · wind down', 'routine'),
      b('sleep2', STOP + 15, T(30, 45), 'Sleep block 2', 'sleep')
    ];
  }

  function blocksFor(day) {
    const w = day.getDay();
    let list;
    if (w >= 1 && w <= 4) {                    // Mon–Thu: work + gym + trading night
      list = workdayCore().concat(tradingNight(day, T(19, 15)));
    } else if (w === 5) {                      // Fri: work + gym, no market tonight
      list = workdayCore().concat([
        b('banti', T(19, 30), T(21, 30), 'Side project · Banti', 'project'),
        b('skinpm', T(21, 30), T(22, 0), 'PM skincare · light meal', 'routine', { meal: 'Light meal', skin: 'pm' }),
        b('content', T(22, 0), T(23, 0), 'Content · script 1 reel', 'project'),
        b('winddown', T(23, 0), T(23, 30), 'Wind down · no screens', 'routine'),
        b('sleep', T(23, 30), T(31, 30), 'Sleep · 8 h (no market)', 'sleep')
      ]);
    } else if (w === 6) {                      // Sat: no market
      list = [
        b('wake', T(7, 30), T(8, 15), 'Wake · AM skincare · breakfast', 'routine', { meal: 'Breakfast', skin: 'am' }),
        b('makeup', T(10, 0), T(12, 0), 'Make-up block · owed tasks, else side project', 'project'),
        b('lunch', T(12, 0), T(12, 30), 'Lunch', 'meal', { meal: 'Lunch' }),
        b('apps', T(13, 0), T(14, 15), '15 job applications', 'apps'),
        b('content', T(15, 0), T(17, 0), 'Content · shoot + edit', 'project'),
        b('snack', T(17, 0), T(17, 15), 'Snack', 'meal', { meal: 'Snack' }),
        b('free', T(17, 15), T(19, 0), 'Free time · earned', 'free'),
        b('dinner', T(19, 0), T(19, 30), 'Dinner', 'meal', { meal: 'Dinner' }),
        b('skinpm', T(21, 30), T(22, 0), 'PM skincare', 'routine', { skin: 'pm' }),
        b('sleep', T(23, 0), T(32, 0), 'Sleep · 9 h', 'sleep')
      ];
    } else {                                   // Sun: rest day + trading night
      list = [
        b('wake', T(8, 0), T(8, 45), 'Wake · AM skincare · breakfast', 'routine', { meal: 'Breakfast', skin: 'am' }),
        b('banti', T(10, 0), T(12, 0), 'Side project · Banti', 'project'),
        b('lunch', T(12, 0), T(12, 30), 'Lunch', 'meal', { meal: 'Lunch' }),
        b('apps', T(14, 0), T(15, 15), '15 job applications', 'apps'),
        b('weekly', T(16, 0), T(16, 30), 'Weekly review · plan the week', 'routine'),
        b('mealprep', T(16, 30), T(18, 0), 'Meal prep · groceries', 'routine'),
        b('dinner', T(18, 30), T(19, 0), 'Dinner', 'meal', { meal: 'Dinner' })
      ].concat(tradingNight(day, T(19, 15)));
    }
    return list.map(x => Object.assign(x, {
      hours: Math.round((x.end - x.start) / 6) / 10
    }));
  }

  function fmtMin(m) {
    m = ((m % 1440) + 1440) % 1440;
    let h = Math.floor(m / 60), mm = m % 60;
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12; if (h === 0) h = 12;
    return h + ':' + pad(mm) + ' ' + ap;
  }

  function sleepPlanned(blocks) {
    return blocks.filter(x => x.kind === 'sleep').reduce((s, x) => s + (x.end - x.start), 0);
  }

  // Habits that count on a given day.
  function habitsFor(day) {
    const w = day.getDay();
    return {
      gym: w >= 1 && w <= 5,
      apps: true,
      skin: true,
      stop: hasMarketNight(day),
      sleep: true
    };
  }

  const api = { DAY_START, dateKey, fromKey, addDays, appDayKey, hasMarketNight, marketOpenMin,
    blocksFor, fmtMin, sleepPlanned, habitsFor, STOP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CoachSchedule = api;
})(typeof self !== 'undefined' ? self : this);
