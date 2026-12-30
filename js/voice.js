// Voice log: say (or type) what you did, and Light files each part under the right tab.
// Everything here runs on the phone with simple word rules: no AI, no network, nothing is sent anywhere.
// parseVoice() turns a sentence into suggestions; applyVoice() saves the ones you keep and returns an undo.
// English and Tagalog/Taglish phrasings are both understood.
import { S, day } from './store.js';
import { today, addDays, uid, clamp, hour } from './util.js';
import { loanStatus } from './core.js';
import { activeHabits, isDone, toggleHabit } from './habits.js';

// ---------- Text helpers ----------
const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
// Tagalog numbers as speech recognizers usually write them (the linker -ng / na is dropped first).
const TL_ONES = { isa: 1, dalawa: 2, tatlo: 3, apat: 4, lima: 5, anim: 6, pito: 7, walo: 8, siyam: 9, sampu: 10 };
const TL_MULT = { daan: 100, raan: 100, libo: 1000 };

/** "two hundred and fifty" → "250", "isang daan" → "100", "1,500" → "1500", "2k" / "2.5k" → "2000" / "2500". */
export function wordsToDigits(text) {
  let s = ` ${text} `.replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/(\d+(?:\.\d+)?)\s?k\b/g, (_, n) => String(Math.round(parseFloat(n) * 1000)));
  // English: a run of number words (with "and" / "a" between them) becomes one number.
  const W = `(?:${[...Object.keys(ONES), ...Object.keys(TENS), 'hundred', 'thousand'].join('|')})`;
  s = s.replace(new RegExp(`\\b(?:a\\s+)?${W}(?:[\\s-]+(?:and\\s+)?${W})*\\b`, 'g'), (run) => {
    const words = run.replace(/-/g, ' ').split(/\s+/).filter((w) => w && w !== 'and');
    if (words[0] === 'a') words[0] = 'one';
    let total = 0, cur = 0;
    for (const w of words) {
      if (w in ONES) cur += ONES[w];
      else if (w in TENS) cur += TENS[w];
      else if (w === 'hundred') cur = (cur || 1) * 100;
      else if (w === 'thousand') { total += (cur || 1) * 1000; cur = 0; }
    }
    return String(total + cur);
  });
  // Tagalog: "isang daan", "limang daan", "dalawang libo", "sampung baso".
  s = s.replace(/\b(isa|dalawa|tatlo|apat|lima|anim|pito|walo|siyam|sampu)(?:ng|\s+na)?(?:\s+(daan|raan|libo))?\b/g,
    (_, n, m) => String(TL_ONES[n] * (m ? TL_MULT[m] : 1)));
  return s.trim();
}

const strip = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Lower-case, numbers as digits, peso signs read as amounts ("P200", "₱200", "php 200"). */
export function normalize(text) {
  let s = strip(text).replace(/[“”"]/g, '').replace(/’/g, "'");
  s = s.replace(/₱\s*/g, ' peso ').replace(/\bphp\s*(?=\d)/g, ' peso ').replace(/\bp(?=\d)/g, ' peso ');
  return wordsToDigits(s).replace(/\s+/g, ' ').trim();
}

// Words that mean the same thing are folded to one root, so "naglakad", "walked" and "walking" all match "walk".
const ROOTS = {
  walk: 'walk walked walking walks lakad naglakad maglakad naglalakad nilakad lumakad',
  run: 'run ran running runs jog jogged jogging takbo tumakbo nagjogging jogging',
  read: 'read reading reads basa nagbasa magbasa binasa nagbabasa book books libro',
  study: 'study studied studying studies aral nagaral magaral nagaaral pagaaral',
  review: 'review reviewed reviewing reviewer reviews nagreview',
  pray: 'pray prayed praying prayer dasal nagdasal',
  meditate: 'meditate meditated meditating meditation',
  exercise: 'exercise exercised exercising workout ehersisyo nagexercise nagehersisyo nagworkout',
  journal: 'journal journaled journaling',
  write: 'write wrote writing written sulat nagsulat',
  code: 'code coded coding programmed programming nagcode',
  brush: 'brush brushed brushing toothbrush sipilyo nagsipilyo magsipilyo',
  teeth: 'teeth tooth ngipin',
  shower: 'shower showered showering bath bathed ligo naligo maligo',
  wash: 'wash washed washing hilamos naghilamos',
  face: 'face mukha hilamos naghilamos',
  floss: 'floss flossed flossing',
  moisturize: 'moisturize moisturized moisturizer lotion',
  deodorant: 'deodorant deo',
  sunscreen: 'sunscreen sunblock',
  groom: 'groom groomed comb combed suklay nagsuklay',
  hair: 'hair buhok',
  water: 'water tubig',
  sleep: 'sleep slept tulog natulog',
  clothes: 'clothes damit',
};
const ROOT_OF = Object.fromEntries(Object.entries(ROOTS).flatMap(([r, ws]) => ws.split(' ').map((w) => [w, r])));
const STOP = new Set(('a an the my i me ko ako to of for in on at and or with from by is was am be did do done just also today now this that it ' +
  'morning evening night before after bed hour hours minute minutes min mins daily day every time session ' +
  'ng sa na nang ang mga si ni kay para at ay din rin lang po yung ung naman ' +
  'get got make made start started stop stopped finish finished finally lose lost save saved keep kept more less ' +
  '2026 2027 2028 goal goals year').split(' '));
const root = (w) => ROOT_OF[w] || ROOT_OF[w.replace(/-/g, '')] || w.replace(/-/g, '').replace(/(ing|ed|es|s)$/, '') || w;
/** Meaningful word roots of a text. */
export const roots = (text) => normalize(text).split(/[^a-z0-9'-]+/).filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w)).map(root).filter((w) => w.length > 1 && !STOP.has(w));

/** How well a named thing (habit, priority, goal, hygiene item) is mentioned in a clause: matched / total roots. */
function overlap(name, clauseRoots) {
  const want = [...new Set(roots(name))];
  if (!want.length) return { hit: 0, ratio: 0 };
  const have = new Set(clauseRoots);
  const hit = want.filter((w) => have.has(w)).length;
  return { hit, ratio: hit / want.length };
}

// ---------- Clauses ----------
const JOIN = /\s*(?:[.;!?\n]+|,|\band then\b|\band also\b|\band\b|\bthen\b|\btapos\b|\bpagkatapos\b|\bat saka\b|\bsaka\b|\bplus\b|\balso\b)\s*/;
/** Split a spoken sentence into clauses. Tagalog "at" (and) splits only before a number or a verb, so "spent 200 at Jollibee" stays whole. */
export function clauses(text) {
  return normalize(text)
    .split(JOIN)
    .flatMap((c) => c.split(/\s+at\s+(?=(?:peso\s+)?\d|nag|mag|um|ako\b|kumain|uminom|naligo|bumili|binili)/))
    .map((c) => c.trim()).filter((c) => /[a-z0-9]/.test(c));
}

// ---------- Numbers in a clause ----------
const DUR = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|oras|minutes?|mins?|m|minuto)\b/;
/** Minutes mentioned in a clause ("for an hour", "45 mins", "1.5 hours", "isang oras", "half an hour"), or 0. */
export function durationOf(c) {
  if (/\b(half an hour|half hour|kalahating oras)\b/.test(c)) return 30;
  if (/\b(an|one|1) hour and a half\b|\b1 and a half hours?\b|\bisang oras at kalahati\b/.test(c)) return 90;
  let mins = 0;
  const re = new RegExp(DUR.source, 'g');
  let m;
  while ((m = re.exec(c))) mins += /^(h|hr|hrs|hour|hours|oras)$/.test(m[2]) ? parseFloat(m[1]) * 60 : parseFloat(m[1]);
  if (!mins && /\b(an|1) hour\b|\bisang oras\b/.test(c)) mins = 60;
  return Math.round(mins);
}
/** Numbers in a clause that are not a length of time, a count of glasses, or a time of day. */
function amountsOf(c) {
  const cleaned = c
    .replace(new RegExp(DUR.source, 'g'), ' ')
    .replace(/\b\d+(?:\.\d+)?\s*(glass(?:es)?|baso|cups?|liters?|litres?|litro|l|bottles?|bote|times?|beses|km|kilometers?|pages?|pahina|steps?|reps?|%|percent|am|pm)\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}\b/g, ' ');
  const peso = /peso\s+(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:pesos?|piso|php)\b/.exec(cleaned);
  if (peso) return [parseFloat(peso[1] || peso[2])];
  return [...cleaned.matchAll(/\b\d+(?:\.\d+)?\b/g)].map((x) => parseFloat(x[0])).filter((n) => n > 0);
}

// ---------- Money ----------
// Keyword → spending category (ids from core.js CATS_OUT). Checked in this order, so "lunch with family" is Family.
const OUT_CATS = [
  ['gambling', /\b(bet|bets|betting|sabong|e-?sabong|casino|lotto|sugal|nagsugal|online games? bet|tong-?its|slots?)\b/],
  ['fastfood', /\b(jollibee|mcdo|mcdonald'?s?|kfc|chowking|burger|burgers|fries|pizza|mang inasal|greenwich|shakey'?s|fast ?food|wendy'?s|popeyes)\b/],
  ['soda', /\b(coke|soda|softdrinks?|soft drinks?|royal|sprite|pepsi|milk ?tea|frappe|energy drink)\b/],
  ['transport', /\b(jeep|jeepney|tricycle|trike|bus|fare|pamasahe|grab|angkas|joyride|taxi|gas|gasoline|gasolina|diesel|toll|parking|van|uv)\b/],
  ['bills', /\b(electric|electricity|kuryente|meralco|batelec|water bill|tubig bill|internet|wifi|wi-fi|pldt|globe|smart|converge|load|rent|upa|renta|bills?)\b/],
  ['health', /\b(medicine|meds|gamot|doctor|doktor|check-?up|clinic|hospital|vitamins?|pharmacy|botika|inhaler|dentist)\b/],
  ['learning', /\b(books?|libro|course|udemy|exam fee|exam|aws|reviewer|tuition|school|seminar|training|certification)\b/],
  ['family', /\b(family|pamilya|mama|mom|mommy|mother|nanay|inay|papa|dad|daddy|father|tatay|itay|sister|brother|kapatid|ate|kuya|bunso|parents|magulang|anak|son|daughter|lola|lolo|tita|tito|girlfriend|gf|jowa)\b/],
  ['shopping', /\b(shopee|lazada|tiktok shop|clothes|shirt|damit|shoes|sapatos|bag|gadget|phone case|groceries|grocery)\b/],
  ['fun', /\b(movie|movies|sine|netflix|spotify|games?|steam|concert|gala|outing|night out|bar|inuman)\b/],
  ['food', /\b(food|pagkain|lunch|breakfast|dinner|supper|snacks?|merienda|meryenda|rice|kanin|ulam|tanghalian|almusal|hapunan|kain|kumain|meal|coffee|kape|bread|tinapay|carinderia|karinderya|baon)\b/],
];
const IN_CATS = [
  ['salary', /\b(salary|sweldo|suweldo|sahod|sumahod|payday|payroll|rush|lecturing|lecturer|bsu|batstateu|wage)\b/],
  ['side', /\b(commission|komisyon|client|freelance|project|capstone|sideline|raket|website|gig|commissioned)\b/],
  ['gift', /\b(gift|regalo|bigay|binigay|pamasko|aguinaldo|ampao|ang ?pao)\b/],
];
const RE_INCOME_STRONG = /\b(got paid|get paid|paid me|binayaran ako|nagbayad sa akin|earned|earn|kumita|kinita|natanggap|nakatanggap|received|receive|salary|sweldo|suweldo|sahod|sumahod|commission|komisyon|income)\b/;
const RE_INCOME_WEAK = /\b(got|nakakuha|binigyan ako|gave me|bigay)\b.*\b(from|galing|mula)\b|\b(binigyan ako|gave me|bigay (?:ni|ng|sa akin)|binigay (?:ni|ng|sa akin)|pinadala|padala)\b/;
const RE_SAVE = /\b(saved|save|saving|savings|nag-?ipon|ipon|inipon|naipon|itinabi|tinabi|deposited|deposit|invested|invest|investment)\b/;
const RE_SPEND = /\b(spent|spend|spending|paid|pay|bought|buy|purchased|purchase|gastos|gumastos|nagastos|ginastos|nagbayad|binayad|binayaran|bayad|bumili|binili|cost|costs|naubos|order(?:ed)?|umorder)\b/;
const RE_LOAN = /(loan|loans|utang|hulog|naghulog|installment|amortization)\b/;
const RE_DONE = /\b(finished|finish|done|completed|complete|tapos|natapos|tinapos|sent|submitted|passed|fixed|deployed|launched|naipasa|nai-?submit|nagawa)\b/;
const RE_PAID_BACK = /\b(paid me back|paid back|bayad sa akin|binayaran ako|ibinalik|binalik)\b/;

/** Open loans whose name appears in the clause ("GLoan", "Maya", "Atomy"). */
function loanIn(c, dir) {
  return (S.loans || []).find((l) => l.dir === dir && !loanStatus(l).done && roots(l.who).some((w) => w.length > 2 && new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(c)));
}
const catOf = (list, c, fallback) => (list.find(([, re]) => re.test(c)) || [fallback])[0];

/** The money part of a clause, or null. `prev` is the previous clause's money type, so "spent 500 on food and 200 on fare" logs both. */
function moneyOf(c, prev) {
  const amts = amountsOf(c);
  if (!amts.length) return null;
  const amount = amts[0];
  const owe = loanIn(c, 'owe'), owed = loanIn(c, 'owed');
  if (owed && RE_PAID_BACK.test(c)) return { type: 'collect', cat: 'collect', amount, loanId: owed.id, who: owed.who };
  if (owe && (RE_SPEND.test(c) || RE_LOAN.test(c))) return { type: 'pay', cat: 'pay', amount, loanId: owe.id, who: owe.who };
  if (RE_INCOME_STRONG.test(c) && !/\b(i paid|nagbayad ako|ako nagbayad)\b/.test(c)) return { type: 'in', cat: catOf(IN_CATS, c, 'otherin'), amount };
  if (RE_SAVE.test(c)) return { type: 'save', cat: /invest/.test(c) ? 'invest' : 'savings', amount };
  const spendCat = catOf(OUT_CATS, c, null);
  if (RE_SPEND.test(c)) return { type: 'out', cat: RE_LOAN.test(c) ? 'payment' : spendCat || 'other', amount };
  if (RE_INCOME_WEAK.test(c)) return { type: 'in', cat: catOf(IN_CATS, c, 'otherin'), amount };
  if (spendCat && !/\b(water|tubig)\b/.test(c)) return { type: 'out', cat: spendCat, amount }; // "200 for lunch"
  if (prev) return { type: prev.type, cat: prev.type === 'out' ? spendCat || 'other' : prev.type === 'in' ? catOf(IN_CATS, c, 'otherin') : prev.cat, amount };
  return null;
}

// ---------- Water, exercise, focus ----------
const RE_WATER = /\b(water|tubig)\b/;
const RE_DRINK = /\b(drank|drink|drinking|had|uminom|umiinom|nainom|ininom|inom|glass(?:es)?|baso|liters?|litres?|litro|bottles?|bote)\b/;
function waterOf(c) {
  if (!RE_WATER.test(c) || /\b(bill|bills|delivery|refill station)\b/.test(c)) return 0;
  if (!RE_DRINK.test(c) && amountsOf(c).length) return 0; // "paid 50 for water" is money, not a glass
  const l = /(\d+(?:\.\d+)?)\s*(liters?|litres?|litro|l)\b/.exec(c);
  if (l) return Math.max(1, Math.round(parseFloat(l[1]) * 4)); // a glass is 250 ml
  const b = /(\d+)\s*(bottles?|bote)\b/.exec(c);
  if (b) return +b[1] * 2;
  const g = /(\d+)\s*(glass(?:es)?|baso|cups?)\b/.exec(c);
  return g ? clamp(+g[1], 1, 20) : 1;
}
const RE_EXERCISE = /\b(walk(?:ed|ing)?|ran|run(?:ning)?|jog(?:ged|ging)?|exercis(?:e|ed|ing)|worked out|work ?out|workout|gym|push-?ups?|squats?|stretch(?:ed|ing)?|yoga|biked?|biking|cycling|swim|swam|swimming|naglakad|lakad|maglakad|tumakbo|takbo|nagjogging|nag-?exercise|nag-?ehersisyo|ehersisyo|nag-?workout|nag-?gym|zumba|basketball|badminton|volleyball|hiit|plank)\b/;
const RE_FOCUS = /\b(work(?:ed)? on|working on|worked|coded|coding|code|programmed|programming|built|building|build|develop(?:ed|ing)?|studied|study(?:ing)?|reviewed|review(?:ing)?|deep work|focus(?:ed)?|wrote|writing|nag-?code|nagtrabaho|trabaho|nag-?aral|nagaaral|aral|gumawa|ginawa|nagsulat|debug(?:ged|ging)?|designed|designing|prepared|lesson plan|slides)\b/;
function focusLabel(c) {
  const bare = c.replace(new RegExp(DUR.source, 'g'), ' ').replace(/\b(?:half an hour|half hour|kalahating oras|(?:an|a|one|1|isang) (?:hour|oras)(?: and a half)?)\b/g, ' ').replace(/\s+(?:for|nang|ng)\s*$/, '').trim();
  const m = /\b(?:on|sa)\s+(?:the\s+|my\s+|ang\s+)?(.+?)(?:\s+(?:for|ng|nang|mga|about|around)\b|$)/.exec(bare);
  const t = (m ? m[1] : bare.replace(/\b(i|ako|for|nang|ng)\b/g, '')).replace(/\s+/g, ' ').trim();
  return t.slice(0, 60);
}

// ---------- Parse ----------
/**
 * Turn what you said into suggestions. Each one: { key, kind, ic, label, qty?, unit?, ... }.
 * kind: 'money' | 'water' | 'habit' | 'exercise' | 'focus' | 'prio' | 'hyg' | 'goal'.
 * Nothing is saved here. `k` is today's day key; "yesterday" / "kahapon" in a clause moves it back a day.
 */
export function parseVoice(text, { k = today(), h = hour() } = {}) {
  const out = [], seen = new Set();
  const push = (it) => { if (seen.has(it.key)) return; seen.add(it.key); out.push(it); };
  const habits = activeHabits();
  const d0 = S.days[k] || {};
  const prios = (d0.morning?.priorities || []).map((p, i) => ({ ...p, i })).filter((p) => p.t?.trim() && !p.done);
  const goals = (S.profile?.goals || []).map((g, i) => ({ ...g, i })).filter((g) => g.t?.trim() && g.p < 100);
  const hygLists = ['hygAM', 'hygPM'].map((l) => [l, S.settings[l] || []]);
  let prevMoney = null;
  const unmatched = [];

  clauses(text).forEach((c, ci) => {
    const dk = /\b(yesterday|kahapon)\b/.test(c) ? addDays(k, -1) : k;
    const cr = roots(c);
    const before = out.length;
    const money = moneyOf(c, prevMoney);
    prevMoney = money;
    if (money) push({ key: `money${ci}`, kind: 'money', ic: '💰', dk, ...money, qty: money.amount, note: c.slice(0, 80) });

    const glasses = money ? 0 : waterOf(c);
    if (glasses) push({ key: `water${ci}`, kind: 'water', ic: '💧', dk, qty: glasses, unit: 'glasses' });

    // Habits: the best-matching habit you haven't ticked yet that day.
    let best = null;
    for (const hb of habits) {
      const o = overlap(hb.name, cr);
      if (o.hit && (!best || o.hit > best.o.hit || (o.hit === best.o.hit && o.ratio > best.o.ratio))) best = { hb, o };
    }
    if (best && !money) push({ key: `habit:${best.hb.id}:${dk}`, kind: 'habit', ic: best.hb.ic || '✅', dk, id: best.hb.id, name: best.hb.name, done: isDone(best.hb, dk) });

    const mins = money ? 0 : durationOf(c);
    if (mins && RE_EXERCISE.test(c)) push({ key: `exercise${ci}`, kind: 'exercise', ic: '🏃', dk, qty: mins, unit: 'min' });
    else if (mins && RE_FOCUS.test(c)) push({ key: `focus${ci}`, kind: 'focus', ic: '🧠', dk, qty: mins, unit: 'min', label: focusLabel(c) });

    // Today's top priorities, hygiene, goals.
    if (dk === k && !money) {
      for (const p of prios) {
        const o = overlap(p.t, cr);
        // Working on a priority isn't finishing it, so it starts unticked unless you said it's done.
        if (o.hit && o.ratio >= 0.5) push({ key: `prio:${p.i}`, kind: 'prio', ic: '🎯', dk, i: p.i, name: p.t, on: RE_DONE.test(c) });
      }
      for (const [l, items] of (h < 15 ? hygLists : [...hygLists].reverse())) {
        for (const it of items) {
          const o = overlap(it, cr);
          if (o.hit && o.ratio >= 0.5 && !out.some((x) => x.kind === 'hyg' && x.name === it)) push({ key: `hyg:${l}:${it}`, kind: 'hyg', ic: '🪥', dk, list: l, name: it, done: !!d0[l]?.[it] });
        }
      }
    }
    if (!money) {
      for (const g of goals) {
        const want = roots(g.t);
        const hit = want.filter((w) => cr.includes(w)).length;
        if (hit && hit / want.length >= 0.34) push({ key: `goal:${g.i}`, kind: 'goal', ic: '🎯', i: g.i, name: g.t, from: g.p, qty: 5, unit: '%' });
      }
    }
    if (out.length === before) unmatched.push(c);
  });
  // Already ticked? Leave it off rather than suggest it twice.
  return { items: out.filter((it) => !it.done).map((it) => ({ on: true, ...it })), unmatched };
}

// ---------- Save ----------
/** Save one suggestion (with its possibly edited qty). Returns an undo function. */
export function applyItem(it) {
  const k = it.dk || today();
  const qty = Math.max(0, Number(it.qty) || 0);
  switch (it.kind) {
    case 'money': {
      if (!(qty > 0)) return () => {};
      const tx = { id: uid(), date: k, type: it.type, amount: qty, cat: it.cat, note: it.note || '', ...(it.loanId ? { loanId: it.loanId } : {}), voice: 1 };
      S.tx.push(tx);
      return () => { const i = S.tx.findIndex((t) => t.id === tx.id); if (i >= 0) S.tx.splice(i, 1); };
    }
    case 'water': { const d = day(k); d.water = (d.water || 0) + qty; return () => { d.water = Math.max(0, (d.water || 0) - qty); }; }
    case 'exercise': { const d = day(k); d.exercise = (d.exercise || 0) + qty; return () => { d.exercise = Math.max(0, (d.exercise || 0) - qty); }; }
    case 'focus': {
      if (!(qty > 0)) return () => {};
      const d = day(k), entry = { date: k, mins: qty, label: it.label || '', full: true, voice: 1 };
      d.deepWork = (d.deepWork || 0) + qty; S.focusLog.push(entry);
      return () => { d.deepWork = Math.max(0, (d.deepWork || 0) - qty); const i = S.focusLog.indexOf(entry); if (i >= 0) S.focusLog.splice(i, 1); };
    }
    case 'habit': {
      const hb = activeHabits().find((x) => x.id === it.id);
      if (!hb || isDone(hb, k)) return () => {};
      toggleHabit(it.id, k, true);
      return () => toggleHabit(it.id, k, false);
    }
    case 'prio': {
      const p = S.days[k]?.morning?.priorities?.[it.i];
      if (!p || p.done) return () => {};
      p.done = true;
      return () => { p.done = false; };
    }
    case 'hyg': {
      const d = day(k);
      if (d[it.list][it.name]) return () => {};
      d[it.list][it.name] = true;
      return () => { delete d[it.list][it.name]; };
    }
    case 'goal': {
      const g = S.profile?.goals?.[it.i];
      if (!g) return () => {};
      const old = g.p;
      g.p = clamp(old + qty);
      return () => { g.p = old; };
    }
    default: return () => {};
  }
}

/** Save the entry to the voice log and file the chosen suggestions. Returns an undo for all of it. */
export function applyVoice(text, items, k = today()) {
  const undos = items.map(applyItem);
  if (!Array.isArray(S.voiceLog)) S.voiceLog = [];
  const entry = { id: uid(), date: k, at: Date.now(), text: String(text || '').trim(), filed: items.map((it) => it.kind) };
  S.voiceLog.push(entry);
  if (S.voiceLog.length > 1000) S.voiceLog.splice(0, S.voiceLog.length - 1000);
  return () => {
    for (const u of undos.reverse()) u();
    const i = S.voiceLog.indexOf(entry); if (i >= 0) S.voiceLog.splice(i, 1);
  };
}
export const voiceLogOn = (k = today()) => (S.voiceLog || []).filter((e) => e.date === k);

// ---------- Listening (browser / Android app) ----------
/**
 * How this device can turn speech into text:
 * 'native'  = the Light Android app: the phone's own speech recognizer, offline when its offline speech pack is installed
 * 'browser' = the browser's speech recognition (Chrome sends audio to Google unless it has an on-device pack)
 * 'none'    = no built-in mic here; the keyboard's own mic button still works in the text box
 */
export function micKind() {
  if (typeof window === 'undefined') return 'none';
  if (window.LightNative) { // the Android app: its WebView has no working speech API of its own
    try { return window.LightNative.canListen?.() ? 'native' : 'none'; } catch { return 'none'; }
  }
  return window.SpeechRecognition || window.webkitSpeechRecognition ? 'browser' : 'none';
}
const speechLang = (lang) => (lang === 'tl' ? 'fil-PH' : 'en-PH');
const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;

/** Can the browser recognize speech on the device (no internet)? 'available' | 'downloadable' | 'unavailable' | 'unknown'. */
export async function onDeviceStatus(lang) {
  const R = SR(); if (!R) return 'unavailable';
  const l = speechLang(lang);
  try {
    if (typeof R.available === 'function') {
      const st = await R.available({ langs: [l], processLocally: true });
      return st === 'downloading' ? 'downloadable' : st;
    }
    if (typeof R.availableOnDevice === 'function') return await R.availableOnDevice(l);
  } catch { /* not supported */ }
  return 'unknown';
}
/** Ask the browser to download its offline speech pack for this language (only when you tap the button). */
export async function installOnDevice(lang) {
  const R = SR(); if (!R) return false;
  const l = speechLang(lang);
  try {
    if (typeof R.install === 'function') return !!(await R.install({ langs: [l], processLocally: true }));
    if (typeof R.installOnDevice === 'function') return !!(await R.installOnDevice(l));
  } catch { /* not supported */ }
  return false;
}

let active = null;
/**
 * Listen once. onText(text, final) gets the words as they come; onEnd(error?) when it stops.
 * Errors: 'offline' (needs internet here), 'denied' (no mic permission), 'nospeech', 'unsupported', 'busy'.
 */
export async function listen(lang, { onText, onEnd }) {
  stopListening();
  const kind = micKind();
  if (kind === 'native') {
    const handler = (e) => { window.removeEventListener('lightnative-voice', handler); active = null; const t = e.detail; if (t) onText(t, true); onEnd(t ? null : 'nospeech'); };
    window.addEventListener('lightnative-voice', handler);
    active = { stop: () => window.removeEventListener('lightnative-voice', handler) };
    try { window.LightNative.listen(speechLang(lang)); } catch { handler({ detail: '' }); }
    return;
  }
  const R = SR();
  if (!R) { onEnd('unsupported'); return; }
  const r = new R();
  r.lang = speechLang(lang);
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  const local = await onDeviceStatus(lang);
  if (local === 'available') {
    try { if ('processLocally' in r) r.processLocally = true; else r.mode = 'ondevice-only'; } catch { /* ignore */ }
  } else if (typeof navigator !== 'undefined' && navigator.onLine === false) { onEnd('offline'); return; }
  let finalText = '', err = null;
  r.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += (finalText ? ' ' : '') + t.trim(); else interim += t;
    }
    onText((finalText + (interim ? ' ' + interim : '')).trim(), !interim);
  };
  r.onerror = (e) => {
    err = { network: 'offline', 'not-allowed': 'denied', 'service-not-allowed': 'denied', 'no-speech': 'nospeech', 'language-not-supported': 'unsupported', aborted: null }[e.error] ?? 'unsupported';
  };
  r.onend = () => { active = null; onEnd(err); };
  active = r;
  try { r.start(); } catch { active = null; onEnd('busy'); }
}
export function stopListening() {
  try { active?.stop?.(); } catch { /* already stopped */ }
  active = null;
}
export const isListening = () => !!active;
