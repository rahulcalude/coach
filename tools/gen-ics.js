// Builds reminders.ics from schedule.js. Run with: TZ=America/Chicago node tools/gen-ics.js 2026-12-14 2027-12-31
const S = require('../schedule.js');
const fs = require('fs');
const path = require('path');

const from = S.fromKey(process.argv[2] || S.dateKey(new Date()));
const to = S.fromKey(process.argv[3] || '2027-12-31');

// Which blocks get an alert, and the strict line shown on the phone/watch.
const ALERT = {
  wake: 'AM skincare + breakfast. Now.',
  lunch: 'Lunch. Protein first.',
  snack: 'Snack. Then 15 job applications.',
  apps: '15 job applications. Phone down.',
  pregym: 'Pre-gym snack. Change. Gym in 15.',
  gym: 'GYM. 75 min. Go.',
  dinner: 'Shower + dinner. Then sleep block 1.',
  sleep1: 'Sleep block 1. Lights off.',
  prep: 'PM skincare + light meal. Market prep.',
  trade: 'Market open. Trade the plan. Stop 1:30 AM.',
  wind: 'HARD STOP. Close the charts now.',
  sleep2: 'Sleep. Phone across the room.',
  banti: 'Side project: Banti. One thing.',
  skinpm: 'PM skincare.',
  content: 'Content block.',
  sleep: 'Sleep. Lights off.',
  winddown: 'Wind down. No screens.',
  makeup: 'Make-up block. Owed tasks first.',
  weekly: 'Weekly review. Plan the week.',
  mealprep: 'Meal prep + groceries.'
};
const EARLY = { wind: 10 }; // also warn 10 min before the trading stop

const pad = n => String(n).padStart(2, '0');
function local(d, min) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, min);
  return x.getFullYear() + pad(x.getMonth() + 1) + pad(x.getDate()) + 'T' + pad(x.getHours()) + pad(x.getMinutes()) + '00';
}
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// Collect every alert occurrence, grouped by identical (weekday, block, start, end) — DST changes split groups.
const groups = new Map();
for (let d = from; d <= to; d = S.addDays(d, 1)) {
  for (const b of S.blocksFor(d)) {
    if (!ALERT[b.id]) continue;
    const k = [d.getDay(), b.id, b.start, b.end].join('|');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(new Date(d));
  }
}

const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Coach//Rahul//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Coach', 'X-WR-TIMEZONE:America/Chicago',
  'BEGIN:VTIMEZONE', 'TZID:America/Chicago',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0600', 'TZOFFSETTO:-0500', 'TZNAME:CDT', 'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0600', 'TZNAME:CST', 'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD',
  'END:VTIMEZONE'];
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
let n = 0;
for (const [k, dates] of groups) {
  const [, id, start, end] = k.split('|');
  // split into runs of consecutive weeks
  let run = [dates[0]];
  const runs = [];
  for (let i = 1; i < dates.length; i++) {
    if (Math.round((dates[i] - dates[i - 1]) / 864e5) === 7) run.push(dates[i]); else { runs.push(run); run = [dates[i]]; }
  }
  runs.push(run);
  for (const r of runs) {
    n++;
    const first = r[0], last = r[r.length - 1];
    out.push('BEGIN:VEVENT', 'UID:coach-' + id + '-' + local(first, +start) + '@coach', 'DTSTAMP:' + stamp,
      'DTSTART;TZID=America/Chicago:' + local(first, +start), 'DTEND;TZID=America/Chicago:' + local(first, +end),
      'SUMMARY:' + ALERT[id], 'TRANSP:TRANSPARENT');
    const realDay = new Date(first.getFullYear(), first.getMonth(), first.getDate(), 0, +start).getDay();
    if (r.length > 1) out.push('RRULE:FREQ=WEEKLY;BYDAY=' + BYDAY[realDay] + ';UNTIL=' + local(last, +start).slice(0, 8) + 'T235959');
    out.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + ALERT[id], 'TRIGGER:PT0M', 'END:VALARM');
    if (EARLY[id]) out.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + EARLY[id] + ' min to hard stop. Close positions.', 'TRIGGER:-PT' + EARLY[id] + 'M', 'END:VALARM');
    out.push('END:VEVENT');
  }
}
out.push('END:VCALENDAR');
// fold long lines per RFC 5545
const text = out.map(l => { let s = ''; while (l.length > 74) { s += l.slice(0, 74) + '\r\n '; l = l.slice(74); } return s + l; }).join('\r\n') + '\r\n';
fs.writeFileSync(path.join(__dirname, '..', 'reminders.ics'), text);
console.log('events', n, 'bytes', text.length);
