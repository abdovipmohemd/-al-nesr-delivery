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

const ICON_PATHS={shield:'<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',store:'<path d="M4 7l1-3h14l1 3M4 7h16v3a3 3 0 0 1-6 0 3 3 0 0 1-4 0 3 3 0 0 1-6 0zM5 13v7h14v-7M9 20v-5h6v5"/>',bike:'<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17l3-6h4l2 6M13 11l2-4h3M9 11H6"/>',map:'<path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',bolt:'<path d="M13 2L4 14h6l-1 8 9-12h-6z"/>',cash:'<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',box:'<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',check:'<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',chart:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',phone:'<path d="M5 4h4l2 5-3 2a13 13 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2z"/>',lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',route:'<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h1" stroke-dasharray="3 3"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 5a3.5 3.5 0 0 1 0 7M21 20c0-2.5-1.8-4.3-4-4.8"/>'};
const icon=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[n]||''}</svg>`;
const ZONES=[{name:'المنصورة',fee:35,lat:31.0409,lng:31.3785},{name:'طلخا',fee:45,lat:31.058,lng:31.360},{name:'أجا',fee:70,lat:30.94,lng:31.29},{name:'بلقاس',fee:85,lat:31.22,lng:31.35},{name:'شربين',fee:85,lat:31.19,lng:31.52},{name:'دكرنس',fee:90,lat:31.08,lng:31.59},{name:'ميت غمر',fee:100,lat:30.716,lng:31.26},{name:'السنبلاوين',fee:80,lat:30.88,lng:31.46}];
let routeGroup=null,gpsCircle=null,gpsMarker=null,adminTab='orders';
function custPoint(o,shop){if(o.drop_lat!=null&&o.drop_lng!=null)return{lat:+o.drop_lat,lng:+o.drop_lng};if(!shop||shop.lat==null)return null;let h=0;const s=String(o.code||'')+String(o.customer_address||'');for(const ch of s)h=(h*31+ch.charCodeAt(0))>>>0;return{lat:+shop.lat+(((h%100)/100)-.5)*.05,lng:+shop.lng+((((h>>7)%100)/100)-.5)*.06};}
function animateMarker(m,to,dur=1100){const from=m.getLatLng(),start=performance.now(),dLat=to[0]-from.lat,dLng=to[1]-from.lng;
  const distM=distKm({lat:from.lat,lng:from.lng},{lat:to[0],lng:to[1]})*1000;
  if(distM>4){m._bearing=bearingDeg([from.lat,from.lng],to);
    const now=Date.now(),dt=m._lastT?(now-m._lastT)/1000:0;
    if(dt>.4&&dt<120){const v=distM/dt*3.6;if(v<140)m._speed=m._speed==null?v:m._speed*.55+v*.45;}
    m._lastT=now;
    const ar=m.getElement()?.querySelector('.dir-arrow');if(ar)ar.style.transform=`rotate(${m._bearing}deg)`;}
  if(Math.abs(dLat)<1e-7&&Math.abs(dLng)<1e-7)return;
  cancelAnimationFrame(m._anim);
  const step=t=>{const p=Math.min(1,(t-start)/dur),e=p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
    m.setLatLng([from.lat+dLat*e,from.lng+dLng*e]);
    if(followCourier&&map&&m._cid!=null&&String(m._cid)===String(selectedCourierId))map.panTo(m.getLatLng(),{animate:false});
    if(p<1)m._anim=requestAnimationFrame(step);else if(m._cid!=null)renderTrackSheet();};
  m._anim=requestAnimationFrame(step);}
function ratingHtml(p){const r=Number(p.rating||0);return r>0?`<span class="rating">★ ${r.toFixed(1)}</span>`:'<span class="rating">★ جديد</span>';}
function contactBtns(phone){if(!phone)return'';const d=String(phone).replace(/\D/g,'');return `<a class="btn btn-ghost btn-sm" href="tel:${esc(phone)}">${icon('phone')} اتصال</a><a class="btn btn-green btn-sm" target="_blank" rel="noopener" href="https://wa.me/${d.startsWith('20')?d:'2'+d}">واتساب</a>`;}

/* ===== فلاتر + ETA + رسوم المناطق + تنبيهات ===== */
let orderFilters={q:'',status:'all',zone:'all'}, peopleZone='all';
function distKm(a,b){if(!a||!b||a.lat==null||b.lat==null)return 999;const R=6371,dLat=(+b.lat-+a.lat)*Math.PI/180,dLng=(+b.lng-+a.lng)*Math.PI/180;const x=Math.sin(dLat/2)**2+Math.cos(+a.lat*Math.PI/180)*Math.cos(+b.lat*Math.PI/180)*Math.sin(dLng/2)**2;return R*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));}
function applyFees(){try{const f=JSON.parse(localStorage.getItem('al-nesr-fees-v1')||'{}');ZONES.forEach(z=>{if(Number(f[z.name])>0)z.fee=Number(f[z.name]);});}catch(e){}}
applyFees();
function etaText(o,shop,courier){
  if(!courier||courier.lat==null||!['assigned','picked'].includes(o.status))return '';
  const target=o.status==='picked'?custPoint(o,shop):shop; if(!target)return '';
  const km=distKm(courier,target); if(km>200)return '';
  const mins=Math.max(2,Math.round(km/28*60)+3);
  return `⏱ وصول تقريبي ${mins} دقيقة · ${km.toFixed(1)} كم`;
}
function orderZone(o,shop){return shop?.zone||ZONES.find(z=>String(o.customer_address||'').includes(z.name))?.name||'';}
function filterOrders(list,shopOf){
  const q=orderFilters.q.trim().toLowerCase();
  return list.filter(o=>{
    if(orderFilters.status!=='all'&&o.status!==orderFilters.status)return false;
    if(orderFilters.zone!=='all'&&orderZone(o,shopOf(o))!==orderFilters.zone)return false;
    if(q){const hay=[o.code,o.customer_name,o.customer_phone,o.customer_address,o.details,shopOf(o)?.name].join(' ').toLowerCase();if(!hay.includes(q))return false;}
    return true;
  });
}
function ordersToolbarHtml(csvHtml){
  return `<div class="orders-toolbar">
    <div class="search-box">${icon('route')}<input id="order-search" type="search" placeholder="ابحث برقم الطلب أو العميل أو الهاتف…" value="${esc(orderFilters.q)}" oninput="setOrderFilter('q',this.value)"></div>
    <select aria-label="فلتر الحالة" onchange="setOrderFilter('status',this.value)">
      <option value="all" ${orderFilters.status==='all'?'selected':''}>كل الحالات</option>
      ${Object.entries(STATUS).map(([k,v])=>`<option value="${k}" ${orderFilters.status===k?'selected':''}>${v}</option>`).join('')}
    </select>
    <select aria-label="فلتر المنطقة" onchange="setOrderFilter('zone',this.value)">
      <option value="all" ${orderFilters.zone==='all'?'selected':''}>كل مناطق الدقهلية</option>
      ${ZONES.map(z=>`<option ${orderFilters.zone===z.name?'selected':''}>${z.name}</option>`).join('')}
    </select>
    ${csvHtml||''}
  </div>`;
}
window.setOrderFilter=(k,v)=>{orderFilters[k]=v;refresh();const s=document.querySelector('#order-search');if(k==='q'&&s&&document.activeElement!==s){s.focus();s.setSelectionRange(s.value.length,s.value.length);}};
window.setPeopleZone=v=>{peopleZone=v;refresh();};
function peopleZoneSelect(){return `<select class="zone-filter" aria-label="فلتر منطقة" onchange="setPeopleZone(this.value)"><option value="all" ${peopleZone==='all'?'selected':''}>كل المناطق</option>${ZONES.map(z=>`<option ${peopleZone===z.name?'selected':''}>${z.name}</option>`).join('')}</select>`;}
function settingsHtml(){
  return `<div class="card"><div class="card-head"><span class="h-ic">${icon('cash')}</span><h3>إعدادات رسوم التوصيل</h3></div><div class="card-body">
    <p class="muted small" style="margin-top:0">عدّل رسوم كل منطقة في الدقهلية. الرسوم الجديدة بتتطبق على الطلبات اللي رسومها افتراضية (0) من الجهاز ده، وبتظهر في صفحة مناطق التغطية.</p>
    <form onsubmit="saveFees(event)"><div class="fees-grid">
    ${ZONES.map(z=>`<div class="field"><label>📍 ${z.name} (ج.م)</label><input type="number" min="0" step="1" data-fee-zone="${z.name}" value="${z.fee}"></div>`).join('')}
    </div><div class="actions"><button class="btn btn-gold" type="submit" style="flex:1">حفظ الرسوم</button>
    <button class="btn btn-ghost" type="button" onclick="resetFees()">رجوع للافتراضي</button></div></form>
  </div></div>`;
}
window.saveFees=e=>{e.preventDefault();const f={};document.querySelectorAll('[data-fee-zone]').forEach(i=>{const v=Number(i.value);if(v>0){f[i.dataset.feeZone]=v;const z=ZONES.find(x=>x.name===i.dataset.feeZone);if(z)z.fee=v;}});
  localStorage.setItem('al-nesr-fees-v1',JSON.stringify(f));toast('اتحفظت رسوم المناطق ✅');};
window.resetFees=()=>{localStorage.removeItem('al-nesr-fees-v1');toast('رجعت الرسوم الافتراضية — حدّث الصفحة');};
window.fitMap=()=>{if(!map)return;const pts=Object.values(markers).map(m=>m.getLatLng());if(pts.length)map.fitBounds(L.latLngBounds(pts).pad(.18));else map.setView([31.0409,31.3785],12);};
window.centerMansoura=()=>{if(map)map.flyTo([31.0409,31.3785],12,{duration:.8});};
function mapOverlayHtml(){return `<div class="map-controls"><button type="button" onclick="fitMap()" title="عرض الكل">⛶ الكل</button><button type="button" onclick="centerMansoura()" title="المنصورة">📍 المنصورة</button><button type="button" class="${followCourier?'on':''}" onclick="toggleFollow()" title="تتبع المندوب">◎ تتبّع</button></div>
  <div class="map-chips"><span>🏍️ مندوب</span><span>🏪 محل</span><span>🏠 عميل</span></div>
  <div id="track-sheet" class="track-sheet" hidden></div>`;}
const trackCouriers=()=>people.couriers, trackOrders=()=>orders, trackShop=id=>people.shops.find(x=>x.id==id), trackOnline=c=>!!Number(c.is_online), trackLastSeen=c=>c.last_seen;

/* ===== Premium live tracking (Uber/Talabat style) ===== */
let selectedCourierId=null, followCourier=false;
function bearingDeg(a,b){const y=Math.sin((b[1]-a[1])*Math.PI/180)*Math.cos(b[0]*Math.PI/180);
  const x=Math.cos(a[0]*Math.PI/180)*Math.sin(b[0]*Math.PI/180)-Math.sin(a[0]*Math.PI/180)*Math.cos(b[0]*Math.PI/180)*Math.cos((b[1]-a[1])*Math.PI/180);
  return (Math.atan2(y,x)*180/Math.PI+360)%360;}
function activeOrderFor(cid){return trackOrders().find(o=>String(o.courier_id)===String(cid)&&['assigned','picked'].includes(o.status));}
function targetFor(c){const o=activeOrderFor(c.id);if(!o)return null;const sh=trackShop(o.shop_id);
  const t=o.status==='picked'?custPoint(o,sh):sh;return t?{o,shop:sh,point:t,label:o.status==='picked'?'لحد العميل':'لحد المحل'}:null;}
window.selectCourier=id=>{selectedCourierId=id;renderTrackSheet(true);const m=markers['c'+id];
  if(m&&map)map.flyTo(m.getLatLng(),Math.max(map.getZoom(),14),{duration:.7});};
window.toggleFollow=()=>{followCourier=!followCourier;renderTrackSheet(true);
  if(followCourier&&selectedCourierId!=null){const m=markers['c'+selectedCourierId];if(m&&map)map.panTo(m.getLatLng(),{animate:true});}
  toast(followCourier?'بنتبع المندوب على الخريطة 🏍️':'وقفنا تتبع المندوب');};
let _sheetAt=0;
function renderTrackSheet(force){
  const _now=Date.now();if(!force&&_now-_sheetAt<900)return;_sheetAt=_now;
  const el=document.querySelector('#track-sheet');if(!el)return;
  const cs=trackCouriers().filter(c=>c.lat!=null&&c.lng!=null);
  if(!cs.length){el.innerHTML='';el.hidden=true;return;}
  let c=cs.find(x=>String(x.id)===String(selectedCourierId));
  if(!c){c=cs.find(x=>trackOnline(x)&&activeOrderFor(x.id))||cs.find(x=>trackOnline(x))||cs[0];selectedCourierId=c.id;}
  const on=trackOnline(c),tg=targetFor(c),m=markers['c'+c.id];
  const speed=m&&m._speed!=null?Math.round(m._speed):0;
  const eta=tg?etaText(tg.o,tg.shop,c):'';
  const dist=tg?distKm(c,tg.point):null;
  const ago=c._seenAt?Math.max(0,Math.round((Date.now()-c._seenAt)/1000)):null;
  const seen=ago==null?(trackLastSeen(c)||'—'):ago<8?'دلوقتي':ago<60?'من '+ago+' ثانية':'من '+Math.round(ago/60)+' دقيقة';
  el.hidden=false;
  el.innerHTML=`<div class="ts-grab"></div><div class="ts-row">
    <div class="ts-ava ${on?'on':''}">🏍️<span class="ts-dot"></span></div>
    <div class="ts-main"><div class="ts-name">${esc(c.name)} <span class="ts-status ${on?'on':''}">${on?(tg?'في طلب شغال':'متاح'):'غير متاح'}</span></div>
    <div class="ts-sub">${tg?esc(STATUS[tg.o.status]||'')+' · '+tg.label+' · '+esc(tg.shop?.name||''):esc(c.zone||'الدقهلية')+' · مستني طلب'}</div>
    <div class="ts-meta"><span>⏱ ${eta?esc(eta.replace('⏱ وصول تقريبي ','')):'—'}</span><span>📍 ${dist!=null?dist.toFixed(1)+' كم':'—'}</span><span>🏁 ${speed} كم/س</span><span>🕐 آخر تحديث ${esc(seen)}</span></div></div>
    <div class="ts-actions">${contactBtns(c.phone)}
    <button type="button" class="btn ${followCourier?'btn-gold':'btn-navy'} btn-sm" onclick="toggleFollow()">${followCourier?'● بنتبعه':'◎ تتبّع'}</button></div></div>
    ${cs.length>1?`<div class="ts-pick">${cs.map(x=>`<button type="button" class="${String(x.id)===String(c.id)?'on':''}" onclick="selectCourier('${x.id}')">🏍️ ${esc(String(x.name).split(' ')[0])}</button>`).join('')}</div>`:''}`;
}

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
function toast(msg,type) {
  let stack=document.querySelector('#toast-stack');
  if(!stack){stack=document.createElement('div');stack.id='toast-stack';stack.setAttribute('aria-live','polite');document.body.appendChild(stack);}
  const t=document.createElement('div');t.className='toast-item'+(type==='err'?' err':'');
  t.innerHTML='<span class="toast-ic">'+(type==='err'?'⚠️':'🦅')+'</span><span></span>';
  t.lastChild.textContent=msg;stack.appendChild(t);
  requestAnimationFrame(()=>t.classList.add('show'));
  setTimeout(()=>{t.classList.remove('show');setTimeout(()=>t.remove(),300);},3600);
  while(stack.children.length>3)stack.firstChild.remove();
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
function topbar(){
  const roleName={admin:'الأدمن',shop:'محل',courier:'مندوب'}[me?.role]||'';
  return `<header class="topbar"><div class="topbar-in">
    <div class="logo">${EAGLE}</div>
    <div><div class="brand-name">النسر للتوصيل</div><div class="brand-sub">Al-Nesr · Dakahlia</div></div>
    <div class="spacer"></div>
    ${me?`<div class="user-chip"><span class="user-ava">${esc((me.name||'ن').trim()[0])}</span><span class="who">${esc(me.name)}</span><span class="role-tag">${roleName}</span>
      <button class="btn-logout" onclick="logout()">تسجيل خروج</button></div>`
    :`<nav class="top-nav"><a href="#how">إزاي بيشتغل</a><a href="#features">المميزات</a><a class="cta" href="#login">دخول النظام</a></nav>`}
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
  <section class="hero"><div class="hero-eagle">${EAGLE}</div><div class="hero-in">
    <div>
      <span class="eyebrow"><span class="dot-live"></span> توصيل داخل الدقهلية — المنصورة وكل مراكزها</span>
      <h1>طلبك بيتحرك قدام عينك<br>من المحل لحد باب العميل <span class="gold">بقوة النسر</span></h1>
      <p class="lead">المحل يبعت الطلب، الإدارة تقبل وتعيّن أقرب مندوب، والمندوب 🏍️ بيتحرك على خريطة حية لحظة بلحظة لحد التسليم بكود تأكيد — في المنصورة وطلخا وميت غمر وأجا وبلقاس وشربين ودكرنس.</p>
      <div class="hero-cta"><a class="btn btn-gold" href="#login">دخول النظام</a><a class="btn btn-ghost" href="#how" style="background:rgba(255,255,255,.08);color:#fff;border-color:rgba(255,255,255,.25)">إزاي بيشتغل؟</a></div>
      <div class="hero-stats">
        <div class="hstat">${icon('bolt')}<b>طلب فوري</b><span>من المحل لغرفة العمليات في ثواني</span></div>
        <div class="hstat">${icon('map')}<b>GPS حي</b><span>كل مندوب على الخريطة وهو شغال</span></div>
        <div class="hstat">${icon('route')}<b>أقرب مندوب</b><span>تعيين تلقائي حسب المسافة</span></div>
        <div class="hstat">${icon('cash')}<b>تسوية كاش</b><span>تحصيل واضح لكل مندوب ومحل</span></div>
      </div>
      <div class="route-visual"><div class="rv-head">${icon('route')} رحلة الطلب دلوقتي <span class="live"><span class="dot-live" style="width:8px;height:8px;border-radius:50%;background:#3ddc84;display:inline-block"></span> تتبع حي</span></div>
        <div class="route-line">
          <div class="rv-node"><div class="bubble">🏪</div><b>المحل</b><span>المنصورة</span></div>
          <div class="rv-track"><span class="moto">🏍️</span></div>
          <div class="rv-node"><div class="bubble">🦅</div><b>المندوب</b><span>في الطريق</span></div>
          <div class="rv-track"></div>
          <div class="rv-node"><div class="bubble">🏠</div><b>العميل</b><span>كود تأكيد</span></div>
        </div></div>
      
    </div>
    <div class="login-card" id="login">
      <div class="login-badge">${EAGLE}</div>
      ${needsSetup ? `
      <h2>إعداد أول مرة</h2><p class="hint">اختار الرقم السري للأدمن بنفسك واحفظه في مكان آمن. الرقم بيتخزن مشفرًا ومش بيظهر لحد.</p>
      <form onsubmit="doSetup(event)" autocomplete="off">
        <div class="field"><label>رقم الأدمن السري (6 خانات على الأقل)</label><input id="setup-pin" class="pin-input" type="password" inputmode="numeric" autocomplete="new-password" value="" required minlength="6" placeholder="••••••"></div>
        <div class="field"><label>اكتبه تاني للتأكيد</label><input id="setup-pin2" class="pin-input" type="password" inputmode="numeric" autocomplete="new-password" value="" required minlength="6" placeholder="••••••"></div>
        <button class="btn btn-gold btn-block" type="submit">حفظ والدخول كأدمن</button>
      </form>` : `
      <h2>أهلًا بيك في النسر</h2><p class="hint">اختار نوع الحساب وادخل الرقم السري</p>
      <div class="role-tabs">
        ${[['admin','الأدمن','shield'],['shop','محل','store'],['courier','مندوب','bike']].map(([r,l,ic])=>`<button type="button" class="${loginRole===r?'on':''}" onclick="setRole('${r}')">${icon(ic)}${l}</button>`).join('')}
      </div>
      <form onsubmit="doLogin(event)" autocomplete="off">
        ${loginRole==='shop' ? `<div class="field"><label>المحل</label><select id="login-id">${shopOpts}</select></div>` : ''}
        ${loginRole==='courier' ? `<div class="field"><label>المندوب</label><select id="login-id">${courierOpts}</select></div>` : ''}
        <div class="field"><label>الرقم السري</label><input id="login-pin" class="pin-input" type="password" inputmode="numeric" autocomplete="off" value="" required placeholder="••••"></div>
        <button class="btn btn-gold btn-block" type="submit">دخول النظام</button>
      </form>
      `}
      <div class="secure-note">${icon('lock')} دخول آمن برقم سري مشفر — كل حساب بصلاحياته بس</div>
    </div>
  </div></section>
  <section class="section" id="how"><span class="kicker">إزاي بيشتغل</span><h2>من الطلب للتسليم في 3 خطوات</h2>
    <p class="sub">ثلاث بوابات مربوطة ببعض: المحل، غرفة العمليات، والمندوب — من غير مكالمات ولا لخبطة.</p>
    <div class="steps">
      <div class="step"><span class="num">01</span><div class="s-ic">${icon('store')}</div><b>المحل يبعت الطلب</b><p>بيانات العميل والعنوان والتحصيل، والطلب يوصل للإدارة فورًا بتنبيه.</p></div>
      <div class="step"><span class="num">02</span><div class="s-ic">${icon('shield')}</div><b>الإدارة تعيّن الأقرب</b><p>قبول فوري وتعيين يدوي أو تلقائي لأقرب مندوب متاح على الخريطة الحية.</p></div>
      <div class="step"><span class="num">03</span><div class="s-ic">${icon('bike')}</div><b>المندوب يسلّم بكود</b><p>GPS شغال طول الطريق، والتسليم ما يتمش غير بكود تأكيد العميل.</p></div>
    </div></section>
  <section class="section" id="features"><span class="kicker">المميزات</span><h2>كل اللي شركة التوصيل محتاجاه</h2>
    <p class="sub">تشغيل يومي كامل من مكان واحد، بأرقام واضحة ومتابعة لحظية.</p>
    <div class="feat-grid">
      <div class="feat"><div class="s-ic">${icon('map')}</div><b>خريطة حية للمناديب</b><p>كل مندوب 🏍️ بيتحرك على الخريطة، وحالته وآخر ظهوره باينين للإدارة.</p></div>
      <div class="feat"><div class="s-ic">${icon('users')}</div><b>قوائم مناديب ومحلات</b><p>كروت لكل مندوب ومحل: الحالة، التقييم، الطلبات، الأرباح، واتصال وواتساب.</p></div>
      <div class="feat"><div class="s-ic">${icon('cash')}</div><b>تسوية كاش وتقارير</b><p>كاش كل مندوب ورسوم التوصيل محسوبة، وتقرير CSV جاهز للتنزيل.</p></div>
      <div class="feat"><div class="s-ic">${icon('check')}</div><b>كود تأكيد التسليم</b><p>العميل يستلم كود، والمندوب ما يقفلش الطلب غير بيه.</p></div>
      <div class="feat"><div class="s-ic">${icon('clock')}</div><b>تنبيهات فورية</b><p>صوت وتنبيه مع كل طلب جديد عشان مفيش طلب يضيع.</p></div>
      <div class="feat"><div class="s-ic">${icon('chart')}</div><b>لوحة أرقام حية</b><p>طلبات النهاردة والشغالة والمناديب المتاحين والرسوم المحققة.</p></div>
    </div></section>
  <section class="section" style="padding-top:0"><span class="kicker">مناطق التغطية</span><h2>بنوصل داخل الدقهلية</h2>
    <p class="sub">رسوم توصيل واضحة حسب المنطقة، من المنصورة لآخر مركز في المحافظة.</p>
    <div class="zones">${ZONES.map(z=>`<div class="zone"><b>${z.name}</b><span>توصيل داخل الدقهلية</span><div class="fee">${money(z.fee)}</div></div>`).join('')}</div></section>
  <footer class="footer"><div class="footer-in"><div class="logo">${EAGLE}</div>
    <div><div class="brand-name">النسر للتوصيل</div><div>توصيل داخل الدقهلية — سرعة ودقة ومتابعة لحظية</div></div>
    <div style="flex:1"></div><a href="#login" style="color:var(--gold2);font-weight:800">دخول النظام</a></div></footer>`;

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
  const _sh=people.shops.find(x=>x.id==o.shop_id);
  const courierOpts = people.couriers.filter(c => c.is_online)
    .sort((a,b)=>distKm(_sh,a)-distKm(_sh,b))
    .map(c => `<option value="${c.id}">${esc(c.name)}${_sh&&c.lat!=null?' — '+distKm(_sh,c).toFixed(1)+' كم':''}</option>`).join('');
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
      <span class="order-amount"><span class="money">${money(o.cod_amount)}</span><span class="fee">تحصيل · رسوم ${money(o.delivery_fee)}</span></span>
    </div>
    ${(()=>{const sh=people.shops.find(x=>x.id==o.shop_id),cu=people.couriers.find(x=>x.id==o.courier_id);const t=etaText(o,sh,cu);return (t?`<div class="eta-chip">${t}</div>`:'')+(orderZone(o,sh)?`<span class="zone-chip">📍 ${esc(orderZone(o,sh))}</span>`:'');})()}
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
    <div class="actions" style="margin-top:14px">${actions}${me.role==='courier'?`<a class="btn btn-gold btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(o.customer_address+', الدقهلية')}">🧭 اتجاهات للعميل</a>`:''}${me.role !== 'shop' ? wa : ''}</div>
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

function statsHtml(){
  if(!stats)return '';
  const s=stats; const items=[['bolt',s.new_orders,'طلبات جديدة مستنية قبول',1],['box',s.today_orders,'طلبات النهاردة',0],['route',s.active_orders,'طلبات شغالة دلوقتي',0],['bike',s.online_couriers,'مندوب متاح الآن',0],['cash',money(s.fees_total),'رسوم توصيل محققة',0]];
  return `<div class="stats">${items.map(([ic,v,k,hot])=>`<div class="stat ${hot?'hot':''}"><div class="kpi-ic">${icon(ic)}</div><div class="v">${v}</div><div class="k">${k}</div></div>`).join('')}</div>`;
}


function courierStats(c){const list=orders.filter(o=>o.courier_id===c.id);const done=list.filter(o=>o.status==='delivered');
  return{total:list.length,done:done.length,active:list.filter(o=>['assigned','picked'].includes(o.status)).length,
  earn:done.reduce((a,o)=>a+Number(o.delivery_fee||0),0),cash:done.filter(o=>!o.settled).reduce((a,o)=>a+Number(o.cod_amount||0),0)};}
function shopStats(sh){const list=orders.filter(o=>o.shop_id===sh.id);const done=list.filter(o=>o.status==='delivered');
  return{total:list.length,done:done.length,cod:done.reduce((a,o)=>a+Number(o.cod_amount||0),0),fees:done.reduce((a,o)=>a+Number(o.delivery_fee||0),0)};}
function couriersHtml(){
  return people.couriers.map(c=>{const on=!!Number(c.is_online);const st=courierStats(c);return `<div class="courier-row">
    <div class="avatar ${on?'online':''}">🏍️<span class="ava-dot"></span></div>
    <div class="grow"><div class="nm">${esc(c.name)} ${c.is_demo?'<span class="badge b-demo">تجريبي</span>':''}</div>
      <div class="muted small">${esc(c.vehicle||'موتوسيكل')}${c.zone?' — '+esc(c.zone):''} · ${st.active} طلب شغال · آخر ظهور ${esc(c.last_seen||'—')}${(()=>{const a=orders.find(o=>o.courier_id===c.id&&['assigned','picked'].includes(o.status));const t=a?etaText(a,people.shops.find(x=>x.id==a.shop_id),c):'';return t?' · '+t:'';})()}</div></div>
    ${ratingHtml(c)}<span class="presence ${on?'on':'off'}">${on?'● متاح':'○ غير متاح'}</span></div>`;}).join('')
    ||`<div class="empty"><div class="e-ic">${icon('bike')}</div><b>مفيش مناديب لسه</b>ضيف أول مندوب من قائمة المناديب</div>`;
}
function couriersListHtml(){
  const list=people.couriers.filter(c=>peopleZone==='all'||c.zone===peopleZone);
  return `<div class="card"><div class="card-head"><span class="h-ic">${icon('bike')}</span><h3>قائمة المناديب (${list.length})</h3><div class="spacer"></div>${peopleZoneSelect()}
    <button class="btn btn-gold btn-sm" onclick="setAdminTab('settings')">+ إضافة مندوب</button></div><div class="card-body">
    ${list.length?`<div class="people-grid">${list.map(c=>{const on=!!Number(c.is_online);const st=courierStats(c);return `<article class="person-card">
      <div class="person-top"><div class="avatar ${on?'online':''}" style="width:56px;height:56px;flex-basis:56px;font-size:27px">🏍️<span class="ava-dot"></span></div>
        <div style="flex:1;min-width:0"><div class="nm">${esc(c.name)} ${c.is_demo?'<span class="badge b-demo">تجريبي</span>':''}</div>
        <div class="meta">${esc(c.vehicle||'موتوسيكل')}${c.zone?' — '+esc(c.zone):''} · ${esc(c.phone||'بدون رقم')}</div></div>
        <span class="presence ${on?'on':'off'}">${on?'● متاح':'○ غير متاح'}</span></div>
      <div class="person-stats">
        <div class="pstat"><div class="v">${st.done}</div><div class="k">طلب مسلّم</div></div>
        <div class="pstat"><div class="v">${money(st.earn)}</div><div class="k">أرباح الرسوم</div></div>
        <div class="pstat"><div class="v">${money(st.cash)}</div><div class="k">كاش معاه</div></div>
      </div>
      <div class="actions">${ratingHtml(c)}<span class="muted small">آخر ظهور: ${esc(c.last_seen||'—')}</span><div style="flex:1"></div>
        ${contactBtns(c.phone)}<button class="btn btn-navy btn-sm" onclick="openEdit('courier',${c.id})">تعديل</button></div>
    </article>`;}).join('')}</div>`:`<div class="empty"><div class="e-ic">${icon('bike')}</div><b>مفيش مناديب لسه</b>ضيف أول مندوب وهيظهر هنا على طول</div>`}
    </div></div>`;
}
function shopsListHtml(){
  const list=people.shops.filter(sh=>peopleZone==='all'||sh.zone===peopleZone);
  return `<div class="card"><div class="card-head"><span class="h-ic">${icon('store')}</span><h3>قائمة المحلات (${list.length})</h3><div class="spacer"></div>${peopleZoneSelect()}
    <button class="btn btn-gold btn-sm" onclick="setAdminTab('settings')">+ إضافة محل</button></div><div class="card-body">
    ${list.length?`<div class="people-grid">${list.map(sh=>{const st=shopStats(sh);return `<article class="person-card">
      <div class="person-top"><div class="shop-ava">🏪</div>
        <div style="flex:1;min-width:0"><div class="nm">${esc(sh.name)} ${sh.is_demo?'<span class="badge b-demo">تجريبي</span>':''}</div>
        <div class="meta">${esc(sh.address||'الدقهلية')}${sh.zone?' — '+esc(sh.zone):''} · ${esc(sh.phone||'بدون رقم')}</div></div>
        ${ratingHtml(sh)}</div>
      <div class="person-stats">
        <div class="pstat"><div class="v">${st.total}</div><div class="k">إجمالي الطلبات</div></div>
        <div class="pstat"><div class="v">${st.done}</div><div class="k">طلب مسلّم</div></div>
        <div class="pstat"><div class="v">${money(st.cod)}</div><div class="k">تحصيل مسلّم</div></div>
      </div>
      <div class="actions"><span class="muted small">رسوم توصيل: ${money(st.fees)}</span><div style="flex:1"></div>
        ${contactBtns(sh.phone)}<button class="btn btn-navy btn-sm" onclick="openEdit('shop',${sh.id})">تعديل</button></div>
    </article>`;}).join('')}</div>`:`<div class="empty"><div class="e-ic">${icon('store')}</div><b>مفيش محلات لسه</b>ضيف أول محل وهيظهر هنا على طول</div>`}
    </div></div>`;
}
function courierHeroHtml(){
  const mine=orders.filter(o=>o.courier_id===me.id);
  const done=mine.filter(o=>o.status==='delivered');
  const earn=done.reduce((a,o)=>a+Number(o.delivery_fee||0),0);
  const cash=done.filter(o=>!o.settled).reduce((a,o)=>a+Number(o.cod_amount||0),0);
  const active=mine.find(o=>['assigned','picked'].includes(o.status));
  const meC=people.couriers.find(c=>c.id===me.id);
  const on=meC?!!Number(meC.is_online):true;
  return `<div class="courier-hero"><div class="ch-top">
    <div class="big-moto">🏍️</div>
    <div><h3>أهلًا، ${esc(me.name)}</h3><div class="ch-sub">${active?`عندك طلب شغال: ${esc(active.code)} — ${STATUS[active.status]}`:'مفيش طلب شغال دلوقتي، خليك متاح والطلبات هتوصلك'} · الدقهلية</div></div>
    <label class="big-toggle">${on?'متاح للطلبات':'غير متاح'}<input type="checkbox" id="online-toggle" ${on?'checked':''} onchange="toggleOnline(this.checked)"><span class="track"></span></label>
    </div>
    <div class="earn-grid">
      <div class="earn"><div class="v">${done.length}</div><div class="k">طلب سلّمته</div></div>
      <div class="earn"><div class="v">${money(earn)}</div><div class="k">أرباحك من الرسوم</div></div>
      <div class="earn"><div class="v">${money(cash)}</div><div class="k">كاش محتاج تسوية</div></div>
    </div></div>`;
}
window.openEdit=(kind,id)=>{
  const p=(kind==='shop'?people.shops:people.couriers).find(x=>x.id===id); if(!p)return;
  $('#edit-zone').innerHTML=`<div class="modal-back" onclick="if(event.target===this)closeEdit()"><div class="modal">
    <h3>${kind==='shop'?'🏪 تعديل محل':'🏍️ تعديل مندوب'}</h3>
    <form onsubmit="saveEdit(event,'${kind}',${id})">
      <div class="field"><label>الاسم</label><input id="e-name" value="${esc(p.name)}" required></div>
      <div class="field"><label>رقم الهاتف</label><input id="e-phone" value="${esc(p.phone||'')}"></div>
      ${kind==='shop'?`<div class="field"><label>العنوان</label><input id="e-extra" value="${esc(p.address||'')}"></div>`
                      :`<div class="field"><label>المركبة</label><input id="e-extra" value="${esc(p.vehicle||'موتوسيكل')}"></div>`}
      <div class="field"><label>المنطقة داخل الدقهلية</label><select id="e-zone">${ZONES.map(z=>`<option ${p.zone===z.name?'selected':''}>${z.name}</option>`).join('')}</select></div>
      <div class="field"><label>التقييم (0 لحد 5 — سيبه 0 لو لسه جديد)</label><input id="e-rating" type="number" min="0" max="5" step="0.1" value="${Number(p.rating||0)}"></div>
      <div class="field"><label>رقم سري جديد (اختياري)</label><input id="e-pin" inputmode="numeric" placeholder="سيبه فاضي لو مش هتغيّره"></div>
      <div class="actions"><button class="btn btn-gold" type="submit" style="flex:1">حفظ التعديل</button>
      <button class="btn btn-ghost" type="button" onclick="closeEdit()">إلغاء</button></div>
    </form></div></div>`;
};
window.closeEdit=()=>{const z=$('#edit-zone');if(z)z.innerHTML='';};

window.saveEdit=async(e,kind,id)=>{e.preventDefault();
  const body={kind,id,name:$('#e-name').value.trim(),phone:$('#e-phone').value.trim(),zone:$('#e-zone').value,
    rating:Math.max(0,Math.min(5,Number($('#e-rating').value)||0)),pin:$('#e-pin').value.trim()};
  if(kind==='shop')body.address=$('#e-extra').value.trim();else body.vehicle=$('#e-extra').value.trim();
  try{await api('update_person',{method:'POST',body});closeEdit();toast('اتحفظ التعديل');refresh();}
  catch(err){toast(err.message);}};


function settlementHtml() {
  if (!stats) return '';
  const rows = stats.settlement.map(s => `<tr>
    <td><b>${esc(s.name)}</b></td><td>${s.orders_count}</td>
    <td class="money">${money(s.cash_due)}</td><td class="money">${money(s.fees)}</td>
    <td>${Number(s.cash_due) > 0 ? `<button class="btn btn-navy btn-sm" onclick="settle(${s.id})">تسوية الكاش</button>` : '<span class="muted small">متسوي</span>'}</td></tr>`).join('');
  return `<div class="card"><div class="card-head"><span class="h-ic">${icon('cash')}</span><h3>تسوية كاش المناديب</h3><div class="spacer"></div>
    <a class="btn btn-ghost btn-sm" href="api.php?action=report_csv">تنزيل تقرير CSV</a></div>
    <div class="table-scroll"><table><thead><tr><th>المندوب</th><th>طلبات مسلمة</th><th>كاش مستحق</th><th>رسوم توصيل</th><th></th></tr></thead>
    <tbody>${rows}</tbody></table></div></div>`;
}
window.settle = async id => {
  try { await api('settle', {method:'POST', body:{courier_id:id}}); toast('اتسوى الكاش'); refresh(); }
  catch (e) { toast(e.message); }
};
function adminFormsHtml() {
  return `<div class="card"><div class="card-head"><span class="h-ic">${icon('users')}</span><h3>إضافة محل أو مندوب</h3></div><div class="card-body">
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
  return `<div class="card"><div class="card-head"><span class="h-ic">${icon('bolt')}</span><h3>طلب توصيل جديد</h3></div><div class="card-body">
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
      cod_amount:Number($('#o-cod').value), delivery_fee:Number($('#o-fee').value)>0?Number($('#o-fee').value):(ZONES.find(z=>z.name===people.shops.find(x=>x.id===me.id)?.zone)?.fee||0)}});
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

function renderDashboard(){
  const titles={admin:['غرفة العمليات','الطلبات والمناديب والمحلات والخريطة الحية — توصيل داخل الدقهلية'],shop:['بوابة المحل','ابعت طلباتك وتابع المندوب لحد التسليم'],courier:['بوابة المندوب','طلباتك وأرباحك وموقعك الحي على الخريطة']};
  const [t,sub]=titles[me.role];
  const nav=[['orders','الطلبات','box'],['couriers','المناديب','bike'],['shops','المحلات','store'],['map','الخريطة','map'],['settings','الإعدادات','gear']];
  $('#app').innerHTML=topbar()+`<div class="dash">
    <aside class="sidebar">
      <div class="side-user"><div class="avatar ${me.role==='courier'?'online':''}">${me.role==='courier'?'🏍️':me.role==='shop'?'🏪':'🦅'}<span class="ava-dot"></span></div>
        <b>${esc(me.name)}</b><span>${{admin:'مدير العمليات',shop:'حساب محل',courier:'مندوب توصيل'}[me.role]} — الدقهلية</span></div>
      ${me.role==='admin'?nav.map(([k,l,ic])=>`<a href="#" class="side-link ${adminTab===k?'on':''}" onclick="setAdminTab('${k}');return false">${icon(ic)}${l}</a>`).join(''):
        `<a href="#orders-card" class="side-link on">${icon('box')}طلباتي</a><a href="#map-card" class="side-link">${icon('map')}الخريطة الحية</a><a href="#couriers-card" class="side-link">${icon('bike')}المناديب</a>`}
    </aside>
    <main class="wrap">
    <div class="page-head"><div><h2>${t}</h2><div class="sub">${sub}</div></div>
      <div style="flex:1"></div><span class="badge b-picked">● مباشر الآن</span>
      <button class="btn btn-ghost btn-sm" onclick="refresh()">تحديث الآن</button></div>
    <div id="alert-zone"></div>
    ${me.role==='courier'?`<div id="courier-zone"></div>
    <div class="gps-bar" id="gps-bar"><span class="pulse"></span>
      <div><b id="gps-title">الـGPS شغال</b><div class="sub" id="gps-sub">موقعك بيتبعت لغرفة العمليات طول ما الصفحة مفتوحة والشاشة منورة</div></div>
    </div>`:''}
    <div id="stats-zone"></div>
    ${me.role==='admin'?`<nav class="admin-tabs">${nav.map(([k,l,ic])=>`<button class="${adminTab===k?'on':''}" onclick="setAdminTab('${k}')">${icon(ic)}${l}</button>`).join('')}</nav>`:''}
    <section id="panel-main">
    <div class="grid-main">
      <div>
        ${me.role==='shop'?shopFormHtml():''}
        <div class="card" id="orders-card"><div class="card-head"><span class="h-ic">${icon('box')}</span><h3>${me.role==='admin'?'الطلبات الواردة':me.role==='shop'?'طلباتي':'طلباتي المسندة'}</h3>
          <div class="spacer"></div><span class="muted small" id="orders-count"></span>
          <a class="btn btn-ghost btn-sm" href="api.php?action=report_csv">⬇ CSV</a></div>
          <div class="card-body">${ordersToolbarHtml('<a class="btn btn-navy btn-sm" href="api.php?action=report_csv">تصدير CSV</a>')}<div id="orders-zone"><div class="skeleton"></div><div class="skeleton"></div></div></div></div>
        ${me.role==='admin'?'<div id="settle-zone"></div>':''}
      </div>
      <div>
        <div class="card" id="map-card"><div class="card-head"><span class="h-ic">${icon('map')}</span><h3>الخريطة الحية — الدقهلية</h3><div class="spacer"></div>
          <span class="muted small">تحديث تلقائي كل 4 ثواني</span></div>
          <div class="map-wrap"><div id="map"></div><div class="map-live-chip"><span class="dot-live"></span> تتبع حي للمناديب 🏍️</div>${mapOverlayHtml()}</div></div>
        <div class="card" id="couriers-card"><div class="card-head"><span class="h-ic">${icon('bike')}</span><h3>المناديب الآن</h3></div><div id="couriers-zone"></div></div>
      </div>
    </div></section>
    ${me.role==='admin'?`<section id="panel-couriers" hidden><div id="couriers-list-zone"></div></section>
    <section id="panel-shops" hidden><div id="shops-list-zone"></div></section>
    <section id="panel-settings" hidden><div id="settings-zone">${settingsHtml()}</div><div id="add-people">${adminFormsHtml()}</div></section>`:''}
    </main></div>
    <nav class="bottom-nav">
      ${me.role==='admin'?nav.map(([k,l,ic])=>`<a href="#" class="${adminTab===k?'on':''}" onclick="setAdminTab('${k}');return false">${icon(ic)}${l}</a>`).join(''):
      `<a href="#orders-card" class="on">${icon('box')}طلباتي</a><a href="#map-card">${icon('map')}الخريطة</a><a href="#couriers-card">${icon('bike')}المناديب</a>`}
    </nav>
    <div id="edit-zone"></div>`;
  initMap(); refresh(); clearInterval(pollTimer); pollTimer=setInterval(refresh,4000); if (me.role==='courier') startGps();
}
window.setAdminTab=k=>{adminTab=k;const main=$('#panel-main'),c=$('#panel-couriers'),s=$('#panel-shops'),st=$('#panel-settings');
  if(main)main.hidden=!(k==='orders'||k==='map'); if(c)c.hidden=k!=='couriers'; if(s)s.hidden=k!=='shops'; if(st)st.hidden=k!=='settings';
  if(k==='couriers'||k==='shops'||k==='settings')window.scrollTo({top:0,behavior:'smooth'});
  document.querySelectorAll('.admin-tabs button,.side-link,.bottom-nav a').forEach((el,i)=>{});
  renderDashboardTabsOnly(k);
  if(k==='map'){setTimeout(()=>{map&&map.invalidateSize();document.querySelector('#map-card')?.scrollIntoView({behavior:'smooth'});},60);}
  if(k==='orders')window.scrollTo({top:0,behavior:'smooth'});
};
function renderDashboardTabsOnly(k){
  const keys=['orders','couriers','shops','map','settings'];
  document.querySelectorAll('.admin-tabs button').forEach((b,i)=>b.classList.toggle('on',keys[i]===k));
  document.querySelectorAll('.sidebar .side-link').forEach((b,i)=>b.classList.toggle('on',keys[i]===k));
  document.querySelectorAll('.bottom-nav a').forEach((b,i)=>b.classList.toggle('on',keys[i]===k));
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
    applyFees();
    const shown = filterOrders(orders, o => people.shops.find(x=>x.id==o.shop_id));
    const oz = $('#orders-zone');
    if (oz) oz.innerHTML = shown.length
      ? shown.map(x => orderCard(x, x.status === 'new')).join('')
      : `<div class="empty"><div class="e-ic">${icon('box')}</div><b>${orders.length?'مفيش نتائج للفلتر ده':'مفيش طلبات لسه'}</b>${orders.length?'جرّب تغيّر البحث أو الحالة أو المنطقة':(me.role==='shop'?'ابعت أول طلب من النموذج اللي فوق':'أول ما يوصل طلب هيظهر هنا على طول')}</div>`;
    const oc = $('#orders-count'); if (oc) oc.textContent = shown.length + ' من ' + orders.length + ' طلب';
    const cz = $('#couriers-zone'); if (cz) cz.innerHTML = couriersHtml();
    const cl = $('#couriers-list-zone'); if (cl) cl.innerHTML = couriersListHtml();
    const sl = $('#shops-list-zone'); if (sl) sl.innerHTML = shopsListHtml();
    const ch = $('#courier-zone'); if (ch && me.role==='courier') ch.innerHTML = courierHeroHtml();
    updateMarkers();
  } catch (e) { /* الشبكة قطعت لحظة — المحاولة الجاية بعد 4 ثواني */ }
}
window.refresh = refresh;

/* ================= Map + GPS ================= */
function initMap(){
  if(typeof L==='undefined')return;
  map=L.map('map',{zoomControl:true,attributionControl:true}).setView([31.0409,31.3785],13);
  const tiles=L.tileLayer('https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',{maxZoom:20,attribution:'© OpenStreetMap © CARTO'}).addTo(map);
  let tileFallback=false;tiles.on('tileerror',()=>{if(tileFallback)return;tileFallback=true;map.removeLayer(tiles);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);});
  map.on('dragstart',()=>{if(followCourier){followCourier=false;renderTrackSheet(true);}});
  routeGroup=L.layerGroup().addTo(map); markers={};
}
function courierIcon(c,on,bearing){
  return L.divIcon({className:'',iconSize:[58,72],iconAnchor:[29,34],
    html:`<div class="courier-marker ${on?'online':'offline'}"><span class="ring"></span><span class="dir-arrow" style="transform:rotate(${bearing||0}deg)"><i></i></span><span class="moto-wrap"><span class="moto-badge">🏍️</span></span><span class="m-label">${esc(String(c.name).split(' ')[0])}</span></div>`});
}
function shopIcon(){return L.divIcon({className:'',iconSize:[42,50],iconAnchor:[21,46],html:'<div class="shop-marker"><span>🏪</span></div>'});}
function custIcon(){return L.divIcon({className:'',iconSize:[42,50],iconAnchor:[21,46],html:'<div class="cust-marker"><span>🏠</span></div>'});}

function updateMarkers(fast){
  if(!map)return;
  const seen=new Set();
  people.couriers.forEach(c=>{if(c.lat==null||c.lng==null)return;const key='c'+c.id;seen.add(key);const on=!!Number(c.is_online);
    c._seenAt=Date.now();if(markers[key]){markers[key]._cid=c.id;if(markers[key]._on!==on){markers[key]._on=on;markers[key].setIcon(courierIcon(c,on,markers[key]._bearing));}animateMarker(markers[key],[+c.lat,+c.lng],fast?160:1100);}
    else{markers[key]=L.marker([+c.lat,+c.lng],{icon:courierIcon(c,on),zIndexOffset:600}).addTo(map);markers[key]._cid=c.id;
      markers[key].on('click',()=>selectCourier(c.id));}});
  people.shops.forEach(sh=>{if(sh.lat==null||sh.lng==null)return;const key='s'+sh.id;seen.add(key);
    if(markers[key])markers[key].setLatLng([+sh.lat,+sh.lng]);
    else markers[key]=L.marker([+sh.lat,+sh.lng],{icon:shopIcon()}).addTo(map).bindPopup(`<b>🏪 ${esc(sh.name)}</b><br>${esc(sh.address||'')}`);});
  Object.keys(markers).forEach(k=>{if(!seen.has(k)){map.removeLayer(markers[k]);delete markers[k];}});
  if(routeGroup){routeGroup.clearLayers();
    orders.filter(o=>['accepted','assigned','picked'].includes(o.status)).forEach(o=>{
      const sh=people.shops.find(x=>x.id==o.shop_id),cp=custPoint(o,sh),cu=people.couriers.find(x=>x.id==o.courier_id);
      const pickup=(o.pickup_lat!=null)?{lat:+o.pickup_lat,lng:+o.pickup_lng}:sh;
      if(pickup&&cp){L.polyline([[pickup.lat,pickup.lng],[cp.lat,cp.lng]],{color:'#c9a227',weight:5,opacity:.28,lineCap:'round',className:'route-casing'}).addTo(routeGroup);
        L.polyline([[pickup.lat,pickup.lng],[cp.lat,cp.lng]],{color:'#b98a12',weight:3.5,dashArray:'1 11',lineCap:'round',opacity:1,className:'route-flow'}).addTo(routeGroup);
        L.marker([cp.lat,cp.lng],{icon:custIcon()}).addTo(routeGroup).bindPopup(`<b>🏠 ${esc(o.customer_name)}</b><br>${esc(o.customer_address)}<br>${esc(o.code)}`);}
      if(cu&&cu.lat!=null){const target=o.status==='picked'&&cp?[cp.lat,cp.lng]:pickup?[pickup.lat,pickup.lng]:null;
        if(target)L.polyline([[+cu.lat,+cu.lng],target],{color:'#0d9d63',weight:4,dashArray:'1 10',lineCap:'round',opacity:.95,className:'route-flow green'}).addTo(routeGroup);}
    });}
  renderTrackSheet();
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
    if(map){const ll=[pos.coords.latitude,pos.coords.longitude];
      if(gpsCircle){gpsCircle.setLatLng(ll);gpsCircle.setRadius(pos.coords.accuracy);}
      else gpsCircle=L.circle(ll,{radius:pos.coords.accuracy,color:'#3ddc84',weight:1.5,fillColor:'#3ddc84',fillOpacity:.14}).addTo(map);
      if(gpsMarker)animateMarker(gpsMarker,ll,700);
      else gpsMarker=L.marker(ll,{icon:courierIcon({name:'انت'},true),zIndexOffset:1000}).addTo(map).bindPopup('<b>🏍️ موقعك الحي</b>');}
    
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
