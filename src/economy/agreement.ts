/**
 * The space agreement between Udyogpur City Center Authority and a startup. The database stores a
 * frozen snapshot of the facts (written by its booking function, so they cannot be faked); this
 * file turns a snapshot into readable English or Bangla text.
 */
import { districtById, plotById } from '../config/cityPlan';
import { COIN, type Space } from './catalog';
import { dhakaToday } from './time';

export interface AgreementSnapshot {
  /** UCC-2026-000123 */
  no: string;
  kind: 'new' | 'renewal';
  startup: string;
  founder: string;
  plot: string;
  space: Space;
  /** How many floors the building had when it was signed (agreements from before types have no count: two). */
  floors?: number;
  months: number;
  /** First day (inclusive) and the day it ends (exclusive), 'YYYY-MM-DD', Dhaka. */
  starts: string;
  ends: string;
  rent: number;
  deposit: number;
  total: number;
  signedName: string;
  /** ISO time stamp. */
  signedAt: string;
  version: 1;
}

type L = 'en' | 'bn';

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export const bnDigits = (s: string): string => s.replace(/[0-9]/g, (d) => BN_DIGITS[+d]);
const n = (v: number, l: L) => (l === 'bn' ? bnDigits(v.toLocaleString('en-IN')) : v.toLocaleString('en-US'));
const coins = (v: number, l: L) => `${n(v, l)} ${l === 'bn' ? COIN.bn : COIN.en}`;

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_BN = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
export function longDate(day: string, l: L): string {
  const [y, m, d] = day.split('-').map(Number);
  return l === 'bn' ? `${bnDigits(String(d))} ${MONTHS_BN[m - 1]} ${bnDigits(String(y))}` : `${d} ${MONTHS_EN[m - 1]} ${y}`;
}

const FLOOR_EN = ['ground', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth'];
const FLOOR_BN = ['নিচতলা', 'দোতলা', 'তিনতলা', 'চারতলা', 'পাঁচতলা', 'ছয়তলা', 'সাততলা', 'আটতলা', 'নয়তলা', 'দশতলা', 'এগারোতলা', 'বারোতলা', 'তেরোতলা', 'চৌদ্দতলা', 'পনেরোতলা'];
/** "the ground floor" / "নিচতলা", "the third floor" / "চারতলা" … for floor 0 to 14. */
export const floorText = (n: number, l: L): string => (l === 'bn' ? FLOOR_BN[n] : `the ${FLOOR_EN[n]} floor`);
/** What a booked space is called: a floor, or the whole building (with its number of floors). */
export function spaceText(s: Space, floors: number, l: L): string {
  if (s === 'whole') return l === 'bn' ? `পুরো ভবন (${bnDigits(String(floors))} তলা)` : `the whole building (${floors} ${floors === 1 ? 'floor' : 'floors'})`;
  // Agreements signed before floors had numbers say 'ground' and 'first'.
  const legacy = (s as string) === 'ground' ? 0 : (s as string) === 'first' ? 1 : null;
  return floorText(legacy ?? Number(s.slice(6)), l);
}

export const AUTHORITY = { en: 'Udyogpur City Center Authority', bn: 'উদ্যোগপুর সিটি সেন্টার কর্তৃপক্ষ' } as const;

export interface RenderedAgreement {
  title: string;
  intro: string;
  rows: [string, string][];
  clauses: string[];
  signature: string;
}

export function renderAgreement(a: AgreementSnapshot, l: L): RenderedAgreement {
  const bn = l === 'bn';
  const p = plotById(a.plot);
  const dist = p ? districtById(p.district) : null;
  const place = `${bn ? 'প্লট' : 'Plot'} ${a.plot}${dist ? `, ${bn ? dist.bn : dist.en}` : ''}`;
  const months = bn ? `${n(a.months, l)} মাস` : `${a.months} month${a.months === 1 ? '' : 's'}`;
  const signedDay = longDate(dhakaToday(Date.parse(a.signedAt)), l);
  const rows: [string, string][] = bn
    ? [
        ['চুক্তি নম্বর', a.no],
        ['ধরন', a.kind === 'renewal' ? 'নবায়ন' : 'নতুন'],
        ['প্রথম পক্ষ', AUTHORITY.bn],
        ['দ্বিতীয় পক্ষ', `${a.startup} (প্রতিষ্ঠাতা: ${a.founder})`],
        ['জায়গা', `${place} — ${spaceText(a.space, a.floors ?? 2, l)}`],
        ['মেয়াদ', `${months}: ${longDate(a.starts, l)} থেকে ${longDate(a.ends, l)} পর্যন্ত`],
        ['মাসিক ভাড়া', coins(a.rent, l)],
        ['জামানত', coins(a.deposit, l)],
        ['মোট পরিশোধ', coins(a.total, l)],
      ]
    : [
        ['Agreement no.', a.no],
        ['Type', a.kind === 'renewal' ? 'Renewal' : 'New'],
        ['First party', AUTHORITY.en],
        ['Second party', `${a.startup} (founder: ${a.founder})`],
        ['Space', `${place} — ${spaceText(a.space, a.floors ?? 2, l)}`],
        ['Term', `${months}: from ${longDate(a.starts, l)} until ${longDate(a.ends, l)}`],
        ['Rent per month', coins(a.rent, l)],
        ['Deposit', coins(a.deposit, l)],
        ['Total paid', coins(a.total, l)],
      ];
  const clauses = bn
    ? [
        `ব্যবহার: দ্বিতীয় পক্ষ এই জায়গা শুধু "${a.startup}"-এর কাজে ব্যবহার করবে।`,
        'সাবলেট নয়: জায়গাটি অন্য কাউকে ভাড়া বা হস্তান্তর করা যাবে না।',
        `ভাড়া: পুরো মেয়াদের ভাড়া (${coins(a.rent * a.months, l)}) আর জামানত চুক্তির সময়েই উদ্যোগ কয়েনে অগ্রিম পরিশোধ করা হয়েছে।`,
        `মেয়াদ শেষ: ${longDate(a.ends, l)} তারিখে চুক্তি আপনা থেকে শেষ হবে এবং জায়গাটি আবার সবার জন্য খালি হবে।`,
        'নবায়ন: মেয়াদ শেষ হওয়ার আগে দ্বিতীয় পক্ষ সিটি সেন্টারের বুকিং অফিস থেকে নতুন মেয়াদের ভাড়া দিয়ে নবায়ন করতে পারবে।',
        'আগে শেষ করা: দ্বিতীয় পক্ষ যেকোনো সময় চুক্তি শেষ করতে পারবে; জামানত ফেরত পাবে, তবে দেওয়া ভাড়া ফেরত হবে না।',
        'জামানত: চুক্তি শেষ হলে পুরো জামানত দ্বিতীয় পক্ষের ওয়ালেটে ফেরত যাবে।',
        'আচরণ: শহরের অন্য বাসিন্দা ও দর্শনার্থীদের প্রতি সম্মানজনক আচরণ করতে হবে; আপত্তিকর নাম বা লেখা সরিয়ে দেওয়া হতে পারে।',
        'বিরোধ: কোনো বিরোধ সিটি সেন্টার কর্তৃপক্ষ মীমাংসা করবে, আর তার সিদ্ধান্তই চূড়ান্ত।',
        'এটি উদ্যোগপুর শহরের ভেতরের একটি চুক্তি। উদ্যোগ কয়েন খেলার কয়েন, আসল টাকা নয়; এটি কোনো আইনি চুক্তি নয়।',
      ]
    : [
        `Use: the second party will use the space only for the work of "${a.startup}".`,
        'No subletting: the space may not be rented or handed to anyone else.',
        `Rent: rent for the whole term (${coins(a.rent * a.months, l)}) and the deposit are paid upfront in Udyog Coin when this agreement is signed.`,
        `End: the agreement ends by itself on ${longDate(a.ends, l)} and the space becomes free for everyone again.`,
        'Renewal: before it ends, the second party may renew at the City Center booking office by paying rent for a new term.',
        'Ending early: the second party may end the agreement at any time; the deposit comes back, rent already paid does not.',
        'Deposit: when the agreement ends, the full deposit goes back to the second party\'s wallet.',
        'Conduct: treat other residents and visitors with respect; offensive names or text may be removed.',
        'Disputes: any dispute is settled by the City Center Authority, whose decision is final.',
        'This is an agreement inside the city of Udyogpur. Udyog Coin is a play coin, not real money; this is not a legal contract.',
      ];
  return {
    title: bn ? 'জায়গা ভাড়ার চুক্তি' : 'Space agreement',
    intro: bn
      ? `এই চুক্তি ${signedDay} তারিখে ${AUTHORITY.bn} এবং ${a.startup}-এর মধ্যে সম্পাদিত হলো।`
      : `This agreement is made on ${signedDay} between ${AUTHORITY.en} and ${a.startup}.`,
    rows,
    clauses,
    signature: bn ? `স্বাক্ষর (দ্বিতীয় পক্ষ): ${a.signedName} · ${signedDay}` : `Signed (second party): ${a.signedName} · ${signedDay}`,
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The agreement body as HTML (rows, clauses, signature), for the panel and the printable page. */
export function agreementBodyHtml(a: AgreementSnapshot, l: L): string {
  const r = renderAgreement(a, l);
  return (
    `<h2>${esc(r.title)}</h2><p class="ag-intro">${esc(r.intro)}</p>` +
    `<table class="ag-rows">${r.rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>` +
    `<ol class="ag-clauses">${r.clauses.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>` +
    `<p class="ag-sign">${esc(r.signature)}</p>`
  );
}

/** A standalone page (download or print). */
export function agreementPage(a: AgreementSnapshot, l: L): string {
  return `<!DOCTYPE html><html lang="${l}"><head><meta charset="utf-8"><title>${esc(a.no)}</title><style>
body{font:15px/1.55 system-ui,"Noto Sans Bengali",sans-serif;max-width:720px;margin:40px auto;padding:0 24px;color:#1b2230}
h1{font-size:20px;margin:0}h2{font-size:18px}.seal{color:#5b6b7f;font-size:13px}
table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border-bottom:1px solid #dde3ea;padding:6px 8px;text-align:left;vertical-align:top}th{width:34%;color:#5b6b7f;font-weight:600}
li{margin:4px 0}.ag-sign{margin-top:24px;font-weight:600}
</style></head><body><h1>${esc(l === 'bn' ? AUTHORITY.bn : AUTHORITY.en)}</h1><div class="seal">Udyogpur · উদ্যোগপুর</div>${agreementBodyHtml(a, l)}</body></html>`;
}
