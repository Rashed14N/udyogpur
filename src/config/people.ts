/**
 * The people of Udyogpur: 50 characters who walk and stand around the city,
 * plus the looks a visitor can pick for themself.
 *
 * Every one of them is FICTIONAL. They are modelled on the kinds of people who go
 * viral in Bangladesh (street-food sellers, tea-stall singers, vloggers, cricket fans),
 * and on scientists and billionaire founders, but no real person is depicted: a real
 * face and made-up words in a game would misrepresent someone who never agreed to it.
 * To add or change someone, edit PEOPLE below; placement is worked out by placePeople().
 */
import { STREET } from './dimensions';
import { FRONTAGES, type DistrictId, type Frontage } from './cityPlan';
import { mulberry32 } from '../textures/procedural';
import { PARK, SEATS } from './park';

export type Category = 'viral' | 'scientist' | 'billionaire';
export type Outfit = 'tshirt' | 'shirt' | 'panjabi' | 'lungi' | 'saree' | 'salwar' | 'suit' | 'labcoat' | 'jersey' | 'hoodie';
export type HairStyle = 'short' | 'buzz' | 'curly' | 'long' | 'bun' | 'bald';
export type Headwear = 'none' | 'hijab' | 'tupi' | 'cap';
export type Prop = 'none' | 'phone' | 'mic' | 'book' | 'tray' | 'cup' | 'flute' | 'tablet';
export type Gesture = 'none' | 'phone' | 'vlog' | 'sing' | 'dance' | 'cheer' | 'talk' | 'read' | 'serve' | 'flute' | 'wave' | 'point' | 'think';

export interface Look {
  sex: 'm' | 'f';
  /** Standing height, metres. */
  h: number;
  /** Width factor (0.85 slim … 1.25 broad). */
  build: number;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  beard: 'none' | 'stubble' | 'full';
  outfit: Outfit;
  /** Shirt / kameez / blouse / jacket colour. */
  top: string;
  /** Trousers / lungi / saree colour. */
  bottom: string;
  /** Dupatta, saree pallu, tie or gamchha; none when omitted. */
  accent?: string;
  head: Headwear;
  headColor?: string;
  glasses: boolean;
  prop: Prop;
}

/** Where someone spends their day: Main Street, the Main Avenue beyond it, the park, or a district's avenue. */
export type Spot = 'main' | 'avenue' | 'park' | Exclude<DistrictId, 'center'>;

export interface Person {
  id: string;
  en: string;
  bn: string;
  category: Category;
  roleEn: string;
  roleBn: string;
  /** What they say when you talk to them. */
  lineEn: string;
  lineBn: string;
  look: Look;
  spot: Spot;
  /** Sitting happens only on the park benches. */
  mode: 'walk' | 'stand' | 'sit';
  gesture: Gesture;
}

// Skin and hair palettes.
const SKIN = ['#efc8a3', '#dfab7c', '#c98f5f', '#b2784b', '#93603a', '#734429'] as const;
const BLACK = '#17110d';
const DARK = '#2c1d14';
const GREY = '#8e8a85';
const WHITE = '#dcd8d1';
const HENNA = '#6e2c18';

type LookIn = Partial<Look> & Pick<Look, 'sex' | 'outfit' | 'top' | 'bottom'>;
const look = (l: LookIn): Look => ({
  h: l.sex === 'm' ? 1.7 : 1.58,
  build: 1,
  skin: SKIN[2],
  hair: BLACK,
  hairStyle: l.sex === 'm' ? 'short' : 'long',
  beard: 'none',
  head: 'none',
  glasses: false,
  prop: 'none',
  ...l,
});

type Act = { spot: Spot; mode: Person['mode']; gesture?: Gesture };
const P = (id: string, en: string, bn: string, category: Category, role: [string, string], line: [string, string], l: LookIn, act: Act): Person => ({
  id,
  en,
  bn,
  category,
  roleEn: role[0],
  roleBn: role[1],
  lineEn: line[0],
  lineBn: line[1],
  look: look(l),
  spot: act.spot,
  mode: act.mode,
  gesture: act.gesture ?? 'none',
});

export const PEOPLE: readonly Person[] = [
  // ------------------------------------------------------------- viral (34) ---
  P('rafiq', 'Rafiq "Fuchka King"', 'রফিক "ফুচকা কিং"', 'viral',
    ['Fuchka seller · his spicy-challenge videos went viral', 'ফুচকা বিক্রেতা · তাঁর ঝাল-চ্যালেঞ্জের ভিডিও ভাইরাল'],
    ['One fuchka? Less spicy or extra spicy?', 'একটা ফুচকা খাবেন? ঝাল কম না বেশি?'],
    { sex: 'm', outfit: 'lungi', top: '#e8e2d0', bottom: '#2f5d8a', accent: '#c0392b', skin: SKIN[4], beard: 'stubble', prop: 'tray', build: 1.1 }, { spot: 'main', mode: 'stand', gesture: 'serve' }),
  P('tania', 'Tania Akter', 'তানিয়া আক্তার', 'viral',
    ['Food vlogger · 2 million followers', 'ফুড ভ্লগার · ২০ লাখ ফলোয়ার'],
    ['Friends, you have to try this jhalmuri!', 'বন্ধুরা, এই ঝালমুড়িটা অবশ্যই ট্রাই করো!'],
    { sex: 'f', outfit: 'salwar', top: '#f2a65a', bottom: '#f5efe6', accent: '#d35d6e', skin: SKIN[1], prop: 'phone' }, { spot: 'main', mode: 'walk', gesture: 'vlog' }),
  P('babul', 'Babul Mia', 'বাবুল মিয়া', 'viral',
    ['Tea-stall singer · one song at a cha dokan made him famous', 'চায়ের দোকানের গায়ক · একটা গানেই বিখ্যাত'],
    ['Will you hear a song with your tea?', 'চা খেতে খেতে একটা গান শুনবেন?'],
    { sex: 'm', outfit: 'lungi', top: '#f4f1e8', bottom: '#3c6e47', accent: '#d9534f', skin: SKIN[4], hair: GREY, beard: 'full', h: 1.65, prop: 'cup' }, { spot: 'main', mode: 'stand', gesture: 'sing' }),
  P('shuvo', 'Shuvo Rahman', 'শুভ রহমান', 'viral',
    ['Rickshaw artist · his painting reels have millions of views', 'রিকশা আর্টিস্ট · তাঁর আঁকার রিল লাখ লাখ বার দেখা'],
    ['Every rickshaw tells a story.', 'প্রতিটা রিকশা একটা গল্প বলে।'],
    { sex: 'm', outfit: 'tshirt', top: '#f6c344', bottom: '#3b3f4a', skin: SKIN[3], hair: DARK, hairStyle: 'curly' }, { spot: 'main', mode: 'walk' }),
  P('mim', 'Mim Chowdhury', 'মিম চৌধুরী', 'viral',
    ['Dance-reel creator', 'ডান্স রিল ক্রিয়েটর'],
    ['Seen the new trend? Come, let us dance!', 'নতুন ট্রেন্ডটা দেখেছেন? আসুন, একসাথে নাচি!'],
    { sex: 'f', outfit: 'tshirt', top: '#e84d8a', bottom: '#2b3a67', skin: SKIN[1], hairStyle: 'bun' }, { spot: 'main', mode: 'stand', gesture: 'dance' }),
  P('jahid', 'Jahid "Tiger Fan" Hasan', 'জাহিদ "টাইগার ফ্যান" হাসান', 'viral',
    ['Cricket superfan · famous for his tiger face paint', 'ক্রিকেটের সুপারফ্যান · বাঘের মুখরঙে বিখ্যাত'],
    ['Bangladesh! Bangladesh! We win today!', 'বাংলাদেশ! বাংলাদেশ! আজ আমরাই জিতব!'],
    { sex: 'm', outfit: 'jersey', top: '#0f7a43', bottom: '#1d1d1d', skin: SKIN[3], head: 'cap', headColor: '#c8102e', build: 1.05 }, { spot: 'main', mode: 'stand', gesture: 'cheer' }),
  P('nadia', 'Nadia Islam', 'নাদিয়া ইসলাম', 'viral',
    ['Tech YouTuber · unboxes every new phone', 'টেক ইউটিউবার · প্রতিটা নতুন ফোন আনবক্স করেন'],
    ['Look at the camera on this phone!', 'এই ফোনের ক্যামেরাটা দেখুন!'],
    { sex: 'f', outfit: 'shirt', top: '#4a6fa5', bottom: '#222a35', skin: SKIN[2], glasses: true, prop: 'phone' }, { spot: 'main', mode: 'walk', gesture: 'vlog' }),
  P('kamal', 'Kamal Uddin', 'কামাল উদ্দিন', 'viral',
    ['Farmer · his honest interview about rice prices went viral', 'কৃষক · চালের দাম নিয়ে তাঁর সোজা কথার সাক্ষাৎকার ভাইরাল'],
    ['Talk to the soil and the soil talks back.', 'মাটির সাথে কথা বললে মাটিও কথা বলে।'],
    { sex: 'm', outfit: 'lungi', top: '#d8cfb8', bottom: '#6b4f3a', accent: '#c0392b', skin: SKIN[5], hair: GREY, beard: 'full', head: 'tupi', headColor: '#f2f2ee', h: 1.63, build: 0.92 }, { spot: 'park', mode: 'sit', gesture: 'talk' }),
  P('sumaiya', 'Sumaiya Khan', 'সুমাইয়া খান', 'viral',
    ['Home-cooking channel "Ammur Rannaghor"', 'রান্নার চ্যানেল "আম্মুর রান্নাঘর"'],
    ['Today I will teach biryani. Very easy!', 'আজ বিরিয়ানি শেখাব, একদম সহজ!'],
    { sex: 'f', outfit: 'saree', top: '#8e2c48', bottom: '#d4a017', accent: '#8e2c48', skin: SKIN[2], hairStyle: 'bun', build: 1.12 }, { spot: 'main', mode: 'walk' }),
  P('arif', 'Arif Hossain', 'আরিফ হোসেন', 'viral',
    ['Comedy sketch creator', 'কমেডি স্কেচ ক্রিয়েটর'],
    ['Laughter is the best medicine, brother!', 'হাসিই সেরা ওষুধ, ভাই!'],
    { sex: 'm', outfit: 'shirt', top: '#e07a5f', bottom: '#3d405b', skin: SKIN[2], beard: 'stubble' }, { spot: 'main', mode: 'stand', gesture: 'talk' }),
  P('lipi', 'Lipi Begum ("Nanu")', 'লিপি বেগম ("নানু")', 'viral',
    ['Grandmother whose life advice clips went viral', 'নানু, যাঁর জীবনের উপদেশের ক্লিপ ভাইরাল'],
    ['First you eat, then you work.', 'আগে খাও, তারপর কাজ।'],
    { sex: 'f', outfit: 'saree', top: '#f3f0ea', bottom: '#f3f0ea', accent: '#2e7d4f', skin: SKIN[3], hair: WHITE, hairStyle: 'bun', glasses: true, h: 1.5 }, { spot: 'park', mode: 'sit', gesture: 'talk' }),
  P('rakib', 'Rakib Sarkar', 'রাকিব সরকার', 'viral',
    ['Motorbike travel vlogger · rode all 64 districts', 'মোটরবাইক ট্রাভেল ভ্লগার · ৬৪ জেলা ঘুরেছেন'],
    ['After 64 districts, now Udyogpur!', '৬৪ জেলা ঘুরে এখন উদ্যোগপুর!'],
    { sex: 'm', outfit: 'hoodie', top: '#2d3142', bottom: '#4f5d75', skin: SKIN[3], beard: 'full', head: 'cap', headColor: '#222222', prop: 'phone' }, { spot: 'avenue', mode: 'walk', gesture: 'vlog' }),
  P('farhana', 'Farhana Yasmin', 'ফারহানা ইয়াসমিন', 'viral',
    ['Spoken-word poet', 'কবি, মঞ্চে কবিতা পড়েন'],
    ['I write my poems on the walls of the city.', 'আমি শহরের দেয়ালে কবিতা লিখি।'],
    { sex: 'f', outfit: 'salwar', top: '#264653', bottom: '#e9c46a', accent: '#e76f51', skin: SKIN[3], prop: 'book' }, { spot: 'main', mode: 'walk' }),
  P('sajib', 'Sajib Ahmed', 'সজীব আহমেদ', 'viral',
    ['Street magician', 'রাস্তার জাদুকর'],
    ['Where did this coin go? Tell me!', 'এই কয়েনটা কোথায় গেল বলুন তো?'],
    { sex: 'm', outfit: 'suit', top: '#1c1c24', bottom: '#1c1c24', accent: '#b5172f', skin: SKIN[2], hairStyle: 'buzz' }, { spot: 'main', mode: 'stand', gesture: 'wave' }),
  P('ruma', 'Ruma Das', 'রুমা দাস', 'viral',
    ['Classical dancer · her rooftop dance went viral', 'ক্লাসিক্যাল নৃত্যশিল্পী · ছাদে নাচের ভিডিও ভাইরাল'],
    ['Dance is a prayer for me.', 'নাচ আমার কাছে প্রার্থনা।'],
    { sex: 'f', outfit: 'saree', top: '#c1121f', bottom: '#fdf0d5', accent: '#c1121f', skin: SKIN[2], hairStyle: 'bun' }, { spot: 'avenue', mode: 'stand', gesture: 'dance' }),
  P('tuhin', 'Tuhin "Jhalmuri Bhai"', 'তুহিন "ঝালমুড়ি ভাই"', 'viral',
    ['Jhalmuri seller with the fastest hands in town', 'শহরের সবচেয়ে দ্রুত হাতের ঝালমুড়িওয়ালা'],
    ['Mustard oil, chilli, onion: ready in ten seconds!', 'সরিষার তেল, মরিচ, পেঁয়াজ, দশ সেকেন্ডে রেডি!'],
    { sex: 'm', outfit: 'tshirt', top: '#f1faee', bottom: '#457b9d', accent: '#e63946', skin: SKIN[4], prop: 'tray' }, { spot: 'main', mode: 'stand', gesture: 'serve' }),
  P('ayesha', 'Ayesha Siddika', 'আয়েশা সিদ্দিকা', 'viral',
    ['Modest-fashion creator', 'মডেস্ট ফ্যাশন ক্রিয়েটর'],
    ['Style and comfort can go together.', 'স্টাইল আর আরাম একসাথে চলতে পারে।'],
    { sex: 'f', outfit: 'salwar', top: '#6d597a', bottom: '#eae2b7', head: 'hijab', headColor: '#b56576', skin: SKIN[1], prop: 'phone' }, { spot: 'main', mode: 'walk', gesture: 'phone' }),
  P('mahmud', 'Mahmud Kabir', 'মাহমুদ কবির', 'viral',
    ['Park fitness coach', 'পার্কের ফিটনেস কোচ'],
    ['Come on, twenty push-ups!', 'চলুন, বিশটা পুশ-আপ!'],
    { sex: 'm', outfit: 'tshirt', top: '#ef233c', bottom: '#2b2d42', skin: SKIN[3], hairStyle: 'buzz', build: 1.25, h: 1.76 }, { spot: 'park', mode: 'stand', gesture: 'cheer' }),
  P('popy', 'Popy Akhter', 'পপি আক্তার', 'viral',
    ['Teacher whose one-minute English lessons went viral', 'শিক্ষিকা, যাঁর এক মিনিটের ইংরেজি পাঠ ভাইরাল'],
    ['Say it with me: "Nice to meet you!"', 'আমার সাথে বলুন: "Nice to meet you!"'],
    { sex: 'f', outfit: 'saree', top: '#1d3557', bottom: '#a8dadc', accent: '#1d3557', skin: SKIN[2], glasses: true }, { spot: 'main', mode: 'walk' }),
  P('shahin', 'Shahin Alam', 'শাহীন আলম', 'viral',
    ['Bamboo-flute player on the riverbank', 'নদীর পাড়ের বাঁশিওয়ালা'],
    ['Listen: this is the tune of the Padma.', 'শুনুন, এটা পদ্মার সুর।'],
    { sex: 'm', outfit: 'panjabi', top: '#f4e3b2', bottom: '#f4f1e8', accent: '#bc4b51', skin: SKIN[4], hairStyle: 'long', beard: 'stubble', prop: 'flute' }, { spot: 'park', mode: 'sit', gesture: 'flute' }),
  P('nishat', 'Nishat Tabassum', 'নিশাত তাবাসসুম', 'viral',
    ['Makeup artist · her bridal looks trend every wedding season', 'মেকআপ আর্টিস্ট · বিয়ের মৌসুমে তাঁর লুক ট্রেন্ডে থাকে'],
    ['A little kajal and you are ready!', 'একটু কাজল দিলেই আপনি রেডি!'],
    { sex: 'f', outfit: 'salwar', top: '#ffafcc', bottom: '#cdb4db', accent: '#ffc8dd', skin: SKIN[0] }, { spot: 'main', mode: 'walk', gesture: 'phone' }),
  P('habib', 'Habib the bus helper', 'বাসের হেলপার হাবিব', 'viral',
    ['Bus conductor famous for his sing-song stop calls', 'সুর করে স্টপের নাম ডাকার জন্য বিখ্যাত বাস হেলপার'],
    ['Station, station! Room for one more!', 'স্টেশন, স্টেশন! আর একজন উঠেন!'],
    { sex: 'm', outfit: 'shirt', top: '#8d99ae', bottom: '#2b2d42', skin: SKIN[4], beard: 'stubble', build: 0.9 }, { spot: 'avenue', mode: 'stand', gesture: 'wave' }),
  P('jui', 'Jui Rahman', 'জুঁই রহমান', 'viral',
    ['Book reviewer · one book a day', 'বই রিভিউয়ার · দিনে একটা বই'],
    ['Have you read any Humayun Ahmed?', 'হুমায়ূন আহমেদ পড়েছেন?'],
    { sex: 'f', outfit: 'salwar', top: '#2a9d8f', bottom: '#f4f1de', accent: '#e9c46a', skin: SKIN[2], glasses: true, prop: 'book' }, { spot: 'park', mode: 'sit', gesture: 'read' }),
  P('rasel', 'Rasel Mahmud', 'রাসেল মাহমুদ', 'viral',
    ['Mobile-game streamer', 'মোবাইল গেম স্ট্রিমার'],
    ['One more match, then I sleep!', 'আর একটা ম্যাচ, তারপর ঘুম!'],
    { sex: 'm', outfit: 'hoodie', top: '#3a0ca3', bottom: '#14213d', skin: SKIN[2], hairStyle: 'curly', prop: 'phone', build: 0.92 }, { spot: 'main', mode: 'walk', gesture: 'phone' }),
  P('mitu', 'Mitu Sultana', 'মিতু সুলতানা', 'viral',
    ['Mehendi artist', 'মেহেদি আর্টিস্ট'],
    ['Give me your hand: a flower design?', 'হাতটা দিন, একটা ফুলের নকশা?'],
    { sex: 'f', outfit: 'salwar', top: '#588157', bottom: '#dad7cd', accent: '#a3b18a', skin: SKIN[3], hair: HENNA }, { spot: 'avenue', mode: 'walk' }),
  P('anwar', 'Anwar Chacha', 'আনোয়ার চাচা', 'viral',
    ['Radio repairman · his fix-it videos are loved everywhere', 'রেডিও মেকানিক · তাঁর মেরামতের ভিডিও সবার প্রিয়'],
    ['Nothing is broken forever. Bring it to me.', 'কিছুই চিরকাল নষ্ট থাকে না, আমার কাছে আনেন।'],
    { sex: 'm', outfit: 'panjabi', top: '#e9edc9', bottom: '#f4f1e8', skin: SKIN[3], hair: WHITE, beard: 'full', glasses: true, head: 'tupi', headColor: '#f5f5f0', h: 1.62 }, { spot: 'park', mode: 'sit', gesture: 'talk' }),
  P('shapla', 'Shapla Khatun', 'শাপলা খাতুন', 'viral',
    ['Footballer · her bicycle-kick goal went viral', 'ফুটবলার · তাঁর বাইসাইকেল কিকের গোল ভাইরাল'],
    ['Girls play football too. Watch this!', 'মেয়েরাও ফুটবল খেলে, দেখুন!'],
    { sex: 'f', outfit: 'jersey', top: '#d62828', bottom: '#003049', skin: SKIN[4], hairStyle: 'bun', build: 1.05 }, { spot: 'main', mode: 'walk' }),
  P('ripon', 'Ripon Mondol', 'রিপন মণ্ডল', 'viral',
    ['Kite maker · Shakrain festival star', 'ঘুড়ি কারিগর · সাকরাইন উৎসবের তারকা'],
    ['Look up: that red kite is mine!', 'উপরে দেখুন, ওই লাল ঘুড়িটা আমার!'],
    { sex: 'm', outfit: 'tshirt', top: '#ffb703', bottom: '#023047', skin: SKIN[3], head: 'cap', headColor: '#219ebc' }, { spot: 'sw', mode: 'stand', gesture: 'point' }),
  P('imran', 'Imran "Cha Art"', 'ইমরান "চা আর্ট"', 'viral',
    ['Seven-layer tea maker', 'সাত রঙের চা বানান'],
    ['Seven colours in one cup. Want one?', 'এক কাপে সাত রং, খাবেন?'],
    { sex: 'm', outfit: 'shirt', top: '#f8f9fa', bottom: '#495057', skin: SKIN[3], beard: 'stubble', prop: 'cup' }, { spot: 'main', mode: 'stand', gesture: 'serve' }),
  P('bristi', 'Bristi Paul', 'বৃষ্টি পাল', 'viral',
    ['Baul-song singer', 'বাউল গানের শিল্পী'],
    ['Let me sing you a song of Lalon.', 'আপনাকে লালনের একটা গান শোনাই।'],
    { sex: 'f', outfit: 'saree', top: '#f77f00', bottom: '#fcbf49', accent: '#d62828', skin: SKIN[3], hairStyle: 'long', prop: 'mic' }, { spot: 'park', mode: 'sit', gesture: 'sing' }),
  P('zubair', 'Zubair Hasan', 'জুবায়ের হাসান', 'viral',
    ['Drone photographer · his aerial shots of the delta went viral', 'ড্রোন ফটোগ্রাফার · ব-দ্বীপের আকাশ-ছবি ভাইরাল'],
    ['Press T and see the city the way I do.', 'T চাপুন, আমার মতো উপর থেকে শহরটা দেখুন।'],
    { sex: 'm', outfit: 'hoodie', top: '#606c38', bottom: '#283618', skin: SKIN[2], glasses: true, prop: 'tablet' }, { spot: 'main', mode: 'walk' }),
  P('sharmin', 'Sharmin Sultana', 'শারমিন সুলতানা', 'viral',
    ['Clean-street-food campaigner', 'পরিষ্কার স্ট্রিট ফুডের প্রচারক'],
    ['Clean hands, clean food, healthy city.', 'পরিষ্কার হাত, পরিষ্কার খাবার, সুস্থ শহর।'],
    { sex: 'f', outfit: 'salwar', top: '#219ebc', bottom: '#f1faee', head: 'hijab', headColor: '#023047', skin: SKIN[2] }, { spot: 'main', mode: 'walk' }),
  P('alamgir', 'Alamgir', 'আলমগীর', 'viral',
    ['Rickshaw puller who reads novels between rides', 'রিকশাচালক, দুই খ্যাপের মাঝে উপন্যাস পড়েন'],
    ['A book takes you further than any rickshaw.', 'বই আপনাকে যেকোনো রিকশার চেয়ে দূরে নিয়ে যায়।'],
    { sex: 'm', outfit: 'lungi', top: '#9fb1bc', bottom: '#5c4033', accent: '#e9c46a', skin: SKIN[5], beard: 'stubble', build: 0.88, prop: 'book' }, { spot: 'park', mode: 'sit', gesture: 'read' }),
  P('tasnim', 'Tasnim Ferdous', 'তাসনিম ফেরদৌস', 'viral',
    ['Science-for-kids explainer', 'বাচ্চাদের জন্য বিজ্ঞান বোঝান'],
    ['Why is the sky blue? Ask me!', 'আকাশ নীল কেন? আমাকে জিজ্ঞেস করুন!'],
    { sex: 'f', outfit: 'shirt', top: '#ffd166', bottom: '#073b4c', skin: SKIN[1], hairStyle: 'bun', glasses: true }, { spot: 'park', mode: 'walk' }),

  // --------------------------------------------------------- scientists (8) ---
  P('farzana', 'Dr. Farzana Haque', 'ড. ফারজানা হক', 'scientist',
    ['Climate scientist · studies the rising sea in the delta', 'জলবায়ু বিজ্ঞানী · ব-দ্বীপে সমুদ্রের পানি বাড়া নিয়ে গবেষণা'],
    ['The sea is rising, and we can be ready for it.', 'সমুদ্রের পানি বাড়ছে, আর আমরা তার জন্য প্রস্তুত হতে পারি।'],
    { sex: 'f', outfit: 'labcoat', top: '#f7f7f5', bottom: '#2f3e46', skin: SKIN[2], glasses: true, hairStyle: 'bun', prop: 'tablet' }, { spot: 'main', mode: 'walk' }),
  P('tanvir', 'Dr. Tanvir Ahmed', 'ড. তানভীর আহমেদ', 'scientist',
    ['Rice geneticist · breeds flood-tolerant rice', 'ধানের জিনবিজ্ঞানী · বন্যা-সহনশীল ধান উদ্ভাবক'],
    ['This rice can stay under water for two weeks.', 'এই ধান দুই সপ্তাহ পানির নিচে টিকে থাকে।'],
    { sex: 'm', outfit: 'labcoat', top: '#f7f7f5', bottom: '#3d405b', skin: SKIN[3], glasses: true, beard: 'stubble' }, { spot: 'n', mode: 'stand', gesture: 'think' }),
  P('selina', 'Dr. Selina Rahman', 'ড. সেলিনা রহমান', 'scientist',
    ['Physicist · builds quantum sensors', 'পদার্থবিজ্ঞানী · কোয়ান্টাম সেন্সর বানান'],
    ['One atom can measure the whole Earth\'s pull.', 'একটা পরমাণুই পুরো পৃথিবীর টান মাপতে পারে।'],
    { sex: 'f', outfit: 'labcoat', top: '#f7f7f5', bottom: '#1b263b', skin: SKIN[1], head: 'hijab', headColor: '#415a77' }, { spot: 'n', mode: 'walk' }),
  P('karim', 'Dr. Abdul Karim', 'ড. আব্দুল করিম', 'scientist',
    ['Chemist · turns jute into plastic-free packaging', 'রসায়নবিদ · পাট থেকে প্লাস্টিকমুক্ত প্যাকেট বানান'],
    ['Golden fibre, green planet.', 'সোনালি আঁশ, সবুজ পৃথিবী।'],
    { sex: 'm', outfit: 'panjabi', top: '#d4a373', bottom: '#fefae0', skin: SKIN[4], hair: GREY, beard: 'full', glasses: true, h: 1.66 }, { spot: 'park', mode: 'sit', gesture: 'think' }),
  P('mahbuba', 'Dr. Mahbuba Sultana', 'ড. মাহবুবা সুলতানা', 'scientist',
    ['Vaccine researcher', 'টিকা গবেষক'],
    ['Science saves lives quietly, every single day.', 'বিজ্ঞান প্রতিদিন চুপচাপ জীবন বাঁচায়।'],
    { sex: 'f', outfit: 'labcoat', top: '#f7f7f5', bottom: '#6d6875', skin: SKIN[2], glasses: true }, { spot: 'ne', mode: 'walk' }),
  P('shafiq', 'Dr. Shafiqul Islam', 'ড. শফিকুল ইসলাম', 'scientist',
    ['AI researcher · teaches computers to understand Bangla', 'এআই গবেষক · কম্পিউটারকে বাংলা বোঝাতে শেখান'],
    ['My computer speaks Bangla now. Try it!', 'আমার কম্পিউটার এখন বাংলা বলে, চেষ্টা করে দেখুন!'],
    { sex: 'm', outfit: 'shirt', top: '#5e6472', bottom: '#22223b', skin: SKIN[2], glasses: true, prop: 'tablet' }, { spot: 'main', mode: 'walk' }),
  P('ishrat', 'Dr. Ishrat Jahan', 'ড. ইশরাত জাহান', 'scientist',
    ['Marine biologist · counts the river dolphins of the Sundarbans', 'সামুদ্রিক জীববিজ্ঞানী · সুন্দরবনের ডলফিন গোনেন'],
    ['Last month I counted 46 dolphins!', 'গত মাসে আমি ৪৬টা ডলফিন গুনেছি!'],
    { sex: 'f', outfit: 'shirt', top: '#5fa8d3', bottom: '#1b4965', skin: SKIN[3], head: 'cap', headColor: '#1b4965' }, { spot: 'se', mode: 'stand', gesture: 'point' }),
  P('rezaul', 'Dr. Rezaul Karim', 'ড. রেজাউল করিম', 'scientist',
    ['Astrophysicist · building a student satellite', 'জ্যোতির্বিজ্ঞানী · ছাত্রদের স্যাটেলাইট বানাচ্ছেন'],
    ['Our little satellite goes up next year.', 'আমাদের ছোট্ট স্যাটেলাইট আগামী বছর আকাশে উঠবে।'],
    { sex: 'm', outfit: 'labcoat', top: '#f7f7f5', bottom: '#14213d', skin: SKIN[3], hairStyle: 'bald', beard: 'full', hair: GREY, glasses: true }, { spot: 'w', mode: 'walk' }),

  // -------------------------------------------------------- billionaires (8) ---
  P('mahbub', 'Mahbub Alam Chowdhury', 'মাহবুব আলম চৌধুরী', 'billionaire',
    ['Founder of a garments-to-tech group', 'পোশাক থেকে প্রযুক্তি, এক গ্রুপের প্রতিষ্ঠাতা'],
    ['I started with two sewing machines.', 'আমি শুরু করেছিলাম দুটো সেলাই মেশিন দিয়ে।'],
    { sex: 'm', outfit: 'suit', top: '#2b2d42', bottom: '#2b2d42', accent: '#8d0801', skin: SKIN[2], hair: GREY, h: 1.74, build: 1.15 }, { spot: 'main', mode: 'walk', gesture: 'phone' }),
  P('rokeya', 'Rokeya Kabir', 'রোকেয়া কবির', 'billionaire',
    ['Fintech founder · her mobile wallet has 40 million users', 'ফিনটেক প্রতিষ্ঠাতা · তাঁর মোবাইল ওয়ালেটে ৪ কোটি ব্যবহারকারী'],
    ['Every farmer should have a bank in their pocket.', 'প্রত্যেক কৃষকের পকেটে একটা ব্যাংক থাকা উচিত।'],
    { sex: 'f', outfit: 'saree', top: '#14213d', bottom: '#e5e5e5', accent: '#14213d', skin: SKIN[1], hairStyle: 'bun', glasses: true }, { spot: 'nw', mode: 'walk' }),
  P('jamil', 'Jamil Hossain', 'জামিল হোসেন', 'billionaire',
    ['Ride-share and delivery founder', 'রাইড-শেয়ার আর ডেলিভারির প্রতিষ্ঠাতা'],
    ['A city moves when its people move.', 'মানুষ চললে শহর চলে।'],
    { sex: 'm', outfit: 'shirt', top: '#ffffff', bottom: '#1d3557', skin: SKIN[2], hairStyle: 'short', beard: 'stubble', prop: 'phone' }, { spot: 'main', mode: 'stand', gesture: 'phone' }),
  P('nabila', 'Nabila Rahman', 'নাবিলা রহমান', 'billionaire',
    ['E-commerce founder · started on a Facebook page', 'ই-কমার্স প্রতিষ্ঠাতা · শুরু একটা ফেসবুক পেজ দিয়ে'],
    ['My first shop was one Facebook page.', 'আমার প্রথম দোকান ছিল একটা ফেসবুক পেজ।'],
    { sex: 'f', outfit: 'salwar', top: '#9d0208', bottom: '#ffba08', accent: '#ffba08', skin: SKIN[1], prop: 'phone' }, { spot: 'avenue', mode: 'walk', gesture: 'phone' }),
  P('asif', 'Asif Iqbal', 'আসিফ ইকবাল', 'billionaire',
    ['Solar-energy entrepreneur · lights up off-grid villages', 'সৌরবিদ্যুৎ উদ্যোক্তা · বিদ্যুৎহীন গ্রামে আলো জ্বালান'],
    ['The sun sends no bill.', 'সূর্য কোনো বিল পাঠায় না।'],
    { sex: 'm', outfit: 'panjabi', top: '#1b4332', bottom: '#f4f1e8', skin: SKIN[3], beard: 'full', glasses: true, build: 1.08 }, { spot: 'se', mode: 'walk' }),
  P('shirin', 'Shirin Akhter', 'শিরিন আক্তার', 'billionaire',
    ['Chair of a pharmaceutical group', 'একটা ওষুধ কোম্পানি গ্রুপের চেয়ারপারসন'],
    ['Medicine made here reaches a hundred countries.', 'এখানে বানানো ওষুধ একশো দেশে যায়।'],
    { sex: 'f', outfit: 'saree', top: '#5a189a', bottom: '#e0aaff', accent: '#5a189a', skin: SKIN[2], hair: GREY, hairStyle: 'bun', h: 1.56 }, { spot: 'nw', mode: 'stand', gesture: 'talk' }),
  P('faisal', 'Faisal Karim', 'ফয়সাল করিম', 'billionaire',
    ['Property developer · wants every free plot in Udyogpur', 'আবাসন ব্যবসায়ী · উদ্যোগপুরের সব খালি প্লট চান'],
    ['See those "Build here" signs? I want them all.', '"এখানে ভবন তৈরি করুন" সাইনগুলো দেখছেন? সবগুলো আমি চাই।'],
    { sex: 'm', outfit: 'suit', top: '#3c3c3c', bottom: '#3c3c3c', accent: '#d4af37', skin: SKIN[2], hairStyle: 'short', h: 1.78, build: 1.12 }, { spot: 'main', mode: 'stand', gesture: 'point' }),
  P('tahmina', 'Tahmina Chowdhury', 'তাহমিনা চৌধুরী', 'billionaire',
    ['Venture capitalist · funds young startups', 'ভেঞ্চার ক্যাপিটালিস্ট · নতুন স্টার্টআপে বিনিয়োগ করেন'],
    ['Tell me your startup idea in two minutes.', 'দুই মিনিটে আপনার স্টার্টআপ আইডিয়াটা বলুন।'],
    { sex: 'f', outfit: 'suit', top: '#023e8a', bottom: '#023e8a', skin: SKIN[1], hairStyle: 'long', prop: 'tablet' }, { spot: 'avenue', mode: 'walk' }),
];

/** Looks the visitor can choose for their own character (Settings → Your character). */
export const PLAYER_LOOKS: readonly { id: string; en: string; bn: string; look: Look }[] = [
  { id: 'rafi', en: 'Rafi · panjabi', bn: 'রাফি · পাঞ্জাবি', look: look({ sex: 'm', outfit: 'panjabi', top: '#2a9d8f', bottom: '#f4f1e8', skin: SKIN[2], beard: 'stubble' }) },
  { id: 'anika', en: 'Anika · salwar kameez', bn: 'আনিকা · সালোয়ার কামিজ', look: look({ sex: 'f', outfit: 'salwar', top: '#9b2242', bottom: '#f6e7cb', accent: '#e0a526', skin: SKIN[2] }) },
  { id: 'tanim', en: 'Tanim · hoodie and jeans', bn: 'তানিম · হুডি আর জিন্স', look: look({ sex: 'm', outfit: 'hoodie', top: '#1d3557', bottom: '#3a506b', skin: SKIN[3], hairStyle: 'curly' }) },
  { id: 'priya', en: 'Priya · Boishakh saree', bn: 'প্রিয়া · বৈশাখী শাড়ি', look: look({ sex: 'f', outfit: 'saree', top: '#c1121f', bottom: '#f8f4ec', accent: '#c1121f', skin: SKIN[1], hairStyle: 'bun' }) },
  { id: 'arman', en: 'Arman · founder suit', bn: 'আরমান · ফাউন্ডারের স্যুট', look: look({ sex: 'm', outfit: 'suit', top: '#2f3640', bottom: '#2f3640', accent: '#0a9396', skin: SKIN[3], beard: 'full', glasses: true, h: 1.75 }) },
  { id: 'sadia', en: 'Sadia · hijab and kameez', bn: 'সাদিয়া · হিজাব আর কামিজ', look: look({ sex: 'f', outfit: 'salwar', top: '#4a4e69', bottom: '#f2e9e4', head: 'hijab', headColor: '#9a8c98', skin: SKIN[2] }) },
];

export const playerLook = (id: string): Look => (PLAYER_LOOKS.find((p) => p.id === id) ?? PLAYER_LOOKS[0]).look;

// ---------------------------------------------------------------- placement ---

/** Where someone starts, and the stretch of pavement they walk along (always east–west). */
export interface Placement {
  x: number;
  z: number;
  /** Ground height there. */
  y: number;
  /** Facing (radians, 0 = north / −z). */
  yaw: number;
  /** Walking range along x. */
  x0: number;
  x1: number;
  /** For people sitting in the park: which of SEATS. */
  seat?: number;
}

/** Main Street sidewalk: between the benches (z ≈ 8.4) and the shop fronts (10). */
const MAIN_LANE = 9.25;
/** Avenue pavements: behind the trees and lamps (half + 1.4) and short of the plots. */
const laneOff = (f: Frontage) => Math.min(f.half + 3.2, f.setback - 0.6);
/** The longest east–west pavement of a district (Startup Square: Main Avenue east of Main Street). */
function walkway(d: DistrictId): Frontage {
  const list = FRONTAGES.filter((f) => f.district === d && f.axis === 'ew' && (d !== 'center' || (f.line === 0 && f.a > 0)));
  return list.reduce((a, b) => (b.b - b.a > a.b - a.a ? b : a));
}

export function placePeople(people: readonly Person[] = PEOPLE): Placement[] {
  const rnd = mulberry32(2025);
  const groups = new Map<Spot, number>();
  const centerRow = walkway('center');
  return people.map((p) => {
    const n = groups.get(p.spot) ?? 0;
    groups.set(p.spot, n + 1);
    const side = n % 2 === 0 ? 1 : -1; // alternate sides of the road
    const jitter = (rnd() - 0.5) * 0.5;
    let x: number;
    let lineZ = 0;
    let off: number;
    let lo: number;
    let hi: number;
    let y: number = STREET.CURB_HEIGHT;
    if (p.spot === 'park') {
      y = PARK.y;
      if (p.mode === 'sit') {
        // Spread over different benches: bench (3n mod 17), alternating seats.
        const benches = SEATS.length / 2;
        const seat = SEATS[((n * 3) % benches) * 2 + (n % 2)];
        return { x: seat.x, z: seat.z, y, yaw: seat.yaw, x0: seat.x, x1: seat.x, seat: SEATS.indexOf(seat) };
      }
      if (p.mode === 'stand') {
        const x = -20 + n * 9;
        return { x, z: 52, y, yaw: Math.PI, x0: x, x1: x };
      }
      // Walkers stroll the north walk.
      const x = -30 + n * 7;
      return { x, z: 40, y, yaw: -Math.PI / 2, x0: -44, x1: 44 };
    }
    if (p.spot === 'main') {
      off = MAIN_LANE + jitter * 0.4;
      lo = -STREET.LENGTH / 2 + 4;
      hi = STREET.LENGTH / 2 - 4;
      // Spread along the street; standers keep clear of the two shop doors in the middle.
      x = lo + ((n * 0.618 + 0.13) % 1) * (hi - lo);
      if (p.mode === 'stand' && Math.abs(x) < 14) x = Math.sign(x || 1) * (14 + (n % 5) * 4);
    } else if (p.spot === 'avenue') {
      off = laneOff(centerRow) + jitter;
      const east = n % 4 < 2;
      lo = centerRow.a + 8;
      hi = centerRow.b - 4;
      const d = lo + ((n * 0.37 + 0.05) % 1) * (hi - lo);
      x = east ? d : -d;
      [lo, hi] = east ? [lo, hi] : [-hi, -lo];
    } else {
      const row = walkway(p.spot);
      lineZ = row.line;
      off = laneOff(row) + jitter;
      lo = row.a + 6;
      hi = row.b - 6;
      x = Math.min(hi, Math.max(lo, (row.a + row.b) / 2 + ((n % 3) - 1) * 40 + jitter * 10));
    }
    // Main Avenue east of the street keeps both pavements; elsewhere people keep to the walkway's own side.
    const z = lineZ + (p.spot === 'main' || p.spot === 'avenue' ? side : walkway(p.spot).side) * off;
    // Standers face the road; walkers start facing along it.
    const yaw = p.mode === 'stand' ? (side > 0 ? 0 : Math.PI) : rnd() < 0.5 ? -Math.PI / 2 : Math.PI / 2;
    const span = p.mode === 'walk' ? 14 + rnd() * 22 : 0;
    const x0 = Math.max(lo, x - span);
    const x1 = Math.min(hi, x + span);
    return { x, z, y, yaw, x0, x1 };
  });
}
