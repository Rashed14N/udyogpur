/**
 * English / Bangla UI text. Static page text is tagged with data-i18n="key"
 * (and data-i18n-title for tooltips); code calls t('key', {vars}).
 * Brand and product names stay as written by the brand.
 */

export type Lang = 'en' | 'bn';

const STRINGS = {
  // Loading
  'load.title': ['Building the city block…', 'শহরের ব্লক তৈরি হচ্ছে…'],
  'load.physics': ['Starting the physics engine (Rapier)', 'ফিজিক্স ইঞ্জিন চালু হচ্ছে (Rapier)'],
  'load.renderer': ['Setting up the renderer, sky and lighting', 'রেন্ডারার, আকাশ আর আলো সাজানো হচ্ছে'],
  'load.textures': ['Generating textures', 'টেক্সচার তৈরি হচ্ছে'],
  'load.stores': ['Building the storefronts', 'দোকানগুলো তৈরি হচ্ছে'],
  'load.walker': ['Placing you on the street', 'আপনাকে রাস্তায় নামানো হচ্ছে'],
  'load.ready': ['Ready', 'প্রস্তুত'],
  'load.failed': ['Failed to start: {msg}', 'চালু করা গেল না: {msg}'],
  'load.noWebgl': [
    'This browser has no WebGL2. Update Chrome / Edge / Firefox / Safari, or turn on hardware acceleration in the browser settings.',
    'এই ব্রাউজারে WebGL2 নেই। Chrome / Edge / Firefox / Safari আপডেট করুন, অথবা ব্রাউজারের সেটিংসে hardware acceleration চালু করুন।',
  ],

  // HUD hints
  'hint.walk': ['walk', 'হাঁটা'],
  'hint.sprint': ['sprint', 'দৌড়'],
  'hint.interact': ['interact', 'দেখুন'],
  'hint.click': ['walk there', 'সেখানে যান'],
  'hint.view': ['view', 'ক্যামেরা'],
  'hint.bag': ['bag', 'ব্যাগ'],
  'hint.teleport': ['teleport', 'টেলিপোর্ট'],
  'hint.sound': ['sound', 'সাউন্ড'],
  'hint.menu': ['menu', 'মেনু'],
  'bag': ['Bag', 'ব্যাগ'],
  'bag.tip': ['Open bag (B)', 'ব্যাগ খুলুন (B)'],

  // Menu
  'menu.title': ['Udyogpur', 'উদ্যোগপুর'],
  'menu.city': ['The city of enterprise · storefronts and startup plots', 'উদ্যোগের শহর · দোকান আর স্টার্টআপের প্লট'],
  'menu.lead': [
    'Walk the street, go into the shops, take the stairs, and look at the products up close.',
    'রাস্তায় হাঁটুন, দোকানে ঢুকুন, সিঁড়ি দিয়ে উপরে যান, আর পণ্যগুলো কাছ থেকে দেখুন।',
  ],
  'menu.enter': ['Click to enter', 'ঢুকতে ক্লিক করুন'],
  'menu.enterTouch': ['Tap to enter', 'ঢুকতে ট্যাপ করুন'],
  'menu.install': ['Install as an app', 'অ্যাপ হিসেবে ইনস্টল করুন'],
  'menu.teleport': ['Quick teleport', 'দ্রুত টেলিপোর্ট'],
  'menu.settings': ['Settings', 'সেটিংস'],
  'opt.quality': ['Graphics quality', 'গ্রাফিক্স কোয়ালিটি'],
  'opt.high': ['High — glass refraction, 2K shadows, area lights (strong GPU)', 'হাই — কাচের প্রতিফলন, 2K ছায়া, এরিয়া লাইট (শক্তিশালী GPU)'],
  'opt.medium': ['Medium — 1K shadows, product spotlights (most laptops)', 'মিডিয়াম — 1K ছায়া, পণ্যের স্পটলাইট (বেশিরভাগ ল্যাপটপ)'],
  'opt.low': ['Low — no shadows, 0.8× resolution (any laptop)', 'লো — ছায়া নেই, 0.8× রেজোলিউশন (যেকোনো ল্যাপটপ)'],
  'opt.post': ['Post-processing (bloom + SMAA)', 'পোস্ট-প্রসেসিং (bloom + SMAA)'],
  'opt.bob': ['Head-bob (turn off if it causes discomfort)', 'হাঁটার সময় মাথা দোলা (অস্বস্তি হলে বন্ধ করুন)'],
  'opt.third': ['Third-person camera', 'থার্ড-পারসন ক্যামেরা'],
  'opt.character': ['Your character', 'আপনার চরিত্র'],
  'opt.sens': ['Mouse sensitivity', 'মাউস সেনসিটিভিটি'],
  'opt.clickWalk': ['Click the floor to walk there', 'মেঝেতে ক্লিক করলে সেখানে হেঁটে যাবে'],
  'opt.sound': ['Sound', 'সাউন্ড'],
  'opt.volume': ['Volume', 'ভলিউম'],
  'ctl.arrows': ['/ arrows', '/ অ্যারো কী'],
  'ctl.walk': ['Walk (1.4 m/s)', 'হাঁটা (১.৪ মি/সে)'],
  'ctl.sprint': ['Sprint (3.2 m/s)', 'দৌড় (৩.২ মি/সে)'],
  'ctl.click': ['/ click', '/ ক্লিক'],
  'ctl.inspect': ['Inspect product / hold door', 'পণ্য দেখুন / দরজা খোলা রাখুন'],
  'ctl.clickFloor': ['Click the floor', 'মেঝেতে ক্লিক'],
  'ctl.walkThere': ['Walk there by itself', 'নিজে নিজে সেখানে হেঁটে যাবে'],
  'ctl.bag': ['Open your bag', 'আপনার ব্যাগ খুলুন'],
  'ctl.view': ['First / third person', 'ফার্স্ট / থার্ড পারসন'],
  'ctl.teleport': ['Teleport', 'টেলিপোর্ট'],
  'ctl.mute': ['Sound on / off', 'সাউন্ড চালু / বন্ধ'],
  'ctl.lang': ['English / বাংলা', 'English / বাংলা'],
  'ctl.pause': ['Pause menu', 'পজ মেনু'],

  // Teleports
  'tp.street': ['Street', 'রাস্তা'],
  'tp.storeA': ['Store A', 'দোকান A'],
  'tp.a2': ['A · Floor 2', 'A · দোতলা'],
  'tp.storeB': ['Store B', 'দোকান B'],
  'tp.b2': ['B · Floor 2', 'B · দোতলা'],

  // Toasts
  'toast.teleported': ['Teleported to {place}', '{place}-এ টেলিপোর্ট করা হলো'],
  'toast.lowered': ['Graphics lowered to {q} for smoother movement', 'মসৃণভাবে চলার জন্য গ্রাফিক্স {q}-তে নামানো হলো'],
  'toast.added': ['{name} added to bag · {count}', '{name} ব্যাগে যোগ হলো · {count}'],
  'toast.linkCopied': ['Product link copied: paste it anywhere to share', 'পণ্যের লিংক কপি হয়েছে, যেকোনো জায়গায় পেস্ট করে শেয়ার করুন'],
  'toast.reserved': ['{name} reserved for pick-up at {store} (demo)', '{store}-এ {name} রিজার্ভ করা হলো, দোকান থেকে নিয়ে নিন (ডেমো)'],
  'toast.soundOn': ['Sound on', 'সাউন্ড চালু'],
  'toast.soundOff': ['Sound off', 'সাউন্ড বন্ধ'],
  'toast.lang': ['Language: English', 'ভাষা: বাংলা'],
  'q.high': ['high', 'হাই'],
  'q.medium': ['medium', 'মিডিয়াম'],
  'q.low': ['low', 'লো'],

  // Location
  'loc.building': ['Building {b} · {store} — {floor} · {name}', 'ভবন {b} · {store} — {floor} · {name}'],
  'floor.0': ['Floor 1', 'নিচতলা'],
  'floor.1': ['Floor 2', 'দোতলা'],
  'floor.n': ['Floor {n}', '{n} তলা'],
  'loc.crosswalk': ['Main Street — Crosswalk', 'মেইন স্ট্রিট — জেব্রা ক্রসিং'],
  'loc.road': ['Main Street — Roadway', 'মেইন স্ট্রিট — রাস্তার মাঝখানে'],
  'loc.north': ['Main Street — North Sidewalk', 'মেইন স্ট্রিট — উত্তরের ফুটপাত'],
  'loc.south': ['Main Street — South Sidewalk', 'মেইন স্ট্রিট — দক্ষিণের ফুটপাত'],

  // Prompts
  'prompt.sit': ['[E] Sit on the bench', '[E] বেঞ্চে বসুন'],
  'prompt.stand': ['Sitting · press W to stand up', 'বসে আছেন · উঠতে W চাপুন'],
  'tp.park': ['Park', 'পার্ক'],
  'loc.park': ['{park} — {name}', '{park} — {name} এলাকা'],
  'loc.sitting': ['Sitting on a bench · {park}', 'বেঞ্চে বসে আছেন · {park}'],
  'prompt.talk': ['[E] Talk to {name}', '[E] {name}-এর সাথে কথা বলুন'],
  'npc.viral': ['Viral creator', 'ভাইরাল ক্রিয়েটর'],
  'npc.scientist': ['Scientist', 'বিজ্ঞানী'],
  'npc.billionaire': ['Billionaire', 'বিলিয়নিয়ার'],
  'npc.fictional': ['A fictional character of Udyogpur', 'উদ্যোগপুরের একটি কাল্পনিক চরিত্র'],
  'toast.character': ['You are now {name} · press V to see yourself', 'আপনি এখন {name} · নিজেকে দেখতে V চাপুন'],
  'prompt.inspect': ['[E] Inspect {name}', '[E] {name} দেখুন'],
  'prompt.hold': ['[E] Hold Door Open · {label}', '[E] দরজা খোলা রাখুন · {label}'],
  'prompt.release': ['[E] Release Door · {label}', '[E] দরজা ছেড়ে দিন · {label}'],

  // Inspector
  'insp.drag': ['Drag to rotate · scroll to zoom', 'ঘোরাতে টানুন · জুম করতে স্ক্রল করুন'],
  'insp.visit': ['Visit Store ↗', 'স্টোরের ওয়েবসাইট ↗'],
  'insp.share': ['Copy product link', 'পণ্যের লিংক কপি করুন'],
  'insp.viewBag': ['View bag', 'ব্যাগ দেখুন'],
  'insp.back': ['Back to the store', 'দোকানে ফিরে যান'],
  'insp.add': ['Add to bag · {price}', 'ব্যাগে যোগ করুন · {price}'],
  'insp.preorder': ['Pre-order · {price}', 'প্রি-অর্ডার · {price}'],
  'insp.reserve': ['Reserve in store', 'দোকানে রিজার্ভ করুন'],

  // Bag / checkout
  'cart.title': ['Your bag', 'আপনার ব্যাগ'],
  'cart.checkoutTitle': ['Checkout', 'চেকআউট'],
  'cart.doneTitle': ['Thank you', 'ধন্যবাদ'],
  'cart.back': ['Back', 'ফিরে যান'],
  'cart.empty': ['Your bag is empty. Walk into a store, look at a product and press', 'আপনার ব্যাগ খালি। কোনো দোকানে ঢুকে একটি পণ্যের দিকে তাকিয়ে চাপুন'],
  'cart.subtotal': ['Subtotal', 'সাবটোটাল'],
  'cart.checkout': ['Checkout', 'চেকআউট'],
  'cart.name': ['Full name', 'পুরো নাম'],
  'cart.phone': ['Phone', 'ফোন নম্বর'],
  'cart.address': ['Delivery address', 'ডেলিভারির ঠিকানা'],
  'cart.payment': ['Payment', 'পেমেন্ট'],
  'pay.cod': ['Cash on delivery', 'ক্যাশ অন ডেলিভারি'],
  'pay.bkash': ['bKash (pay on confirmation)', 'বিকাশ (কনফার্মের পর পেমেন্ট)'],
  'pay.nagad': ['Nagad (pay on confirmation)', 'নগদ (কনফার্মের পর পেমেন্ট)'],
  'pay.bkashShort': ['bKash', 'বিকাশ'],
  'pay.nagadShort': ['Nagad', 'নগদ'],
  'cart.demo': [
    'Demo store: no payment is taken and the order is saved in this browser only.',
    'ডেমো স্টোর: কোনো টাকা কাটা হয় না, অর্ডারটি শুধু এই ব্রাউজারে সেভ থাকে।',
  ],
  'cart.total': ['Total', 'মোট'],
  'cart.backToBag': ['Back to bag', 'ব্যাগে ফিরুন'],
  'cart.place': ['Place order', 'অর্ডার করুন'],
  'cart.order': ['Order', 'অর্ডার'],
  'cart.isPlaced': ['is placed.', 'সম্পন্ন হয়েছে।'],
  'cart.summary': ["{items} · {total} · {pay}. We'll call {phone} to confirm.", '{items} · {total} · {pay}। কনফার্ম করতে আমরা {phone} নম্বরে কল করব।'],
  'cart.continue': ['Continue shopping', 'কেনাকাটা চালিয়ে যান'],
  'cart.preorder': ['pre-order', 'প্রি-অর্ডার'],
  'cart.removeOne': ['Remove one', 'একটি কমান'],
  'cart.addOne': ['Add one', 'একটি বাড়ান'],
  'items.one': ['{n} item', '{n}টি পণ্য'],
  'items.many': ['{n} items', '{n}টি পণ্য'],

  // City map, sky view, plots and districts
  'map.btn': ['Map', 'মানচিত্র'],
  'map.tip': ['City map (N)', 'শহরের মানচিত্র (N)'],
  'map.title': ['Udyogpur · 2.4 km × 2.4 km', 'উদ্যোগপুর · ২.৪ কিমি × ২.৪ কিমি'],
  'map.mainStreet': ['Main Street', 'মেইন স্ট্রিট'],
  'map.districts': ['Districts', 'এলাকা'],
  'map.help': ['Drag to move · scroll to zoom · click a plot or any spot', 'টেনে সরান · স্ক্রলে জুম · যেকোনো প্লট বা জায়গায় ক্লিক করুন'],
  'map.you': ['You are here', 'আপনি এখানে'],
  'map.legend.free': ['Free plot', 'খালি প্লট'],
  'map.legend.open': ['Open store', 'খোলা দোকান'],
  'map.legend.road': ['Avenue', 'এভিনিউ'],
  'map.sky': ['Sky view', 'আকাশ থেকে দেখুন'],
  'map.zin': ['Zoom in', 'বড় করুন'],
  'map.zout': ['Zoom out', 'ছোট করুন'],
  'map.me': ['Find me', 'আমাকে খুঁজুন'],
  'sky.btn': ['Sky', 'আকাশ'],
  'sky.tip': ['See the city from the sky (T)', 'আকাশ থেকে শহর দেখুন (T)'],
  'sky.title': ['Udyogpur from the sky', 'আকাশ থেকে উদ্যোগপুর'],
  'sky.help': ['Drag to move · right-drag to turn · scroll to zoom', 'টেনে সরান · ডান বোতাম টেনে ঘোরান · স্ক্রলে জুম'],
  'sky.back': ['Back to the street', 'রাস্তায় ফিরুন'],
  'sky.north': ['North up', 'উত্তর উপরে'],
  'place.plot': ['Plot {id}', 'প্লট {id}'],
  'place.available': ['Available', 'খালি'],
  'place.open': ['Open', 'খোলা'],
  'place.free': ['Your startup could be here', 'এখানে আপনার স্টার্টআপ হতে পারে'],
  'place.size': ['{w} × {d} m', '{w} × {d} মি'],
  'place.freeCount': ['{n} of {total} plots free', '{total}টির মধ্যে {n}টি প্লট খালি'],
  'place.away': ['{dist} away', '{dist} দূরে'],
  'place.go': ['Go here', 'এখানে যান'],
  'place.goStore': ['Go to the store', 'দোকানে যান'],
  'place.rented': ['Rented', 'ভাড়া হয়েছে'],
  'place.floorFree': ['1 floor free', '১টি তলা খালি'],
  'place.rentedNote': ['Rented through the City Center', 'সিটি সেন্টারের মাধ্যমে ভাড়া নেওয়া'],
  'place.bookAt': ['Book it at the City Center (key 7)', 'সিটি সেন্টারে বুক করুন (৭ চাপুন)'],
  'unit.m': ['m', 'মি'],
  'unit.km': ['km', 'কিমি'],
  'toast.enter': ['Entering {name}', '{name}-এ ঢুকলেন'],
  'loc.open': ['{name} — open land', '{name} — খোলা জায়গা'],
  'loc.avenue': ['{road} — {name}', '{road} — {name} এলাকা'],
  'loc.pavement': ['{name} — Pavement', '{name} — ফুটপাত'],
  'loc.plot': ['{name} — Plot {id} · {status}', '{name} — প্লট {id} · {status}'],
  'hint.map': ['map', 'মানচিত্র'],
  'hint.sky': ['sky', 'আকাশ'],
  'ctl.map': ['City map (2.4 km, with plots)', 'শহরের মানচিত্র (২.৪ কিমি, প্লটসহ)'],
  'ctl.sky': ['Sky view', 'আকাশ থেকে দেখা'],

  // Touch
  'touch.run': ['Run', 'দৌড়'],
  // City Center
  'tp.centre': ['City Center', 'সিটি সেন্টার'],
  'tp.admin': ['Admin', 'প্রশাসন'],
  'tp.bank': ['Bank', 'ব্যাংক'],
  'loc.centre': ['{centre} — {floor}', '{centre} — {floor}'],
  'prompt.station': ['Press E — {what}', 'E চাপুন — {what}'],
  'prompt.plotBook': ['Press E — book plot {id} at the City Center', 'E চাপুন — সিটি সেন্টারে প্লট {id} বুক করুন'],
  'toast.plotPicked': ['Plot {id} is ready to book: City Center, 2nd floor (press 7)', 'প্লট {id} বুকিংয়ের জন্য বাছাই হলো: সিটি সেন্টার, তিনতলা (৭ চাপুন)'],
  'toast.liveBooked': ['{name} just rented plot {id}', '{name} এইমাত্র প্লট {id} ভাড়া নিল'],
  'wallet.tip': ['Your Udyog Coin wallet', 'আপনার উদ্যোগ কয়েন ওয়ালেট'],
  'st.register': ['register your startup', 'স্টার্টআপ নিবন্ধন করুন'],
  'st.choose-type': ['choose your building', 'ভবনের ধরন বেছে নিন'],
  'st.design-rooms': ['design your rooms', 'রুম সাজান'],
  'st.balance': ['see your balance', 'ব্যালান্স দেখুন'],
  'st.statement': ['see your statement', 'হিসাব বিবরণী দেখুন'],
  'st.daily': ['collect daily coins', 'দৈনিক কয়েন নিন'],
  'st.furniture': ['buy furniture', 'আসবাবপত্র কিনুন'],
  'st.tech': ['buy tech', 'প্রযুক্তিপণ্য কিনুন'],
  'st.services': ['book a service', 'সেবা বুক করুন'],
  'st.booking': ['book a space', 'জায়গা বুক করুন'],
  'st.agreements': ['your agreements', 'আপনার চুক্তি'],
  'st.lift': ['take the lift', 'লিফটে উঠুন'],
  'cc.offline': ['Booking service is offline', 'বুকিং সেবা এখন বন্ধ'],
  'cc.offlineSub': ['The City Center cannot reach its database right now. The rest of the city works as usual.', 'সিটি সেন্টার এখন তার ডেটাবেসে পৌঁছাতে পারছে না। শহরের বাকি সব আগের মতোই চলছে।'],
  'cc.lift': ['Lift', 'লিফট'],
  'cc.liftSub': ['Choose a floor', 'একটি তলা বেছে নিন'],
  'cc.register': ['Register your startup', 'আপনার স্টার্টআপ নিবন্ধন করুন'],
  'cc.registerSub': ['One startup per visitor. You get welcome coins to start.', 'প্রতি দর্শনার্থীর একটি স্টার্টআপ। শুরুতে স্বাগত কয়েন পাবেন।'],
  'cc.founder': ['Founder', 'প্রতিষ্ঠাতা'],
  'cc.balance': ['Balance', 'ব্যালান্স'],
  'cc.hasSpace': ['Your space: plot {plot}, {space}.', 'আপনার জায়গা: প্লট {plot}, {space}।'],
  'cc.nextBook': ['Next: book a space at the Booking Office (2nd floor, take the lift).', 'এরপর: বুকিং অফিসে জায়গা বুক করুন (তিনতলা, লিফটে উঠুন)।'],
  'cc.nameEn': ['Startup name (English)', 'স্টার্টআপের নাম (ইংরেজি)'],
  'cc.nameBn': ['Startup name in Bangla (optional)', 'স্টার্টআপের নাম বাংলায় (ঐচ্ছিক)'],
  'cc.founderName': ['Founder\'s full name (you sign agreements with it)', 'প্রতিষ্ঠাতার পুরো নাম (এই নামে চুক্তি সই করবেন)'],
  'cc.sector': ['Sector', 'খাত'],
  'cc.colour': ['Brand colour', 'ব্র্যান্ডের রং'],
  'cc.monogram': ['Letters on the sign (1–2)', 'সাইনবোর্ডের অক্ষর (১–২)'],
  'cc.browserNote': ['Your account is kept in this browser. Clearing the browser\'s data loses it.', 'আপনার অ্যাকাউন্ট এই ব্রাউজারে থাকে। ব্রাউজারের ডেটা মুছলে এটি হারিয়ে যাবে।'],
  'cc.registerBtn': ['Register and get {n}', 'নিবন্ধন করুন, পান {n}'],
  'cc.registered': ['{name} is registered. {n} added to your wallet.', '{name} নিবন্ধিত হলো। ওয়ালেটে {n} যোগ হলো।'],
  'cc.registerFirst': ['Register your startup first, at the Registration Hall on the ground floor of the City Center.', 'আগে সিটি সেন্টারের নিচতলার নিবন্ধন হলে আপনার স্টার্টআপ নিবন্ধন করুন।'],
  'bank.balance': ['Your balance', 'আপনার ব্যালান্স'],
  'bank.balanceSub': ['Udyog Coin (UC): the city\'s play coin', 'উদ্যোগ কয়েন (ইউসি): শহরের খেলার কয়েন'],
  'bank.deposit': ['Deposit held', 'জমা থাকা জামানত'],
  'bank.paidUntil': ['Rent paid until', 'ভাড়া দেওয়া আছে'],
  'bank.nextRenewal': ['Next renewal (1 month)', 'পরের নবায়ন (১ মাস)'],
  'bank.noSpace': ['No space booked yet — book one at the City Center, top floor.', 'এখনো কোনো জায়গা বুক করা হয়নি — সিটি সেন্টারের তিনতলায় বুক করুন।'],
  'bank.statement': ['Statement', 'হিসাব বিবরণী'],
  'bank.statementSub': ['Every coin in and out, newest first', 'সব আয় আর খরচ, নতুনটা আগে'],
  'bank.all': ['All', 'সব'],
  'bank.in': ['Money in', 'আয়'],
  'bank.out': ['Money out', 'খরচ'],
  'bank.page': ['Page {n} of {m}', 'পৃষ্ঠা {n} / {m}'],
  'bank.prev': ['← Newer', '← নতুন'],
  'bank.next': ['Older →', 'পুরোনো →'],
  'bank.totals': ['In {in} · out {out}', 'আয় {in} · খরচ {out}'],
  'bank.loading': ['Loading…', 'লোড হচ্ছে…'],
  'bank.daily': ['Daily coins', 'দৈনিক কয়েন'],
  'bank.dailySub': ['Collect free coins once a day', 'দিনে একবার বিনা মূল্যে কয়েন নিন'],
  'admin.choose': ['Choose your building', 'ভবনের ধরন বেছে নিন'],
  'admin.chooseSub': ['30 building types in 6 families, for the plot you rent', 'আপনার ভাড়া করা প্লটের জন্য ৬ পরিবারের ৩০ ধরনের ভবন'],
  'st.type-card': ['look at this model', 'মডেলটি দেখুন'],
  'tc.floors': ['Floors', 'তলা'],
  'tc.footprint': ['Footprint', 'জায়গার মাপ'],
  'tc.fee': ['Building fee (once)', 'ভবনের ফি (একবার)'],
  'tc.mult': ['Rent level', 'ভাড়ার হার'],
  'tc.floorRent': ['One floor, per month', 'এক তলা, মাসে'],
  'tc.wholeRent': ['The whole building, per month', 'পুরো ভবন, মাসে'],
  'tc.note': ['You choose a building type after you rent a plot. Main Street places keep their own shop building.', 'প্লট ভাড়া নেওয়ার পর ভবনের ধরন বেছে নেওয়া যায়। মেইন স্ট্রিটের জায়গার নিজস্ব দোকান-ভবন থাকে।'],
  'tc.free': ['no fee', 'কোনো ফি নেই'],
  'ty.noStartup': ['Register your startup at the City Center first.', 'আগে সিটি সেন্টারে আপনার স্টার্টআপ নিবন্ধন করুন।'],
  'ty.noSpace': ['You need a rented plot first (Main Street places keep their own shop building). Book one at the City Center.', 'আগে একটি প্লট ভাড়া নিতে হবে (মেইন স্ট্রিটের জায়গার নিজস্ব দোকান-ভবন থাকে)। সিটি সেন্টারে বুক করুন।'],
  'ty.locked': ['Another startup is on this plot, so its building type is locked.', 'এই প্লটে আরেকটি স্টার্টআপ আছে, তাই ভবনের ধরন আটকে আছে।'],
  'ty.current': ['Your building now: {name}', 'আপনার ভবন এখন: {name}'],
  'ty.pick': ['Pick a type to see the price.', 'দাম দেখতে একটি ধরন বেছে নিন।'],
  'ty.dis.current': ['your building now', 'এখনকার ভবন'],
  'ty.dis.floors': ['too few floors for your space', 'আপনার তলার জন্য তলা কম'],
  'ty.fee': ['Construction fee', 'নির্মাণ ফি'],
  'ty.depositDiff': ['Deposit difference', 'জামানতের পার্থক্য'],
  'ty.rentDiff': ['Rent difference for {n} months', '{n} মাসের ভাড়ার পার্থক্য'],
  'ty.total': ['Total (minus = coins back)', 'মোট (বিয়োগ = কয়েন ফেরত)'],
  'ty.warn': ['Your floor plans will be cleared and fit-out fees are not refunded. Furniture you bought stays with you.', 'আপনার রুমের নকশা মুছে যাবে এবং সাজসজ্জার ফি ফেরত হয় না। কেনা আসবাব আপনার কাছেই থাকবে।'],
  'ty.confirm': ['Confirm · {n}', 'নিশ্চিত করুন · {n}'],
  'ty.confirmFree': ['Confirm', 'নিশ্চিত করুন'],
  'ty.short': ['You need {n} more coins.', 'আপনার আরও {n} কয়েন দরকার।'],
  'ty.done': ['Your building is now {name}.', 'আপনার ভবন এখন {name}।'],
  'ty.rebuild': ['Your plot has a new building: {name}', 'আপনার প্লটে নতুন ভবন: {name}'],
  'ty.liftHere': ['take the lift', 'লিফটে উঠুন'],
  'ty.stairs': ['Take me to the stairs', 'আমাকে সিঁড়ির কাছে নিন'],
  'place.type': ['{name} · {n} floors', '{name} · {n} তলা'],
  'admin.rooms': ['Design your rooms', 'আপনার রুম সাজান'],
  'admin.roomsSub': ['28 office types × 5 presets (140 layouts) with Entry & Glass Divider', '২৮ ধরনের অফিস × ৫ প্রিসেট (১৪০ লেআউট), এন্ট্রি ও গ্লাস ডিভাইডারসহ'],
  'admin.soon': ['This counter opens in the next update.', 'এই কাউন্টার পরের আপডেটে চালু হবে।'],
  'admin.today': ['For now every rented plot gets the standard two-storey glass building, open plan inside.', 'আপাতত প্রতিটি ভাড়া করা প্লটে সাধারণ দোতলা কাচের ভবন, ভেতরে খোলা জায়গা।'],
  'admin.toBooking': ['Book a space at the City Center', 'সিটি সেন্টারে জায়গা বুক করুন'],
  'op.category': ['Office type (28)', 'অফিসের ধরন (২৮)'],
  'op.current': ['Selected preset: {name}', 'নির্বাচিত প্রিসেট: {name}'],
  'op.floor.wood': ['Wood floor', 'কাঠের ফ্লোর'],
  'op.floor.tile': ['Tile floor', 'টাইলস ফ্লোর'],
  'op.stands': ['{n} photo stands', '{n} ফটো স্ট্যান্ড'],
  'op.divided': ['Entry + Glass Divider', 'এন্ট্রি + গ্লাস ডিভাইডার'],
  'op.apply': ['Select preset', 'প্রিসেট বেছে নিন'],
  'op.selected': ['Selected', 'নির্বাচিত'],
  'op.applied': ['Saved office preset: {name}', 'অফিস প্রিসেট সেভ হয়েছে: {name}'],
  'op.openStudio': ['Open 3D Office Studio', '৩ডি অফিস স্টুডিও খুলুন'],
  'op.studioNote': ['No 3D products placed — upload your place photo onto the display stands inside the 3D Office Studio.', 'কোনো ৩ডি প্রোডাক্ট নেই — ৩ডি অফিস স্টুডিওতে গিয়ে স্ট্যান্ডে আপনার জায়গার ছবি আপলোড করুন।'],
  'cc.dailyBtn': ['Collect today\'s {n}', 'আজকের {n} নিন'],
  'cc.dailyClaimed': ['Today\'s coins collected — come back tomorrow', 'আজকের কয়েন নেওয়া হয়েছে — কাল আবার আসুন'],
  'cc.dailyDone': ['{n} added.', '{n} যোগ হলো।'],
  'cc.when': ['Date', 'তারিখ'],
  'cc.what': ['What', 'বিবরণ'],
  'cc.after': ['Balance', 'ব্যালান্স'],
  'cc.playCoin': ['Udyog Coin is a play coin: it cannot be bought, sold or turned into money.', 'উদ্যোগ কয়েন খেলার কয়েন: এটি কেনা, বেচা বা টাকায় বদলানো যায় না।'],
  'cc.kind.welcome': ['Welcome bonus', 'স্বাগত বোনাস'],
  'cc.kind.daily': ['Daily coins', 'দৈনিক কয়েন'],
  'cc.kind.rent': ['Rent', 'ভাড়া'],
  'cc.kind.deposit': ['Deposit', 'জামানত'],
  'cc.kind.refund': ['Deposit back', 'জামানত ফেরত'],
  'cc.kind.buy': ['Market', 'মার্কেট'],
  'cc.kind.service': ['Service', 'সেবা'],
  'cc.kind.build': ['Construction', 'নির্মাণ'],
  'cc.market': ['Business Market', 'বিজনেস মার্কেট'],
  'cc.marketSub': ['Furniture and tech are delivered to your space; services are booked for a time.', 'আসবাব আর প্রযুক্তিপণ্য আপনার জায়গায় পৌঁছে যায়; সেবা নির্দিষ্ট সময়ের জন্য বুক হয়।'],
  'cc.tab.furniture': ['Furniture', 'আসবাবপত্র'],
  'cc.tab.tech': ['Tech', 'প্রযুক্তি'],
  'cc.tab.service': ['Services', 'সেবা'],
  'cc.deliverTo': ['delivered to plot {plot}', 'প্লট {plot}-এ পৌঁছানো হবে'],
  'cc.needSpace': ['Book a space first: furniture and tech are delivered there.', 'আগে একটি জায়গা বুক করুন: আসবাব আর প্রযুক্তিপণ্য সেখানেই পৌঁছানো হয়।'],
  'cc.buy': ['Buy', 'কিনুন'],
  'cc.bought': ['Bought: {name} × {n}. It is in your building now.', 'কেনা হলো: {name} × {n}। এটি এখন আপনার ভবনে।'],
  'cc.service': ['Service', 'সেবা'],
  'cc.day': ['Day', 'দিন'],
  'cc.slotFree': ['Free', 'খালি'],
  'cc.slotMine': ['Yours', 'আপনার'],
  'cc.slotTaken': ['Taken · {name}', 'বুক করা · {name}'],
  'cc.serviceBooked': ['{name} booked for {day}, {time}.', '{name} বুক হলো: {day}, {time}।'],
  'cc.booking': ['Book a space', 'জায়গা বুক করুন'],
  'cc.bookingSub': ['A floor or a whole building, for 1, 6 or 12 months. One space per startup.', 'একটি তলা বা পুরো ভবন, ১, ৬ বা ১২ মাসের জন্য। প্রতি স্টার্টআপের একটি জায়গা।'],
  'cc.until': ['Until {day}', '{day} পর্যন্ত'],
  'cc.renewFor': ['Renew for', 'নবায়নের মেয়াদ'],
  'cc.renewCost': ['Renewal costs {total} (no new deposit)', 'নবায়নের খরচ {total} (নতুন জামানত লাগবে না)'],
  'cc.renew': ['Renew — read the agreement', 'নবায়ন — চুক্তি পড়ুন'],
  'cc.end': ['End early (deposit back)', 'আগেই শেষ করুন (জামানত ফেরত)'],
  'cc.endConfirm': ['End your agreement now? The deposit comes back; rent already paid does not.', 'এখনই চুক্তি শেষ করবেন? জামানত ফেরত পাবেন, দেওয়া ভাড়া ফেরত হবে না।'],
  'cc.ended': ['Your agreement has ended. The deposit is back in your wallet.', 'আপনার চুক্তি শেষ হয়েছে। জামানত ওয়ালেটে ফেরত এসেছে।'],
  'cc.district': ['District', 'এলাকা'],
  'cc.plotLegend': ['Green: free · amber: one floor free · grey: taken', 'সবুজ: খালি · হলুদ: এক তলা খালি · ধূসর: ভাড়া হয়ে গেছে'],
  'cc.pickPlot': ['Pick a plot above (or press E at a plot\'s BUILD HERE sign).', 'ওপরে একটি প্লট বাছুন (অথবা প্লটের BUILD HERE সাইনে E চাপুন)।'],
  'cc.mainStreet': ['Main Street (double rent)', 'মেইন স্ট্রিট (দ্বিগুণ ভাড়া)'],
  'cc.perMonth': ['{n} / month', '{n} / মাস'],
  'cc.term': ['Term', 'মেয়াদ'],
  'cc.months': ['{n} months', '{n} মাস'],
  'cc.month1': ['1 month', '১ মাস'],
  'cc.rentLine': ['Rent: {n} × {rent}', 'ভাড়া: {n} × {rent}'],
  'cc.depositLine': ['Deposit (comes back at the end)', 'জামানত (শেষে ফেরত)'],
  'cc.total': ['Total now', 'এখন মোট'],
  'cc.readAgreement': ['Read the agreement', 'চুক্তি পড়ুন'],
  'cc.signHere': ['Type your full name to sign: {name}', 'সই করতে আপনার পুরো নাম লিখুন: {name}'],
  'cc.agree': ['I have read the agreement and agree to it', 'আমি চুক্তিটি পড়েছি এবং এতে রাজি'],
  'cc.signPay': ['Sign and pay {n}', 'সই করে পরিশোধ করুন {n}'],
  'cc.back': ['Back', 'ফিরে যান'],
  'cc.mustAgree': ['Tick "I agree" to sign.', 'সই করতে "আমি রাজি" টিক দিন।'],
  'cc.signed': ['Signed. Agreement {no} — the space is yours, and everyone in the city sees it.', 'সই হলো। চুক্তি {no} — জায়গাটি এখন আপনার, শহরের সবাই তা দেখছে।'],
  'cc.bookedToast': ['Agreement {no}: plot {plot} is yours', 'চুক্তি {no}: প্লট {plot} এখন আপনার'],
  'cc.agreements': ['Your agreements', 'আপনার চুক্তিগুলো'],
  'cc.agreementsSub': ['Every agreement you signed, to read, print or download', 'আপনার সই করা প্রতিটি চুক্তি — পড়ুন, প্রিন্ট বা ডাউনলোড করুন'],
  'cc.noAgreements': ['No agreements yet. Book a space at the counter next door.', 'এখনো কোনো চুক্তি নেই। পাশের কাউন্টারে জায়গা বুক করুন।'],
  'cc.active': ['active', 'চলমান'],
  'cc.allAgreements': ['All agreements', 'সব চুক্তি'],
  'cc.print': ['Print', 'প্রিন্ট'],
  'cc.download': ['Download', 'ডাউনলোড'],
  'cc.working': ['Working…', 'কাজ চলছে…'],
  'cc.err.no_startup': ['Register your startup first (ground floor).', 'আগে আপনার স্টার্টআপ নিবন্ধন করুন (নিচতলা)।'],
  'cc.err.has_startup': ['You already have a startup.', 'আপনার একটি স্টার্টআপ আগে থেকেই আছে।'],
  'cc.err.taken': ['Someone was quicker: that is already taken. Pick another.', 'অন্য কেউ আগে নিয়ে নিয়েছে। আরেকটি বেছে নিন।'],
  'cc.err.has_space': ['Your startup already has a space (one at a time).', 'আপনার স্টার্টআপের আগে থেকেই একটি জায়গা আছে (একবারে একটি)।'],
  'cc.err.no_space': ['You need a booked space for that.', 'এর জন্য একটি বুক করা জায়গা লাগবে।'],
  'cc.err.locked': ['Another startup is on this plot, so its building type can no longer change.', 'এই প্লটে আরেকটি স্টার্টআপ আছে, তাই ভবনের ধরন আর বদলানো যাবে না।'],
  'cc.err.floors': ['That type has fewer floors than the floor you rent.', 'এই ধরনের ভবনে আপনার ভাড়া নেওয়া তলাটি নেই।'],
  'cc.err.too_many': ['A floor can have at most 12 rooms.', 'এক তলায় সর্বোচ্চ ১২টি ঘর রাখা যায়।'],
  'cc.err.too_big': ['The rooms together are bigger than the floor allows.', 'ঘরগুলো মিলে তলার জায়গার চেয়ে বড় হয়ে গেছে।'],
  'cc.err.no_fit': ['These rooms do not fit the floor. Make one smaller or remove one.', 'এই ঘরগুলো তলায় আঁটছে না। একটি ছোট করুন বা বাদ দিন।'],
  'cc.err.no_washroom': ['More than 6 rooms need a washroom.', '৬টির বেশি ঘরে একটি ওয়াশরুম লাগবে।'],
  'cc.err.funds': ['Not enough coins. Collect your daily coins at the Bank.', 'যথেষ্ট কয়েন নেই। ব্যাংক থেকে দৈনিক কয়েন নিন।'],
  'cc.err.signature': ['The signature must be the founder\'s full name, as registered.', 'সই হতে হবে নিবন্ধিত প্রতিষ্ঠাতার পুরো নাম।'],
  'cc.err.bad_input': ['Please check what you typed.', 'আপনি যা লিখেছেন তা একবার দেখে নিন।'],
  'cc.err.reserved': ['That plot belongs to a shop already.', 'এই প্লটটি আগে থেকেই একটি দোকানের।'],
  'cc.err.already_claimed': ['Today\'s coins are already collected.', 'আজকের কয়েন আগেই নেওয়া হয়েছে।'],
  'cc.err.offline': ['The booking service could not be reached. Try again in a moment.', 'বুকিং সেবায় পৌঁছানো গেল না। একটু পরে আবার চেষ্টা করুন।'],

  // Cars & Garage
  'hint.garage': ['garage', 'গ্যারেজ'],
  'ctl.garage': ['Open the garage (10 free cars)', 'গ্যারেজ খুলুন (১০টি ফ্রি গাড়ি)'],
  'car.btn': ['Car', 'গাড়ি'],
  'car.tip': ['Open the garage (G)', 'গ্যারেজ খুলুন (G)'],
  'car.title': ['Garage', 'গ্যারেজ'],
  'car.sub': ['Pick one of 10 cars to drive around Udyogpur. Cars are free.', 'উদ্যোগপুর ঘুরে দেখতে ১০টি গাড়ির যেকোনো একটি বাছুন। গাড়ি সম্পূর্ণ ফ্রি।'],
  'car.colour': ['Paint colour', 'রঙ'],
  'car.drive': ['Summon & Drive', 'গাড়ি এনে চালান'],
  'car.remove': ['Park away', 'গাড়ি সরিয়ে রাখুন'],
  'car.kmh': ['km/h', 'কিমি/ঘ'],
  'car.wheels': ['{n} wheels', '{n} চাকা'],
  'car.prompt': ['Press E to drive {name}', '{name} চালাতে E চাপুন'],
  'car.enter': ['Driving {name} · F exit · C camera · H horn', '{name} চালাচ্ছেন · F নামুন · C ক্যামেরা · H হর্ন'],
  'car.exit': ['Exit', 'নামুন'],
  'car.cam': ['Cam', 'ক্যামেরা'],
  'car.horn': ['Horn', 'হর্ন'],
  'car.boost': ['Boost', 'বুস্ট'],
  'car.brake': ['Brake', 'ব্রেক'],
  'car.gas': ['Gas', 'গ্যাস'],
  'car.handbrake': ['Drift', 'ড্রিফট'],
  'car.cam.near': ['Chase camera (near)', 'কাছের ক্যামেরা'],
  'car.cam.far': ['Chase camera (far)', 'দূরের ক্যামেরা'],
  'car.cam.hood': ['Driver view', 'চালকের আসন'],
  'car.gear.n': ['N', 'নি'],
  'car.gear.r': ['R', 'পি'],
  'car.noRoom': ['No room to place the car here. Step onto a road or open space.', 'এখানে গাড়ি রাখার জায়গা নেই। রাস্তায় বা খোলা জায়গায় গিয়ে চেষ্টা করুন।'],
  'car.removed': ['Car parked away.', 'গাড়ি সরিয়ে রাখা হয়েছে।'],
  'car.indoor': ['Step outside to summon a car.', 'গাড়ি আনতে বাইরে যান।'],

} as const satisfies Record<string, readonly [string, string]>;

export type StrKey = keyof typeof STRINGS;

const STORAGE_KEY = 'virtual-city-lang';
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'bn') return saved;
  } catch {
    /* ignore */
  }
  return navigator.language?.toLowerCase().startsWith('bn') ? 'bn' : 'en';
}

let current: Lang = initialLang();
const listeners = new Set<(l: Lang) => void>();

export const lang = (): Lang => current;

export function setLang(l: Lang): void {
  if (l === current) return;
  current = l;
  try {
    localStorage.setItem(STORAGE_KEY, l);
  } catch {
    /* ignore */
  }
  applyDom();
  listeners.forEach((fn) => fn(l));
}

export function onLang(fn: (l: Lang) => void): void {
  listeners.add(fn);
}

/** Western digits → Bangla digits when Bangla is on. */
export function num(v: string | number): string {
  const s = String(v);
  return current === 'bn' ? s.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]) : s;
}

export function t(key: StrKey, vars?: Record<string, string | number>): string {
  let s: string = STRINGS[key][current === 'bn' ? 1 : 0];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, typeof v === 'number' ? num(v) : v);
  return s;
}

export const itemsText = (n: number): string => t(n === 1 ? 'items.one' : 'items.many', { n });

/** Pick the Bangla variant of brand-written content when there is one. */
export function pick<T>(en: T, bn: T | undefined): T {
  return current === 'bn' && bn !== undefined ? bn : en;
}

/** Fill every [data-i18n] / [data-i18n-title] element in the page. */
export function applyDom(root: ParentNode = document): void {
  document.documentElement.lang = current;
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = t(el.dataset.i18n as StrKey);
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle as StrKey);
  for (const b of root.querySelectorAll<HTMLElement>('[data-lang]')) b.classList.toggle('on', b.dataset.lang === current);
}
