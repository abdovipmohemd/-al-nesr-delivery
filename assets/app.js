'use strict';
/* النسر للتوصيل — واجهة الاستخدام */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => Number(n || 0).toLocaleString('ar-EG') + ' ج.م';
const STATUS = {new:'طلب جديد', accepted:'تم القبول', assigned:'اتعيّن مندوب', picked:'في الطريق', delivered:'تم التوصيل', rejected:'مرفوض'};
const STEPS = ['new','accepted','assigned','picked','delivered'];
const STEP_LABEL = {new:'تم الاستلام', accepted:'جاري التحضير', assigned:'المندوب جاي', picked:'في الطريق', delivered:'تم التوصيل'};

let csrf = '', me = null, directory = {shops:[], couriers:[]};
let orders = [], people = {couriers:[], shops:[]}, stats = null;
let map = null, markers = {}, pollTimer = null, knownNew = new Set(), firstLoad = true;
let loginRole = 'admin', needsSetup = false, simulateTimer = null, wakeLock = null, watchId = null;

const EAGLE = `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M10 42c11-16 26-25 42-27-5 4-7 9-8 14 3-1 7-1 10 0-7 9-17 15-29 16l5 7-9-4-7 6 1-9c-2 0-4-1-5-3z" fill="#c9a227"/><circle cx="43" cy="24" r="2.6" fill="#0a1628"/></svg>`;

async function api(action, opts = {}) {
  const res = await fetch('api.php?action=' + action, {
    method: opts.method || 'GET',
    headers: {'Content-Type':'application/json', 'X-CSRF-Token': csrf},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin'
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'حصل خطأ');
  return data;
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3200);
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
window.logout = async () => {
  stopGps();
  await api('logout', {method:'POST', body:{}}).catch(()=>{});
  me = null; clearInterval(pollTimer); clearInterval(simulateTimer);
  renderLanding();
};

/* ================= Landing + Login ================= */
async function renderLanding() {
  const boot = await api('me').catch(() => null);
  if (boot) { csrf = boot.csrf; needsSetup = !!boot.needs_setup; }
  directory = await api('directory').catch(() => directory);
  const shopOpts = directory.shops.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  const courierOpts = directory.couriers.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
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
    </div>
    <div class="login-card">
      ${needsSetup ? `
      <h2>إعداد أول مرة</h2>
      <p class="hint">اختار الرقم السري للأدمن بنفسك واحفظه في مكان آمن. الرقم بيتخزن مشفرًا ومش بيظهر لحد.</p>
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
          `<button class="${loginRole===r?'on':''}" onclick="setRole('${r}')">${l}</button>`).join('')}
      </div>
      <form onsubmit="doLogin(event)" autocomplete="off">
        ${loginRole==='shop' ? `<div class="field"><label>المحل</label><select id="login-id">${shopOpts}</select></div>` : ''}
        ${loginRole==='courier' ? `<div class="field"><label>المندوب</label><select id="login-id">${courierOpts}</select></div>` : ''}
        <div class="field"><label>الرقم السري</label>
          <input id="login-pin" class="pin-input" type="password" inputmode="numeric" autocomplete="off" value="" required></div>
        <button class="btn btn-gold btn-block" type="submit">دخول</button>
      </form>`}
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
  try {
    const d = await api('setup_admin', {method:'POST', body:{pin:$('#setup-pin').value, pin_confirm:$('#setup-pin2').value}});
    me = d.user; csrf = d.csrf; needsSetup = false; firstLoad = true; knownNew.clear();
    toast('تم تعيين رقم الأدمن، أهلًا بيك');
    renderDashboard();
  } catch (err) { toast(err.message); }
};
window.doLogin = async e => {
  e.preventDefault();
  try {
    const id = $('#login-id') ? Number($('#login-id').value) : 0;
    const d = await api('login', {method:'POST', body:{role:loginRole, id, pin:$('#login-pin').value}});
    me = d.user; csrf = d.csrf; firstLoad = true; knownNew.clear();
    toast('أهلًا بيك، ' + me.name);
    renderDashboard();
  } catch (err) { toast(err.message); }
};

/* ================= Dashboard ================= */
function timeline(status) {
  if (status === 'rejected') return `<div class="small" style="color:var(--red);font-weight:700;margin-top:10px">الطلب اترفض من الإدارة</div>`;
  const idx = STEPS.indexOf(status);
  return `<div class="timeline">${STEPS.map((s,i) =>
    `<div class="tstep ${i<=idx?'done':''}">${STEP_LABEL[s]}</div>`).join('')}</div>`;
}
function orderCard(o, flash) {
  const courierOpts = people.couriers.filter(c => c.is_online)
    .map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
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
  return `<article class="order-card ${flash?'flash':''}">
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
      <div><b>المحل</b>${esc(o.shop_name)}</div>
      <div><b>المندوب</b>${esc(o.courier_name || 'لسه ما اتعيّنش')}</div>
      <div><b>العميل</b>${esc(o.customer_name)} — ${esc(o.customer_phone)}</div>
      <div><b>العنوان</b>${esc(o.customer_address)}</div>
      ${o.details ? `<div style="grid-column:1/-1"><b>تفاصيل الطلب</b>${esc(o.details)}</div>` : ''}
    </div>
    ${me.role !== 'courier' && o.confirm_code && o.status !== 'delivered' ? `
      <div class="confirm-box"><span class="small muted">كود تأكيد التسليم<br>(يوصله للعميل)</span><span class="code">${esc(o.confirm_code)}</span></div>` : ''}
    <div class="actions" style="margin-top:14px">${actions}${me.role !== 'shop' ? wa : ''}</div>
  </article>`;
}
window.orderAct = async (id, act) => {
  try { await api('order_action', {method:'POST', body:{id, act}}); toast('تم'); refresh(); }
  catch (e) { toast(e.message); }
};
window.assignOrder = async id => {
  const cid = Number($('#assign-' + id).value);
  if (!cid) return toast('اختار مندوب الأول');
  try { await api('order_action', {method:'POST', body:{id, act:'assign', courier_id:cid}}); toast('اتعيّن المندوب'); refresh(); }
  catch (e) { toast(e.message); }
};
window.deliverOrder = async id => {
  try {
    await api('order_action', {method:'POST', body:{id, act:'delivered', confirm_code:$('#confirm-' + id).value.trim()}});
    toast('تم التسليم، أحسنت'); refresh();
  } catch (e) { toast(e.message); }
};

function statsHtml() {
  if (!stats) return '';
  const s = stats;
  return `<div class="stats">
    <div class="stat hot"><div class="v">${s.new_orders}</div><div class="k">طلبات جديدة مستنية قبول</div></div>
    <div class="stat"><div class="v">${s.today_orders}</div><div class="k">طلبات النهاردة</div></div>
    <div class="stat"><div class="v">${s.active_orders}</div><div class="k">طلبات شغالة دلوقتي</div></div>
    <div class="stat"><div class="v">${s.online_couriers}</div><div class="k">مندوب متاح الآن</div></div>
    <div class="stat"><div class="v">${money(s.fees_total)}</div><div class="k">رسوم توصيل محققة</div></div>
  </div>`;
}
function couriersHtml() {
  return people.couriers.map(c => `<div class="courier-row">
    <div class="avatar">${esc(c.name.trim()[0] || 'م')}</div>
    <div class="grow"><div class="nm">${esc(c.name)} ${c.is_demo?'<span class="badge b-demo">تجريبي</span>':''}</div>
      <div class="muted small">${esc(c.vehicle || '')} — ${esc(c.phone || '')}${c.last_seen ? ' — آخر ظهور ' + esc(c.last_seen) : ''}</div></div>
    <span class="presence ${c.is_online?'on':'off'}"><span class="dot ${c.is_online?'dot-on':'dot-off'}"></span>${c.is_online?'متاح':'غير متاح'}</span>
  </div>`).join('') || '<div class="empty">مفيش مناديب لسه</div>';
}
function settlementHtml() {
  if (!stats) return '';
  const rows = stats.settlement.map(s => `<tr>
    <td><b>${esc(s.name)}</b></td><td>${s.orders_count}</td>
    <td class="money">${money(s.cash_due)}</td><td class="money">${money(s.fees)}</td>
    <td>${Number(s.cash_due) > 0 ? `<button class="btn btn-navy btn-sm" onclick="settle(${s.id})">تسوية الكاش</button>` : '<span class="muted small">متسوي</span>'}</td></tr>`).join('');
  return `<div class="card"><div class="card-head"><h3>تسوية كاش المناديب</h3><div class="spacer"></div>
    <a class="btn btn-ghost btn-sm" href="api.php?action=report_csv">تنزيل تقرير CSV</a></div>
    <div class="table-scroll"><table><thead><tr><th>المندوب</th><th>طلبات مسلمة</th><th>كاش مستحق</th><th>رسوم توصيل</th><th></th></tr></thead>
    <tbody>${rows}</tbody></table></div></div>`;
}
window.settle = async id => {
  try { await api('settle', {method:'POST', body:{courier_id:id}}); toast('اتسوى الكاش'); refresh(); }
  catch (e) { toast(e.message); }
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
      <input type="checkbox" id="simulate" onchange="toggleSimulate(this.checked)">
      محاكاة حركة المناديب التجريبيين على الخريطة
    </label>
  </div></div>`;
}
window.addPerson = async (e, kind) => {
  e.preventDefault();
  const p = kind === 'shop' ? 'ns' : 'nc';
  const body = {name:$('#'+p+'-name').value, phone:$('#'+p+'-phone').value, pin:$('#'+p+'-pin').value};
  if (kind === 'shop') body.address = $('#ns-address').value; else body.vehicle = $('#nc-vehicle').value;
  try { await api('create_' + kind, {method:'POST', body}); toast('اتضاف بنجاح'); e.target.reset(); refresh(); }
  catch (err) { toast(err.message); }
};
window.toggleSimulate = on => {
  clearInterval(simulateTimer);
  if (on) simulateTimer = setInterval(() => api('simulate', {method:'POST', body:{}}).then(refresh).catch(()=>{}), 3000);
};
function shopFormHtml() {
  return `<div class="card"><div class="card-head"><h3>طلب توصيل جديد</h3></div><div class="card-body">
    <form onsubmit="createOrder(event)">
      <div class="form-grid">
        <div class="field"><label>اسم العميل</label><input id="o-cust" required></div>
        <div class="field"><label>رقم هاتف العميل</label><input id="o-phone" required></div>
        <div class="field" style="grid-column:1/-1"><label>عنوان التوصيل</label><input id="o-addr" required></div>
        <div class="field" style="grid-column:1/-1"><label>تفاصيل الطلب</label><textarea id="o-details" rows="2" placeholder="مثال: 2 بيتزا وسط + لتر بيبسي"></textarea></div>
        <div class="field"><label>مبلغ التحصيل من العميل (ج.م)</label><input id="o-cod" type="number" min="0" step="0.5" value="0"></div>
        <div class="field"><label>رسوم التوصيل (اتركها 0 للحساب التلقائي)</label><input id="o-fee" type="number" min="0" step="0.5" value="0"></div>
      </div>
      <button class="btn btn-gold btn-block" type="submit">إرسال الطلب للإدارة</button>
      <p class="muted small" style="margin:10px 0 0">الطلب هيوصل لغرفة العمليات فورًا، وهيظهر لك المندوب المسؤول وكود تأكيد التسليم.</p>
    </form></div></div>`;
}
window.createOrder = async e => {
  e.preventDefault();
  try {
    const d = await api('create_order', {method:'POST', body:{
      customer_name:$('#o-cust').value, customer_phone:$('#o-phone').value,
      customer_address:$('#o-addr').value, details:$('#o-details').value,
      cod_amount:Number($('#o-cod').value), delivery_fee:Number($('#o-fee').value)}});
    toast('اتبعت الطلب ' + d.code + ' — كود التأكيد ' + d.confirm_code);
    e.target.reset(); refresh();
  } catch (err) { toast(err.message); }
};
function gpsBarHtml() {
  return `<div class="gps-bar" id="gps-bar">
    <span class="pulse"></span>
    <div><b id="gps-title">الـGPS شغال</b><div class="sub" id="gps-sub">موقعك بيتبعت لغرفة العمليات طول ما الصفحة مفتوحة والشاشة منورة</div></div>
    <label class="switch">متاح للطلبات <input type="checkbox" id="online-toggle" checked onchange="toggleOnline(this.checked)"></label>
  </div>`;
}
window.toggleOnline = async on => {
  try { await api('online', {method:'POST', body:{online:on}}); toast(on ? 'انت متاح دلوقتي' : 'انت غير متاح'); }
  catch (e) { toast(e.message); }
};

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
    ${me.role === 'courier' ? gpsBarHtml() : ''}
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
          <span class="muted small">تحديث تلقائي كل 4 ثواني</span></div>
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
  clearInterval(pollTimer);
  pollTimer = setInterval(refresh, 4000);
  if (me.role === 'courier') startGps();
}
async function refresh() {
  if (!me) return;
  try {
    const [o, p] = await Promise.all([api('orders'), api('people')]);
    orders = o.orders; people = p;
    if (me.role === 'admin') {
      stats = await api('stats');
      const sz = $('#stats-zone'); if (sz) sz.innerHTML = statsHtml();
      const st = $('#settle-zone'); if (st) st.innerHTML = settlementHtml();
      const fresh = orders.filter(x => x.status === 'new' && !knownNew.has(x.id));
      if (!firstLoad && fresh.length) { beep(); toast('طلب جديد وصل: ' + fresh[0].code); }
      knownNew = new Set(orders.filter(x => x.status === 'new').map(x => x.id));
      const az = $('#alert-zone');
      if (az) az.innerHTML = stats.new_orders > 0
        ? `<div class="alert-new">عندك ${stats.new_orders} طلب جديد مستني القبول والتعيين</div>` : '';
    }
    firstLoad = false;
    const oz = $('#orders-zone');
    if (oz) oz.innerHTML = orders.length
      ? orders.map(x => orderCard(x, x.status === 'new')).join('')
      : '<div class="empty">مفيش طلبات لسه</div>';
    const oc = $('#orders-count'); if (oc) oc.textContent = orders.length + ' طلب';
    const cz = $('#couriers-zone'); if (cz) cz.innerHTML = couriersHtml();
    updateMarkers();
  } catch (e) { /* الشبكة قطعت لحظة — المحاولة الجاية بعد 4 ثواني */ }
}
window.refresh = refresh;

/* ================= Map + GPS ================= */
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
  people.couriers.forEach(c => {
    if (c.lat === null || c.lng === null) return;
    const key = 'c' + c.id; seen.add(key);
    const icon = pinIcon(c.name.split(' ')[0], c.is_online ? '#178a4c' : '#9aa7bc');
    if (markers[key]) markers[key].setLatLng([c.lat, c.lng]).setIcon(icon);
    else markers[key] = L.marker([c.lat, c.lng], {icon}).addTo(map)
      .bindPopup(`<b>${esc(c.name)}</b><br>${c.is_online ? 'متاح' : 'غير متاح'} — ${esc(c.vehicle || '')}`);
  });
  people.shops.forEach(s => {
    if (s.lat === null || s.lng === null) return;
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
    const now = Date.now();
    if (title()) title().textContent = 'الـGPS شغال — موقعك حي على الخريطة';
    if (sub()) sub().textContent = 'دقة الموقع حوالي ' + Math.round(pos.coords.accuracy) + ' متر — خلي الصفحة مفتوحة والشاشة منورة';
    if (bar()) bar().classList.remove('off');
    if (now - lastSent < 5000) return;
    lastSent = now;
    api('location', {method:'POST', body:{lat:pos.coords.latitude, lng:pos.coords.longitude}}).catch(()=>{});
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

/* ================= Boot ================= */
(async () => {
  try {
    const d = await api('me');
    csrf = d.csrf; me = d.user;
    if (me) { renderDashboard(); return; }
  } catch (e) {}
  renderLanding();
})();
