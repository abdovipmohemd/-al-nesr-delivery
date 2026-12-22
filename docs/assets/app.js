'use strict';
/* النسر للتوصيل — نسخة GitHub Pages التجريبية (بيانات الجهاز فقط) */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => Number(n || 0).toLocaleString('ar-EG') + ' ج.م';
const STATUS = {new:'طلب جديد', accepted:'تم القبول', assigned:'اتعيّن مندوب', picked:'في الطريق', delivered:'تم التوصيل', rejected:'مرفوض'};
const STEPS = ['new','accepted','assigned','picked','delivered'];
const STEP_LABEL = {new:'تم الاستلام', accepted:'جاري التحضير', assigned:'المندوب جاي', picked:'في الطريق', delivered:'تم التوصيل'};
const KEY = 'al-nesr-trial-v1';
const EAGLE = `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M10 42c11-16 26-25 42-27-5 4-7 9-8 14 3-1 7-1 10 0-7 9-17 15-29 16l5 7-9-4-7 6 1-9c-2 0-4-1-5-3z" fill="#c9a227"/><circle cx="43" cy="24" r="2.6" fill="#0a1628"/></svg>`;

async function hashPin(pin) {
  const text = 'al-nesr-trial:' + pin;
  if (crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2,'0')).join('');
  }
  let h = 0; for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 'fallback-' + h.toString(16);
}
function seed() {
  return {
    adminPinHash: null, seq: 1000, nextId: 10,
    shops: [
      {id:1, name:'مطعم النسر التجريبي', phone:'01000000001', address:'وسط البلد، القاهرة', lat:30.0444, lng:31.2357, pinHash:null, demoPin:'1111', is_demo:true},
      {id:2, name:'محل تجريبي تاني', phone:'01000000002', address:'مدينة نصر، القاهرة', lat:30.0626, lng:31.3364, pinHash:null, demoPin:'1111', is_demo:true}
    ],
    couriers: [
      {id:1, name:'مندوب تجريبي ١', phone:'01000000011', vehicle:'موتوسيكل', lat:30.0500, lng:31.2400, online:true, lastSeen:'دلوقتي', pinHash:null, demoPin:'2222', is_demo:true},
      {id:2, name:'مندوب تجريبي ٢', phone:'01000000012', vehicle:'موتوسيكل', lat:30.0700, lng:31.3200, online:true, lastSeen:'دلوقتي', pinHash:null, demoPin:'2222', is_demo:true},
      {id:3, name:'مندوب تجريبي ٣', phone:'01000000013', vehicle:'عجلة', lat:30.0300, lng:31.2100, online:false, lastSeen:'من شوية', pinHash:null, demoPin:'2222', is_demo:true}
    ],
    orders: []
  };
}
let db;
try { db = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch (e) { db = seed(); }
let me = null;
try { me = JSON.parse(sessionStorage.getItem(KEY + '-me')); } catch (e) {}
let loginRole = 'admin', map = null, markers = {}, knownNew = new Set(), firstLoad = true;
let watchId = null, wakeLock = null, simulateTimer = null;

function save() { localStorage.setItem(KEY, JSON.stringify(db)); }
save();
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3400);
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
  } catch (e) {}
}
function distKm(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return 999;
  const R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180;
  const x = Math.sin(dLat/2)**2 + Math.cos(a.lat*Math.PI/180) * Math.cos(b.lat*Math.PI/180) * Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1-x));
}
const shopById = id => db.shops.find(s => s.id === id);
const courierById = id => db.couriers.find(c => c.id === id);
function visibleOrders() {
  let list = [...db.orders].sort((a,b) => b.id - a.id);
  if (me.role === 'shop') list = list.filter(o => o.shop_id === me.id);
  if (me.role === 'courier') list = list.filter(o => o.courier_id === me.id);
  return list;
}
function topbar() {
  const roleName = {admin:'الأدمن', shop:'محل', courier:'مندوب'}[me?.role] || '';
  return `<header class="topbar"><div class="topbar-in">
    <div class="logo">${EAGLE}</div>
    <div><div class="brand-name">النسر للتوصيل</div><div class="brand-sub">Al-Nesr Delivery</div></div>
    <div class="spacer"></div>
    ${me ? `<div class="user-chip"><span class="who">${esc(me.name)}</span><span class="role-tag">${roleName}</span>
      <button class="btn-logout" onclick="logout()">تسجيل خروج</button></div>` : ''}
  </div></header>`;
}
window.logout = () => {
  stopGps(); clearInterval(simulateTimer);
  me = null; sessionStorage.removeItem(KEY + '-me');
  renderLanding();
};

/* ---------- Landing / login ---------- */
function renderLanding() {
  const needsSetup = !db.adminPinHash;
  const shopOpts = db.shops.map(s => `<option value="${s.id}">${esc(s.name)}${s.is_demo?' (تجريبي)':''}</option>`).join('');
  const courierOpts = db.couriers.map(c => `<option value="${c.id}">${esc(c.name)}${c.is_demo?' (تجريبي)':''}</option>`).join('');
  $('#app').innerHTML = topbar() + `
  <section class="hero"><div class="hero-in">
    <div>
      <h1>توصيل سريع ومتابعة لحظية<br>من المحل لحد باب العميل <span class="gold">بقوة النسر</span></h1>
      <p class="lead">المحل يبعت الطلب، الإدارة تقبل وتعيّن أقرب مندوب، والمندوب بيتحرك على الخريطة لحظة بلحظة لحد التسليم بكود تأكيد.</p>
      <div class="hero-points">
        <div class="point"><b>طلب يوصل فورًا</b><span>من صفحة المحل لغرفة العمليات في ثواني</span></div>
        <div class="point"><b>تتبع GPS حي</b><span>كل مندوب على الخريطة طول ما هو شغال</span></div>
        <div class="point"><b>تعيين الأقرب</b><span>النظام يختار أقرب مندوب متاح تلقائيًا</span></div>
        <div class="point"><b>تسوية كاش واضحة</b><span>تحصيل كل مندوب ومحل بالأرقام والتقارير</span></div>
      </div>
      <p class="lead" style="font-size:14px;margin-top:18px">للتجربة على جهاز واحد: افتح الصفحة في تبويبات مختلفة، كل تبويب بدور مختلف، والبيانات هتتزامن بينهم.</p>
    </div>
    <div class="login-card">
      ${needsSetup ? `
      <h2>إعداد أول مرة</h2>
      <p class="hint">اختار الرقم السري للأدمن بنفسك. في النسخة التجريبية الرقم بيتخزن مشفرًا على الجهاز ده بس.</p>
      <form onsubmit="doSetup(event)" autocomplete="off">
        <div class="field"><label>رقم الأدمن السري (6 خانات على الأقل)</label>
          <input id="setup-pin" class="pin-input" type="password" inputmode="numeric" autocomplete="new-password" value="" required minlength="6"></div>
        <div class="field"><label>اكتبه تاني للتأكيد</label>
          <input id="setup-pin2" class="pin-input" type="password" inputmode="numeric" autocomplete="new-password" value="" required minlength="6"></div>
        <button class="btn btn-gold btn-block" type="submit">حفظ والدخول كأدمن</button>
      </form>` : `
      <h2>تسجيل الدخول</h2>
      <p class="hint">اختار نوع الحساب وادخل الرقم السري</p>
      <div class="role-tabs">
        ${[['admin','الأدمن'],['shop','محل'],['courier','مندوب']].map(([r,l]) =>
          `<button type="button" class="${loginRole===r?'on':''}" onclick="setRole('${r}')">${l}</button>`).join('')}
      </div>
      <form onsubmit="doLogin(event)" autocomplete="off">
        ${loginRole==='shop' ? `<div class="field"><label>المحل</label><select id="login-id">${shopOpts}</select></div>` : ''}
        ${loginRole==='courier' ? `<div class="field"><label>المندوب</label><select id="login-id">${courierOpts}</select></div>` : ''}
        <div class="field"><label>الرقم السري</label>
          <input id="login-pin" class="pin-input" type="password" inputmode="numeric" autocomplete="off" value="" required></div>
        <button class="btn btn-gold btn-block" type="submit">دخول</button>
      </form>
      <div class="demo-note">أرقام تجريبية: المحل <b>1111</b> — المندوب <b>2222</b>. رقم الأدمن هو اللي اخترته في الإعداد.</div>`}
    </div>
  </div></section>
  <section class="features">
    <h2>منظومة تشغيل كاملة لشركة التوصيل</h2>
    <p class="sub">ثلاث بوابات مربوطة ببعض: المحل، غرفة العمليات، والمندوب — من غير مكالمات ولا لخبطة.</p>
    <div class="feat-grid">
      <div class="feat"><div class="num">1</div><b>بوابة المحل</b><p>إرسال الطلب ببيانات العميل والتحصيل، ومتابعة حالته والمندوب المسؤول وكود التسليم.</p></div>
      <div class="feat"><div class="num">2</div><b>غرفة العمليات</b><p>قبول فوري، تعيين يدوي أو تلقائي للأقرب، خريطة حية، تقارير وتسوية كاش.</p></div>
      <div class="feat"><div class="num">3</div><b>بوابة المندوب</b><p>GPS بيشتغل تلقائيًا، طلباته مرتبة، تأكيد الاستلام والتسليم بكود العميل.</p></div>
    </div>
  </section>
  <footer class="footer">النسر للتوصيل — سرعة ودقة ومتابعة لحظية</footer>`;
}
window.setRole = r => { loginRole = r; renderLanding(); };
window.doSetup = async e => {
  e.preventDefault();
  const pin = $('#setup-pin').value, pin2 = $('#setup-pin2').value;
  if (pin.length < 6) return toast('الرقم لازم 6 خانات على الأقل');
  if (pin !== pin2) return toast('الرقمين مش زي بعض');
  db.adminPinHash = await hashPin(pin); save();
  me = {role:'admin', id:0, name:'الأدمن'};
  sessionStorage.setItem(KEY + '-me', JSON.stringify(me));
  firstLoad = true; knownNew.clear();
  toast('تم تعيين رقم الأدمن، أهلًا بيك');
  renderDashboard();
};
window.doLogin = async e => {
  e.preventDefault();
  const pin = $('#login-pin').value, h = await hashPin(pin);
  if (loginRole === 'admin') {
    if (h !== db.adminPinHash) return toast('الرقم السري غلط');
    me = {role:'admin', id:0, name:'الأدمن'};
  } else {
    const id = Number($('#login-id').value);
    const person = loginRole === 'shop' ? shopById(id) : courierById(id);
    if (!person) return toast('الحساب مش موجود');
    const ok = person.pinHash ? h === person.pinHash : pin === person.demoPin;
    if (!ok) return toast('الرقم السري غلط');
    me = {role:loginRole, id:person.id, name:person.name};
    if (loginRole === 'courier') { person.online = true; person.lastSeen = 'دلوقتي'; save(); }
  }
  sessionStorage.setItem(KEY + '-me', JSON.stringify(me));
  firstLoad = true; knownNew.clear();
  toast('أهلًا بيك، ' + me.name);
  renderDashboard();
};

/* ---------- Orders ---------- */
function timeline(status) {
  if (status === 'rejected') return `<div class="small" style="color:var(--red);font-weight:700;margin-top:10px">الطلب اترفض من الإدارة</div>`;
  const idx = STEPS.indexOf(status);
  return `<div class="timeline">${STEPS.map((s,i) =>
    `<div class="tstep ${i<=idx?'done':''}">${STEP_LABEL[s]}</div>`).join('')}</div>`;
}
function orderCard(o) {
  const shop = shopById(o.shop_id), courier = o.courier_id ? courierById(o.courier_id) : null;
  const courierOpts = db.couriers.filter(c => c.online)
    .map(c => `<option value="${c.id}">${esc(c.name)} — ${distKm(shop, c).toFixed(1)} كم</option>`).join('');
  let actions = '';
  if (me.role === 'admin' && o.status === 'new') actions = `
    <button class="btn btn-green btn-sm" onclick="orderAct(${o.id},'accept')">قبول الطلب</button>
    <button class="btn btn-red btn-sm" onclick="orderAct(${o.id},'reject')">رفض</button>`;
  if (me.role === 'admin' && ['accepted','assigned'].includes(o.status)) actions = `
    <select class="assign" id="assign-${o.id}"><option value="">اختر مندوب متاح…</option>${courierOpts}</select>
    <button class="btn btn-navy btn-sm" onclick="assignOrder(${o.id})">تعيين</button>
    <button class="btn btn-gold btn-sm" onclick="orderAct(${o.id},'auto_assign')">الأقرب تلقائيًا</button>`;
  if (me.role === 'courier' && o.status === 'assigned') actions =
    `<button class="btn btn-navy btn-sm" onclick="orderAct(${o.id},'picked')">استلمت الطلب</button>`;
  if (me.role === 'courier' && o.status === 'picked') actions = `
    <input id="confirm-${o.id}" placeholder="كود تأكيد العميل" inputmode="numeric" style="width:170px;padding:8px 11px">
    <button class="btn btn-green btn-sm" onclick="deliverOrder(${o.id})">تم التسليم</button>`;
  const wa = o.customer_phone ? `<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://wa.me/2${esc(o.customer_phone.replace(/\D/g,''))}">واتساب العميل</a>
    <a class="btn btn-ghost btn-sm" href="tel:${esc(o.customer_phone)}">اتصال</a>` : '';
  return `<article class="order-card ${o.status==='new'?'flash':''}">
    <div class="order-top">
      <span class="order-code">${esc(o.code)}</span>
      <span class="badge b-${o.status}">${STATUS[o.status] || o.status}</span>
      ${o.is_demo ? '<span class="badge b-demo">تجريبي</span>' : ''}
      <div class="spacer"></div>
      <span class="money">${money(o.cod_amount)}</span>
      <span class="muted small">رسوم ${money(o.delivery_fee)}</span>
    </div>
    ${timeline(o.status)}
    <div class="kv">
      <div><b>المحل</b>${esc(shop?.name || '')}</div>
      <div><b>المندوب</b>${esc(courier?.name || 'لسه ما اتعيّنش')}</div>
      <div><b>العميل</b>${esc(o.customer_name)} — ${esc(o.customer_phone)}</div>
      <div><b>العنوان</b>${esc(o.customer_address)}</div>
      ${o.details ? `<div style="grid-column:1/-1"><b>تفاصيل الطلب</b>${esc(o.details)}</div>` : ''}
    </div>
    ${me.role !== 'courier' && o.confirm_code && o.status !== 'delivered' ? `
      <div class="confirm-box"><span class="small muted">كود تأكيد التسليم<br>(يوصله للعميل)</span><span class="code">${esc(o.confirm_code)}</span></div>` : ''}
    <div class="actions" style="margin-top:14px">${actions}${me.role !== 'shop' ? wa : ''}</div>
  </article>`;
}
window.orderAct = (id, act) => {
  const o = db.orders.find(x => x.id === id); if (!o) return;
  if (act === 'accept') o.status = 'accepted';
  if (act === 'reject') o.status = 'rejected';
  if (act === 'picked') o.status = 'picked';
  if (act === 'auto_assign') {
    const shop = shopById(o.shop_id);
    const avail = db.couriers.filter(c => c.online && c.lat != null)
      .sort((a,b) => distKm(shop,a) - distKm(shop,b));
    if (!avail.length) return toast('مفيش مندوب متاح دلوقتي');
    o.courier_id = avail[0].id; o.status = 'assigned';
    toast('اتعيّن ' + avail[0].name + ' — على بعد ' + distKm(shop, avail[0]).toFixed(1) + ' كم من المحل');
  }
  save(); refresh();
};
window.assignOrder = id => {
  const cid = Number($('#assign-' + id).value);
  if (!cid) return toast('اختار مندوب الأول');
  const o = db.orders.find(x => x.id === id);
  o.courier_id = cid; o.status = 'assigned'; save();
  toast('اتعيّن المندوب'); refresh();
};
window.deliverOrder = id => {
  const o = db.orders.find(x => x.id === id);
  if ($('#confirm-' + id).value.trim() !== o.confirm_code) return toast('كود التأكيد غلط');
  o.status = 'delivered'; o.delivered_at = new Date().toISOString(); save();
  toast('تم التسليم، أحسنت'); refresh();
};
window.createOrder = e => {
  e.preventDefault();
  const feeInput = Number($('#o-fee').value);
  const o = {
    id: db.nextId++, code: 'DLV-' + (++db.seq), shop_id: me.id, courier_id: null,
    customer_name: $('#o-cust').value.trim(), customer_phone: $('#o-phone').value.trim(),
    customer_address: $('#o-addr').value.trim(), details: $('#o-details').value.trim(),
    cod_amount: Number($('#o-cod').value) || 0,
    delivery_fee: feeInput > 0 ? feeInput : 35,
    confirm_code: String(Math.floor(1000 + Math.random() * 9000)),
    status: 'new', settled: false, is_demo: !!shopById(me.id)?.is_demo,
    created_at: new Date().toISOString()
  };
  db.orders.push(o); save();
  toast('اتبعت الطلب ' + o.code + ' — كود التأكيد ' + o.confirm_code);
  e.target.reset(); refresh();
};

/* ---------- Admin bits ---------- */
function statsHtml() {
  const today = new Date().toDateString();
  const s = {
    new_orders: db.orders.filter(o => o.status === 'new').length,
    today_orders: db.orders.filter(o => new Date(o.created_at).toDateString() === today).length,
    active_orders: db.orders.filter(o => ['accepted','assigned','picked'].includes(o.status)).length,
    online_couriers: db.couriers.filter(c => c.online).length,
    fees_total: db.orders.filter(o => o.status === 'delivered').reduce((a,o) => a + o.delivery_fee, 0)
  };
  return `<div class="stats">
    <div class="stat hot"><div class="v">${s.new_orders}</div><div class="k">طلبات جديدة مستنية قبول</div></div>
    <div class="stat"><div class="v">${s.today_orders}</div><div class="k">طلبات النهاردة</div></div>
    <div class="stat"><div class="v">${s.active_orders}</div><div class="k">طلبات شغالة دلوقتي</div></div>
    <div class="stat"><div class="v">${s.online_couriers}</div><div class="k">مندوب متاح الآن</div></div>
    <div class="stat"><div class="v">${money(s.fees_total)}</div><div class="k">رسوم توصيل محققة</div></div>
  </div>`;
}
function settlementHtml() {
  const rows = db.couriers.map(c => {
    const done = db.orders.filter(o => o.courier_id === c.id && o.status === 'delivered');
    const cash = done.filter(o => !o.settled).reduce((a,o) => a + o.cod_amount, 0);
    const fees = done.reduce((a,o) => a + o.delivery_fee, 0);
    return `<tr><td><b>${esc(c.name)}</b>${c.is_demo?' <span class="badge b-demo">تجريبي</span>':''}</td>
      <td>${done.length}</td><td class="money">${money(cash)}</td><td class="money">${money(fees)}</td>
      <td>${cash > 0 ? `<button class="btn btn-navy btn-sm" onclick="settle(${c.id})">تسوية الكاش</button>` : '<span class="muted small">متسوي</span>'}</td></tr>`;
  }).join('');
  return `<div class="card"><div class="card-head"><h3>تسوية كاش المناديب</h3><div class="spacer"></div>
    <button class="btn btn-ghost btn-sm" onclick="downloadCsv()">تنزيل تقرير CSV</button></div>
    <div class="table-scroll"><table><thead><tr><th>المندوب</th><th>طلبات مسلمة</th><th>كاش مستحق</th><th>رسوم توصيل</th><th></th></tr></thead>
    <tbody>${rows}</tbody></table></div></div>`;
}
window.settle = id => {
  db.orders.forEach(o => { if (o.courier_id === id && o.status === 'delivered') o.settled = true; });
  save(); toast('اتسوى الكاش'); refresh();
};
window.downloadCsv = () => {
  const head = 'code,shop,courier,customer,phone,address,cod,fee,status,created_at';
  const lines = db.orders.map(o => [o.code, shopById(o.shop_id)?.name||'', courierById(o.courier_id)?.name||'',
    o.customer_name, o.customer_phone, o.customer_address, o.cod_amount, o.delivery_fee, o.status, o.created_at]
    .map(v => '"' + String(v).replace(/"/g,'""') + '"').join(','));
  const blob = new Blob(['\ufeff' + head + '\n' + lines.join('\n')], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'al-nesr-orders.csv'; a.click();
  URL.revokeObjectURL(a.href);
};
window.addPerson = async (e, kind) => {
  e.preventDefault();
  const p = kind === 'shop' ? 'ns' : 'nc';
  const person = {id: db.nextId++, name: $('#'+p+'-name').value.trim(), phone: $('#'+p+'-phone').value.trim(),
    pinHash: await hashPin($('#'+p+'-pin').value), demoPin: null, is_demo: false,
    lat: 30.05 + (Math.random()-.5)*.05, lng: 31.24 + (Math.random()-.5)*.05};
  if (kind === 'shop') { person.address = $('#ns-address').value.trim(); db.shops.push(person); }
  else { person.vehicle = $('#nc-vehicle').value.trim(); person.online = true; person.lastSeen = 'دلوقتي'; db.couriers.push(person); }
  save(); toast('اتضاف بنجاح'); e.target.reset(); refresh();
};
window.toggleSimulate = on => {
  clearInterval(simulateTimer);
  if (on) simulateTimer = setInterval(() => {
    db.couriers.filter(c => c.is_demo && c.online).forEach(c => {
      c.lat += (Math.random()-.5) * .004; c.lng += (Math.random()-.5) * .004; c.lastSeen = 'دلوقتي';
    });
    save(); refresh();
  }, 3000);
};
window.resetTrial = () => {
  if (!confirm('هتمسح كل بيانات التجربة من الجهاز ده وتبدأ من الأول. متأكد؟')) return;
  localStorage.removeItem(KEY); sessionStorage.removeItem(KEY + '-me');
  db = seed(); save(); me = null; renderLanding();
  toast('اتصفّرت التجربة');
};
function adminFormsHtml() {
  return `<div class="card"><div class="card-head"><h3>إضافة محل أو مندوب</h3></div><div class="card-body">
    <form onsubmit="addPerson(event,'shop')">
      <div class="form-grid">
        <div class="field"><label>اسم المحل / المطعم</label><input id="ns-name" required></div>
        <div class="field"><label>رقم الهاتف</label><input id="ns-phone"></div>
        <div class="field"><label>العنوان</label><input id="ns-address"></div>
        <div class="field"><label>رقم سري للمحل</label><input id="ns-pin" inputmode="numeric" required></div>
      </div>
      <button class="btn btn-navy btn-sm" type="submit">إضافة محل</button>
    </form>
    <hr style="border:0;border-top:1px solid var(--line);margin:20px 0">
    <form onsubmit="addPerson(event,'courier')">
      <div class="form-grid">
        <div class="field"><label>اسم المندوب</label><input id="nc-name" required></div>
        <div class="field"><label>رقم الهاتف</label><input id="nc-phone"></div>
        <div class="field"><label>المركبة</label><input id="nc-vehicle" value="موتوسيكل"></div>
        <div class="field"><label>رقم سري للمندوب</label><input id="nc-pin" inputmode="numeric" required></div>
      </div>
      <button class="btn btn-navy btn-sm" type="submit">إضافة مندوب</button>
    </form>
    <hr style="border:0;border-top:1px solid var(--line);margin:20px 0">
    <label class="switch" style="margin:0;color:var(--ink)">
      <input type="checkbox" onchange="toggleSimulate(this.checked)">
      محاكاة حركة المناديب التجريبيين على الخريطة
    </label>
    <hr style="border:0;border-top:1px solid var(--line);margin:20px 0">
    <button class="btn btn-red btn-sm" onclick="resetTrial()">تصفير بيانات التجربة</button>
  </div></div>`;
}
function shopFormHtml() {
  return `<div class="card"><div class="card-head"><h3>طلب توصيل جديد</h3></div><div class="card-body">
    <form onsubmit="createOrder(event)">
      <div class="form-grid">
        <div class="field"><label>اسم العميل</label><input id="o-cust" required></div>
        <div class="field"><label>رقم هاتف العميل</label><input id="o-phone" required></div>
        <div class="field" style="grid-column:1/-1"><label>عنوان التوصيل</label><input id="o-addr" required></div>
        <div class="field" style="grid-column:1/-1"><label>تفاصيل الطلب</label><textarea id="o-details" rows="2" placeholder="مثال: 2 بيتزا وسط + لتر بيبسي"></textarea></div>
        <div class="field"><label>مبلغ التحصيل من العميل (ج.م)</label><input id="o-cod" type="number" min="0" step="0.5" value="0"></div>
        <div class="field"><label>رسوم التوصيل (اتركها 0 للافتراضي)</label><input id="o-fee" type="number" min="0" step="0.5" value="0"></div>
      </div>
      <button class="btn btn-gold btn-block" type="submit">إرسال الطلب للإدارة</button>
      <p class="muted small" style="margin:10px 0 0">الطلب هيوصل لغرفة العمليات فورًا، وهيظهر لك المندوب المسؤول وكود تأكيد التسليم.</p>
    </form></div></div>`;
}
function couriersHtml() {
  return db.couriers.map(c => `<div class="courier-row">
    <div class="avatar">${esc(c.name.trim()[0] || 'م')}</div>
    <div class="grow"><div class="nm">${esc(c.name)} ${c.is_demo?'<span class="badge b-demo">تجريبي</span>':''}</div>
      <div class="muted small">${esc(c.vehicle || '')} — ${esc(c.phone || '')}${c.lastSeen ? ' — آخر ظهور ' + esc(c.lastSeen) : ''}</div></div>
    <span class="presence ${c.online?'on':'off'}"><span class="dot ${c.online?'dot-on':'dot-off'}"></span>${c.online?'متاح':'غير متاح'}</span>
  </div>`).join('') || '<div class="empty">مفيش مناديب لسه</div>';
}

/* ---------- Dashboard ---------- */
function renderDashboard() {
  const titles = {admin:['غرفة العمليات','الطلبات والمناديب والخريطة الحية في مكان واحد'],
                  shop:['بوابة المحل','ابعت طلباتك وتابع المندوب لحد التسليم'],
                  courier:['بوابة المندوب','طلباتك المسندة وموقعك الحي على الخريطة']};
  const [t, sub] = titles[me.role];
  $('#app').innerHTML = topbar() + `<main class="wrap">
    <div class="page-head"><div><h2>${t}</h2><div class="sub">${sub}</div></div>
      <div class="spacer" style="flex:1"></div>
      <button class="btn btn-ghost btn-sm" onclick="refresh()">تحديث الآن</button></div>
    <div id="alert-zone"></div>
    ${me.role === 'courier' ? `<div class="gps-bar" id="gps-bar">
      <span class="pulse"></span>
      <div><b id="gps-title">الـGPS شغال</b><div class="sub" id="gps-sub">موقعك بيتبعت لغرفة العمليات طول ما الصفحة مفتوحة والشاشة منورة</div></div>
      <label class="switch">متاح للطلبات <input type="checkbox" id="online-toggle" checked onchange="toggleOnline(this.checked)"></label>
    </div>` : ''}
    <div id="stats-zone"></div>
    <div class="grid-main">
      <div>
        ${me.role === 'shop' ? shopFormHtml() : ''}
        <div class="card"><div class="card-head"><h3>${me.role==='admin'?'الطلبات الواردة':me.role==='shop'?'طلباتي':'طلباتي المسندة'}</h3>
          <div class="spacer"></div><span class="muted small" id="orders-count"></span></div>
          <div class="card-body" id="orders-zone"><div class="empty">جاري التحميل…</div></div></div>
        ${me.role === 'admin' ? '<div id="settle-zone"></div>' : ''}
      </div>
      <div>
        <div class="card"><div class="card-head"><h3>الخريطة الحية</h3><div class="spacer"></div>
          <span class="muted small">بتتزامن بين تبويبات الجهاز</span></div>
          <div id="map"></div>
          <div class="map-legend">
            <span><span class="dot dot-on"></span>مندوب متاح</span>
            <span><span class="dot dot-off"></span>غير متاح</span>
            <span><span class="dot dot-shop"></span>محل</span>
          </div></div>
        <div class="card"><div class="card-head"><h3>المناديب</h3></div><div id="couriers-zone"></div></div>
        ${me.role === 'admin' ? adminFormsHtml() : ''}
      </div>
    </div>
  </main>`;
  initMap();
  refresh();
  if (me.role === 'courier') startGps();
}
function refresh() {
  if (!me) return;
  const orders = visibleOrders();
  if (me.role === 'admin') {
    const sz = $('#stats-zone'); if (sz) sz.innerHTML = statsHtml();
    const st = $('#settle-zone'); if (st) st.innerHTML = settlementHtml();
    const fresh = orders.filter(x => x.status === 'new' && !knownNew.has(x.id));
    if (!firstLoad && fresh.length) { beep(); toast('طلب جديد وصل: ' + fresh[0].code); }
    knownNew = new Set(orders.filter(x => x.status === 'new').map(x => x.id));
    const az = $('#alert-zone');
    const n = orders.filter(x => x.status === 'new').length;
    if (az) az.innerHTML = n > 0 ? `<div class="alert-new">عندك ${n} طلب جديد مستني القبول والتعيين</div>` : '';
  }
  firstLoad = false;
  const oz = $('#orders-zone');
  if (oz) oz.innerHTML = orders.length ? orders.map(orderCard).join('') : '<div class="empty">مفيش طلبات لسه</div>';
  const oc = $('#orders-count'); if (oc) oc.textContent = orders.length + ' طلب';
  const cz = $('#couriers-zone'); if (cz) cz.innerHTML = couriersHtml();
  updateMarkers();
}
window.refresh = refresh;
window.toggleOnline = on => {
  const c = courierById(me.id); if (!c) return;
  c.online = on; c.lastSeen = 'دلوقتي'; save();
  toast(on ? 'انت متاح دلوقتي' : 'انت غير متاح'); refresh();
};

/* ---------- Map + GPS ---------- */
function initMap() {
  if (typeof L === 'undefined') return;
  map = L.map('map', {zoomControl:true}).setView([30.05, 31.24], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '© OpenStreetMap'
  }).addTo(map);
  markers = {};
}
function pinIcon(label, color) {
  return L.divIcon({className:'', html:`<div class="pin-label" style="border-color:${color}">${esc(label)}</div>`,
    iconSize:null, iconAnchor:[30, 14]});
}
function updateMarkers() {
  if (!map) return;
  const seen = new Set();
  db.couriers.forEach(c => {
    if (c.lat == null || c.lng == null) return;
    const key = 'c' + c.id; seen.add(key);
    const icon = pinIcon(c.name.split(' ')[0], c.online ? '#178a4c' : '#9aa7bc');
    if (markers[key]) markers[key].setLatLng([c.lat, c.lng]).setIcon(icon);
    else markers[key] = L.marker([c.lat, c.lng], {icon}).addTo(map)
      .bindPopup(`<b>${esc(c.name)}</b><br>${c.online ? 'متاح' : 'غير متاح'} — ${esc(c.vehicle || '')}`);
  });
  db.shops.forEach(s => {
    if (s.lat == null || s.lng == null) return;
    const key = 's' + s.id; seen.add(key);
    if (!markers[key]) markers[key] = L.marker([s.lat, s.lng], {icon:pinIcon(s.name.split(' ')[0], '#c9a227')})
      .addTo(map).bindPopup(`<b>${esc(s.name)}</b><br>${esc(s.address || '')}`);
  });
  Object.keys(markers).forEach(k => { if (!seen.has(k)) { map.removeLayer(markers[k]); delete markers[k]; } });
}
async function startGps() {
  const bar = () => $('#gps-bar'), title = () => $('#gps-title'), sub = () => $('#gps-sub');
  if (!('geolocation' in navigator)) {
    if (title()) title().textContent = 'المتصفح ده مش بيدعم GPS';
    if (bar()) bar().classList.add('off');
    return;
  }
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) {}
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && me?.role === 'courier') {
      try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) {}
    }
  });
  let lastSent = 0;
  watchId = navigator.geolocation.watchPosition(pos => {
    if (title()) title().textContent = 'الـGPS شغال — موقعك حي على الخريطة';
    if (sub()) sub().textContent = 'دقة الموقع حوالي ' + Math.round(pos.coords.accuracy) + ' متر — خلي الصفحة مفتوحة والشاشة منورة';
    if (bar()) bar().classList.remove('off');
    const now = Date.now();
    if (now - lastSent < 5000) return;
    lastSent = now;
    const c = courierById(me.id); if (!c) return;
    c.lat = pos.coords.latitude; c.lng = pos.coords.longitude; c.online = true; c.lastSeen = 'دلوقتي';
    save(); updateMarkers();
    const cz = $('#couriers-zone'); if (cz) cz.innerHTML = couriersHtml();
  }, err => {
    if (title()) title().textContent = 'الـGPS مش شغال';
    if (sub()) sub().textContent = err.code === 1
      ? 'اسمح للموقع من إعدادات المتصفح عشان الإدارة تشوفك على الخريطة'
      : 'مش قادرين نحدد موقعك دلوقتي، اتأكد إن الـGPS مفتوح';
    if (bar()) bar().classList.add('off');
  }, {enableHighAccuracy:true, maximumAge:5000, timeout:20000});
}
function stopGps() {
  if (watchId !== null) navigator.geolocation?.clearWatch(watchId);
  watchId = null;
  try { wakeLock?.release(); } catch (e) {}
  wakeLock = null;
}

/* ---------- Cross-tab sync + boot ---------- */
window.addEventListener('storage', e => {
  if (e.key !== KEY || !e.newValue) return;
  try { db = JSON.parse(e.newValue); } catch (err) { return; }
  if (me) refresh(); else renderLanding();
});
if (me && (me.role === 'admin' ? db.adminPinHash : (me.role === 'shop' ? shopById(me.id) : courierById(me.id)))) {
  renderDashboard();
} else {
  me = null; sessionStorage.removeItem(KEY + '-me');
  renderLanding();
}
