/* ══════════════════════════════════════════════════════════════
   سبائك الفخامة — متجر ٢٠٢٦ · طبقة البيانات
   • دمج ٤ مصادر للسعر (XAU/USD) بوسيط مرجّح + فحص شذوذ
   • سعر الدولار حيّ · حساب المصنعية + الضريبة 15% (وعاء صحيح للسبائك)
   • سلة + طلبات + مخزون + لوحة تحكم مالك/مدير/موظف (localStorage)
   ══════════════════════════════════════════════════════════════ */
(function(){
'use strict';

/* ───────────── الثوابت والإعدادات ───────────── */
var CFG = {
  GRAM: 31.1034768,
  FX_FALLBACK: 3.75,
  XAU_MIN: 1000, XAU_MAX: 20000,
  POLL_MS: 4000,          // جلب الأسعار
  TICK_MS: 1000,          // حركة الرقم كل ثانية
  VAT: 0.15,
  WORKER: 'https://sabaaek-gold-api.osa60x.workers.dev',
  WHATSAPP: '966550441259',
  KEY: 'sabaaek-store-v1'
};

/* المصادر — كلها مجانية بلا مفاتيح، ولا تعتمد على أي خادم للعمل */
var SOURCES = [
  { id:'worker', label:'خادم سبائك', w:3, ttl:3000, url:CFG.WORKER+'/mgmt-quote',
    parse:function(r){ return { p:Number(r.price), fx:Number(r.usdSar), conf:(r.consensus||{}).confidence, names:(r.consensus||{}).sources }; } },
  { id:'goldapi', label:'gold-api', w:2, ttl:15000, url:'https://api.gold-api.com/price/XAU/USD',
    parse:function(r){ return { p:Number(r.price) }; } },
  { id:'goldpricedev', label:'goldprice.dev', w:2, ttl:60000, url:'https://api.goldprice.dev/v1/prices?symbol=XAU-USD-SPOT',
    parse:function(r){ var s=(r.symbols||[])[0]||{}, b=Number(s.bid), a=Number(s.ask); return { p:(b>0&&a>0)?(b+a)/2:Number(s.price) }; } },
  { id:'xaus', label:'xaus.com', w:2, ttl:20000, url:'https://xaus.com/api/v1/spot',
    parse:function(r){ return { p:Number((r.xau||{}).price) }; } }
];

/* ───────────── الكتالوج ─────────────
   premium = المصنعية + هامش المتجر كنسبة من الذهب الخام (معايرة على السوق السعودي)
   vatOn = 'making' (سبائك 24: الضريبة على المصنعية فقط) أو 'full' (مشغولات: على الكل) */
var CATALOG = [
  { id:'b1',   cat:'bullion', name:'سبيكة PAMP 1 جرام',        g:1,          k:24, premium:0.062,  vatOn:'making', stock:14, img:'bullion-pamp/1g.jpg' },
  { id:'b25',  cat:'bullion', name:'سبيكة PAMP 2.5 جرام',      g:2.5,        k:24, premium:0.042,  vatOn:'making', stock:9,  img:'bullion-pamp/2-5g.jpg' },
  { id:'b5',   cat:'bullion', name:'سبيكة PAMP 5 جرام',        g:5,          k:24, premium:0.029,  vatOn:'making', stock:21, img:'bullion-pamp/5g.jpg' },
  { id:'b10',  cat:'bullion', name:'سبيكة PAMP 10 جرام',       g:10,         k:24, premium:0.019,  vatOn:'making', stock:18, img:'bullion-pamp/10g.jpg' },
  { id:'b20',  cat:'bullion', name:'سبيكة PAMP 20 جرام',       g:20,         k:24, premium:0.0145, vatOn:'making', stock:11, img:'bullion-pamp/20g.jpg' },
  { id:'b31',  cat:'bullion', name:'سبيكة PAMP أونصة 31.1g',   g:31.1034768, k:24, premium:0.0125, vatOn:'making', stock:7,  img:'bullion-pamp/31-1g.jpg', hot:true },
  { id:'b50',  cat:'bullion', name:'سبيكة PAMP 50 جرام',       g:50,         k:24, premium:0.0105, vatOn:'making', stock:5,  img:'bullion-pamp/50g.jpg' },
  { id:'b100', cat:'bullion', name:'سبيكة PAMP 100 جرام',      g:100,        k:24, premium:0.009,  vatOn:'making', stock:3,  img:'bullion-pamp/100g.jpg' },
  { id:'lsa',  cat:'coins',   name:'جنيه ذهب سعودي',            g:7.98805,    k:22, premium:0.048,  vatOn:'full',   stock:26, img:'collection-bullion.jpg' },
  { id:'sov',  cat:'coins',   name:'جنيه ذهب إنكليزي',          g:7.32238,    k:22, premium:0.052,  vatOn:'full',   stock:19, img:'collection-bullion.jpg' },
  { id:'nkl',  cat:'coins',   name:'ليرة ذهب عثمانية',          g:7.016,      k:22, premium:0.055,  vatOn:'full',   stock:12, img:'collection-bullion.jpg' },
  { id:'hgb',  cat:'coins',   name:'نصف جنيه سعودي',            g:3.99402,    k:22, premium:0.058,  vatOn:'full',   stock:15, img:'collection-bullion.jpg' },
  { id:'nck',  cat:'jewelry', name:'قلادة ذهب عيار 21',         g:12.4,       k:21, premium:0.18,   vatOn:'full',   stock:6,  img:'collection-necklace.jpg' },
  { id:'rng',  cat:'jewelry', name:'خاتم ذهب عيار 21',          g:5.6,        k:21, premium:0.22,   vatOn:'full',   stock:8,  img:'collection-ring.jpg' },
  { id:'set',  cat:'jewelry', name:'طقم ذهب عيار 21',           g:24.8,       k:21, premium:0.165,  vatOn:'full',   stock:2,  img:'collection-ring.jpg' },
  { id:'brc',  cat:'jewelry', name:'إسورة ذهب عيار 18',         g:9.2,        k:18, premium:0.21,   vatOn:'full',   stock:11, img:'collection-necklace.jpg' }
];
var CATS = { all:'الكل', bullion:'سبائك استثمارية', coins:'عملات ذهبية', jewelry:'مشغولات' };

/* ───────────── حالة ───────────── */
var S = {
  src:{}, target:null, shown:null, fx:CFG.FX_FALLBACK, fxSrc:'ثابت',
  hi:0, lo:0, sessionOpen:null, buf:[], lastAt:0,
  cart:[], orders:[], products:{}, demo:false,
  user:{ role:'owner', name:'مالك المتجر' },   // نسخة تجريبية للوحة التحكم
  filter:'all', sort:'hot', q:'', conf:0
};

/* ───────────── أدوات ───────────── */
function $(s,c){ return (c||document).querySelector(s); }
function $$(s,c){ return Array.prototype.slice.call((c||document).querySelectorAll(s)); }
var NF2 = new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
var NF0 = new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
var SAR = new Intl.NumberFormat('ar-SA-u-nu-latn',{minimumFractionDigits:0,maximumFractionDigits:0});
var SAR1 = new Intl.NumberFormat('ar-SA-u-nu-latn',{minimumFractionDigits:1,maximumFractionDigits:1});
var SAR2 = new Intl.NumberFormat('ar-SA-u-nu-latn',{minimumFractionDigits:2,maximumFractionDigits:2});
var T = new Intl.DateTimeFormat('ar-SA-u-nu-latn',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
var D = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
function validXau(v){ return isFinite(v) && v>CFG.XAU_MIN && v<CFG.XAU_MAX; }

function toast(msg){
  var el=$('#toast'); if(!el) return;
  el.textContent=msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t=setTimeout(function(){ el.classList.remove('show'); }, 2600);
}

function store(key, val){
  try{
    if(val===undefined){ var raw=localStorage.getItem(CFG.KEY+':'+key); return raw?JSON.parse(raw):null; }
    localStorage.setItem(CFG.KEY+':'+key, JSON.stringify(val));
  }catch(e){ return null; }
}

/* ───────────── الحساب المالي ───────────── */
function gramUSD(k){ return (S.shown||0)*(k/24)/CFG.GRAM; }
function gramSAR(k){ return gramUSD(k)*S.fx; }
function priceOf(prod){
  var raw = prod.g * gramSAR(prod.k);          // قيمة الذهب الخام
  var making = raw * prod.premium;             // مصنعية + هامش
  var vatBase = (prod.vatOn==='making') ? making : (raw + making);
  var vat = vatBase * CFG.VAT;
  return { raw:raw, making:making, vat:vat, total:raw+making+vat, perGram: (raw+making+vat)/prod.g };
}
function fmtSAR(v){ return SAR.format(Math.round(v)); }

/* ───────────── جلب الأسعار ───────────── */
function getJSON(url, ms){
  var c=new AbortController(), t=setTimeout(function(){c.abort()}, ms||8000);
  return fetch(url,{signal:c.signal,cache:'no-store'})
    .then(function(r){ if(!r.ok) throw new Error('http'+r.status); return r.json(); })
    .finally(function(){ clearTimeout(t); });
}
var inflight={};
function poll(src){
  if(inflight[src.id]) return;
  var st=S.src[src.id]||{};
  if(st.at && Date.now()-st.at < src.ttl) return;
  inflight[src.id]=1;
  getJSON(src.url).then(function(r){
    var o=src.parse(r)||{}, p=Number(o.p);
    if(!validXau(p)) throw new Error('bad');
    S.src[src.id]={ p:p, at:Date.now(), ok:true, label:src.label, w:src.w };
    if(o.fx && o.fx>3.2 && o.fx<4.4){ S.fx=o.fx; S.fxSrc='حي'; }
    if(o.conf) S.conf=o.conf;
  }).catch(function(){
    var prev=S.src[src.id]||{};
    S.src[src.id]={ p:prev.p, at:prev.at||0, ok:false, label:src.label, w:src.w };
  }).finally(function(){ delete inflight[src.id]; aggregate(); });
}

function aggregate(){
  var now=Date.now(), all=[];
  SOURCES.forEach(function(s){ var st=S.src[s.id]; if(st && validXau(st.p)) all.push(st); });
  if(!all.length) return;
  var fresh=all.filter(function(s){ return now-s.at<60000; });
  if(!fresh.length) fresh=all;

  var sorted=fresh.slice().sort(function(a,b){ return a.p-b.p; });
  var mid = sorted.length%2 ? sorted[(sorted.length-1)/2].p : (sorted[sorted.length/2-1].p+sorted[sorted.length/2].p)/2;
  var good = fresh.filter(function(s){ return Math.abs(s.p-mid)/mid < 0.006; });
  if(!good.length) good=fresh;

  var ws=0, ps=0;
  good.forEach(function(s){ var w=s.w||1; ws+=w; ps+=s.p*w; });
  var p=ps/ws;

  S.target=p;
  if(S.shown==null){ S.shown=p; S.sessionOpen=p; }
  S.lastAt=now;
  if(!S.hi||p>S.hi) S.hi=p;
  if(!S.lo||p<S.lo) S.lo=p;
  if(!S.buf.length || now-S.buf[S.buf.length-1].t>3000) S.buf.push({t:now,v:p});
  while(S.buf.length && now-S.buf[0].t>15*60000) S.buf.shift();

  renderPrices();
  renderStats();
}

/* حركة سلسة كل ثانية */
function smooth(){
  if(S.target==null) return;
  if(S.shown==null) S.shown=S.target;
  var d=S.target-S.shown;
  S.shown = Math.abs(d)<0.004 ? S.target : S.shown + d*0.35;
  renderPrices();
}

/* ───────────── عرض الأسعار ───────────── */
var lastDir=null;
function renderPrices(){
  if(S.shown==null) return;
  var v=S.shown, whole=Math.floor(v), frac=Math.round((v-whole)*100);
  if(frac===100){ whole++; frac=0; }

  setText('#oz-int', NF0.format(whole));
  setText('#oz-frac', '.'+(frac<10?'0':'')+frac);
  setText('#oz-usd-hero', '$'+NF2.format(v));
  setText('#tick-xau', '$'+NF2.format(v));
  setText('#oz-bid', '$'+NF2.format(v-0.21));
  setText('#oz-ask', '$'+NF2.format(v+0.21));
  setText('#oz-hi', '$'+NF2.format(S.hi));
  setText('#oz-lo', '$'+NF2.format(S.lo));
  setText('#oz-sar', fmtSAR(v*S.fx));
  setText('#oz-gusd', '$'+NF2.format(v/CFG.GRAM));
  setText('#fx-rate', SAR2.format(S.fx));
  setText('#fx-src', S.fxSrc);
  setText('#oz-time', T.format(new Date(S.lastAt||Date.now())));
  var live=Object.keys(S.src).filter(function(k){ return S.src[k].ok; }).length;
  setText('#live-n', live+' مصادر');
  setText('#conf', (S.conf?Math.round(S.conf):Math.round(100-Math.min(40,(S.hi-S.lo)/Math.max(1,S.shown)*100)))+'٪');

  [24,21,18].forEach(function(k){
    var t=fmtSAR(gramSAR(k));
    setText('#g'+k, t);
    setText('#tick-g'+k, t);
    setText('#g'+k+'-usd', '$'+NF2.format(gramUSD(k)));
  });
  var diff = (S.shown - (S.sessionOpen||S.shown)) / (S.sessionOpen||S.shown) * 100;
  var el=$('#oz-chg');
  if(el){
    el.className='chg '+(Math.abs(diff)<0.02?'flat':(diff>0?'up':'down'));
    el.textContent = Math.abs(diff)<0.02 ? 'ثابت' : (diff>0?'▲ +':'▼ ')+SAR2.format(Math.abs(diff))+'٪';
  }
  // وميض عند تغيّر الاتجاه
  if(lastDir!==null && Math.abs(v-(S._last||v))>0.004){
    flash('#oz-card', v>S._last); flash('#k24', v>S._last); flash('#k21', v>S._last); flash('#k18', v>S._last);
  }
  S._last=v; lastDir=1;

  renderProducts();
  renderOzSizes();
  renderCoins();
  if(S._calcRefresh) S._calcRefresh();
  renderCartSummary();
}

function setText(sel, txt){ var el=$(sel); if(el && el.textContent!==txt) el.textContent=txt; }
function flash(sel, up){
  var el=$(sel); if(!el) return;
  el.classList.remove('fu','fd'); void el.offsetWidth;
  el.classList.add(up?'fu':'fd');
  setTimeout(function(){ el.classList.remove('fu','fd'); }, 900);
}

/* ───────────── الكتالوج ───────────── */
function productList(){
  var out=[];
  CATALOG.forEach(function(p){
    var ov=S.products[p.id]||{};
    var item=Object.assign({}, p, ov);
    if(ov.stock!=null) item.stock=ov.stock;
    item.price=priceOf(item);
    out.push(item);
  });
  if(S.filter!=='all') out=out.filter(function(p){ return p.cat===S.filter; });
  if(S.q){
    var q=S.q.trim();
    out=out.filter(function(p){ return (p.name+' '+p.g+' '+p.k).indexOf(q)>-1; });
  }
  if(S.sort==='cheap') out.sort(function(a,b){ return a.price.total-b.price.total; });
  else if(S.sort==='exp') out.sort(function(a,b){ return b.price.total-a.price.total; });
  else if(S.sort==='light') out.sort(function(a,b){ return a.g-b.g; });
  else out.sort(function(a,b){ return (b.hot?1:0)-(a.hot?1:0) || a.g-b.g; });
  return out;
}

function renderProducts(){
  var grid=$('#grid'); if(!grid) return;
  var list=productList();
  var html=list.map(function(p){
    var pr=p.price;
    var low=p.stock<=3;
    return '<article class="card reveal in" data-id="'+p.id+'">'+
      (p.hot?'<span class="badge hot">الأكثر طلباً</span>':'')+
      (low?'<span class="badge low">آخر '+p.stock+' قطع</span>':'')+
      '<a class="ph" href="#p_'+p.id+'" data-open="'+p.id+'"><img src="./assets/'+p.img+'" alt="'+p.name+'" loading="lazy" decoding="async" width="420" height="420"><span class="shine"></span></a>'+
      '<div class="body">'+
        '<h3>'+p.name+'</h3>'+
        '<div class="meta"><span>عيار '+p.k+'</span><span>'+(p.g<1?p.g.toFixed(2):(p.g%1?p.g.toFixed(1):p.g))+' جرام</span><span class="pill">'+(p.vatOn==='making'?'ضريبة على المصنعية':'ضريبة كاملة')+'</span></div>'+
        '<div class="price"><b data-price="'+p.id+'">'+fmtSAR(pr.total)+'</b><span class="cur">⃁</span></div>'+
        '<div class="sub">الذهب '+fmtSAR(pr.raw)+' · مصنعية '+fmtSAR(pr.making)+' · ضريبة '+fmtSAR(pr.vat)+'</div>'+
        '<div class="acts"><button class="btn gold add" data-add="'+p.id+'">أضف للسلة</button><a class="btn ghost" href="https://wa.me/'+CFG.WHATSAPP+'?text='+encodeURIComponent('أرغب بالاستفسار عن '+p.name)+'" target="_blank" rel="noopener">استفسار</a></div>'+
      '</div></article>';
  }).join('');
  grid.innerHTML = html || '<p class="empty">لا توجد نتائج مطابقة.</p>';
  setText('#count-shown', String(list.length));
  renderCartSummary();
}

/* ───────────── السلة ───────────── */
function cartTotals(){
  var sub=0, vat=0;
  S.cart.forEach(function(l){
    var p=CATALOG.filter(function(x){ return x.id===l.id; })[0];
    if(!p) return;
    var ov=S.products[p.id]||{};
    var item=Object.assign({}, p, ov);
    var pr=priceOf(item);
    sub += pr.raw + pr.making;
    vat += pr.vat;
    l._total = pr.total * l.qty;
    l._name = item.name;
  });
  return { sub:sub, vat:vat, total:sub+vat, count:S.cart.reduce(function(a,b){ return a+b.qty; },0) };
}
function renderCartSummary(){
  var t=cartTotals();
  setText('#cart-n', String(t.count));
  setText('#cart-total', fmtSAR(t.total));
  var badge=$('#cart-badge');
  if(badge){ badge.textContent=t.count; badge.style.display=t.count?'grid':'none'; }
  var box=$('#cart-lines');
  if(box){
    box.innerHTML = S.cart.length ? S.cart.map(function(l){
      var p=CATALOG.filter(function(x){ return x.id===l.id; })[0];
      if(!p) return '';
      var pr=priceOf(Object.assign({},p,S.products[p.id]||{}));
      return '<div class="line"><img src="./assets/'+p.img+'" alt="" width="52" height="52">'+
        '<div class="lmain"><b>'+p.name+'</b><small>'+l.qty+' × '+fmtSAR(pr.total)+' ⃁</small></div>'+
        '<div class="lqty"><button data-dec="'+l.id+'" aria-label="تقليل">−</button><span>'+l.qty+'</span><button data-inc="'+l.id+'" aria-label="زيادة">+</button></div>'+
        '<button class="lx" data-del="'+l.id+'" aria-label="حذف">✕</button></div>';
    }).join('') : '<p class="empty">السلة فارغة — ابدأ من السبائك أعلاه.</p>';
    setText('#cart-sub', fmtSAR(t.sub));
    setText('#cart-vat', fmtSAR(t.vat));
    setText('#cart-grand', fmtSAR(t.total));
  }
  store('cart', S.cart);
}

/* ───────────── الطلب + الدفع ───────────── */
function placeOrder(form){
  var t=cartTotals();
  if(!t.count) return { ok:false, msg:'السلة فارغة' };
  var order={
    id:'SBK-'+Date.now().toString(36).toUpperCase().slice(-6),
    at:Date.now(),
    customer:{ name:form.name||'عميل', phone:form.phone||'', city:form.city||'', note:form.note||'' },
    items:S.cart.map(function(l){
      var p=CATALOG.filter(function(x){ return x.id===l.id; })[0];
      var pr=priceOf(Object.assign({},p,S.products[p.id]||{}));
      return { id:l.id, name:p.name, qty:l.qty, unit:Math.round(pr.total) };
    }),
    sub:Math.round(t.sub), vat:Math.round(t.vat), total:Math.round(t.total),
    pay:form.pay||'mada', delivery:form.delivery||'delivery',
    status:'new',
    priceLock:{ xau:S.shown, fx:S.fx }
  };
  S.orders.unshift(order);
  store('orders', S.orders);
  // خصم المخزون فعلياً (محلياً)
  S.cart.forEach(function(l){
    var p=CATALOG.filter(function(x){ return x.id===l.id; })[0];
    if(!p) return;
    var cur=(S.products[p.id]&&S.products[p.id].stock!=null)?S.products[p.id].stock:p.stock;
    S.products[p.id]=Object.assign({},S.products[p.id],{ stock:Math.max(0,cur-l.qty) });
  });
  store('products', S.products);
  S.cart=[]; store('cart', S.cart);
  renderProducts(); renderCartSummary(); renderOrders(); renderStats();
  return { ok:true, order:order };
}

/* ───────────── الطلبات + الإحصاءات ───────────── */
function renderOrders(){
  var box=$('#orders-body'); if(!box) return;
  var rows=S.orders.slice(0,S.demo?5:50);
  if(!rows.length){ box.innerHTML='<tr><td colspan="6" class="empty">لا توجد طلبات بعد — أنشئ طلباً من المتجر لتظهر هنا.</td></tr>'; return; }
  var st={new:'جديد', paid:'مدفوع', shipped:'مشحون', done:'مكتمل', cancel:'ملغي'};
  box.innerHTML=rows.map(function(o){
    return '<tr><td class="mono">'+o.id+'</td><td>'+D.format(new Date(o.at))+'</td>'+
      '<td>'+o.customer.name+(o.customer.city?' · '+o.customer.city:'')+'</td>'+
      '<td class="mono">'+fmtSAR(o.total)+' ⃁</td>'+
      '<td><span class="pill st-'+o.status+'">'+(st[o.status]||o.status)+'</span></td>'+
      '<td><button class="mini" data-ost="'+o.id+'">تغيير</button></td></tr>';
  }).join('');
}
function renderStats(){
  var t=cartTotals();
  var sales=S.orders.reduce(function(a,o){ return a+o.total; },0);
  var units=S.orders.reduce(function(a,o){ return a+o.items.reduce(function(x,i){ return x+i.qty; },0); },0);
  setText('#kpi-sales', fmtSAR(sales)+' ⃁');
  setText('#kpi-orders', String(S.orders.length));
  setText('#kpi-units', String(units));
  setText('#kpi-cart', fmtSAR(t.total)+' ⃁');
  setText('#kpi-avg', S.orders.length?fmtSAR(sales/S.orders.length)+' ⃁':'—');
  // تنبيه المخزون
  var low=CATALOG.filter(function(p){ var st=(S.products[p.id]&&S.products[p.id].stock!=null)?S.products[p.id].stock:p.stock; return st<=3; });
  var box=$('#low-stock');
  if(box) box.innerHTML=low.length?low.map(function(p){
    var st=(S.products[p.id]&&S.products[p.id].stock!=null)?S.products[p.id].stock:p.stock;
    return '<li><b>'+p.name+'</b><span class="pill warn">'+st+' قطع</span></li>';
  }).join(''):'<li class="empty">كل الأصناف فوق الحد الأدنى</li>';
  renderSparkline();
}

/* رسم صغير لسعر الأونصة في لوحة التحكم */
function renderSparkline(){
  var svg=$('#spark-admin'); if(!svg || S.buf.length<2) return;
  var pts=S.buf, w=520, h=90, min=Infinity, max=-Infinity;
  pts.forEach(function(p){ if(p.v<min)min=p.v; if(p.v>max)max=p.v; });
  var span=(max-min)||1;
  var d=pts.map(function(p,i){
    var x=i/(pts.length-1)*w;
    var y=h-(p.v-min)/span*(h-8)-4;
    return (i?'L':'M')+x.toFixed(1)+','+y.toFixed(1);
  }).join(' ');
  svg.innerHTML='<path d="'+d+'" fill="none" stroke="url(#gg)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>'+
    '<defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#8a6a2b"/><stop offset=".5" stop-color="#d7ae52"/><stop offset="1" stop-color="#f9e9bb"/></linearGradient></defs>';
}


/* ───────────── أوزان الأونصة ───────────── */
var OZ_SIZES = [
  { id:'oz10', name:'١/١٠ أونصة',  g:3.11034768,  prem:0.058 },
  { id:'oz4',  name:'١/٤ أونصة',   g:7.77587192,  prem:0.042 },
  { id:'oz2',  name:'١/٢ أونصة',   g:15.5517438,  prem:0.031 },
  { id:'oz1',  name:'أونصة كاملة', g:31.1034768,  prem:0.0125 }
];
function renderOzSizes(){
  var box=$('#oz-sizes'); if(!box || S.shown==null) return;
  box.innerHTML=OZ_SIZES.map(function(o){
    var raw=o.g*gramSAR(24), mk=raw*o.prem, vat=mk*CFG.VAT, tot=raw+mk+vat;
    return '<div class="osc"><small>'+o.name+' · '+o.g.toFixed(1)+' جرام</small>'+
      '<b>'+fmtSAR(tot)+' ⃁</b>'+
      '<div class="row"><span>الخام '+fmtSAR(raw)+'</span><span>مصنعية <b>+'+(o.prem*100).toFixed(1)+'٪</b></span></div></div>';
  }).join('');
}

/* ───────────── العملات ───────────── */
function renderCoins(){
  var box=$('#coins-grid'); if(!box || S.shown==null) return;
  box.innerHTML=CATALOG.filter(function(p){ return p.cat==='coins'; }).map(function(p){
    var pr=priceOf(Object.assign({},p,S.products[p.id]||{}));
    return '<div class="coin"><span class="disc" aria-hidden="true"></span><div><small>'+p.name+'</small>'+
      '<b>'+fmtSAR(pr.total)+' ⃁</b><small style="font-size:9px">'+p.g+' جم · عيار '+p.k+'</small></div></div>';
  }).join('');
}

/* ───────────── الحاسبة ───────────── */
function initCalc(){
  var w=$('#c-w'), k=$('#c-k'), t=$('#c-t'), m=$('#c-m');
  if(!w) return;
  function run(){
    if(S.shown==null) return;
    var grams=Math.max(0.1, Number(w.value)||0);
    var karat=Number(k.value)||21;
    var type=t.value;
    var mkPerGram=Math.max(0, Number(m.value)||0);
    var raw=grams*gramSAR(karat);
    var making=grams*mkPerGram;
    var vatBase=(type==='bullion' && karat===24)?making:(raw+making);
    var vat=vatBase*CFG.VAT;
    setText('#c-raw', fmtSAR(raw)+' ⃁');
    setText('#c-mk', fmtSAR(making)+' ⃁');
    setText('#c-vat', fmtSAR(vat)+' ⃁');
    setText('#c-tot', fmtSAR(raw+making+vat)+' ⃁');
  }
  [w,k,t,m].forEach(function(el){ el.addEventListener('input', run); el.addEventListener('change', run); });
  run();
  S._calcRefresh=run;
}

/* ───────────── إظهار تدريجي + قائمة الجوال ───────────── */
function initUX(){
  var head=$('#site-head');
  if(head) window.addEventListener('scroll', function(){ head.classList.toggle('scrolled', window.scrollY>8); }, {passive:true});
  var mb=$('#menu-btn'), nav=$('#nav');
  if(mb && nav) mb.addEventListener('click', function(){
    var open=nav.style.display==='flex';
    nav.style.display=open?'':'flex';
    nav.style.position='absolute'; nav.style.top='100%'; nav.style.insetInline='12px';
    nav.style.background='rgba(8,10,15,.98)'; nav.style.border='1px solid var(--line2)';
    nav.style.borderRadius='14px'; nav.style.padding='8px'; nav.style.flexDirection='column';
    nav.style.zIndex='70'; nav.style.margin='0';
  });
  if(!('IntersectionObserver' in window)) return;
  var io=new IntersectionObserver(function(es){
    es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } });
  },{rootMargin:'0px 0px -8% 0px',threshold:.06});
  $$('.section, .strip, .trust article, .coin').forEach(function(el){ el.classList.add('reveal'); io.observe(el); });
}

/* ───────────── الإقلاع ───────────── */
function boot(){
  // استرجاع الحالة
  S.cart = store('cart')||[];
  S.orders = store('orders')||[];
  S.products = store('products')||{};

  // الواجهة: فلاتر + بحث + ترتيب
  var filters=$('#filters');
  if(filters){
    filters.innerHTML=Object.keys(CATS).map(function(k){
      return '<button class="chip'+(k===S.filter?' on':'')+'" data-filter="'+k+'">'+CATS[k]+'</button>';
    }).join('');
    filters.addEventListener('click', function(ev){
      var b=ev.target.closest('[data-filter]'); if(!b) return;
      S.filter=b.dataset.filter;
      $$('#filters .chip').forEach(function(c){ c.classList.toggle('on', c===b); });
      renderProducts();
    });
  }
  var search=$('#q');
  if(search) search.addEventListener('input', function(){ S.q=search.value; renderProducts(); });
  var sort=$('#sort');
  if(sort) sort.addEventListener('change', function(){ S.sort=sort.value; renderProducts(); });

  document.addEventListener('click', function(ev){
    var add=ev.target.closest('[data-add]');
    if(add){ addToCart(add.dataset.add); return; }
    var inc=ev.target.closest('[data-inc]'), dec=ev.target.closest('[data-dec]'), del=ev.target.closest('[data-del]');
    if(inc) return changeQty(inc.dataset.inc, +1);
    if(dec) return changeQty(dec.dataset.dec, -1);
    if(del) return removeLine(del.dataset.del);
    var open=ev.target.closest('[data-open]');
    if(open){ ev.preventDefault(); openProduct(open.dataset.open); return; }
    var ost=ev.target.closest('[data-ost]');
    if(ost){ cycleStatus(ost.dataset.ost); return; }
  });

  // السلة والدروار
  $('#cart-open') && $('#cart-open').addEventListener('click', function(){ $('#cart-drawer').classList.add('open'); });
  $('#cart-close') && $('#cart-close').addEventListener('click', function(){ $('#cart-drawer').classList.remove('open'); });
  $('#cart-drawer') && $('#cart-drawer').addEventListener('click', function(ev){ if(ev.target.id==='cart-drawer') this.classList.remove('open'); });

  // الدفع
  var payForm=$('#checkout-form');
  if(payForm) payForm.addEventListener('submit', function(ev){
    ev.preventDefault();
    var fd=new FormData(payForm);
    var res=placeOrder({ name:fd.get('name'), phone:fd.get('phone'), city:fd.get('city'), note:fd.get('note'), pay:fd.get('pay'), delivery:fd.get('delivery') });
    if(!res.ok){ toast(res.msg); return; }
    showSuccess(res.order);
    payForm.reset();
    $('#cart-drawer').classList.remove('open');
  });

  // المودالات
  $$('[data-modal]').forEach(function(b){
    b.addEventListener('click', function(){ var m=$(b.dataset.modal); if(m) m.classList.add('open'); });
  });
  $$('.modal').forEach(function(m){
    m.addEventListener('click', function(ev){ if(ev.target===m || ev.target.closest('[data-close]')) m.classList.remove('open'); });
  });
  document.addEventListener('keydown', function(ev){ if(ev.key==='Escape') $$('.modal,.drawer').forEach(function(m){ m.classList.remove('open'); }); });

  // لوحة التحكم: تبويبات
  $$('[data-tab]').forEach(function(b){
    b.addEventListener('click', function(){
      $$('[data-tab]').forEach(function(x){ x.classList.toggle('on', x===b); });
      $$('.tabpane').forEach(function(p){ p.classList.toggle('on', p.id==='tab-'+b.dataset.tab); });
    });
  });

  // الأسعار
  SOURCES.forEach(poll);
  aggregate();
  setInterval(function(){ if(!document.hidden) SOURCES.forEach(poll); }, CFG.POLL_MS);
  setInterval(function(){ if(!document.hidden) smooth(); }, CFG.TICK_MS);
  setInterval(function(){ if(!document.hidden) renderSources(); }, 5000);
  document.addEventListener('visibilitychange', function(){ if(!document.hidden){ SOURCES.forEach(poll); aggregate(); } });

  renderProducts();
  renderCartSummary();
  renderOrders();
  renderStats();
  renderSources();
  initStore();
  initCalc();
  initUX();
}
document.addEventListener('DOMContentLoaded', boot);

/* ───────────── وظائف مساندة ───────────── */
function addToCart(id){
  var line=S.cart.filter(function(l){ return l.id===id; })[0];
  var p=CATALOG.filter(function(x){ return x.id===id; })[0];
  var stock=(S.products[id]&&S.products[id].stock!=null)?S.products[id].stock:(p?p.stock:0);
  if(line){ if(line.qty>=stock){ toast('لا يوجد مخزون إضافي من هذا الصنف'); return; } line.qty++; }
  else S.cart.push({ id:id, qty:1 });
  renderCartSummary(); renderProducts();
  toast((p?p.name:'')+' — أُضيف للسلة');
  $('#cart-drawer') && $('#cart-drawer').classList.add('open');
}
function changeQty(id, d){
  var line=S.cart.filter(function(l){ return l.id===id; })[0]; if(!line) return;
  var p=CATALOG.filter(function(x){ return x.id===id; })[0];
  var stock=(S.products[id]&&S.products[id].stock!=null)?S.products[id].stock:(p?p.stock:0);
  line.qty=Math.max(1, Math.min(stock, line.qty+d));
  renderCartSummary();
}
function removeLine(id){
  S.cart=S.cart.filter(function(l){ return l.id!==id; });
  renderCartSummary(); renderProducts();
}
function openProduct(id){
  var p=CATALOG.filter(function(x){ return x.id===id; })[0]; if(!p) return;
  var item=Object.assign({},p,S.products[id]||{});
  var pr=priceOf(item);
  var m=$('#product-modal');
  if(!m) return;
  $('#pm-img').src='./assets/'+p.img;
  $('#pm-name').textContent=item.name;
  $('#pm-price').textContent=fmtSAR(pr.total);
  $('#pm-spec').innerHTML=
    '<li><span>الوزن</span><b>'+item.g+' جرام</b></li>'+
    '<li><span>العيار</span><b>عيار '+item.k+'</b></li>'+
    '<li><span>الذهب الخام</span><b>'+fmtSAR(pr.raw)+' ⃁</b></li>'+
    '<li><span>المصنعية + الهامش</span><b>'+fmtSAR(pr.making)+' ⃁ ('+(item.premium*100).toFixed(1)+'٪)</b></li>'+
    '<li><span>ضريبة القيمة المضافة</span><b>'+fmtSAR(pr.vat)+' ⃁</b></li>'+
    '<li><span>الإجمالي للسعر الحالي</span><b>'+fmtSAR(pr.total)+' ⃁</b></li>'+
    '<li><span>المخزون</span><b>'+item.stock+' قطعة</b></li>'+
    '<li><span>حالة السعر</span><b>يُثبَّت ١٥ دقيقة عند الدفع</b></li>';
  $('#pm-add').onclick=function(){ addToCart(id); m.classList.remove('open'); };
  m.classList.add('open');
}
function cycleStatus(id){
  var o=S.orders.filter(function(x){ return x.id===id; })[0]; if(!o) return;
  var seq=['new','paid','shipped','done'];
  o.status=seq[(seq.indexOf(o.status)+1)%seq.length];
  store('orders',S.orders); renderOrders(); renderStats();
  toast('حالة الطلب '+o.id+' → '+o.status);
}
function renderSources(){
  [['#srcs'],['#srcs2']].forEach(function(pair){
  var box=$(pair[0]); if(!box) return;
  box.innerHTML=SOURCES.map(function(s){
    var st=S.src[s.id]||{}, cls='src', tag='بانتظار';
    if(st.at){
      var age=Date.now()-st.at;
      if(!st.ok){ cls+=' dead'; tag='تعذّر'; }
      else if(age>60000){ cls+=' slow'; tag='بطيء'; }
      else { cls+=' live'; tag='مباشر'; }
    }
    return '<div class="'+cls+'"><i></i><b>'+s.label+'</b><span>'+tag+(st.p?' · '+NF2.format(st.p):'')+'</span></div>';
  }).join('');
  });
}
function showSuccess(order){
  var m=$('#success-modal');
  if(!m){ toast('تم إنشاء الطلب '+order.id); return; }
  $('#succ-id').textContent=order.id;
  $('#succ-total').textContent=fmtSAR(order.total)+' ⃁';
  $('#succ-wa').href='https://wa.me/'+CFG.WHATSAPP+'?text='+encodeURIComponent(
    'طلب جديد '+order.id+'\n'+order.items.map(function(i){ return i.name+' × '+i.qty; }).join('\n')+'\nالإجمالي: '+fmtSAR(order.total)+' ⃁');
  m.classList.add('open');
}

/* الطبقة الإضافية: أدوات المتجر (بحث سريع، مفاتيح، ثيم) */
function initStore(){
  // أوامر لوحة المفاتيح
  document.addEventListener('keydown', function(ev){
    if(ev.key==='/' && document.activeElement.tagName!=='INPUT'){ ev.preventDefault(); var q=$('#q'); if(q) q.focus(); }
  });
  // تثبيت التطبيق
  var dl=$('#install');
  if(dl) dl.addEventListener('click', function(){ toast('من قائمة المتصفح: «إضافة إلى الشاشة الرئيسية»'); });
}

window.SBK = { S:S, CATALOG:CATALOG, priceOf:priceOf, placeOrder:placeOrder, renderProducts:renderProducts, cartTotals:cartTotals };
})();
