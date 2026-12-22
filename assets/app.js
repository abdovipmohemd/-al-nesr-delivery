'use strict';
/* ============================================================
   النسر للتوصيل — إعادة بناء كاملة
   وضعان بنفس الكود: trial (GitHub Pages / localStorage)
   و php (استضافة + MySQL عبر api.php)
   الصفحات: #/home #/admin/* #/shop/* #/courier/*
   الخريطة: OpenStreetMap فقط (+ قمر صناعي Esri اختياري) — بدون أي API key
   ============================================================ */
const MODE = document.currentScript?.dataset.mode === 'php' ? 'php' : 'trial';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => Number(n || 0).toLocaleString('ar-EG') + ' ج.م';
const num = v => Number(v || 0);
const STATUS = {new:'طلب جديد',accepted:'تم القبول',assigned:'اتعيّن طيّار',picked:'في الطريق',delivered:'تم التوصيل',rejected:'مرفوض'};
const STEPS = ['new','accepted','assigned','picked','delivered'];
const STEP_LABEL = {new:'تم الاستلام',accepted:'جاري التحضير',assigned:'الطيّار جاي',picked:'في الطريق',delivered:'تم التوصيل'};
const MANSOURA = [31.0409, 31.3785];
const ZONES = [
  {name:'المنصورة',fee:35,lat:31.0409,lng:31.3785},{name:'طلخا',fee:45,lat:31.058,lng:31.360},
  {name:'أجا',fee:70,lat:30.94,lng:31.29},{name:'السنبلاوين',fee:80,lat:30.88,lng:31.46},
  {name:'بلقاس',fee:85,lat:31.22,lng:31.35},{name:'شربين',fee:85,lat:31.19,lng:31.52},
  {name:'دكرنس',fee:90,lat:31.08,lng:31.59},{name:'ميت غمر',fee:100,lat:30.716,lng:31.26}
];
const EAGLE = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 42c11-16 26-25 42-27-5 4-7 9-8 14 3-1 7-1 10 0-7 9-17 15-29 16l5 7-9-4-7 6 1-9c-2 0-4-1-5-3z" fill="#c9a227"/><circle cx="43" cy="24" r="2.6" fill="#0a1628"/></svg>';
const ICONS = {
  shield:'<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  store:'<path d="M4 7l1-3h14l1 3M4 7h16v3a3 3 0 0 1-6 0 3 3 0 0 1-4 0 3 3 0 0 1-6 0zM5 13v7h14v-7M9 20v-5h6v5"/>',
  bike:'<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17l3-6h4l2 6M13 11l2-4h3M9 11H6"/>',
  map:'<path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  bolt:'<path d="M13 2L4 14h6l-1 8 9-12h-6z"/>',
  cash:'<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
  box:'<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',
  check:'<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  phone:'<path d="M5 4h4l2 5-3 2a13 13 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  route:'<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h1" stroke-dasharray="3 3"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 5a3.5 3.5 0 0 1 0 7M21 20c0-2.5-1.8-4.3-4-4.8"/>',
  home:'<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
  plus:'<path d="M12 5v14M5 12h14"/>'
};
const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

/* ---------- الحالة ---------- */
let me = null;                 // {role,id,name}
let shops = [], couriers = [], orders = [];
let needsSetup = false, demoMode = MODE === 'trial', csrf = '';
let loginRole = 'admin';
let filters = {q:'', status:'all', zone:'all'};
let peopleZone = 'all';
let knownNew = new Set(), firstLoad = true;
let pollTimer = null, simTimer = null;
const shopById = id => shops.find(s => String(s.id) === String(id));
const courierById = id => couriers.find(c => String(c.id) === String(id));
const isOnline = c => !!(c.online ?? c.is_online);
const activeOrderFor = cid => orders.find(o => String(o.courier_id) === String(cid) && ['assigned','picked'].includes(o.status));

function toast(msg, type) {
  let stack = $('#toast-stack');
  if (!stack) { stack = document.createElement('div'); stack.id = 'toast-stack'; document.body.appendChild(stack); }
  const t = document.createElement('div');
  t.className = 'toast-item' + (type === 'err' ? ' err' : '');
  t.innerHTML = `<span>${type === 'err' ? '⚠️' : '🦅'}</span><span></span>`;
  t.lastChild.textContent = msg;
  stack.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3800);
  while (stack.children.length > 3) stack.firstChild.remove();
}
function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1174].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(.12, ctx.currentTime + i * .16);
      g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + i * .16 + .3);
      o.start(ctx.currentTime + i * .16); o.stop(ctx.currentTime + i * .16 + .32);
    });
  } catch (e) { /* الصوت اختياري */ }
}
function distKm(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return 999;
  const R = 6371, dLat = (+b.lat - +a.lat) * Math.PI / 180, dLng = (+b.lng - +a.lng) * Math.PI / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(+a.lat * Math.PI / 180) * Math.cos(+b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
function bearingDeg(a, b) {
  const y = Math.sin((b[1] - a[1]) * Math.PI / 180) * Math.cos(b[0] * Math.PI / 180);
  const x = Math.cos(a[0] * Math.PI / 180) * Math.sin(b[0] * Math.PI / 180) -
            Math.sin(a[0] * Math.PI / 180) * Math.cos(b[0] * Math.PI / 180) * Math.cos((b[1] - a[1]) * Math.PI / 180);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
function custPoint(o, shop) {
  if (o.drop_lat != null && o.drop_lng != null) return {lat:+o.drop_lat, lng:+o.drop_lng};
  if (!shop || shop.lat == null) return null;
  let h = 0; const s = String(o.code || '') + String(o.customer_address || '');
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return {lat:+shop.lat + (((h % 100) / 100) - .5) * .05, lng:+shop.lng + ((((h >> 7) % 100) / 100) - .5) * .06};
}
function etaMins(km) { return Math.max(2, Math.round(km / 28 * 60) + 3); }
function applyFees() {
  try {
    const f = JSON.parse(localStorage.getItem('al-nesr-fees-v1') || '{}');
    ZONES.forEach(z => { if (Number(f[z.name]) > 0) z.fee = Number(f[z.name]); });
  } catch (e) { /* رسوم افتراضية */ }
}
applyFees();
const ratingHtml = p => num(p.rating) > 0 ? `<span class="rating">★ ${num(p.rating).toFixed(1)}</span>` : '<span class="rating">★ جديد</span>';
function contactBtns(phone) {
  if (!phone) return '';
  const d = String(phone).replace(/\D/g, '');
  const wa = d.startsWith('20') ? d : '2' + d;
  return `<a class="btn btn-ghost btn-sm" href="tel:${esc(phone)}">${icon('phone')} اتصال</a>
          <a class="btn btn-green btn-sm" target="_blank" rel="noopener" href="https://wa.me/${wa}">واتساب</a>`;
}

/* ============================================================
   طبقة البيانات — تجريبي (localStorage) / PHP (api.php)
   ============================================================ */
const KEY = 'al-nesr-trial-v2-dakahlia';
let db = null;
function seed() {
  return {
    adminPinHash: null, seq: 1000, nextId: 10,
    shops: [
      {id:1,name:'مطعم النسر التجريبي',phone:'01000000001',address:'شارع الجيش، المنصورة',zone:'المنصورة',rating:4.8,lat:31.0409,lng:31.3785,pinHash:null,demoPin:'1111',is_demo:true},
      {id:2,name:'محل تجريبي — طلخا',phone:'01000000002',address:'شارع البحر، طلخا',zone:'طلخا',rating:4.6,lat:31.058,lng:31.360,pinHash:null,demoPin:'1111',is_demo:true},
      {id:3,name:'محل تجريبي — ميت غمر',phone:'01000000003',address:'وسط ميت غمر',zone:'ميت غمر',rating:4.7,lat:30.716,lng:31.260,pinHash:null,demoPin:'1111',is_demo:true}
    ],
    couriers: [
      {id:1,name:'طيّار المنصورة',phone:'01000000011',vehicle:'موتوسيكل',zone:'المنصورة',rating:4.9,lat:31.045,lng:31.385,online:true,lastSeen:'دلوقتي',pinHash:null,demoPin:'2222',is_demo:true},
      {id:2,name:'طيّار طلخا',phone:'01000000012',vehicle:'موتوسيكل',zone:'طلخا',rating:4.7,lat:31.055,lng:31.365,online:true,lastSeen:'دلوقتي',pinHash:null,demoPin:'2222',is_demo:true},
      {id:3,name:'طيّار أجا',phone:'01000000013',vehicle:'موتوسيكل',zone:'أجا',rating:4.5,lat:30.94,lng:31.29,online:true,lastSeen:'دلوقتي',pinHash:null,demoPin:'2222',is_demo:true},
      {id:4,name:'طيّار شربين',phone:'01000000014',vehicle:'عجلة',zone:'شربين',rating:0,lat:31.19,lng:31.52,online:false,lastSeen:'من شوية',pinHash:null,demoPin:'2222',is_demo:true}
    ],
    orders: [{id:1,code:'DLV-1001',shop_id:1,courier_id:null,customer_name:'عميل تجريبي',customer_phone:'01200000001',customer_address:'حي الجامعة، المنصورة',details:'طلب تجريبي للعرض',cod_amount:155,delivery_fee:35,status:'new',settled:0,pickup_code:'444',drop_lat:31.032,drop_lng:31.365,created_at:'تجريبي'}]
  };
}
const genPickupCode = () => String(100 + Math.floor(Math.random() * 900));
const normPickupCode = v => { const d = String(v || '').replace(/\D/g, ''); return d ? d.slice(-3).padStart(3, '0') : ''; };
const pickupCodeOf = o => normPickupCode(o.pickup_code || o.confirm_code);
function saveDb() { if (MODE === 'trial') localStorage.setItem(KEY, JSON.stringify(db)); }
function loadTrial() {
  try { db = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch (e) { db = seed(); }
  if (!db.shops) db = seed();
  (db.orders || []).forEach(o => { o.pickup_code = pickupCodeOf(o) || genPickupCode(); delete o.confirm_code; });
  saveDb();
  shops = db.shops; couriers = db.couriers;
  orders = [...db.orders].sort((a, b) => b.id - a.id);
  needsSetup = !db.adminPinHash;
  try { me = JSON.parse(sessionStorage.getItem(KEY + '-me')); } catch (e) { me = null; }
}
async function hashPin(pin) {
  const text = 'al-nesr-trial:' + pin;
  if (crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 0; for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 'fallback-' + h.toString(16);
}
async function api(action, opts = {}) {
  const res = await fetch('api.php?action=' + action, {
    method: opts.method || 'GET',
    headers: {'Content-Type': 'application/json'},
    body: opts.body ? JSON.stringify({...opts.body, csrf}) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (data.csrf) csrf = data.csrf;
  if (!res.ok) throw new Error(data.error || 'حصل خطأ، جرّب تاني');
  return data;
}
async function loadPhp() {
  const m = await api('me');
  me = m.user; needsSetup = !!m.needs_setup; demoMode = !!m.demo_mode;
  if (me) await refreshPhpData();
  else {
    const d = await api('directory').catch(() => ({shops: [], couriers: []}));
    shops = d.shops; couriers = d.couriers; orders = [];
  }
}
async function refreshPhpData() {
  const [p, o] = await Promise.all([api('people'), api('orders')]);
  shops = p.shops; couriers = p.couriers; orders = o.orders;
}
async function refreshData() {
  if (MODE === 'trial') { loadTrial(); }
  else if (me) { await refreshPhpData(); }
  checkNewOrders();
}
function checkNewOrders() {
  if (me?.role !== 'admin') return;
  const fresh = orders.filter(o => o.status === 'new');
  if (!firstLoad && fresh.some(o => !knownNew.has(o.id))) {
    beep(); toast('🔔 طلب جديد وصل للأدمن');
  }
  knownNew = new Set(fresh.map(o => o.id));
  firstLoad = false;
}
function visibleOrders() {
  if (!me) return [];
  if (me.role === 'shop') return orders.filter(o => String(o.shop_id) === String(me.id));
  if (me.role === 'courier') return orders.filter(o => String(o.courier_id) === String(me.id));
  return orders;
}

/* ============================================================
   الهيكل والتنقّل — كل قسم صفحة لوحده
   ============================================================ */
const NAV = {
  admin: [
    ['#/admin/orders', 'box', 'الطلبات'], ['#/admin/tracking', 'map', 'التتبع الحي'],
    ['#/admin/couriers', 'bike', 'الطيّارين'], ['#/admin/shops', 'store', 'المحلات'],
    ['#/admin/settings', 'gear', 'الإعدادات']
  ],
  shop: [
    ['#/shop', 'home', 'لوحة المحل'], ['#/shop/new', 'plus', 'طلب جديد'],
    ['#/shop/orders', 'box', 'طلباتي'], ['#/shop/tracking', 'map', 'تتبع الطيّارين']
  ],
  courier: [
    ['#/courier', 'bike', 'صفحتي'], ['#/courier/orders', 'box', 'طلباتي'],
    ['#/courier/earnings', 'cash', 'أرباحي']
  ]
};
const ROLE_NAME = {admin:'الأدمن', shop:'محل', courier:'طيّار'};
function newCount() { return me?.role === 'admin' ? orders.filter(o => o.status === 'new').length : 0; }
function topbar() {
  return `<header class="topbar"><div class="topbar-in">
    <a href="#/home" class="logo" aria-label="النسر">${EAGLE}</a>
    <div><div class="brand-name">النسر للتوصيل</div><div class="brand-sub">Al-Nesr · Dakahlia</div></div>
    <div class="spacer"></div>
    ${me ? `<div class="user-chip"><span class="user-ava">${esc((me.name || 'ن').trim()[0])}</span>
      <span class="who">${esc(me.name)}</span><span class="role-tag">${ROLE_NAME[me.role] || ''}</span>
      <button class="btn-logout" onclick="logout()">خروج</button></div>`
    : `<nav class="top-nav"><a href="#how">إزاي بيشتغل</a><a href="#features">المميزات</a>
       <a href="#zones">مناطق التغطية</a><a class="cta" href="#login">دخول النظام</a></nav>`}
  </div></header>`;
}
function shell(route, content) {
  const links = NAV[me.role] || [];
  const badge = newCount();
  const linkHtml = (cls) => links.map(([href, ic, label]) => `
    <a class="${cls} ${route === href.slice(2) ? 'on' : ''}" href="${href}">${icon(ic)}<span>${label}</span>
    ${href.includes('orders') && badge ? `<span class="cnt">${badge}</span>` : ''}</a>`).join('');
  return topbar() + `<div class="shell">
    <aside class="sidebar">
      <div class="side-user"><span class="user-ava">${esc((me.name || 'ن').trim()[0])}</span>
        <div><b>${esc(me.name)}</b><span>${ROLE_NAME[me.role]} · الدقهلية</span></div></div>
      ${linkHtml('side-link')}
    </aside>
    <main>${content}</main>
  </div>
  <nav class="bottom-nav">${linkHtml('')}</nav>`;
}
function pageHead(title, sub, extra = '') {
  return `<div class="page-head"><div><h1>${title}</h1><p>${sub}</p></div><div class="spacer"></div>${extra}</div>`;
}
function kpi(ic, bg, color, value, label) {
  return `<div class="kpi"><span class="kic" style="background:${bg};color:${color}">${icon(ic)}</span>
    <div><b>${value}</b><span>${label}</span></div></div>`;
}
function emptyState(emoji, title, sub) {
  return `<div class="card"><div class="empty"><div class="big">${emoji}</div><b>${title}</b>${sub}</div></div>`;
}

/* ---------- الصفحة الرئيسية + الدخول ---------- */
function viewHome() {
  return topbar() + `
  <section class="hero"><div class="hero-eagle">${EAGLE}</div><div class="hero-in">
    <div>
      <span class="badge"><i></i> توصيل داخل الدقهلية — المنصورة وكل مراكزها</span>
      <h1>طلبك بيتحرك قدام عينك<br>من المحل لحد باب العميل <em>بقوة النسر</em></h1>
      <p class="lead">منصة توصيل كاملة: المحل يبعت الطلب، الأدمن يقبله ويعيّن أقرب طيّار،
        وانت شايف كل طيّار 🏍️ بيتحرك على الخريطة لحظة بلحظة.</p>
      <div class="hero-feats">
        ${[['bolt','طلب فوري','يوصل للأدمن في ثواني'],['map','GPS حي','كل طيّار على الخريطة'],
           ['route','أقرب طيّار','تعيين تلقائي بالمسافة'],['cash','تسوية كاش','تحصيل وأرباح واضحة']]
          .map(([ic, t, s]) => `<div class="hero-feat">${icon(ic)}<b>${t}</b><span>${s}</span></div>`).join('')}
      </div>
      <div class="journey"><span>🏪 المحل</span><div class="track"><span class="rider">🏍️</span></div><span>🏠 العميل</span></div>
    </div>
    <div class="login-card" id="login">
      <h2>ادخل على حسابك 🦅</h2>
      <p class="sub">كل دور له صفحته الخاصة — اختار انت مين:</p>
      <a class="btn btn-navy btn-block" href="#/login/admin" style="margin-bottom:11px;justify-content:flex-start">🦅 دخول الأدمن — غرفة العمليات</a>
      <a class="btn btn-gold btn-block" href="#/login/shop" style="margin-bottom:11px;justify-content:flex-start">🏪 دخول المحل — ابعت وتابع طلباتك</a>
      <a class="btn btn-block" href="#/login/courier" style="background:var(--green-soft);color:var(--green);justify-content:flex-start">🏍️ دخول الطيّار — طلباتك وأرباحك</a>
      <div class="secure-note">${icon('lock')} دخول مشفّر وآمن لكل دور لوحده</div>
    </div>
  </div></section>
  <section class="section" id="how"><h2>إزاي بيشتغل؟</h2><p class="sub">3 خطوات بس من الطلب للتسليم.</p>
    <div class="grid3">
      ${[['المحل يبعت الطلب','من صفحته الخاصة: اسم العميل وعنوانه وقيمة التحصيل، والطلب يوصل للأدمن فورًا مع تنبيه صوتي.'],
         ['الأدمن يقبل ويعيّن','يقبل الطلب ويختار الطيّار بنفسه أو يسيب النظام يختار الأقرب لموقع المحل.'],
         ['الطيّار يستلم ويوصّل','الاستلام من المحل بكود زي 444، وGPS شغال طول الطريق، والكاش بيتسوّى في آخر اليوم.']]
        .map(([t, s], i) => `<div class="feature"><div class="step-num">${i + 1}</div><h3>${t}</h3><p>${s}</p></div>`).join('')}
    </div></section>
  <section class="section" id="features" style="padding-top:0"><h2>المميزات</h2><p class="sub">كل اللي شركة التوصيل محتاجاه في مكان واحد.</p>
    <div class="grid3">
      ${[['map','تتبع حي لكل طيّار','خريطة لحظية بعلامة موتوسيكل واتجاه وسرعة ووقت وصول تقريبي.'],
         ['store','صفحة لكل محل','كل محل له صفحته وطلباته وحساباته لوحده.'],
         ['bike','صفحة لكل طيّار','متاح/غير متاح، طلباته، أرباحه، والكاش اللي معاه.'],
         ['shield','أمان حقيقي','أرقام سرية مشفّرة، جلسات آمنة، وحماية من محاولات الدخول الغلط.'],
         ['chart','تقارير وتسوية','تصدير CSV وتسوية كاش لكل طيّار بضغطة واحدة.'],
         ['cash','رسوم حسب المنطقة','رسوم توصيل لكل مركز في الدقهلية قابلة للتعديل.']]
        .map(([ic, t, s]) => `<div class="feature"><div class="fic">${icon(ic)}</div><h3>${t}</h3><p>${s}</p></div>`).join('')}
    </div></section>
  <section class="section" id="zones" style="padding-top:0"><h2>بنوصل داخل الدقهلية</h2><p class="sub">رسوم التوصيل حسب المنطقة.</p>
    <div class="zones-grid">${ZONES.map(z => `<div class="zone-card"><b>📍 ${z.name}</b><span>${money(z.fee)}</span></div>`).join('')}</div>
  </section>
  <footer class="footer"><b>🦅 النسر للتوصيل</b><br>توصيل سريع وآمن داخل الدقهلية — المنصورة وكل مراكزها</footer>`;
}
window.setRole = r => { location.hash = '#/login/' + r; };
window.doSetup = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const pin = String(f.get('pin')), pin2 = String(f.get('pin_confirm'));
  if (pin.length < 6) return toast('الرقم السري 6 خانات على الأقل', 'err');
  if (pin !== pin2) return toast('الرقمين مش زي بعض', 'err');
  try {
    if (MODE === 'trial') {
      db.adminPinHash = await hashPin(pin); saveDb(); needsSetup = false;
      me = {role:'admin', id:0, name:'الأدمن'};
      sessionStorage.setItem(KEY + '-me', JSON.stringify(me));
    } else {
      const d = await api('setup_admin', {method:'POST', body:{pin, pin_confirm:pin2}});
      me = d.user; needsSetup = false; await refreshPhpData();
    }
    toast('أهلًا بيك في النسر 🦅');
    location.hash = '#/admin/orders'; render();
  } catch (err) { toast(err.message, 'err'); }
};
window.doLogin = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const pin = String(f.get('pin')), id = Number(f.get('id') || 0);
  try {
    if (MODE === 'trial') {
      if (loginRole === 'admin') {
        if (await hashPin(pin) !== db.adminPinHash) throw new Error('الرقم السري غلط');
        me = {role:'admin', id:0, name:'الأدمن'};
      } else {
        const list = loginRole === 'shop' ? db.shops : db.couriers;
        const p = list.find(x => x.id === id);
        const ok = p && (p.pinHash ? await hashPin(pin) === p.pinHash : pin === p.demoPin);
        if (!ok) throw new Error('الرقم السري غلط');
        me = {role:loginRole, id:p.id, name:p.name};
        if (loginRole === 'courier') { p.online = true; saveDb(); }
      }
      sessionStorage.setItem(KEY + '-me', JSON.stringify(me));
      loadTrial();
    } else {
      const d = await api('login', {method:'POST', body:{role:loginRole, id, pin}});
      me = d.user; await refreshPhpData();
    }
    firstLoad = true; checkNewOrders();
    location.hash = me.role === 'admin' ? '#/admin/orders' : me.role === 'shop' ? '#/shop' : '#/courier';
    render();
  } catch (err) { toast(err.message, 'err'); }
};
window.logout = async () => {
  stopGps();
  if (MODE === 'trial') { me = null; sessionStorage.removeItem(KEY + '-me'); }
  else { await api('logout', {method:'POST', body:{}}).catch(() => {}); me = null; await loadPhp(); }
  location.hash = '#/home'; render();
};

/* ============================================================
   الطلبات
   ============================================================ */
function orderZone(o) {
  const shop = shopById(o.shop_id);
  return shop?.zone || ZONES.find(z => String(o.customer_address || '').includes(z.name))?.name || '';
}
function filteredOrders(list) {
  const q = filters.q.trim().toLowerCase();
  return list.filter(o => {
    if (filters.status !== 'all' && o.status !== filters.status) return false;
    if (filters.zone !== 'all' && orderZone(o) !== filters.zone) return false;
    if (q && ![o.code, o.customer_name, o.customer_phone, o.customer_address, o.details, shopById(o.shop_id)?.name]
      .join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
}
function ordersToolbar(withCsv) {
  return `<div class="toolbar">
    <div class="search">${icon('route')}<input id="order-search" type="search" placeholder="ابحث برقم الطلب أو العميل أو الهاتف…"
      value="${esc(filters.q)}" oninput="setFilter('q',this.value)"></div>
    <select aria-label="فلتر الحالة" onchange="setFilter('status',this.value)">
      <option value="all" ${filters.status === 'all' ? 'selected' : ''}>كل الحالات</option>
      ${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${filters.status === k ? 'selected' : ''}>${v}</option>`).join('')}
    </select>
    <select aria-label="فلتر المنطقة" onchange="setFilter('zone',this.value)">
      <option value="all" ${filters.zone === 'all' ? 'selected' : ''}>كل مناطق الدقهلية</option>
      ${ZONES.map(z => `<option ${filters.zone === z.name ? 'selected' : ''}>${z.name}</option>`).join('')}
    </select>
    ${withCsv ? `<button class="btn btn-ghost" onclick="exportCsv()">${icon('chart')} تصدير CSV</button>` : ''}
  </div>`;
}
window.setFilter = (k, v) => {
  filters[k] = v; render();
  if (k === 'q') { const s = $('#order-search'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }
};
window.exportCsv = () => {
  if (MODE === 'php') { location.href = 'api.php?action=report_csv'; return; }
  const rows = [['الكود','المحل','الطيّار','العميل','الهاتف','العنوان','التحصيل','رسوم التوصيل','الحالة','التاريخ'],
    ...orders.map(o => [o.code, shopById(o.shop_id)?.name || '', courierById(o.courier_id)?.name || '',
      o.customer_name, o.customer_phone, o.customer_address, o.cod_amount, o.delivery_fee, STATUS[o.status] || o.status, o.created_at || ''])];
  const csv = '﻿' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
  a.download = 'al-nesr-orders.csv'; a.click(); URL.revokeObjectURL(a.href);
};
function timeline(status) {
  if (status === 'rejected') return '';
  const idx = STEPS.indexOf(status);
  return `<div class="timeline">${STEPS.map((s, i) =>
    `<div class="tl-step ${i < idx ? 'done' : i === idx ? 'now' : ''}"><i></i>${STEP_LABEL[s]}</div>`).join('')}</div>`;
}
function orderCard(o) {
  const shop = shopById(o.shop_id), courier = courierById(o.courier_id);
  const zone = orderZone(o);
  let eta = '';
  if (courier && courier.lat != null && ['assigned','picked'].includes(o.status)) {
    const target = o.status === 'picked' ? custPoint(o, shop) : shop;
    if (target) { const km = distKm(courier, target); if (km < 200) eta = `⏱ وصول تقريبي ${etaMins(km)} دقيقة · ${km.toFixed(1)} كم`; }
  }
  let actions = '';
  if (me.role === 'admin') {
    if (o.status === 'new') actions = `
      <button class="btn btn-gold btn-sm" onclick="orderAct(${o.id},'accept')">${icon('check')} قبول الطلب</button>
      <button class="btn btn-red btn-sm" onclick="orderAct(${o.id},'reject')">رفض</button>`;
    else if (o.status === 'accepted') {
      const opts = couriers.filter(c => c.lat != null)
        .sort((a, b) => distKm(a, shop) - distKm(b, shop))
        .map(c => `<option value="${c.id}">${isOnline(c) ? '🟢' : '⚪'} ${esc(c.name)} — ${distKm(c, shop).toFixed(1)} كم</option>`).join('');
      actions = `<select id="assign-${o.id}">${opts}</select>
        <button class="btn btn-navy btn-sm" onclick="assignOrder(${o.id})">🏍️ تعيين الطيّار</button>
        <button class="btn btn-gold btn-sm" onclick="orderAct(${o.id},'auto_assign')">${icon('bolt')} الأقرب تلقائيًا</button>`;
    }
  }
  if (me.role === 'courier') {
    const cust = custPoint(o, shop);
    const nav = cust ? `<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener"
      href="https://www.google.com/maps/dir/?api=1&destination=${cust.lat},${cust.lng}">🧭 اتجاهات للعميل</a>` : '';
    const shopNav = shop && shop.lat != null ? `<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener"
      href="https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}">🧭 اتجاهات للمحل</a>` : '';
    if (o.status === 'assigned') actions = `
      <input id="pickup-${o.id}" inputmode="numeric" maxlength="4" placeholder="كود المحل" aria-label="كود استلام المحل"
        style="width:150px;border:1.5px solid var(--line);border-radius:12px;padding:10px;text-align:center;font-weight:900;letter-spacing:2px">
      <button class="btn btn-gold btn-sm" onclick="pickupOrder(${o.id})">📦 استلمت من المحل</button>${shopNav}`;
    else if (o.status === 'picked') actions = `
      <button class="btn btn-green btn-sm" onclick="deliverOrder(${o.id})">${icon('check')} تم التسليم للعميل</button>${nav}`;
  }
  return `<article class="order" id="order-${o.id}">
    <div class="order-top">
      <span class="order-code">${esc(o.code)}</span>
      <span class="pill ${o.status}">${STATUS[o.status] || o.status}</span>
      ${zone ? `<span class="chip">📍 ${esc(zone)}</span>` : ''}
      ${eta ? `<span class="chip">${eta}</span>` : ''}
      <div class="spacer"></div>
      <span class="muted small">${esc(o.created_at || '')}</span>
    </div>
    <div class="kv">
      <div><span>المحل</span>🏪 ${esc(shop?.name || o.shop_name || '—')}</div>
      <div><span>العميل</span>${esc(o.customer_name)}</div>
      <div><span>الهاتف</span><a href="tel:${esc(o.customer_phone)}" dir="ltr">${esc(o.customer_phone)}</a></div>
      <div><span>العنوان</span>${esc(o.customer_address)}</div>
      ${o.details ? `<div><span>التفاصيل</span>${esc(o.details)}</div>` : ''}
      <div><span>التحصيل من العميل</span><b>${money(o.cod_amount)}</b></div>
      <div><span>رسوم التوصيل</span><b>${money(o.delivery_fee)}</b></div>
      <div><span>الطيّار</span>${courier ? '🏍️ ' + esc(courier.name) : 'لسه ما اتعيّنش'}</div>
    </div>
    ${timeline(o.status)}
    ${me.role !== 'courier' && pickupCodeOf(o) && ['new','accepted','assigned'].includes(o.status)
      ? `<div class="confirm-box">🔐 كود استلام المحل: <b dir="ltr">${esc(pickupCodeOf(o))}</b> — المحل يقوله للطيّار وهو بيستلم الأوردر</div>` : ''}
    ${actions ? `<div class="actions">${actions}</div>` : ''}
  </article>`;
}
function ordersListHtml(list) {
  const shown = filteredOrders(list);
  if (!list.length) return emptyState('📦', 'مفيش طلبات لسه', 'أول ما يوصل طلب هيظهر هنا فورًا.');
  if (!shown.length) return emptyState('🔎', 'مفيش نتائج للفلتر ده', 'جرّب تغيّر البحث أو الحالة أو المنطقة.');
  return `<p class="muted small" style="margin:0 0 12px">عرض ${shown.length} من ${list.length} طلب</p>` + shown.map(orderCard).join('');
}
async function mutate(fn, msg) {
  try { await fn(); await refreshData(); render(); if (msg) toast(msg); }
  catch (err) { toast(err.message, 'err'); }
}
window.orderAct = (id, act) => mutate(async () => {
  if (MODE === 'php') { await api('order_action', {method:'POST', body:{id, act}}); return; }
  const o = db.orders.find(x => x.id === id); if (!o) throw new Error('الطلب مش موجود');
  if (act === 'accept') o.status = 'accepted';
  else if (act === 'reject') o.status = 'rejected';
  else if (act === 'picked') throw new Error('اكتب كود استلام المحل الأول');
  else if (act === 'auto_assign') {
    const shop = shopById(o.shop_id);
    const best = db.couriers.filter(c => c.online && c.lat != null)
      .sort((a, b) => distKm(a, shop) - distKm(b, shop))[0];
    if (!best) throw new Error('مفيش طيّار متاح بموقع معروف');
    o.courier_id = best.id; o.status = 'assigned';
    toast(`اتعيّن ${best.name} 🏍️`);
  }
  saveDb();
}, act === 'accept' ? 'اتقبل الطلب ✅' : act === 'reject' ? 'اترفض الطلب' : act === 'picked' ? 'في الطريق للعميل 🏍️' : '');
window.assignOrder = id => mutate(async () => {
  const cid = Number($('#assign-' + id)?.value);
  if (!cid) throw new Error('اختار طيّار الأول');
  if (MODE === 'php') { await api('order_action', {method:'POST', body:{id, act:'assign', courier_id:cid}}); return; }
  const o = db.orders.find(x => x.id === id);
  o.courier_id = cid; o.status = 'assigned'; saveDb();
}, 'اتعيّن الطيّار 🏍️');
window.pickupOrder = id => mutate(async () => {
  const code = normPickupCode($('#pickup-' + id)?.value);
  if (!/^\d{3}$/.test(code)) throw new Error('اكتب كود استلام المحل زي 444');
  if (MODE === 'php') { await api('order_action', {method:'POST', body:{id, act:'picked', pickup_code:code}}); return; }
  const o = db.orders.find(x => x.id === id); if (!o) throw new Error('الطلب مش موجود');
  if (pickupCodeOf(o) !== code) throw new Error('كود استلام المحل غلط');
  o.status = 'picked'; saveDb();
}, 'استلمت من المحل — في الطريق للعميل 🏍️');
window.deliverOrder = id => mutate(async () => {
  if (MODE === 'php') { await api('order_action', {method:'POST', body:{id, act:'delivered'}}); return; }
  const o = db.orders.find(x => x.id === id); if (!o) throw new Error('الطلب مش موجود');
  o.status = 'delivered'; saveDb();
}, 'تم التوصيل 🎉');

/* ============================================================
   صفحات الأدمن — كل قسم صفحة لوحده
   ============================================================ */
function stats() {
  const done = orders.filter(o => o.status === 'delivered');
  return {
    total: orders.length,
    fresh: orders.filter(o => o.status === 'new').length,
    active: orders.filter(o => ['accepted','assigned','picked'].includes(o.status)).length,
    delivered: done.length,
    fees: done.reduce((s, o) => s + num(o.delivery_fee), 0),
    online: couriers.filter(isOnline).length
  };
}
function viewAdminOrders(route) {
  const s = stats();
  return shell(route, `
    ${pageHead('الطلبات 📦', 'كل طلبات المحلات لحظة بلحظة — الطلب الجديد بيوصلك بتنبيه صوتي.')}
    <div class="kpis">
      ${kpi('box','var(--amber-soft)','var(--amber)', s.fresh, 'طلب جديد مستني قبول')}
      ${kpi('route','var(--blue-soft)','var(--blue)', s.active, 'طلب شغال دلوقتي')}
      ${kpi('check','var(--green-soft)','var(--green)', s.delivered, 'طلب اتسلّم')}
      ${kpi('cash','var(--gold-soft)','var(--amber)', money(s.fees), 'إجمالي رسوم التوصيل')}
    </div>
    ${ordersToolbar(true)}
    ${ordersListHtml(orders)}`);
}
function courierStats(c) {
  const list = orders.filter(o => String(o.courier_id) === String(c.id));
  const done = list.filter(o => o.status === 'delivered');
  return {
    done: done.length,
    fees: done.reduce((s, o) => s + num(o.delivery_fee), 0),
    cash: done.filter(o => !num(o.settled)).reduce((s, o) => s + num(o.cod_amount), 0)
  };
}
function shopStats(sh) {
  const list = orders.filter(o => String(o.shop_id) === String(sh.id));
  const done = list.filter(o => o.status === 'delivered');
  return {total: list.length, done: done.length, cod: done.reduce((s, o) => s + num(o.cod_amount), 0)};
}
function peopleToolbar(kind) {
  return `<div class="toolbar">
    <select onchange="peopleZone=this.value;render()" aria-label="فلتر منطقة">
      <option value="all" ${peopleZone === 'all' ? 'selected' : ''}>كل مناطق الدقهلية</option>
      ${ZONES.map(z => `<option ${peopleZone === z.name ? 'selected' : ''}>${z.name}</option>`).join('')}
    </select><div class="spacer"></div>
    <button class="btn btn-gold" onclick="openPersonModal('${kind}')">${icon('plus')} إضافة ${kind === 'shop' ? 'محل' : 'طيّار'}</button>
  </div>`;
}
function viewAdminCouriers(route) {
  const list = couriers.filter(c => peopleZone === 'all' || c.zone === peopleZone);
  return shell(route, `
    ${pageHead('الطيّارين 🏍️', `${couriers.filter(isOnline).length} متاح دلوقتي من ${couriers.length} طيّار.`)}
    ${peopleToolbar('courier')}
    ${list.length ? `<div class="people-grid">${list.map(c => {
      const st = courierStats(c), on = isOnline(c), active = activeOrderFor(c.id);
      return `<div class="person">
        <div class="person-top">
          <div class="person-ava">🏍️<span class="dot ${on ? 'on' : ''}"></span></div>
          <div><h4>${esc(c.name)} ${c.is_demo ? '<span class="chip">تجريبي</span>' : ''}</h4>
            <div class="muted small">${esc(c.vehicle || 'موتوسيكل')} · 📍 ${esc(c.zone || 'الدقهلية')} · ${ratingHtml(c)}</div>
            <div class="small" style="font-weight:900;color:${on ? 'var(--green)' : 'var(--muted)'}">
              ${on ? (active ? '🟢 في طلب شغال' : '🟢 متاح') : '⚪ غير متاح'}</div></div>
        </div>
        <div class="person-meta">
          <div><b>${st.done}</b><span>تسليم</span></div>
          <div><b>${money(st.fees)}</b><span>أرباح توصيل</span></div>
          <div><b>${money(st.cash)}</b><span>كاش معاه</span></div>
        </div>
        <div class="actions" style="margin:0">${contactBtns(c.phone)}
          <a class="btn btn-navy btn-sm" href="#/admin/tracking" onclick="selectCourier('${c.id}')">🗺️ على الخريطة</a>
          <button class="btn btn-ghost btn-sm" onclick="openPersonModal('courier','${c.id}')">تعديل</button>
        </div></div>`;
    }).join('')}</div>` : emptyState('🏍️', 'مفيش طيّارين في المنطقة دي', 'غيّر فلتر المنطقة أو ضيف طيّار جديد.')}`);
}
function viewAdminShops(route) {
  const list = shops.filter(s => peopleZone === 'all' || s.zone === peopleZone);
  return shell(route, `
    ${pageHead('المحلات 🏪', `${shops.length} محل شغال مع النسر داخل الدقهلية.`)}
    ${peopleToolbar('shop')}
    ${list.length ? `<div class="people-grid">${list.map(sh => {
      const st = shopStats(sh);
      return `<div class="person">
        <div class="person-top">
          <div class="person-ava">🏪</div>
          <div><h4>${esc(sh.name)} ${sh.is_demo ? '<span class="chip">تجريبي</span>' : ''}</h4>
            <div class="muted small">📍 ${esc(sh.address || sh.zone || 'الدقهلية')} · ${ratingHtml(sh)}</div>
            <div class="small muted">${esc(sh.zone || '')} · رسوم توصيل ${money(ZONES.find(z => z.name === sh.zone)?.fee || 35)}</div></div>
        </div>
        <div class="person-meta">
          <div><b>${st.total}</b><span>طلب</span></div>
          <div><b>${st.done}</b><span>اتسلّم</span></div>
          <div><b>${money(st.cod)}</b><span>تحصيل</span></div>
        </div>
        <div class="actions" style="margin:0">${contactBtns(sh.phone)}
          <button class="btn btn-ghost btn-sm" onclick="openPersonModal('shop','${sh.id}')">تعديل</button>
        </div></div>`;
    }).join('')}</div>` : emptyState('🏪', 'مفيش محلات في المنطقة دي', 'غيّر فلتر المنطقة أو ضيف محل جديد.')}`);
}
function viewAdminSettings(route) {
  const settleRows = couriers.map(c => ({c, st: courierStats(c)})).filter(x => x.st.done > 0);
  return shell(route, `
    ${pageHead('الإعدادات ⚙️', 'رسوم المناطق، تسوية الكاش، وإدارة الحسابات.')}
    <div class="card"><div class="card-head"><span class="h-ic">${icon('cash')}</span><h3>رسوم التوصيل حسب المنطقة</h3></div>
      <div class="card-body">
        <p class="muted small" style="margin-top:0">الرسوم بتظهر في الصفحة الرئيسية وبتتطبق على طلبات المحلات في كل منطقة.</p>
        <form onsubmit="saveFees(event)"><div class="fees-grid">
          ${ZONES.map(z => `<div class="field"><label>📍 ${z.name} (ج.م)</label>
            <input type="number" min="0" step="1" data-fee-zone="${z.name}" value="${z.fee}"></div>`).join('')}
        </div><div class="actions">
          <button class="btn btn-gold" type="submit">حفظ الرسوم</button>
          <button class="btn btn-ghost" type="button" onclick="resetFees()">رجوع للافتراضي</button>
        </div></form>
      </div></div>
    <div class="card"><div class="card-head"><span class="h-ic">${icon('users')}</span><h3>تسوية كاش الطيّارين</h3>
      <div class="spacer"></div><button class="btn btn-ghost btn-sm" onclick="exportCsv()">${icon('chart')} تقرير CSV</button></div>
      <div class="tbl-wrap"><table class="tbl">
        <tr><th>الطيّار</th><th>تسليمات</th><th>أرباح توصيل</th><th>كاش لسه معاه</th><th></th></tr>
        ${settleRows.length ? settleRows.map(({c, st}) => `<tr>
          <td>🏍️ <b>${esc(c.name)}</b></td><td>${st.done}</td><td>${money(st.fees)}</td>
          <td><b>${money(st.cash)}</b></td>
          <td>${st.cash > 0 ? `<button class="btn btn-green btn-sm" onclick="settleCourier('${c.id}')">تسوية</button>` : '<span class="pill delivered">متسوّي</span>'}</td>
        </tr>`).join('') : '<tr><td colspan="5" class="muted">لسه مفيش تسليمات للتسوية.</td></tr>'}
      </table></div></div>
    ${MODE === 'trial' ? `<div class="card"><div class="card-head"><span class="h-ic">${icon('gear')}</span><h3>النسخة التجريبية</h3></div>
      <div class="card-body"><p class="muted small" style="margin-top:0">البيانات محفوظة على الجهاز ده بس. تقدر ترجع كل حاجة من الأول:</p>
      <button class="btn btn-red" onclick="resetTrial()">تصفير النسخة التجريبية</button></div></div>` : ''}`);
}
window.saveFees = e => {
  e.preventDefault();
  const f = {};
  document.querySelectorAll('[data-fee-zone]').forEach(i => {
    const v = Number(i.value);
    if (v > 0) { f[i.dataset.feeZone] = v; const z = ZONES.find(x => x.name === i.dataset.feeZone); if (z) z.fee = v; }
  });
  localStorage.setItem('al-nesr-fees-v1', JSON.stringify(f));
  toast('اتحفظت رسوم المناطق ✅');
};
window.resetFees = () => { localStorage.removeItem('al-nesr-fees-v1'); toast('رجعت الرسوم الافتراضية — حدّث الصفحة'); };
window.settleCourier = id => mutate(async () => {
  if (MODE === 'php') { await api('settle', {method:'POST', body:{courier_id:Number(id)}}); return; }
  db.orders.forEach(o => { if (String(o.courier_id) === String(id) && o.status === 'delivered') o.settled = 1; });
  saveDb();
}, 'اتسوّى الكاش ✅');
window.resetTrial = () => {
  if (!confirm('متأكد؟ كل بيانات التجربة على الجهاز ده هتتمسح.')) return;
  localStorage.removeItem(KEY); sessionStorage.removeItem(KEY + '-me');
  me = null; loadTrial(); location.hash = '#/home'; render();
};

/* ---------- إضافة / تعديل محل أو طيّار ---------- */
window.openPersonModal = (kind, id) => {
  const p = id ? (kind === 'shop' ? shopById(id) : courierById(id)) : null;
  const zoneOpts = ZONES.map(z => `<option ${p?.zone === z.name ? 'selected' : ''}>${z.name}</option>`).join('');
  const div = document.createElement('div');
  div.className = 'modal-bg'; div.id = 'modal-bg';
  div.innerHTML = `<div class="modal">
    <h3>${p ? 'تعديل' : 'إضافة'} ${kind === 'shop' ? 'محل 🏪' : 'طيّار 🏍️'}</h3>
    <form onsubmit="savePerson(event,'${kind}','${id || ''}')">
      <div class="field"><label>الاسم</label><input name="name" required value="${esc(p?.name || '')}"></div>
      <div class="form-grid">
        <div class="field"><label>رقم الهاتف</label><input name="phone" inputmode="tel" value="${esc(p?.phone || '')}"></div>
        <div class="field"><label>المنطقة</label><select name="zone">${zoneOpts}</select></div>
      </div>
      ${kind === 'shop'
        ? `<div class="field"><label>العنوان</label><input name="address" value="${esc(p?.address || '')}"></div>`
        : `<div class="field"><label>المركبة</label><select name="vehicle">
             ${['موتوسيكل','عجلة','عربية'].map(v => `<option ${p?.vehicle === v ? 'selected' : ''}>${v}</option>`).join('')}
           </select></div>`}
      <div class="form-grid">
        <div class="field"><label>التقييم (0 - 5)</label>
          <input name="rating" type="number" min="0" max="5" step="0.1" value="${p?.rating || 0}"></div>
        <div class="field"><label>الرقم السري ${p ? '(سيبه فاضي لو مش هتغيّره)' : ''}</label>
          <input name="pin" inputmode="numeric" ${p ? '' : 'required minlength="4"'} placeholder="4 أرقام على الأقل"></div>
      </div>
      <div class="actions">
        <button class="btn btn-gold" type="submit" style="flex:1">${p ? 'حفظ التعديل' : 'إضافة'}</button>
        <button class="btn btn-ghost" type="button" onclick="closeModal()">إلغاء</button>
      </div>
    </form></div>`;
  div.addEventListener('click', e => { if (e.target === div) closeModal(); });
  document.body.appendChild(div);
};
window.closeModal = () => $('#modal-bg')?.remove();
window.savePerson = (e, kind, id) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const data = {
    name: String(f.get('name')).trim(), phone: String(f.get('phone') || ''),
    zone: String(f.get('zone')), rating: Number(f.get('rating') || 0),
    address: String(f.get('address') || ''), vehicle: String(f.get('vehicle') || 'موتوسيكل'),
    pin: String(f.get('pin') || '')
  };
  mutate(async () => {
    if (MODE === 'php') {
      if (id) await api('update_person', {method:'POST', body:{kind, id:Number(id), ...data}});
      else {
        const z = ZONES.find(x => x.name === data.zone);
        await api(kind === 'shop' ? 'create_shop' : 'create_courier',
          {method:'POST', body:{...data, lat:z?.lat, lng:z?.lng}});
        if (kind === 'courier' || data.zone) { /* المنطقة بتتظبط بالتعديل بعد الإنشاء */ }
      }
      return;
    }
    const list = kind === 'shop' ? db.shops : db.couriers;
    if (id) {
      const p = list.find(x => String(x.id) === String(id));
      Object.assign(p, data);
      if (data.pin) { p.pinHash = await hashPin(data.pin); p.demoPin = null; }
      delete p.pin;
    } else {
      const z = ZONES.find(x => x.name === data.zone) || ZONES[0];
      const p = {id: db.nextId++, ...data, lat:z.lat, lng:z.lng, rating:data.rating,
        pinHash: await hashPin(data.pin), demoPin:null, is_demo:false};
      delete p.pin;
      if (kind === 'courier') { p.online = false; p.lastSeen = 'لسه ما دخلش'; }
      list.push(p);
    }
    saveDb();
  }, id ? 'اتحفظ التعديل ✅' : 'اتضاف بنجاح ✅').then(closeModal);
};

/* ============================================================
   صفحات المحل — لوحة وطلب جديد وطلبات وتتبع، كل واحدة لوحدها
   ============================================================ */
function viewShopHome(route) {
  const shop = shopById(me.id);
  const mine = visibleOrders();
  const st = shop ? shopStats(shop) : {total:0, done:0, cod:0};
  const active = mine.filter(o => ['new','accepted','assigned','picked'].includes(o.status));
  return shell(route, `
    ${pageHead(`أهلًا ${esc(me.name)} 🏪`, `صفحتك الخاصة · 📍 ${esc(shop?.zone || 'الدقهلية')} · رسوم توصيل منطقتك ${money(ZONES.find(z => z.name === shop?.zone)?.fee || 35)}`,
      `<a class="btn btn-gold" href="#/shop/new">${icon('plus')} طلب جديد</a>`)}
    <div class="kpis">
      ${kpi('box','var(--amber-soft)','var(--amber)', active.length, 'طلب شغال دلوقتي')}
      ${kpi('check','var(--green-soft)','var(--green)', st.done, 'طلب اتسلّم')}
      ${kpi('chart','var(--blue-soft)','var(--blue)', st.total, 'إجمالي طلباتك')}
      ${kpi('cash','var(--gold-soft)','var(--amber)', money(st.cod), 'تحصيل اتسلّم')}
    </div>
    <div class="card"><div class="card-head"><span class="h-ic">${icon('route')}</span><h3>الطلبات الشغالة</h3>
      <div class="spacer"></div><a class="btn btn-ghost btn-sm" href="#/shop/orders">كل طلباتي</a></div>
      <div class="card-body">${active.length ? active.map(orderCard).join('')
        : '<div class="empty"><div class="big">🦅</div><b>مفيش طلبات شغالة</b>ابعت طلب جديد وهيوصل للأدمن فورًا.</div>'}</div></div>`);
}
function viewShopNew(route) {
  const shop = shopById(me.id);
  const fee = ZONES.find(z => z.name === shop?.zone)?.fee || 35;
  return shell(route, `
    ${pageHead('طلب توصيل جديد 📦', 'املأ بيانات العميل والطلب هيوصل للأدمن في نفس اللحظة.')}
    <div class="card"><div class="card-body">
      <form onsubmit="createOrder(event)">
        <div class="form-grid">
          <div class="field"><label>اسم العميل *</label><input name="customer_name" required></div>
          <div class="field"><label>رقم هاتف العميل *</label><input name="customer_phone" inputmode="tel" required></div>
        </div>
        <div class="field"><label>عنوان العميل بالتفصيل *</label>
          <input name="customer_address" required placeholder="الشارع، علامة مميزة، المنطقة"></div>
        <div class="field"><label>تفاصيل الطلب</label>
          <textarea name="details" rows="3" placeholder="إيه اللي هيتوصّل؟"></textarea></div>
        <div class="form-grid">
          <div class="field"><label>التحصيل من العميل (ج.م)</label>
            <input name="cod_amount" type="number" min="0" step="1" value="0"></div>
          <div class="field"><label>رسوم التوصيل (ج.م)</label>
            <input name="delivery_fee" type="number" min="0" step="1" value="${fee}">
            <span class="muted small">رسوم منطقة ${esc(shop?.zone || 'المنصورة')} الافتراضية</span></div>
        </div>
        <button class="btn btn-gold btn-block" type="submit">🦅 إرسال الطلب للأدمن</button>
      </form>
    </div></div>`);
}
window.createOrder = e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const data = {
    customer_name: String(f.get('customer_name')).trim(),
    customer_phone: String(f.get('customer_phone')).trim(),
    customer_address: String(f.get('customer_address')).trim(),
    details: String(f.get('details') || ''),
    cod_amount: Number(f.get('cod_amount') || 0),
    delivery_fee: Number(f.get('delivery_fee') || 0)
  };
  mutate(async () => {
    if (MODE === 'php') { await api('create_order', {method:'POST', body:data}); return; }
    const shop = shopById(me.id);
    db.seq++;
    db.orders.push({
      id: db.nextId++, code: 'DLV-' + db.seq, shop_id: me.id, courier_id: null,
      ...data, status: 'new', settled: 0,
      pickup_code: genPickupCode(),
      drop_lat: shop ? +shop.lat + (Math.random() - .5) * .04 : null,
      drop_lng: shop ? +shop.lng + (Math.random() - .5) * .05 : null,
      created_at: new Date().toLocaleString('ar-EG')
    });
    saveDb();
  }, 'وصل الطلب للأدمن 🦅').then(() => { location.hash = '#/shop/orders'; });
};
function viewShopOrders(route) {
  return shell(route, `
    ${pageHead('طلباتي 📦', 'كل طلبات محلك وحالة كل طلب لحظة بلحظة.',
      `<a class="btn btn-gold" href="#/shop/new">${icon('plus')} طلب جديد</a>`)}
    ${ordersToolbar(false)}
    ${ordersListHtml(visibleOrders())}`);
}

/* ============================================================
   صفحات الطيّار — صفحته وطلباته وأرباحه، كل واحدة لوحدها
   ============================================================ */
function myCourier() { return courierById(me.id); }
function viewCourierHome(route) {
  const c = myCourier();
  const on = c ? isOnline(c) : false;
  const mine = visibleOrders();
  const active = mine.filter(o => ['assigned','picked'].includes(o.status));
  const st = c ? courierStats(c) : {done:0, fees:0, cash:0};
  return shell(route, `
    <div class="courier-hero">
      <div class="big-bike">🏍️</div>
      <div style="flex:1;min-width:210px">
        <h1>${esc(me.name)}</h1>
        <div style="color:#b9c7dd;font-weight:700">📍 ${esc(c?.zone || 'الدقهلية')} · ${esc(c?.vehicle || 'موتوسيكل')} · ${c ? ratingHtml(c) : ''}</div>
        <div style="margin-top:10px;font-weight:900;color:${on ? '#2ee06f' : '#f3d97b'}">
          ${on ? '🟢 انت متاح وبتستقبل طلبات' : '⚪ انت غير متاح دلوقتي'}</div>
      </div>
      <div style="text-align:center">
        <label class="switch"><input type="checkbox" ${on ? 'checked' : ''} onchange="toggleOnline(this.checked)"><i></i></label>
        <div class="small" style="margin-top:7px;font-weight:900">${on ? 'متاح' : 'غير متاح'}</div>
      </div>
    </div>
    <div class="gps-bar">
      <span class="gps-dot ${gpsOn ? 'on' : ''}"></span>
      <span>${gpsOn ? 'GPS شغال وموقعك بيوصل للأدمن لحظة بلحظة' : 'GPS مش شغال — فعّله عشان الأدمن يشوفك على الخريطة'}</span>
      <div class="spacer"></div>
      <button class="btn ${gpsOn ? 'btn-ghost' : 'btn-gold'} btn-sm" onclick="${gpsOn ? 'stopGps();render()' : 'startGps()'}">
        📍 ${gpsOn ? 'إيقاف GPS' : 'تشغيل GPS'}</button>
    </div>
    <p class="muted small">ملحوظة بصراحة: GPS المتصفح بيشتغل طول ما الصفحة مفتوحة والشاشة منوّرة.
      لو قفلت الصفحة أو الموبايل نام، الموقع بيقف لحد ما ترجع — التتبع الخلفي الدائم محتاج تطبيق موبايل أو جهاز GPS.</p>
    <div class="kpis">
      ${kpi('box','var(--amber-soft)','var(--amber)', active.length, 'طلب شغال معاك')}
      ${kpi('check','var(--green-soft)','var(--green)', st.done, 'تسليم خلصته')}
      ${kpi('cash','var(--gold-soft)','var(--amber)', money(st.fees), 'أرباح التوصيل')}
      ${kpi('chart','var(--blue-soft)','var(--blue)', money(st.cash), 'كاش لسه معاك')}
    </div>
    <div class="card"><div class="card-head"><span class="h-ic">${icon('route')}</span><h3>طلبك الشغال</h3>
      <div class="spacer"></div><a class="btn btn-ghost btn-sm" href="#/courier/orders">كل طلباتي</a></div>
      <div class="card-body">${active.length ? active.map(orderCard).join('')
        : '<div class="empty"><div class="big">🏍️</div><b>مفيش طلب شغال</b>خليك متاح وGPS شغال، وأول طلب هيظهر هنا.</div>'}</div></div>
    <div class="track-wrap" style="margin-bottom:16px"><div id="map" class="mini"></div>
      <div class="map-live"><i></i> موقعك على الخريطة</div></div>`);
}
function viewCourierOrders(route) {
  return shell(route, `
    ${pageHead('طلباتي 📦', 'الطلبات اللي اتعيّنت ليك وحالتها.')}
    ${ordersToolbar(false)}
    ${ordersListHtml(visibleOrders())}`);
}
function viewCourierEarnings(route) {
  const c = myCourier();
  const st = c ? courierStats(c) : {done:0, fees:0, cash:0};
  const done = visibleOrders().filter(o => o.status === 'delivered');
  return shell(route, `
    ${pageHead('أرباحي 💰', 'أرباح التوصيل والكاش اللي معاك.')}
    <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
      ${kpi('check','var(--green-soft)','var(--green)', st.done, 'تسليم')}
      ${kpi('cash','var(--gold-soft)','var(--amber)', money(st.fees), 'أرباح توصيل')}
      ${kpi('chart','var(--blue-soft)','var(--blue)', money(st.cash), 'كاش لسه ما اتسوّاش')}
    </div>
    <div class="card"><div class="card-head"><span class="h-ic">${icon('cash')}</span><h3>تسليماتك</h3></div>
      <div class="tbl-wrap"><table class="tbl">
        <tr><th>الطلب</th><th>المحل</th><th>العميل</th><th>تحصيل</th><th>رسومك</th><th>التسوية</th></tr>
        ${done.length ? done.map(o => `<tr>
          <td dir="ltr"><b>${esc(o.code)}</b></td><td>${esc(shopById(o.shop_id)?.name || '')}</td>
          <td>${esc(o.customer_name)}</td><td>${money(o.cod_amount)}</td><td><b>${money(o.delivery_fee)}</b></td>
          <td>${num(o.settled) ? '<span class="pill delivered">متسوّي</span>' : '<span class="pill new">لسه</span>'}</td>
        </tr>`).join('') : '<tr><td colspan="6" class="muted">لسه مفيش تسليمات.</td></tr>'}
      </table></div></div>`);
}
window.toggleOnline = on => mutate(async () => {
  if (MODE === 'php') { await api('online', {method:'POST', body:{online:on}}); return; }
  const c = db.couriers.find(x => x.id === me.id);
  if (c) { c.online = on; c.lastSeen = 'دلوقتي'; saveDb(); }
}, on ? 'بقيت متاح 🟢' : 'بقيت غير متاح ⚪');

/* ============================================================
   التتبع الحي — صفحة لوحدها
   خريطة OpenStreetMap فقط (+ قمر صناعي Esri) — بدون أي API key
   ============================================================ */
let map = null, baseLayer = null, satellite = false;
let markers = {}, routeLines = [], zoneCircles = [], trailLine = null, replayMarker = null;
let selectedCourierId = null, followCourier = false;
let sheetCollapsed = false, layersOpen = false;
let layers = {shops:true, zones:false, trail:true, routes:true};
let trails = {};   // id -> [[lat,lng],...] تاريخ حركة الطيّار
let speeds = {}, bearings = {}, lastSeenAt = {};
let gpsOn = false, watchId = null, wakeLock = null, gpsCircle = null;

function viewTracking(route) {
  const title = me.role === 'admin' ? 'التتبع الحي 🗺️' : 'تتبع الطيّارين 🗺️';
  return shell(route, `
    ${pageHead(title, 'كل طيّار 🏍️ على الخريطة لحظة بلحظة داخل الدقهلية.')}
    <div class="track-wrap">
      <div id="map"></div>
      <div class="map-tools" role="toolbar" aria-label="أدوات الخريطة">
        <span class="map-live"><i></i> حي · ${couriers.filter(isOnline).length} متاح</span>
        <button type="button" onclick="fitMap()" title="كل الطيّارين" aria-label="كل الطيّارين">⛶</button>
        <button type="button" onclick="centerMansoura()" title="المنصورة" aria-label="المنصورة">📍</button>
        <button type="button" id="follow-btn" class="${followCourier ? 'on' : ''}" onclick="toggleFollow()" title="تتبّع الطيّار" aria-label="تتبّع الطيّار">◎</button>
        <button type="button" id="sat-btn" class="${satellite ? 'on' : ''}" onclick="toggleSatellite()" title="قمر صناعي" aria-label="قمر صناعي">🛰️</button>
        <button type="button" onclick="replayTrail()" title="إعادة المسار" aria-label="إعادة المسار">▶️</button>
        <button type="button" onclick="trafficInfo()" title="المرور" aria-label="المرور">🚦</button>
        <button type="button" id="layers-btn" class="${layersOpen ? 'on' : ''}" onclick="toggleLayersPop()" title="الطبقات" aria-label="الطبقات" aria-expanded="${layersOpen}">🗂️</button>
      </div>
      <div class="layer-box" id="layer-box" ${layersOpen ? '' : 'hidden'}>
        <label><input type="checkbox" ${layers.shops ? 'checked' : ''} onchange="toggleLayer('shops',this.checked)"> 🏪 المحلات</label>
        <label><input type="checkbox" ${layers.routes ? 'checked' : ''} onchange="toggleLayer('routes',this.checked)"> خطوط المسار</label>
        <label><input type="checkbox" ${layers.trail ? 'checked' : ''} onchange="toggleLayer('trail',this.checked)"> أثر الحركة</label>
        <label><input type="checkbox" ${layers.zones ? 'checked' : ''} onchange="toggleLayer('zones',this.checked)"> مناطق الدقهلية</label>
      </div>
      <div class="track-sheet" id="track-sheet" hidden></div>
    </div>
    <p class="muted small track-note" style="margin-top:12px">الخريطة من OpenStreetMap المفتوحة — من غير أي مفاتيح.
      موقع الطيّار بيحدّث طول ما صفحته مفتوحة وGPS شغال عنده.</p>`);
}
function pinIcon(kind, emoji, name, on, bearing) {
  return L.divIcon({
    className: '', iconSize: [52, 52], iconAnchor: [26, 48],
    html: `<div class="marker-pin ${kind}">
      ${kind === 'courier' && on ? '<span class="pin-pulse"></span>' : ''}
      ${kind === 'courier' ? `<span class="dir-arrow" style="transform:rotate(${bearing || 0}deg)"></span>` : ''}
      <div class="pin-body"><span class="pin-emoji">${emoji}</span></div>
      ${name ? `<span class="marker-name">${esc(name)}</span>` : ''}
    </div>`
  });
}
function initMap(mini) {
  const el = $('#map');
  if (!el || typeof L === 'undefined') return;
  destroyMap();
  map = L.map(el, {zoomControl: false}).setView(MANSOURA, mini ? 13 : 12);
  L.control.zoom({position: 'topleft'}).addTo(map);
  addBaseLayer();
  map.on('dragstart', () => { if (followCourier) { followCourier = false; $('#follow-btn')?.classList.remove('on'); renderTrackSheet(true); } });
  updateMarkers(true);
  if (mini) {
    const c = myCourier();
    if (c && c.lat != null) map.setView([+c.lat, +c.lng], 14);
  } else {
    renderCourierSelect(); renderTrackSheet(true);
  }
  setTimeout(() => map && map.invalidateSize(), 120);
}
function addBaseLayer() {
  if (baseLayer) map.removeLayer(baseLayer);
  baseLayer = satellite
    ? L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {maxZoom: 18, attribution: 'Esri World Imagery'})
    : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {maxZoom: 19, attribution: '© OpenStreetMap'});
  baseLayer.addTo(map);
}
function destroyMap() {
  if (map) { map.remove(); map = null; }
  markers = {}; routeLines = []; zoneCircles = []; trailLine = null; replayMarker = null; gpsCircle = null;
}
function animateMarker(m, to, dur = 1400) {
  const from = m.getLatLng();
  if (Math.abs(to[0] - from.lat) < 1e-7 && Math.abs(to[1] - from.lng) < 1e-7) return;
  const start = performance.now(), dLat = to[0] - from.lat, dLng = to[1] - from.lng;
  cancelAnimationFrame(m._anim);
  const step = t => {
    const p = Math.min(1, (t - start) / dur);
    const e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    m.setLatLng([from.lat + dLat * e, from.lng + dLng * e]);
    if (followCourier && map && String(m._cid) === String(selectedCourierId)) map.panTo(m.getLatLng(), {animate:false});
    if (p < 1) m._anim = requestAnimationFrame(step);
  };
  m._anim = requestAnimationFrame(step);
}
function noteMovement(c) {
  const pt = [+c.lat, +c.lng];
  const trail = trails[c.id] || (trails[c.id] = []);
  const last = trail[trail.length - 1];
  if (!last || distKm({lat:last[0], lng:last[1]}, c) > 0.02) {
    if (last) {
      bearings[c.id] = bearingDeg(last, pt);
      const dt = (Date.now() - (lastSeenAt[c.id] || Date.now())) / 1000;
      if (dt > 1 && dt < 300) {
        const v = distKm({lat:last[0], lng:last[1]}, c) / dt * 3600;
        if (v < 140) speeds[c.id] = speeds[c.id] == null ? v : speeds[c.id] * .5 + v * .5;
      }
    }
    trail.push(pt);
    if (trail.length > 120) trail.shift();
    lastSeenAt[c.id] = Date.now();
  }
}
function updateMarkers(instant) {
  if (!map) return;
  const seen = new Set();
  couriers.filter(c => c.lat != null && c.lng != null).forEach(c => {
    noteMovement(c);
    const key = 'c' + c.id; seen.add(key);
    const on = isOnline(c);
    if (!markers[key]) {
      markers[key] = L.marker([+c.lat, +c.lng], {icon: pinIcon('courier', '🏍️', c.name.split(' ')[0], on, bearings[c.id])})
        .addTo(map).on('click', () => selectCourier(c.id));
      markers[key]._cid = c.id; markers[key]._on = on;
    } else {
      if (markers[key]._on !== on) {
        markers[key].setIcon(pinIcon('courier', '🏍️', c.name.split(' ')[0], on, bearings[c.id]));
        markers[key]._on = on;
      } else {
        const arrow = markers[key].getElement()?.querySelector('.dir-arrow');
        if (arrow) arrow.style.transform = `rotate(${bearings[c.id] || 0}deg)`;
      }
      if (instant) markers[key].setLatLng([+c.lat, +c.lng]);
      else animateMarker(markers[key], [+c.lat, +c.lng]);
    }
  });
  if (layers.shops) shops.filter(s => s.lat != null && s.lng != null).forEach(s => {
    const key = 's' + s.id; seen.add(key);
    if (!markers[key]) markers[key] = L.marker([+s.lat, +s.lng], {icon: pinIcon('shop', '🏪', s.name.split(' ')[0])}).addTo(map);
  });
  Object.keys(markers).forEach(k => {
    if (!seen.has(k)) { map.removeLayer(markers[k]); delete markers[k]; }
  });
  drawRoutes(); drawZones(); drawTrail();
}
function drawRoutes() {
  routeLines.forEach(l => map.removeLayer(l)); routeLines = [];
  if (!layers.routes) return;
  orders.filter(o => ['assigned','picked'].includes(o.status)).forEach(o => {
    const shop = shopById(o.shop_id), cust = custPoint(o, shop), courier = courierById(o.courier_id);
    if (shop?.lat != null && cust) {
      routeLines.push(L.polyline([[+shop.lat, +shop.lng], [cust.lat, cust.lng]],
        {color:'#c9a227', weight:4, dashArray:'2 9', lineCap:'round'}).addTo(map));
      routeLines.push(L.marker([cust.lat, cust.lng], {icon: pinIcon('cust', '🏠', 'العميل')}).addTo(map));
    }
    const target = o.status === 'picked' ? cust : shop;
    if (courier?.lat != null && target) {
      routeLines.push(L.polyline([[+courier.lat, +courier.lng], [+target.lat, +target.lng]],
        {color:'#159947', weight:4, opacity:.75, dashArray:'8 8'}).addTo(map));
    }
  });
}
function drawZones() {
  zoneCircles.forEach(z => map.removeLayer(z)); zoneCircles = [];
  if (!layers.zones) return;
  ZONES.forEach(z => {
    zoneCircles.push(L.circle([z.lat, z.lng], {radius: z.name === 'المنصورة' ? 6000 : 9000,
      color:'#0a1628', weight:1.5, fillColor:'#c9a227', fillOpacity:.08})
      .addTo(map).bindTooltip(`📍 ${z.name} · ${money(z.fee)}`));
  });
}
function drawTrail() {
  if (trailLine) { map.removeLayer(trailLine); trailLine = null; }
  if (!layers.trail || selectedCourierId == null) return;
  const pts = trails[selectedCourierId] || [];
  if (pts.length > 1) trailLine = L.polyline(pts, {color:'#2470c9', weight:3, opacity:.65}).addTo(map);
}
function renderCourierSelect() {
  const el = $('#courier-select'); if (!el) return;
  el.innerHTML = couriers.filter(c => c.lat != null).map(c =>
    `<button type="button" class="${String(c.id) === String(selectedCourierId) ? 'on' : ''}" onclick="selectCourier('${c.id}')">
      ${isOnline(c) ? '🟢' : '⚪'} 🏍️ ${esc(c.name)}</button>`).join('');
}
let sheetAt = 0;
function renderTrackSheet(force) {
  const now = Date.now();
  if (!force && now - sheetAt < 900) return;
  sheetAt = now;
  const el = $('#track-sheet'); if (!el) return;
  const cs = couriers.filter(c => c.lat != null && c.lng != null);
  if (!cs.length) { el.hidden = true; return; }
  let c = cs.find(x => String(x.id) === String(selectedCourierId));
  if (!c) { c = cs.find(x => isOnline(x) && activeOrderFor(x.id)) || cs.find(isOnline) || cs[0]; selectedCourierId = c.id; }
  const on = isOnline(c), o = activeOrderFor(c.id), shop = o ? shopById(o.shop_id) : null;
  const target = o ? (o.status === 'picked' ? custPoint(o, shop) : shop) : null;
  const km = target ? distKm(c, target) : null;
  const ago = lastSeenAt[c.id] ? Math.round((now - lastSeenAt[c.id]) / 1000) : null;
  const seenTxt = ago == null ? (c.last_seen || c.lastSeen || '—')
    : ago < 8 ? 'دلوقتي' : ago < 60 ? `من ${ago} ثانية` : `من ${Math.round(ago / 60)} دقيقة`;
  el.hidden = false;
  el.classList.toggle('collapsed', sheetCollapsed);
  el.innerHTML = `
    <button type="button" class="sheet-handle" onclick="toggleSheet()"
      aria-expanded="${!sheetCollapsed}" aria-label="${sheetCollapsed ? 'توسيع كارت الطيّار' : 'طي كارت الطيّار'}"><i></i></button>
    <div class="courier-select" id="courier-select"></div>
    <div class="ts-row">
      <div class="ts-ava">🏍️<span class="dot ${on ? 'on' : ''}"></span></div>
      <div class="ts-main">
        <div class="ts-name">${esc(c.name)} ${ratingHtml(c)}
          <span class="pill ${on ? 'delivered' : 'rejected'}">${on ? (o ? 'في طلب شغال' : 'متاح') : 'غير متاح'}</span></div>
        <div class="ts-sub">${o ? `${STATUS[o.status]} · ${o.status === 'picked' ? 'في الطريق للعميل' : 'رايح يستلم من ' + esc(shop?.name || '')} · ${esc(o.code)}`
          : `📍 ${esc(c.zone || 'الدقهلية')} · مستني طلب`}</div>
      </div>
    </div>
    <div class="ts-meta">
      <span class="chip">⏱ ${km != null ? etaMins(km) + ' دقيقة' : '—'}</span>
      <span class="chip">📍 ${km != null ? km.toFixed(1) + ' كم' : '—'}</span>
      <span class="chip">🏁 ${Math.round(speeds[c.id] || 0)} كم/س</span>
      <span class="chip">🕐 ${esc(seenTxt)}</span>
    </div>
    <div class="ts-actions">${contactBtns(c.phone)}
      <button type="button" class="btn ${followCourier ? 'btn-gold' : 'btn-navy'} btn-sm" onclick="toggleFollow()">
        ${followCourier ? '● بنتبعه' : '◎ تتبّع'}</button>
    </div>`;
  renderCourierSelect();
}
window.selectCourier = id => {
  selectedCourierId = id;
  renderTrackSheet(true); drawTrail();
  const m = markers['c' + id];
  if (m && map) map.flyTo(m.getLatLng(), Math.max(map.getZoom(), 14), {duration:.7});
};
window.toggleFollow = () => {
  followCourier = !followCourier;
  $('#follow-btn')?.classList.toggle('on', followCourier);
  renderTrackSheet(true);
  if (followCourier && selectedCourierId != null) {
    const m = markers['c' + selectedCourierId];
    if (m && map) map.panTo(m.getLatLng(), {animate:true});
  }
  toast(followCourier ? 'بنتبع الطيّار على الخريطة 🏍️' : 'وقفنا تتبع الطيّار');
};
window.toggleSatellite = () => {
  satellite = !satellite;
  $('#sat-btn')?.classList.toggle('on', satellite);
  if (map) addBaseLayer();
  toast(satellite ? '🛰️ عرض القمر الصناعي' : '🗺️ عرض الخريطة العادية');
};
window.toggleLayer = (name, on) => { layers[name] = on; updateMarkers(true); };
window.toggleLayersPop = () => {
  layersOpen = !layersOpen;
  const box = $('#layer-box'), btn = $('#layers-btn');
  if (box) box.hidden = !layersOpen;
  if (btn) { btn.classList.toggle('on', layersOpen); btn.setAttribute('aria-expanded', layersOpen); }
};
window.toggleSheet = () => {
  sheetCollapsed = !sheetCollapsed;
  renderTrackSheet(true);
  setTimeout(() => map && map.invalidateSize(), 60);
};
window.fitMap = () => {
  if (!map) return;
  const pts = Object.values(markers).map(m => m.getLatLng());
  if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(.18));
  else map.setView(MANSOURA, 12);
};
window.centerMansoura = () => { if (map) map.flyTo(MANSOURA, 12, {duration:.8}); };
window.trafficInfo = () => toast('بيانات مرور حية مش متاحة في النسخة دي — وقت الوصول محسوب بالمسافة ومتوسط سرعة الطيّار.');
window.replayTrail = () => {
  const pts = trails[selectedCourierId] || [];
  if (!map || pts.length < 2) return toast('لسه مفيش مسار كفاية للإعادة — سيب الطيّار يتحرك شوية.', 'err');
  if (replayMarker) map.removeLayer(replayMarker);
  replayMarker = L.marker(pts[0], {icon: pinIcon('courier', '🏍️', 'إعادة')}).addTo(map);
  let i = 0;
  const step = () => {
    i++;
    if (i >= pts.length) { setTimeout(() => { if (replayMarker) map.removeLayer(replayMarker); replayMarker = null; }, 900); return; }
    animateMarker(replayMarker, pts[i], 420);
    setTimeout(step, 440);
  };
  toast('▶️ بنعيد مسار الطيّار');
  step();
};

/* ---------- GPS الطيّار ---------- */
async function startGps() {
  if (!navigator.geolocation) return toast('المتصفح ده مش بيدعم GPS', 'err');
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) { /* اختياري */ }
  watchId = navigator.geolocation.watchPosition(async pos => {
    gpsOn = true;
    const {latitude: lat, longitude: lng, accuracy} = pos.coords;
    try {
      if (MODE === 'php') await api('location', {method:'POST', body:{lat, lng}});
      else {
        const c = db.couriers.find(x => x.id === me.id);
        if (c) { c.lat = lat; c.lng = lng; c.online = true; c.lastSeen = 'دلوقتي'; saveDb(); }
        couriers = db.couriers;
      }
    } catch (e) { /* هنحاول تاني مع القراءة الجاية */ }
    if (map) {
      updateMarkers(false);
      if (gpsCircle) map.removeLayer(gpsCircle);
      gpsCircle = L.circle([lat, lng], {radius: accuracy || 30, color:'#2470c9', fillOpacity:.12}).addTo(map);
    }
    const bar = $('.gps-bar span:nth-child(2)');
    if (bar) bar.textContent = 'GPS شغال وموقعك بيوصل للأدمن لحظة بلحظة';
    $('.gps-dot')?.classList.add('on');
  }, () => toast('مش قادرين نوصل لموقعك — فعّل إذن الموقع من المتصفح', 'err'),
  {enableHighAccuracy: true, maximumAge: 5000, timeout: 20000});
  toast('📍 بنشغّل GPS…');
}
window.startGps = startGps;
function stopGps() {
  if (watchId != null) navigator.geolocation?.clearWatch(watchId);
  watchId = null; gpsOn = false;
  wakeLock?.release().catch(() => {}); wakeLock = null;
}
window.stopGps = stopGps;

/* ============================================================
   صفحات دخول منفصلة — أدمن / محل / طيّار، كل واحدة بتصميمها
   ============================================================ */
const LOGIN_PAGES = {
  admin: {emoji:'🦅', title:'دخول الأدمن', sub:'غرفة عمليات النسر: الطلبات، التتبع الحي، الطيّارين والمحلات والتسوية.',
    feats:[['box','طلبات لحظية','تنبيه فوري مع كل طلب جديد'],['map','تتبع حي','كل طيّار على الخريطة'],
           ['users','إدارة كاملة','محلات وطيّارين ورسوم مناطق']]},
  shop: {emoji:'🏪', title:'دخول المحل', sub:'صفحتك الخاصة: ابعت طلباتك وتابع حالتها لحد ما توصل للعميل.',
    feats:[['bolt','طلب في ثواني','يوصل للأدمن فورًا'],['route','تابع طلبك','من التحضير لحد باب العميل'],
           ['cash','حسابات واضحة','تحصيل ورسوم كل طلب']]},
  courier: {emoji:'🏍️', title:'دخول الطيّار', sub:'صفحتك على الطريق: طلباتك، موقعك الحي، وأرباحك أول بأول.',
    feats:[['map','GPS حي','موقعك بيوصل للأدمن'],['box','طلباتك واضحة','استلم من المحل بكود زي 444'],
           ['cash','أرباحك','رسومك وكاشك في مكان واحد']]}
};
function viewLogin(role) {
  const page = LOGIN_PAGES[role];
  loginRole = role;
  const opts = role === 'shop'
    ? shops.map(s => `<option value="${s.id}">${esc(s.name)}${s.is_demo ? ' (تجريبي)' : ''}${s.zone ? ' — ' + esc(s.zone) : ''}</option>`).join('')
    : couriers.map(c => `<option value="${c.id}">${esc(c.name)}${c.is_demo ? ' (تجريبي)' : ''}${c.zone ? ' — ' + esc(c.zone) : ''}</option>`).join('');
  const form = needsSetup && role === 'admin' ? `
      <h2>إعداد أول مرة 🦅</h2>
      <p class="sub">اختار الرقم السري للأدمن (6 خانات على الأقل). ده رقمك انت بس، ومش بيظهر لحد.</p>
      <form onsubmit="doSetup(event)">
        <div class="field"><label>رقم الأدمن السري</label>
          <input class="pin-input" name="pin" type="password" inputmode="numeric" autocomplete="new-password" required minlength="6"></div>
        <div class="field"><label>كرره تاني</label>
          <input class="pin-input" name="pin_confirm" type="password" inputmode="numeric" autocomplete="new-password" required minlength="6"></div>
        <button class="btn btn-gold btn-block" type="submit">حفظ والدخول كأدمن</button>
      </form>`
    : `
      <h2>${page.title}</h2><p class="sub">${page.sub}</p>
      ${MODE === 'trial' && role !== 'admin' ? `<div class="demo-note">🧪 <b>تجريبي:</b> الرقم السري للتجربة <b>${role === 'shop' ? '1111' : '2222'}</b></div>` : ''}
      <form onsubmit="doLogin(event)">
        ${role !== 'admin' ? `<div class="field"><label>اختار ${role === 'shop' ? 'المحل' : 'اسمك'}</label>
          <select name="id" required>${opts || '<option value="">لسه مفيش حسابات — الأدمن يضيفها من صفحته</option>'}</select></div>` : ''}
        <div class="field"><label>الرقم السري</label>
          <input class="pin-input" name="pin" type="password" inputmode="numeric" autocomplete="current-password" required></div>
        <button class="btn btn-gold btn-block" type="submit">دخول ${page.emoji}</button>
      </form>`;
  return topbar() + `
  <section class="hero"><div class="hero-eagle">${EAGLE}</div><div class="hero-in">
    <div>
      <span class="badge"><i></i> النسر للتوصيل · الدقهلية</span>
      <h1>${page.emoji} ${page.title}</h1>
      <p class="lead">${page.sub}</p>
      <div class="hero-feats" style="grid-template-columns:repeat(3,1fr)">
        ${page.feats.map(([ic, t, s]) => `<div class="hero-feat">${icon(ic)}<b>${t}</b><span>${s}</span></div>`).join('')}
      </div>
      <div class="actions" style="margin-top:26px">
        ${Object.entries(LOGIN_PAGES).filter(([r]) => r !== role).map(([r, p]) =>
          `<a class="btn btn-ghost" href="#/login/${r}" style="background:rgba(255,255,255,.08);color:#fff;border-color:rgba(255,255,255,.25)">${p.emoji} ${p.title}</a>`).join('')}
        <a class="btn btn-ghost" href="#/home" style="background:transparent;color:#b9c7dd;border-color:transparent">← الصفحة الرئيسية</a>
      </div>
    </div>
    <div class="login-card">${form}
      <div class="secure-note">${icon('lock')} دخول مشفّر وآمن — الرقم السري مش بيظهر لحد</div>
    </div>
  </div></section>
  <footer class="footer"><b>🦅 النسر للتوصيل</b><br>توصيل سريع وآمن داخل الدقهلية</footer>`;
}

/* ============================================================
   الراوتر والتشغيل
   ============================================================ */
const ROUTES = {
  '/admin/orders': viewAdminOrders,
  '/admin/couriers': viewAdminCouriers,
  '/admin/shops': viewAdminShops,
  '/admin/settings': viewAdminSettings,
  '/admin/tracking': viewTracking,
  '/shop': viewShopHome,
  '/shop/new': viewShopNew,
  '/shop/orders': viewShopOrders,
  '/shop/tracking': viewTracking,
  '/courier': viewCourierHome,
  '/courier/orders': viewCourierOrders,
  '/courier/earnings': viewCourierEarnings
};
const HOME_ROUTE = {admin:'/admin/orders', shop:'/shop', courier:'/courier'};
function currentRoute() {
  const h = location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/home';
}
function render() {
  const route = currentRoute();
  destroyMap();
  if (!me) {
    if (route.startsWith('/login/')) {
      const role = route.split('/')[2];
      $('#app').innerHTML = LOGIN_PAGES[role] ? viewLogin(role) : viewHome();
    } else {
      $('#app').innerHTML = viewHome();
      if (location.hash === '#login') $('#login')?.scrollIntoView({behavior:'smooth'});
    }
    return;
  }
  if (route === '/home' || route.startsWith('/login/') || !ROUTES[route] ||
      !route.startsWith('/' + me.role)) {
    location.hash = '#' + HOME_ROUTE[me.role];
    return;
  }
  $('#app').innerHTML = ROUTES[route](route);
  if (route.endsWith('/tracking')) initMap(false);
  else if (route === '/courier') initMap(true);
}
window.addEventListener('hashchange', render);

/* محاكاة حركة الطيّارين التجريبيين (تجربة بس) */
function simulateStep() {
  if (MODE === 'trial') {
    let changed = false;
    db.couriers.filter(c => c.is_demo && c.online && c.lat != null).forEach(c => {
      const o = activeOrderFor(c.id);
      const shop = o ? shopById(o.shop_id) : null;
      const target = o ? (o.status === 'picked' ? custPoint(o, shop) : shop)
                       : ZONES.find(z => z.name === c.zone);
      if (!target) return;
      const d = distKm(c, target);
      if (d < 0.05) return;
      const step = Math.min(0.12 / Math.max(d, 0.12), 0.06);
      c.lat = +c.lat + (+target.lat - +c.lat) * step;
      c.lng = +c.lng + (+target.lng - +c.lng) * step;
      c.lastSeen = 'دلوقتي'; changed = true;
    });
    if (changed) { saveDb(); couriers = db.couriers; }
  } else if (demoMode && me?.role === 'admin') {
    api('simulate', {method:'POST', body:{}}).catch(() => {});
  }
}
function isTyping() {
  const a = document.activeElement;
  return a && ['INPUT','SELECT','TEXTAREA'].includes(a.tagName) && a.id !== 'order-search';
}
async function tick() {
  if (!me) return;
  simulateStep();
  try { await refreshData(); } catch (e) { return; }
  const route = currentRoute();
  if (route.endsWith('/tracking') || route === '/courier') {
    if (map) { updateMarkers(false); renderTrackSheet(false); }
    return;
  }
  if (!isTyping() && !$('#modal-bg')) render();
}
async function boot() {
  $('#app').innerHTML = '<div style="max-width:900px;margin:60px auto;padding:0 18px">' +
    '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>';
  try {
    if (MODE === 'trial') loadTrial();
    else await loadPhp();
  } catch (e) {
    $('#app').innerHTML = `<div style="max-width:560px;margin:80px auto;padding:0 18px;text-align:center">
      <div style="font-size:52px">🦅</div><h2>مش قادرين نوصل للخادم</h2>
      <p class="muted">اتأكد إن ملفات الموقع وقاعدة البيانات متظبطة على الاستضافة، وجرّب تاني.</p>
      <button class="btn btn-gold" onclick="location.reload()">إعادة المحاولة</button></div>`;
    return;
  }
  firstLoad = true; checkNewOrders();
  render();
  clearInterval(pollTimer);
  pollTimer = setInterval(tick, 4000);
  if (MODE === 'trial') {
    window.addEventListener('storage', e => {
      if (e.key === KEY) { loadTrial(); if (!isTyping() && !$('#modal-bg')) render(); }
    });
  }
}
boot();
