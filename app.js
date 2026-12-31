/* KABAURIA Kaos Tambang - Affiliate Portal (tersambung Supabase) */
const APP_VERSION='3.8';
/* Tampilkan setiap error di layar (bukan diam-diam) agar mudah dilacak */
function showFatal(m){try{let b=document.getElementById('fatalBanner');if(!b){b=document.createElement('div');b.id='fatalBanner';b.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#7f1d1d;color:#fff;padding:10px 14px;font:13px/1.4 system-ui,sans-serif;white-space:pre-wrap;cursor:pointer';b.title='Klik untuk menutup';b.onclick=()=>b.remove();document.body.appendChild(b)}b.textContent='Terjadi kesalahan (v'+APP_VERSION+'): '+m}catch(_){}}
window.addEventListener('error',e=>showFatal((e.message||'error')+(e.filename?' ['+e.filename.split('/').pop()+':'+e.lineno+']':'')));
window.addEventListener('unhandledrejection',e=>showFatal(String((e.reason&&e.reason.message)||e.reason)));
const $=id=>document.getElementById(id);
const mkStore=n=>{try{const t=window[n];t.setItem('_t','1');t.removeItem('_t');return t}catch(e){const m={};return{getItem:k=>k in m?m[k]:null,setItem:(k,v)=>{m[k]=String(v)},removeItem:k=>{delete m[k]}}}};
const SS=mkStore('sessionStorage');
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const plusMonths=(date,months)=>{const d=new Date((date||today())+'T12:00:00');const day=d.getDate();d.setMonth(d.getMonth()+months);if(d.getDate()<day)d.setDate(0);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const moneySigned=n=>Number(n)<0?'−'+money(-Number(n)):money(n);
const money=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(n)||0);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- Supabase ---------- */
/* Membaca konfigurasi: format `const SUPABASE_URL=...` ATAU `window.KABAURIA_CONFIG={SUPABASE_URL,SUPABASE_ANON_KEY}` */
const _cfg=window.KABAURIA_CONFIG||{};
const CFG_URL=String(typeof SUPABASE_URL!=='undefined'?SUPABASE_URL:(_cfg.SUPABASE_URL||_cfg.url||'')).trim();
const CFG_KEY=String(typeof SUPABASE_ANON_KEY!=='undefined'?SUPABASE_ANON_KEY:(_cfg.SUPABASE_ANON_KEY||_cfg.anonKey||'')).trim();
const CFG_EMAIL_BASE=String(_cfg.AFFILIATE_EMAIL_BASE||(typeof AFFILIATE_EMAIL_BASE!=='undefined'?AFFILIATE_EMAIL_BASE:'')||'kabauria.affiliate@gmail.com').trim();
/* Affiliate login pakai USERNAME. Di Supabase Auth username diubah jadi email tersembunyi: nama+username@domain */
const userToEmail=u=>{const p=CFG_EMAIL_BASE.split('@');return p[0]+'+'+String(u).trim().toLowerCase()+'@'+p[1]};
/* WhatsApp admin untuk konfirmasi pembayaran (format internasional tanpa +). Bisa diganti lewat config.js: ADMIN_WA */
const ADMIN_WA=String(_cfg.ADMIN_WA||'6282394830290').replace(/\D/g,'');
const ADMIN_WA_LABEL='0823-9483-0290';
(function(){const e=document.getElementById('joinAffWa');if(e)e.href='https://api.whatsapp.com/send?phone='+ADMIN_WA+'&text='+encodeURIComponent('Halo Admin KABAURIA, saya tertarik jadi affiliate (beli 1 pcs, untung Rp10.000/pcs tanpa stok).');})();
(function(){const e=document.getElementById('footWa');if(e){e.href='https://wa.me/'+ADMIN_WA;e.textContent=ADMIN_WA_LABEL}})();
let cfgWhy='';
if(!CFG_URL&&!CFG_KEY)cfgWhy='File config.js tidak terbaca atau tidak ada di GitHub.';
else if(/ISI_/.test(CFG_URL)||/ISI_/.test(CFG_KEY))cfgWhy='config.js masih berisi tulisan contoh (ISI_...). Ganti dengan URL dan anon key dari Supabase, lalu upload ulang ke GitHub.';
else if(!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(CFG_URL))cfgWhy='SUPABASE_URL salah format. Harus seperti https://abcdefgh.supabase.co (tanpa /rest/v1/ atau tambahan lain). Isi sekarang: '+CFG_URL.slice(0,60);
else if(CFG_KEY.length<20)cfgWhy='SUPABASE_ANON_KEY terlalu pendek / belum lengkap.';
else if(!window.supabase)cfgWhy='Library Supabase gagal dimuat (cek koneksi internet atau pemblokir iklan).';
const cfgOk=!cfgWhy;
let sb=null;
if(cfgOk){try{sb=window.supabase.createClient(CFG_URL,CFG_KEY,{auth:{storage:window.sessionStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})}catch(e){cfgWhy='Gagal membuat sambungan: '+e.message}}

/* ---------- State (cache dari Supabase) ---------- */
let db={settings:{commissionMode:'fixed',commissionValue:10000,payments:{qris:{enabled:false,image:''},transfer:{enabled:false,bank:'',number:'',holder:''},cash:{enabled:true,note:''},cod:{enabled:false,note:''}}},products:[],assets:[],reviews:[],affiliates:[],orders:[],commissions:[],payouts:[],audit:[]};
let session={admin:false,aff:''};
let variantDraft=[],editingImage='',orderContext=null,activeView='catalog',activeAdminView='overview',loading=true,editGroup=null;

/* ---------- Mapper baris database -> objek aplikasi ---------- */
const mapProduct=p=>({id:p.id,name:p.name,category:p.category,price:Number(p.price),type:p.type,description:p.description,attrs:(p.attrs&&typeof p.attrs==='object')?p.attrs:{},saleType:p.sale_type||(p.coming_soon?'soon':'ready'),soldCount:Math.max(0,Number(p.sold_count)||0),imageData:'',imageUrl:p.image_url||'',images:(p.image_urls&&p.image_urls.length)?p.image_urls:(p.image_url?[p.image_url]:[]),commissionMode:p.commission_mode,commissionValue:Number(p.commission_value),createdAt:new Date(p.created_at).getTime(),variants:(p.product_variants||[]).slice().sort((a,b)=>a.sort_order-b.sort_order).map(v=>({id:v.id,group:v.group_name,type:v.type,color:v.color,size:v.size,image:v.image_url||'',stock:v.stock}))});
const mapAff=a=>({id:a.id,userId:a.user_id,username:a.username||'',name:a.name,email:a.email,code:a.code,status:a.status,startDate:a.start_date,endDate:a.end_date,commissionMode:a.commission_mode,commissionValue:Number(a.commission_value),deletedAt:a.deleted_at,createdAt:new Date(a.created_at).getTime()});
const mapOrder=o=>({id:o.id,orderNo:o.order_no,productId:o.product_id,productName:o.product_name,thumbUrl:o.thumb_url,qty:o.qty,unitPrice:Number(o.unit_price),total:Number(o.total),customerName:o.customer_name,phone:o.phone,address:o.address,note:o.note,paymentMethod:o.payment_method,source:o.source,affiliateId:o.affiliate_id,affiliateCode:o.affiliate_code,status:o.status,stockDeducted:o.stock_deducted,receivedAt:o.received_at,adminNote:o.admin_note,claimedBy:o.claimed_by,createdAt:o.created_at,items:(o.order_items||[]).map(i=>({variantId:i.variant_id,label:i.label,qty:i.qty}))});
const mapAffOrder=o=>({id:o.id,orderNo:o.order_no,productName:o.product_name,thumbUrl:o.thumb_url,qty:o.qty,total:Number(o.total),status:o.status,customerName:o.customer_name,createdAt:o.created_at,itemsText:o.items_text||'',items:[],affiliateId:session.aff,productId:null});
const mapCom=c=>({id:c.id,affiliateId:c.affiliate_id,orderId:c.order_id,orderNo:c.order_no,amount:Number(c.amount),paidAmount:Number(c.paid_amount),correctionOutstanding:Number(c.correction_outstanding),status:c.status,note:c.note,createdAt:c.created_at,paidAt:c.paid_at});
const mapPayout=p=>({id:p.id,affiliateId:p.affiliate_id,amount:Number(p.gross_amount),correctionDeducted:Number(p.correction_deducted),netAmount:Number(p.net_amount),method:p.method,note:p.note,date:p.created_at});

async function loadAll(){
 if(!sb)return;
 const q=[sb.from('products').select('*, product_variants(*)').order('created_at',{ascending:false}),sb.rpc('get_payment_info')];
 if(session.admin){q.push(sb.from('settings').select('*').eq('id',1).single(),sb.from('affiliates').select('*').order('created_at',{ascending:false}),sb.from('orders').select('*, order_items(*)').order('created_at',{ascending:false}),sb.from('commissions').select('*').order('created_at',{ascending:false}),sb.from('payouts').select('*').order('created_at',{ascending:false}),sb.from('audit_log').select('*').order('created_at',{ascending:false}).limit(100))}
 else if(session.aff){q.push(sb.from('affiliates').select('*').eq('id',session.aff),sb.from('affiliate_orders').select('*').order('created_at',{ascending:false}),sb.from('commissions').select('*').order('created_at',{ascending:false}),sb.from('payouts').select('*').order('created_at',{ascending:false}))}
 const assetQ=(session.admin||session.aff)?sb.from('product_assets').select('*').order('sort_order',{ascending:true}):sb.from('product_assets').select('*').eq('kind','original').order('sort_order',{ascending:true});
 const banQ=sb.rpc('get_banners');const agQ=sb.from('attr_groups').select('*');const atQ=sb.from('product_attrs').select('*').order('sort_order',{ascending:true}).order('created_at',{ascending:true});
 const revQ=sb.from('reviews').select('*').order('created_at',{ascending:false}).limit(200);
 const r=await Promise.all(q);const bad=r.find(x=>x.error);if(bad)throw bad.error;
 try{const ag=await agQ;db.attrGroups=ag.error?[]:(ag.data||[])}catch(_){db.attrGroups=[]}
 try{const ar2=await atQ;db.attrs=ar2.error?[]:(ar2.data||[])}catch(_){db.attrs=[]}syncAttrLabels();
 try{const br=await banQ;db.banners=(!br.error&&Array.isArray(br.data))?br.data.filter(Boolean).slice(0,5):[]}catch(_){db.banners=[]}
 try{const rr=await revQ;db.reviews=rr.error?[]:(rr.data||[])}catch(_){db.reviews=[]}
 try{const ar=await assetQ;db.assets=ar.error?[]:(ar.data||[]);db.assetsErr=ar.error?ar.error.message:''}catch(_){db.assets=[];db.assetsErr='x'}
 db.products=(r[0].data||[]).map(mapProduct);
 if(r[1].data)db.settings.payments=r[1].data;if(db.settings.payments&&!db.settings.payments.cod)db.settings.payments.cod={enabled:false,note:''};
 db.affiliates=[];db.orders=[];db.commissions=[];db.payouts=[];db.audit=[];
 if(session.admin){const s=r[2].data;db.settings.commissionMode=s.commission_mode;db.settings.commissionValue=Number(s.commission_value);db.settings.payments=s.payments;if(!db.settings.payments.cod)db.settings.payments.cod={enabled:false,note:''};
  db.affiliates=r[3].data.map(mapAff);db.orders=r[4].data.map(mapOrder);db.commissions=r[5].data.map(mapCom);db.payouts=r[6].data.map(mapPayout);db.audit=r[7].data.map(a=>({action:a.action,detail:a.detail,date:a.created_at}))}
 else if(session.aff){db.affiliates=r[2].data.map(mapAff);db.orders=r[3].data.map(mapAffOrder);db.commissions=r[4].data.map(mapCom);db.payouts=r[5].data.map(mapPayout)}
}
async function refresh(){const t0=Date.now();try{await loadAll();if(session.admin&&!window.__thumbDone){window.__thumbDone=1;setTimeout(()=>{try{autoThumbs()}catch(_){}},2500)}}catch(e){alert('Gagal memuat data: '+(e.message||e))}if(!window.__firstLoadDone){window.__firstLoadDone=1;const w=3500-(Date.now()-t0);if(w>0)await new Promise(r=>setTimeout(r,w))}loading=false;try{renderAll()}catch(e){showFatal('Gagal menampilkan halaman: '+(e.message||e));console.error(e)}}
async function refreshRole(){
 const {data,error:sessionError}=await sb.auth.getSession();
 if(sessionError)throw sessionError;
 const user=data.session?.user;
 if(!user){session.admin=false;session.aff='';return}
 /* Jangan menghapus role lama sebelum pemeriksaan selesai. Gangguan jaringan sementara
    tidak boleh membuat admin dianggap logout saat kembali dari tab/link lain. */
 const [ad,af]=await Promise.all([
  sb.from('admins').select('user_id').eq('user_id',user.id).maybeSingle(),
  sb.from('affiliates').select('id').eq('user_id',user.id).maybeSingle()
 ]);
 if(ad.error)throw ad.error;
 if(af.error)throw af.error;
 session.admin=!!ad.data;
 session.aff=ad.data?'':(af.data?.id||'');
}

/* Sinkronisasi role saat token diperbarui atau tab kembali aktif.
   Callback auth ditunda agar tidak menjalankan query Supabase di dalam callback auth. */
let roleSyncBusy=false;
async function syncAuthRole(){
 if(!sb||roleSyncBusy)return;
 roleSyncBusy=true;
 const wasAdmin=session.admin,wasAff=session.aff;
 try{
  const {error}=await sb.auth.getSession();
  if(error)throw error;
  await refreshRole();
  if(wasAdmin!==session.admin||wasAff!==session.aff)await refresh();
 }catch(e){console.warn('Sinkronisasi sesi admin gagal:',e)}
 finally{roleSyncBusy=false}
}
if(sb){
 sb.auth.onAuthStateChange((event)=>{
  if(['TOKEN_REFRESHED','SIGNED_IN','SIGNED_OUT','USER_UPDATED'].includes(event)){
   setTimeout(()=>{syncAuthRole()},0);
  }
 });
 const syncWhenActive=()=>{if(document.visibilityState==='visible')syncAuthRole()};
 document.addEventListener('visibilitychange',syncWhenActive);
 window.addEventListener('focus',syncAuthRole);
}
const adminLog=(a,d)=>sb.rpc('admin_log',{p_action:a,p_detail:d});
async function call(name,args){const {data,error}=await sb.rpc(name,args);if(error){alert(error.message);return{ok:false}}await refresh();return{ok:true,data}}
async function uploadImage(dataUrl,folder){const blob=await (await fetch(dataUrl)).blob();const path=folder+'/'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8)+'.jpg';const {error}=await sb.storage.from('media').upload(path,blob,{contentType:'image/jpeg',cacheControl:'31536000'});if(error)throw error;return sb.storage.from('media').getPublicUrl(path).data.publicUrl}

/* ---------- Helper tampilan ---------- */
function activeStatus(a){if(a.deletedAt||a.status==='deleted')return 'deleted';if(a.status==='disabled')return 'disabled';if(a.status==='pending')return 'pending';if(a.endDate&&a.endDate<today())return 'expired';return 'active'}
function statusLabel(s){return ({active:'Aktif',pending:'Menunggu persetujuan',disabled:'Dinonaktifkan',expired:'Kedaluwarsa',deleted:'Dihapus',awaiting_payment:'Menunggu pembayaran',payment_claimed:'Menunggu verifikasi admin',ready:'Pesanan ready',paid:'Dibayar · menunggu pesanan diterima',completed:'Pesanan diterima',returned:'Diretur',stock_issue:'Perlu penyelesaian admin',cancelled:'Dibatalkan',pending_review:'Komisi tertunda',approved:'Disetujui · siap dibayar',paid_out:'Dibayarkan',reversed:'Dikoreksi'})[s]||s}
function badge(s){const cls=['active','approved','completed','paid_out'].includes(s)?'green':['paid','ready'].includes(s)?'blue':['pending','awaiting_payment','payment_claimed','pending_review'].includes(s)?'amber':['expired','disabled','deleted','cancelled','reversed'].includes(s)?'red':['stock_issue'].includes(s)?'blue':'';return `<span class="badge ${cls}">${esc(statusLabel(s))}</span>`}
function stock(p){return (p.variants||[]).reduce((n,v)=>n+Math.max(0,Number(v.stock)||0),0)}
const safeUrl=u=>/^https?:\/\//i.test(String(u||'').trim())?String(u).trim():'';
const assetsOf=(pid,kind)=>(db.assets||[]).filter(x=>x.product_id===pid&&x.kind===kind);
const parseLinks=t=>[...new Set(String(t||'').split(/[\s,]+/).map(safeUrl).filter(Boolean))];
const MAX_AST=20;let assetDraft={original:[],mockup:[]};
function renderAssetDraft(k){const L=$(k==='original'?'pAssetsOriginalList':'pAssetsMockupList');const arr=assetDraft[k];L.innerHTML=arr.map((x,i)=>'<div class="pimg"><img src="'+esc(x.prev||x.url)+'" alt=""><button type="button" class="danger" data-delast="'+i+'" aria-label="Hapus gambar">✕</button></div>').join('')+(arr.length?'':'<div class="muted">Belum ada gambar.</div>');L.querySelectorAll('[data-delast]').forEach(b=>b.onclick=()=>{const it=arr.splice(Number(b.dataset.delast),1)[0];if(it&&it.prev)URL.revokeObjectURL(it.prev);renderAssetDraft(k)})}
function addAssetFiles(k,files){const fs=[...files].filter(f=>f.type.startsWith('image/'));if(!fs.length)return;const room=MAX_AST-assetDraft[k].length;if(room<=0){alert('Maksimal '+MAX_AST+' gambar per bagian.');return}if(fs.length>room)alert('Maksimal '+MAX_AST+' gambar per bagian. Hanya '+room+' gambar pertama yang dipakai.');fs.slice(0,room).forEach(f=>assetDraft[k].push({file:f,prev:URL.createObjectURL(f)}));renderAssetDraft(k)}
async function uploadAssetFile(f,k){const base=(f.name||'gambar').replace(/[^A-Za-z0-9._-]+/g,'_').slice(-60)||'gambar';const path='assets/'+k+'/'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,6)+'_'+base;const {error}=await sb.storage.from('media').upload(path,f,{contentType:f.type||'image/jpeg',cacheControl:'31536000'});if(error)throw error;return sb.storage.from('media').getPublicUrl(path).data.publicUrl}
function assetPathOf(u){const m=String(u).match(/\/storage\/v1\/object\/public\/media\/(.+?)(\?|$)/);return m?decodeURIComponent(m[1]):''}
function assetCard(u){const e=esc(u);return `<div class="ast-item"><a href="${e}" target="_blank" rel="noopener"><img src="${e}" alt="" loading="lazy" onerror="this.outerHTML='<div class=ast-noimg>${'Pratinjau tidak tersedia'}</div>'"></a><div class="ast-act"><button type="button" data-dlasset="${e}">Unduh</button><button type="button" class="secondary" data-copyasset="${e}">Salin</button></div></div>`}
async function downloadAsset(u,btn){const name=(decodeURIComponent(u.split('?')[0].split('/').pop()||'gambar').replace(/^[a-z0-9]+_[a-z0-9]{4}_/,'')).slice(-80)||'gambar';const old=btn.textContent;btn.disabled=true;btn.textContent='Mengunduh...';
 try{const r=await fetch(u,{mode:'cors'});if(!r.ok)throw new Error('http '+r.status);const bl=await r.blob();const o=URL.createObjectURL(bl);const l=document.createElement('a');l.href=o;l.download=/\.[a-z0-9]{2,5}$/i.test(name)?name:name+'.'+((bl.type.split('/')[1]||'jpg').replace('jpeg','jpg').split('+')[0]);document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(o),4000)}
 catch(_){const w=window.open(u+(u.includes('?')?'&':'?')+(u.includes('/storage/v1/object/public/')?'download='+encodeURIComponent(name):'ik-attachment=true'),'_blank');if(!w)alert('Unduh diblokir browser. Tekan gambar untuk membukanya, lalu tekan dan tahan untuk menyimpan.')}
 finally{btn.disabled=false;btn.textContent=old}}
function openAssets(pid){const p=getProduct(pid);if(!p)return;$('assetTitle').textContent='Stok gambar: '+p.name;
 const sec=(t,k)=>{const l=assetsOf(pid,k);return `<div class="ast-sec">${t} <span class="muted">(${l.length})</span></div>${l.length?`<div class="ast-grid">${l.map(x=>assetCard(x.url)).join('')}</div>`:'<div class="empty">Belum ada gambar. Admin belum menambahkan.</div>'}`};
 $('assetBody').innerHTML=sec('Foto asli','original')+sec('Mock up','mockup');
 $('assetBody').querySelectorAll('[data-dlasset]').forEach(b=>b.onclick=()=>downloadAsset(b.dataset.dlasset,b));
 $('assetBody').querySelectorAll('[data-copyasset]').forEach(b=>b.onclick=()=>copyText(b.dataset.copyasset,'Link gambar disalin.'));$('assetModal').classList.add('show')}
function productImg(p){return productImgs(p)[0]||''}
const MAX_IMG=5;let productImages=[];
function productImgs(p){if(!p)return[];if(p.images&&p.images.length)return p.images.filter(Boolean);const one=p.imageData||p.imageUrl;return one?[one]:[]}
function galleryHtml(p){const im=productImgs(p);if(!im.length)return '<div class="pgal"><div class="pgal-empty">Foto produk</div></div>';return '<div class="pgal"><div class="pgal-track" id="pgalTrack">'+im.map(s=>'<img data-zoom="'+esc(s)+'" src="'+esc(s)+'" alt="" title="Klik untuk memperbesar">').join('')+'</div>'+(im.length>1?'<div class="pgal-count" id="pgalCount">1/'+im.length+'</div><div class="pgal-dots" id="pgalDots">'+im.map((_,i)=>'<button type="button" data-pgal="'+i+'" class="'+(i?'':'on')+'" aria-label="Foto '+(i+1)+'"></button>').join('')+'</div>':'')+'</div>'}
document.addEventListener('scroll',e=>{const t=e.target;if(!t||t.id!=='pgalTrack')return;const n=t.children.length,i=Math.max(0,Math.min(n-1,Math.round(t.scrollLeft/Math.max(1,t.clientWidth))));const c=document.getElementById('pgalCount');if(c)c.textContent=(i+1)+'/'+n;document.querySelectorAll('#pgalDots button').forEach((b,k)=>b.classList.toggle('on',k===i))},true);
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-pgal]');if(!b)return;const t=document.getElementById('pgalTrack');if(t)t.scrollTo({left:t.clientWidth*Number(b.dataset.pgal),behavior:'smooth'})});
function renderImageList(){const L=$('pImageList');L.innerHTML=productImages.map((s,i)=>'<div class="pimg"><img src="'+esc(s)+'" alt="">'+(i===0?'<span class="pmain">Utama</span>':'')+'<button type="button" class="danger" data-delimg="'+i+'" aria-label="Hapus foto">✕</button></div>').join('');L.querySelectorAll('[data-delimg]').forEach(b=>b.onclick=()=>{productImages.splice(Number(b.dataset.delimg),1);renderImageList()});const n=productImages.length;$('pImageStatus').innerHTML=n>1?'<div class="notice" style="margin-top:8px">'+n+' foto dipilih. Di jendela pesan, foto tampil sebagai galeri yang bisa digeser. Foto pertama menjadi foto utama.</div>':n===1?'1 foto. Minimal 1, maksimal '+MAX_IMG+'.':'Belum ada foto. Minimal 1, maksimal '+MAX_IMG+'.'}
async function addProductImages(files,max){const fs=[...files].filter(f=>f.type.startsWith('image/'));if(!fs.length)return;const room=MAX_IMG-productImages.length;if(room<=0){alert('Maksimal '+MAX_IMG+' foto. Hapus salah satu foto dulu.');return}if(fs.length>room)alert('Maksimal '+MAX_IMG+' foto. Hanya '+room+' foto pertama yang dipakai.');for(const f of fs.slice(0,room)){try{productImages.push(await compressImage(f,max))}catch(_){alert('Gagal memproses salah satu gambar.')}}renderImageList();if(productImages.length>1)alert('Anda memiliki '+productImages.length+' foto produk. Foto akan tampil sebagai galeri geser untuk pelanggan.')}

function getAffiliate(id){return db.affiliates.find(a=>a.id===id)}
function getProduct(id){return db.products.find(p=>p.id===id)}
function ruleLabel(mode,value){return mode==='percent'?(Number(value)||0)+'%':money(value)+' / pcs'}
function affiliateCommLabel(a){return a&&a.commissionMode&&a.commissionMode!=='default'?ruleLabel(a.commissionMode,a.commissionValue):'Default ('+ruleLabel(db.settings.commissionMode,db.settings.commissionValue)+')'}
const baseUrl=()=>location.href.split('#')[0].split('?')[0];
const payLabel=k=>({qris:'QRIS',transfer:'Transfer bank',cash:'Tunai',cod:'COD (bayar di tempat)'})[k]||'-';const COD_NOTE='COD (bayar di tempat) untuk area dalam kota. Siapkan uang pas sesuai total, bayar tunai saat paket diterima.';
const orderItems=o=>o.items||[];
const itemsText=o=>o.itemsText||orderItems(o).map(i=>i.label+' × '+i.qty).join(', ');
const paidOf=c=>c.status==='paid_out'?c.amount:(Number(c.paidAmount)||0);
const remainOf=c=>c.status==='approved'?Math.max(0,c.amount-(Number(c.paidAmount)||0)):0;
function copyText(t,msg){const ok=()=>alert(msg||'Disalin.');if(navigator.clipboard?.writeText)navigator.clipboard.writeText(t).then(ok).catch(()=>alert('Salin manual: '+t));else{const x=document.createElement('textarea');x.value=t;document.body.appendChild(x);x.select();try{document.execCommand('copy');ok()}catch(e){alert('Salin manual: '+t)}x.remove()}}
function orderThumbUrl(o){const p=getProduct(o.productId);if(p){const it=orderItems(o)[0];const v=it&&p.variants.find(x=>x.id===it.variantId);const src=v?.image||productImg(p);if(src)return src}return o.thumbUrl||''}
function orderThumb(o,size=48){const src=orderThumbUrl(o);return src?`<img data-zoom="${esc(src)}" src="${esc(src)}" alt=""" title="Klik untuk memperbesar" style="width:${size}px;height:${size}px;object-fit:cover;border-radius:8px;border:1px solid var(--line);flex:0 0 auto;cursor:zoom-in">`:`<div class="no-photo muted" style="width:${size}px;height:${size}px;border:1px dashed var(--line);border-radius:8px;font-size:9px;flex:0 0 auto">Foto</div>`}
function affBalance(id){const c=db.commissions.filter(x=>x.affiliateId===id);const ready=c.reduce((n,x)=>n+remainOf(x),0);const debt=c.filter(x=>x.status==='reversed').reduce((n,x)=>n+(Number(x.correctionOutstanding)||0),0);return{ready,debt,net:ready-debt,balance:Math.max(0,ready-debt),pending:c.filter(x=>x.status==='pending_review').reduce((n,x)=>n+x.amount,0),paid:db.payouts.filter(p=>p.affiliateId===id).reduce((n,p)=>n+p.netAmount,0)}}

function renderAll(){renderCatalog();renderAffiliatePicker();renderAdmin()}
/* animasi geser antar tab */
let _swapBusy=false;
async function swapTab(outEls,dir,fn,inEls){const A=l=>(l||[]).filter(Boolean);outEls=A(outEls);if(!dir||!outEls.length||!outEls[0].animate||_swapBusy){fn();return}_swapBusy=true;try{await Promise.all(outEls.map(e=>e.animate([{opacity:1,transform:'translateX(0)'},{opacity:0,transform:'translateX('+(-dir*36)+'px)'}],{duration:130,easing:'ease-in'}).finished));fn();const ins=A(typeof inEls==='function'?inEls():inEls||outEls);ins.forEach(e=>e.animate([{opacity:0,transform:'translateX('+(dir*36)+'px)'},{opacity:1,transform:'translateX(0)'}],{duration:230,easing:'ease-out'}))}catch(_){fn()}finally{_swapBusy=false}}
function setView(view){activeView=view;try{updateCartUi()}catch(_){}document.querySelectorAll('#mainTabs button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));['catalog','affiliate','admin'].forEach(v=>$('view-'+v).classList.toggle('hidden',v!==view));if(view==='affiliate')renderAffiliateDashboard();if(view==='admin')renderAdmin()}
/* Tombol kembali (HP): tutup jendela/tab teratas dulu, tidak langsung keluar dari situs */
const uiStack=[];let histDepth=0,skipPop=0,syncT=0;
function syncHistory(){clearTimeout(syncT);syncT=setTimeout(()=>{while(histDepth<uiStack.length){try{history.pushState({ui:1},'',location.href)}catch(_){}histDepth++}if(histDepth>uiStack.length){const n=histDepth-uiStack.length;histDepth=uiStack.length;skipPop++;history.go(-n)}},0)}
function uiPush(id){if(uiStack.indexOf(id)<0){uiStack.push(id);syncHistory()}}
function uiDrop(id){const i=uiStack.indexOf(id);if(i>=0){uiStack.splice(i,1);syncHistory()}}
window.addEventListener('popstate',()=>{if(skipPop>0){skipPop--;return}if(histDepth>0)histDepth--;const id=uiStack.pop();if(!id)return;if(id==='view'){setView('catalog')}else{const el=document.getElementById(id);if(el)el.classList.remove('show')}});
document.querySelectorAll('.overlay').forEach(el=>new MutationObserver(()=>{el.classList.contains('show')?uiPush(el.id):uiDrop(el.id)}).observe(el,{attributes:true,attributeFilter:['class']}));
document.querySelectorAll('#mainTabs button').forEach(b=>b.addEventListener('click',()=>{const ord=['catalog','affiliate','admin'],to=b.dataset.view,from=activeView;if(to===from)return;const go=()=>{setView(to);to!=='catalog'?uiPush('view'):uiDrop('view')};swapTab([$('view-'+from)],Math.sign(ord.indexOf(to)-ord.indexOf(from)),go,()=>[$('view-'+to)])}));


/* ---------- Mode tampilan berdasarkan link ----------
   ?ref=KODE atau ?sales=admin  -> katalog saja (untuk pelanggan)
   ?page=affiliate              -> dashboard affiliate saja (link login affiliate)
   ?page=admin                  -> dashboard admin saja
   tanpa parameter              -> semua tab */
const QS=new URLSearchParams(location.search);
const MODE=(QS.get('ref')||QS.get('sales')==='admin')?'catalog':(QS.get('page')==='affiliate'?'affiliate':(QS.get('page')==='admin'?'admin':'all'));
function setCTab(k,anim){const ord=['ready','pre','soon','join'],cur=(ord.find(x=>document.body.classList.contains('ctab-'+x))),dir=anim&&cur&&cur!==k?Math.sign(ord.indexOf(k)-ord.indexOf(cur)):0;if(dir){swapTab(['bannerLoad','heroBanner','heroText','view-catalog'].map($),dir,()=>setCTab(k,false));return}document.body.classList.remove('ctab-ready','ctab-pre','ctab-soon','ctab-join');document.body.classList.add('ctab-'+k);document.querySelectorAll('#custTabs button').forEach(b=>b.classList.toggle('active',b.dataset.ctab===k));window.scrollTo(0,0)}
function applyMode(){if(MODE==='all')return;$('mainTabs').classList.add('hidden');if(MODE==='catalog'){$('custTabs').hidden=false;document.querySelectorAll('#custTabs button').forEach(b=>b.onclick=()=>setCTab(b.dataset.ctab,true));setCTab('ready')}else document.body.classList.add('notabs');setView(MODE)}
const affLoginLink=()=>baseUrl()+'?page=affiliate';

/* ---------- Katalog & pemesanan ---------- */
function renderCatalog(){
 cartPrune();updateCartUi();try{renderReviews()}catch(_){}try{renderBanner()}catch(_){}
 const term=$('search').value.trim().toLowerCase(),cat=$('catFilter').value,sort=$('sort').value;
 const cats=[...new Set(db.products.map(p=>p.category))].sort();const old=$('catFilter').value;
 $('catFilter').innerHTML='<option value="">Semua kategori</option>'+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');if(cats.includes(old))$('catFilter').value=old;
 let list=db.products.filter(p=>p.saleType==='ready'&&(!cat||p.category===cat)&&[p.name,p.category,p.type].join(' ').toLowerCase().includes(term));
 if(sort==='low')list.sort((a,b)=>a.price-b.price);else if(sort==='high')list.sort((a,b)=>b.price-a.price);else list.sort((a,b)=>b.createdAt-a.createdAt);
 $('catalogCount').textContent=list.length+' produk';$('catalogEmpty').classList.toggle('hidden',list.length>0);
 $('catalogEmpty')[loading&&sb?'innerHTML':'textContent']=!sb?'Belum tersambung ke Supabase.':loading?'<div class="kb-loader"><div class="kb-blobs"><i></i><i></i><i></i><i></i></div><div class="kb-ltxt">Sedang memuat...</div></div>':'Belum ada produk. Admin dapat menambahkan produk melalui dashboard admin.';
 const cardHtml=(p,kind)=>`<article class="product${kind==='soon'?' soon':kind==='pre'?' pre':''}${stock(p)<=0?' sold':''}" data-buycard="${p.id}" ${stock(p)>0?'tabindex="0" role="button"':''}><div class="photo" id="ph_${p.id}">${productImg(p)?`<img src="${esc(thumbUrl(productImg(p)))}" data-full="${esc(productImg(p))}" onerror="var d=this.dataset;if(!d.t){d.t=1;this.src=this.src.replace('_s.jpg','_t.jpg')}else if(d.full&&this.src!==d.full){this.src=d.full}" alt="${esc(p.name)}" loading="lazy" decoding="async">`:'<div class="no-photo">Foto produk</div>'}<span class="stock-badge">${stock(p)>0?(kind==='soon'?'Coming Soon':kind==='pre'?'Pre Order':'Stok tersedia'):'Stok habis'}</span></div><div class="pbody"><div class="muted">${esc(p.category)}</div><h3>${esc(p.name)}</h3><div class="price">${money(p.price)}</div><div class="muted">${esc(p.type||'')}</div>${p.soldCount>0?`<div class="sold-n">${p.soldCount} terjual</div>`:''}<input type="hidden" class="catalog-variant" data-product="${p.id}" value="${Math.max(0,p.variants.findIndex(v=>v.stock>0))}"><button type="button" ${stock(p)<=0?'disabled':''}>${kind==='soon'?'Amankan stokmu':kind==='pre'?'Pesan Pre Order':'Pesan produk'}</button></div></article>`;
 $('catalogGrid').innerHTML=list.map(p=>cardHtml(p,'ready')).join('');
 const NONE='<div class="empty" style="grid-column:1/-1">Belum tersedia</div>';
 const grp=k=>db.products.filter(p=>p.saleType===k).sort((a,b)=>b.createdAt-a.createdAt);
 {const pl=grp('pre'),sl=grp('soon');$('preGrid').innerHTML=loading?'':pl.length?pl.map(p=>cardHtml(p,'pre')).join(''):NONE;$('soonGrid').innerHTML=loading?'':sl.length?sl.map(p=>cardHtml(p,'soon')).join(''):NONE}

 document.querySelectorAll('#catalogGrid [data-buycard]:not(.sold),#preGrid [data-buycard]:not(.sold),#soonGrid [data-buycard]:not(.sold)').forEach(c=>{c.addEventListener('click',()=>openOrder(c.dataset.buycard));c.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openOrder(c.dataset.buycard)}})});
}
$('search').addEventListener('input',renderCatalog);$('catFilter').addEventListener('change',renderCatalog);$('sort').addEventListener('change',renderCatalog);
/* ---------- Total pesanan (tersimpan lintas produk) ---------- */
let cart={};try{cart=JSON.parse(localStorage.getItem('kabauria_cart')||'{}')||{}}catch(_){cart={}}
const saveCart=()=>{try{localStorage.setItem('kabauria_cart',JSON.stringify(cart))}catch(_){}};
function cartLines(){const out=[];db.products.forEach(p=>p.variants.forEach((x,i)=>{const q=cart[x.id]||0;if(q>0)out.push({p,x,i,q})}));return out}
function cartTotals(){const L=cartLines();return{n:L.reduce((s,r)=>s+r.q,0),sum:L.reduce((s,r)=>s+r.q*r.p.price,0),lines:L}}
function cartPrune(){if(!db.products.length)return;const stockOf={};db.products.forEach(p=>p.variants.forEach(x=>stockOf[x.id]=x.stock));let ch=false;Object.keys(cart).forEach(k=>{if(!(k in stockOf)||!(cart[k]>0)||stockOf[k]<=0){delete cart[k];ch=true}else if(cart[k]>stockOf[k]){cart[k]=stockOf[k];ch=true}});if(ch)saveCart()}
let orderUpd=()=>{};
function renderCartList(){const box=$('oList');if(!box)return;const L=cartLines();box.innerHTML=L.length?L.map((r,k)=>{const im=r.x.image||productImg(r.p);return `<div class="lrow"><div class="llabel">${k===0?'PRODUK':''}</div><div class="lval">${im?`<img data-zoom="${esc(im)}" src="${esc(im)}" alt="" title="Klik untuk memperbesar">`:''}<div class="ltxt"><div class="lname">${esc(r.p.name)}</div><div class="lvar">${esc([r.x.group,r.x.type,r.x.color,r.x.size].filter(Boolean).join(' / '))} × ${r.q}</div><div class="lstep"><button type="button" class="secondary" data-lv="${r.x.id}" data-d="-1" aria-label="Kurangi">−</button><button type="button" class="secondary" data-lv="${r.x.id}" data-d="1" aria-label="Tambah" ${r.q>=r.x.stock?'disabled':''}>+</button></div></div></div></div>`}).join(''):'<div class="empty">Belum ada produk yang ditambahkan. Pilih produk di katalog, lalu tekan +.</div>';
 box.querySelectorAll('[data-lv]').forEach(b=>b.onclick=()=>{const id=b.dataset.lv;const r=cartLines().find(z=>z.x.id===id);if(!r)return;const q=Math.max(0,Math.min(r.x.stock,r.q+Number(b.dataset.d)));if(q>0)cart[id]=q;else delete cart[id];saveCart();orderUpd()})}
function updateCartUi(){const T=cartTotals();const hb2=$('cartBadge2');if(hb2){hb2.textContent=T.n;hb2.style.display=T.n?'inline-grid':'none'}const hb=$('cartBadge');if(hb){hb.textContent=T.n;hb.style.display=T.n?'inline-grid':'none'}const bar=$('cartBar');if(bar){bar.classList.toggle('hidden',!(T.n>0&&activeView==='catalog'));bar.innerHTML='🧾 Total pesanan · '+T.n+' pcs · <b>'+money(T.sum)+'</b>'}}
function openOrder(productId){const p=productId?getProduct(productId):null;if(productId&&!p)return;if(p&&!p.variants.some(v=>v.stock>0)){alert('Stok habis.');return}
 orderContext={productId:productId||null,qty:p?p.variants.map(x=>cart[x.id]||0):[]};$('oProductId').value=productId||'';
 const pickHtml=p?`${galleryHtml(p)}<div class="ohead"><strong>${esc(p.name)}</strong><div class="oprice">${money(p.price)} <span class="muted">/ pcs</span></div></div><div class="omode"><button type="button" class="on" data-omode="pick">Pilih variasi</button><button type="button" data-omode="list">Total pesanan<span class="tbadge" id="listBadge"></span></button></div><div id="oPick"><label class="muted">Pilih variasi dan jumlah (sesuai stok)</label>${vGroupsHtml(p,(x,i)=>`<div class="rowline" style="margin-top:6px">${(x.image||productImg(p))?`<img data-zoom="${esc(x.image||productImg(p))}" src="${esc(x.image||productImg(p))}" alt="" title="Klik untuk memperbesar" style="width:44px;height:44px;object-fit:cover;border-radius:8px;cursor:zoom-in">`:''}<div class="grow">${esc([x.type,x.color,x.size].filter(Boolean).join(' · '))}<br><span class="muted">${x.stock>0?'Stok '+x.stock:'Habis'}</span></div><button type="button" class="secondary" data-step="-1" data-i="${i}" ${x.stock<=0?'disabled':''}>−</button><b id="vq${i}" style="min-width:22px;text-align:center">0</b><button type="button" class="secondary" data-step="1" data-i="${i}" ${x.stock<=0?'disabled':''}>+</button></div>`)}<div class="muted" style="margin-top:8px">Ingin produk lain? Tutup jendela ini, pilih produk berikutnya. Pesanan Anda tersimpan di tab <b>Total pesanan</b>.</div></div>`
  :`<div class="ohead"><strong>Total pesanan</strong></div><div class="muted" style="margin-bottom:6px">Semua produk yang sudah Anda tambahkan. Tutup jendela ini untuk menambah produk lain.</div>`;
 $('orderProductSummary').innerHTML=pickHtml+`<div id="oList" class="${p?'hidden':''}"></div><div style="margin-top:10px">Total: <b id="oTotalTxt"></b></div>${p?attrsBoxHtml(p):''}`;
 const upd=()=>{if(p){orderContext.qty=p.variants.map(x=>cart[x.id]||0);orderContext.qty.forEach((q,i)=>{const e=$('vq'+i);if(e)e.textContent=q})}const T=cartTotals();$('oTotalTxt').textContent=money(T.sum)+' ('+T.n+' pcs)';const lb=$('listBadge');if(lb){lb.textContent=T.n;lb.style.display=T.n?'inline-grid':'none'}renderCartList();refreshTabBadges();updateCartUi()};
 orderUpd=upd;
 $('orderProductSummary').querySelectorAll('[data-omode]').forEach(b=>b.onclick=()=>{const m=b.dataset.omode;$('orderProductSummary').querySelectorAll('[data-omode]').forEach(x=>x.classList.toggle('on',x===b));if($('oPick'))$('oPick').classList.toggle('hidden',m!=='pick');$('oList').classList.toggle('hidden',m!=='list')});
 $('orderProductSummary').querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.i),x=p.variants[i];const q=Math.max(0,Math.min(x.stock,(cart[x.id]||0)+Number(b.dataset.step)));if(q>0)cart[x.id]=q;else delete cart[x.id];saveCart();upd()});upd();
 $('orderStatus').textContent='';drawPayChoices();$('orderModal').classList.add('show')}
$('orderForm').addEventListener('submit',async e=>{e.preventDefault();if(!sb)return;const st=$('orderStatus');st.style.color='var(--red)';const T=cartTotals();const L=T.lines;
 if(!L.length){st.textContent='Pilih minimal 1 variasi.';return}
 if(L.some(r=>r.x.stock<r.q)){st.textContent='Stok saat ini tidak mencukupi.';return}
 if(!/^[+0-9][0-9 \-]{7,17}$/.test($('oPhone').value.trim())){st.textContent='Nomor HP/WhatsApp tidak valid.';return}
 if(!$('oAddress').value.trim()){st.textContent='Alamat wajib diisi.';return}
 const pm=document.querySelector('input[name=payM]:checked')?.value;if(!pm){st.textContent='Pilih metode pembayaran.';return}
 const names=[...new Set(L.map(r=>r.p.name))];const multi=names.length>1;
 const phoneV=$('oPhone').value.trim();const snap={customer:$('oCustomer').value.trim(),address:$('oAddress').value.trim(),note:$('oNote').value.trim(),productName:multi?names[0]+' + '+(names.length-1)+' produk lain':names[0],lines:L.map(r=>(multi?r.p.name+' - ':'')+[r.x.group,r.x.type,r.x.color].filter(Boolean).join(' / ')+' × '+r.q),createdAt:new Date().toISOString()};const fromAdmin=SS.getItem('kabauria_sales_admin')==='1',ref=SS.getItem('kabauria_referral_session')||'';
 const btn=$('orderForm').querySelector('button[type=submit]');btn.disabled=true;st.textContent='Mengirim pesanan...';
 try{const {data,error}=await sb.rpc('create_order_multi',{p_items:L.map(r=>({variant_id:r.x.id,qty:r.q})),p_customer:$('oCustomer').value.trim(),p_phone:$('oPhone').value.trim(),p_address:$('oAddress').value.trim(),p_note:$('oNote').value.trim(),p_payment:pm,p_ref_code:fromAdmin?null:(ref||null),p_source:fromAdmin?'admin':'direct'});if(error)throw error;
  cart={};saveCart();updateCartUi();$('orderForm').reset();$('orderModal').classList.remove('show');st.textContent='';try{localStorage.setItem('kabauria_last_order',JSON.stringify({no:data.order_no,phone:phoneV}))}catch(_){}
 showPayInfo({orderNo:data.order_no,total:Number(data.total),paymentMethod:data.payment_method,phone:phoneV,...snap});await refresh()}
 catch(err){st.textContent=/create_order_multi|schema cache|function/i.test(err.message||'')?'Pesanan banyak produk belum aktif. Admin perlu menjalankan update_multi_order.sql di Supabase.':(err.message||'Gagal membuat pesanan.')}finally{btn.disabled=false}
});
function drawPayChoices(){const P=db.settings.payments,L={qris:'QRIS (scan gambar)',transfer:'Transfer bank (salin nomor rekening)',cash:'Tunai (bayar langsung)',cod:'COD (bayar di tempat saat paket diterima)'};const on=Object.keys(L).filter(k=>P[k]?.enabled);$('oPayMethods').innerHTML=on.length?on.map((k,i)=>`<label class="payopt"><input type="radio" name="payM" value="${k}" ${i?'':'checked'}> ${L[k]}</label>`).join(''):'<div class="muted">Belum ada metode pembayaran aktif. Hubungi admin.</div>'}

/* ---------- Gambar data pesanan (disimpan pelanggan) ---------- */
function makeOrderImage(o){
 const P=db.settings.payments,W=720,PAD=40,big=document.createElement('canvas');big.width=W;big.height=3200;const c=big.getContext('2d');
 const SANS='system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif',SERIF='Georgia,"Times New Roman",serif';
 c.fillStyle='#fffdf7';c.fillRect(0,0,W,3200);
 const wrap=(t,x,y,maxW,lh)=>{const words=String(t).split(/\s+/);let line='';for(const w of words){const test=line?line+' '+w:w;if(c.measureText(test).width>maxW&&line){c.fillText(line,x,y);y+=lh;line=w}else line=test}c.fillText(line,x,y);return y+lh};
 // header
 const g=c.createLinearGradient(0,0,W,0);g.addColorStop(0,'#b0892a');g.addColorStop(1,'#6e500a');c.fillStyle=g;c.fillRect(0,0,W,120);
 c.fillStyle='#fff';c.font='700 34px '+SERIF;c.textBaseline='alphabetic';c.fillText('KABAURIA Kaos Tambang',PAD,56);
 c.font='600 18px '+SANS;c.fillStyle='#f6e5b0';c.fillText('BUKTI PESANAN',PAD,90);
 let y=170;
 c.fillStyle='#6b5a2a';c.font='600 16px '+SANS;c.fillText('Nomor pesanan',PAD,y);y+=40;
 c.fillStyle='#17130c';c.font='700 40px '+SANS;c.fillText(o.orderNo,PAD,y);y+=30;
 c.fillStyle='#6b5a2a';c.font='400 16px '+SANS;c.fillText(new Date(o.createdAt||Date.now()).toLocaleString('id-ID',{dateStyle:'long',timeStyle:'short'}),PAD,y);y+=30;
 const hr=()=>{c.strokeStyle='#e6d3a0';c.lineWidth=2;c.beginPath();c.moveTo(PAD,y);c.lineTo(W-PAD,y);c.stroke();y+=34};
 const row=(k,v)=>{c.fillStyle='#8a7a4a';c.font='600 15px '+SANS;c.fillText(k,PAD,y);y+=26;c.fillStyle='#17130c';c.font='500 20px '+SANS;y=wrap(v||'-',PAD,y,W-PAD*2,28)+10};
 hr();row('Nama pelanggan',o.customer);row('Nomor HP / WhatsApp',o.phone);row('Alamat pengiriman',o.address);if(o.note)row('Catatan',o.note);
 hr();
 c.fillStyle='#8a7a4a';c.font='600 15px '+SANS;c.fillText('Produk',PAD,y);y+=28;
 c.fillStyle='#17130c';c.font='700 22px '+SANS;y=wrap(o.productName||'-',PAD,y,W-PAD*2,30)+4;
 c.font='500 19px '+SANS;c.fillStyle='#3a3320';(o.lines||[]).forEach(l=>{y=wrap('• '+l,PAD+6,y,W-PAD*2-6,27)});y+=14;
 // total
 c.fillStyle='#f6ecc9';const bh=84;c.beginPath();c.roundRect?c.roundRect(PAD,y,W-PAD*2,bh,16):c.rect(PAD,y,W-PAD*2,bh);c.fill();
 c.fillStyle='#6b5a2a';c.font='600 16px '+SANS;c.fillText('Total bayar',PAD+22,y+34);
 c.fillStyle='#6e500a';c.font='700 34px '+SERIF;c.textAlign='right';c.fillText(money(o.total),W-PAD-22,y+60);c.textAlign='left';y+=bh+34;
 // pembayaran
 c.fillStyle='#8a7a4a';c.font='600 15px '+SANS;c.fillText('Metode pembayaran',PAD,y);y+=28;
 c.fillStyle='#17130c';c.font='700 22px '+SANS;c.fillText(payLabel(o.paymentMethod),PAD,y);y+=34;
 c.font='500 19px '+SANS;c.fillStyle='#3a3320';
 if(o.paymentMethod==='transfer'){y=wrap((P.transfer.bank||'')+' · a.n. '+(P.transfer.holder||''),PAD,y,W-PAD*2,27);c.font='700 28px '+SANS;c.fillStyle='#17130c';c.fillText(P.transfer.number||'-',PAD,y+6);y+=44}
 else if(o.paymentMethod==='qris'){y=wrap('Scan kode QRIS dari toko, bayar sesuai total, lalu kirim bukti pembayaran ke admin.',PAD,y,W-PAD*2,27)+6}
 else if(o.paymentMethod==='cod'){y=wrap((P.cod&&P.cod.note)||COD_NOTE,PAD,y,W-PAD*2,27)+6}
 else{y=wrap(P.cash.note||'Bayar tunai langsung kepada admin atau affiliate yang melayani Anda.',PAD,y,W-PAD*2,27)+6}
 y+=10;hr();
 c.fillStyle='#6b5a2a';c.font='500 16px '+SANS;
 y=wrap('Gratis ongkir untuk pengiriman dalam kota. Untuk luar kota, ongkos kirim berlaku dan dikonfirmasi admin.',PAD,y,W-PAD*2,24)+6;
 y=wrap('Konfirmasi pembayaran: kirim gambar ini beserta bukti pembayaran ke WhatsApp admin '+ADMIN_WA_LABEL+'. Pesanan diproses setelah pembayaran diverifikasi.',PAD,y,W-PAD*2,24)+16;
 const out=document.createElement('canvas');out.width=W;out.height=Math.ceil(y+PAD/2);out.getContext('2d').drawImage(big,0,0);
 return out}
function saveOrderImage(o){const cv=makeOrderImage(o);const url=cv.toDataURL('image/png');const fn='Pesanan-'+o.orderNo+'.png';
 const a=document.createElement('a');a.href=url;a.download=fn;document.body.appendChild(a);a.click();a.remove();
 const box=$('orderImgPreview');if(box)box.innerHTML='<img src="'+url+'" alt="Gambar pesanan" style="width:100%;max-width:360px;border:1px solid var(--line);border-radius:12px;margin-top:10px"><div class="muted">Jika gambar tidak otomatis tersimpan, tekan lama pada gambar lalu pilih Simpan gambar.</div>'}
const TRK_LABEL={awaiting_payment:'Menunggu pembayaran',payment_claimed:'Pembayaran sedang diverifikasi admin',ready:'Pesanan ready, sedang disiapkan',paid:'Pembayaran dikonfirmasi',completed:'Pesanan sudah diterima. Selesai',cancelled:'Pesanan dibatalkan',stock_issue:'Sedang ditangani admin',returned:'Pesanan diretur'};
function trackStep(s){return s==='completed'?4:s==='paid'?3:s==='ready'?2:1}
function renderTrack(t,phone){if(t.payment_method==='cod'){t={...t,_cod:1}}const step=trackStep(t.status),ok=!['cancelled','returned','stock_issue'].includes(t.status);const others=['qris','transfer','cash','cod'].filter(k=>k!==t.payment_method&&db.settings.payments[k]?.enabled);const canChange=['awaiting_payment','payment_claimed','ready','paid'].includes(t.status);
 $('trackResult').innerHTML=`<div class="trk-card"><div class="muted">Nomor pesanan</div><div class="big">${esc(t.order_no)}</div><div style="margin-top:6px"><b>${esc(t._cod&&t.status==='ready'?'Pesanan ready. Bayar tunai saat pesanan diterima':t._cod&&t.status==='awaiting_payment'?'Menunggu konfirmasi admin (COD)':(TRK_LABEL[t.status]||t.status))}</b></div>${ok?`<div class="trk-steps"><span class="on">1. Dipesan</span><span class="${step>=2?'on':''}">2. Ready</span><span class="${step>=3?'on':''}">3. Dibayar</span><span class="${step>=4?'on':''}">4. Diterima</span></div>`:''}<div class="muted">${esc(t.customer_name||'')} · ${new Date(t.created_at).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})}</div><div style="margin-top:8px">${esc(t.product_name)}<br>${(t.items||[]).map(x=>'<span class="muted">'+esc(x.label)+' × '+x.qty+'</span>').join('<br>')}</div><div style="margin-top:8px">Total: <b>${money(t.total)}</b><br>Metode pembayaran: <b>${payLabel(t.payment_method)}</b></div></div>
 ${canChange?`<div class="actions" style="margin-top:12px"><button type="button" id="trkPayInfo">Lihat cara bayar & konfirmasi WhatsApp</button></div>${others.length?`<div class="notice" style="margin-top:12px"><b>Ingin ganti metode pembayaran?</b><div class="actions" style="margin-top:8px">${others.map(k=>`<button type="button" class="secondary" data-trkpay="${k}">Ganti ke ${payLabel(k)}</button>`).join('')}</div><div id="trkChSt" class="status"></div></div>`:''}`:''}`;
 const info=()=>showPayInfo({orderNo:t.order_no,total:t.total,paymentMethod:t.payment_method,phone,customer:t.customer_name,productName:t.product_name,lines:(t.items||[]).map(x=>x.label+' × '+x.qty),createdAt:t.created_at});
 if($('trkPayInfo'))$('trkPayInfo').onclick=info;
 $('trackResult').querySelectorAll('[data-trkpay]').forEach(b=>b.onclick=async()=>{const st=$('trkChSt');st.style.color='var(--muted,#666)';st.textContent='Mengubah...';b.disabled=true;const {error}=await sb.rpc('change_payment_method',{p_order_no:t.order_no,p_phone:phone,p_method:b.dataset.trkpay});if(error){b.disabled=false;st.style.color='var(--red)';st.textContent=error.message;return}renderTrack({...t,payment_method:b.dataset.trkpay},phone)})}
async function doTrack(no,phone){const st=$('trackStatus');st.style.color='var(--red)';$('trackResult').innerHTML='';if(!no||!phone){st.textContent='Isi nomor pesanan dan nomor HP.';return}st.style.color='var(--muted,#666)';st.textContent='Mencari...';const {data,error}=await sb.rpc('track_order',{p_order_no:no.trim(),p_phone:phone.trim()});if(error){st.style.color='var(--red)';st.textContent=/function|schema cache/i.test(error.message)?'Fitur cek pesanan belum aktif. Admin perlu menjalankan update_order_tracking.sql di Supabase.':error.message;return}st.textContent='';renderTrack(data,phone.trim())}
function showPayInfo(o){const P=db.settings.payments;let h=`<div class="commission-box"><div class="muted">Nomor pesanan</div><div class="big">${esc(o.orderNo)}</div><div class="muted">Total bayar: <b>${money(o.total)}</b> · Metode: <b>${payLabel(o.paymentMethod)}</b></div></div><div style="margin-top:14px">`;
 if(o.paymentMethod==='qris')h+=P.qris.image?`<h3>Scan QRIS</h3><img src="${esc(P.qris.image)}" alt="QRIS" style="max-width:100%;width:300px;border:1px solid var(--line);border-radius:12px"><p class="muted">Bayar sesuai total, simpan bukti, lalu hubungi admin.</p>`:'<div class="empty">Gambar QRIS belum diunggah admin. Hubungi admin.</div>';
 else if(o.paymentMethod==='transfer')h+=`<h3>Transfer bank</h3><div class="commission-box"><div class="muted">${esc(P.transfer.bank)} · a.n. ${esc(P.transfer.holder)}</div><div class="big">${esc(P.transfer.number)}</div></div><button id="copyRek" style="margin-top:10px">Salin nomor rekening</button>`;
 else if(o.paymentMethod==='cod')h+=`<h3>COD · Bayar di tempat</h3><p>${esc((P.cod&&P.cod.note)||COD_NOTE)}</p><p class="muted">Tidak perlu membayar sekarang. Admin akan mengonfirmasi pesanan Anda lewat WhatsApp.</p>`;
 else h+=`<h3>Bayar tunai</h3><p>${esc(P.cash.note)}</p>`;
 const others=['qris','transfer','cash','cod'].filter(k=>k!==o.paymentMethod&&P[k]?.enabled);
 const sw=(others.length&&o.phone)?`<div class="notice" style="margin-top:14px"><b>Ingin ganti metode pembayaran?</b><div class="actions" style="margin-top:8px">${others.map(k=>`<button type="button" class="secondary" data-chpay="${k}">Ganti ke ${payLabel(k)}</button>`).join('')}</div><div id="chpayStatus" class="status"></div></div>`:'';
 const isCod=o.paymentMethod==='cod',noProof=isCod||o.paymentMethod==='cash';
 const waBlock=o.customer?`<div class="notice" style="margin-top:14px"><b>${isCod?'Konfirmasi pesanan COD lewat WhatsApp admin':'Konfirmasi pembayaran lewat WhatsApp admin'}</b><ol style="margin:8px 0 0;padding-left:20px;line-height:1.55"><li>Tekan <i>Simpan gambar pesanan</i> di atas.</li><li>${isCod?'Tidak perlu transfer. Bayar tunai saat paket sampai.':o.paymentMethod==='cash'?'Bayar tunai sesuai petunjuk.':'Lakukan pembayaran, lalu simpan bukti pembayarannya.'}</li><li>Tekan tombol di bawah untuk membuka chat admin (${ADMIN_WA_LABEL}), lalu kirim <b>gambar pesanan</b>${noProof?'':' dan <b>bukti pembayaran</b>'} lewat ikon lampiran.</li></ol><button type="button" id="waConfirm" class="success" style="margin-top:10px;width:100%">${isCod?'Konfirmasi pesanan via WhatsApp admin':'Konfirmasi via WhatsApp admin'}</button></div>`:'';
 const sv=o.customer?'<div style="margin-top:14px"><button type="button" id="saveOrderImg" class="success">Simpan gambar pesanan</button><div id="orderImgPreview"></div></div>':'';
 $('payBody').innerHTML=h+'</div>'+sv+waBlock+sw+'<p class="muted">'+(o.paymentMethod==='cod'?'Admin akan mengonfirmasi pesanan dan mengatur pengiriman. Simpan nomor pesanan di atas.':'Admin akan memverifikasi pembayaran dan memproses pesanan Anda. Simpan nomor pesanan di atas.')+'</p>';if($('saveOrderImg'))$('saveOrderImg').onclick=()=>saveOrderImage(o);
 if($('waConfirm'))$('waConfirm').onclick=()=>{const url='https://api.whatsapp.com/send?phone='+ADMIN_WA+'&text='+encodeURIComponent((o.paymentMethod==='cod'?'Halo Admin KABAURIA, saya ingin konfirmasi pesanan COD (bayar di tempat).':'Halo Admin KABAURIA, saya ingin konfirmasi pembayaran.')+'\n\nNo. pesanan: '+o.orderNo+'\nNama: '+(o.customer||'-'));const w=window.open(url,'_blank');if(w){try{w.opener=null}catch(_){}}else location.href=url};
 $('payBody').querySelectorAll('[data-chpay]').forEach(b=>b.onclick=async()=>{const st=$('chpayStatus');st.style.color='var(--muted,#666)';st.textContent='Mengubah...';b.disabled=true;const {data,error}=await sb.rpc('change_payment_method',{p_order_no:o.orderNo,p_phone:o.phone,p_method:b.dataset.chpay});if(error){b.disabled=false;st.style.color='var(--red)';st.textContent=error.message;return}showPayInfo({...o,paymentMethod:data.payment_method,total:Number(data.total)||o.total});refresh()});
 if($('copyRek'))$('copyRek').onclick=()=>copyText(P.transfer.number,'Nomor rekening disalin.');$('payModal').classList.add('show')}

/* ---------- Login ---------- */
function resetSession(){session.admin=false;session.aff=''}
function loginForm(k){const ad=k==='admin';return `<div class="commission-box" style="max-width:380px;margin:auto"><h3>${ad?'Login Admin':'Login Affiliate'}</h3><div class="field"><label>${ad?'Email':'Username'}</label><input id="lgUser_${k}" type="text" ${ad?'inputmode="email"':''} autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username"></div><div class="field" style="margin-top:10px"><label>Password</label><input id="lgPass_${k}" type="password" autocomplete="current-password"></div><button id="lgBtn_${k}" style="width:100%;margin-top:12px">Masuk</button><div id="lgSt_${k}" class="status" style="color:var(--red)"></div><div class="muted" style="font-size:11px;margin:4px 0">v${APP_VERSION}</div><div class="muted">${ad?'Akun admin dibuat di Supabase (lihat README).':'Username dan password dibuat oleh admin. Lupa password? Hubungi admin.'}</div></div>`}
function bindLogin(k){if(!sb){$('lgSt_'+k).textContent='Belum tersambung ke Supabase. '+cfgWhy;return}const st=$('lgSt_'+k);const val=()=>{const u=$('lgUser_'+k).value.trim();return{email:k==='aff'?(u.includes('@')?u:(u?userToEmail(u):'')):u,password:$('lgPass_'+k).value}};
 const done=async()=>{await refreshRole();
  if(k==='admin'&&!session.admin){await sb.auth.signOut();resetSession();st.style.color='var(--red)';st.textContent='Akun ini bukan admin.';return}
  if(k==='aff'&&!session.aff){const was=session.admin;await sb.auth.signOut();resetSession();st.style.color='var(--red)';st.textContent=was?'Akun admin: gunakan tab Dashboard admin.':'Akun ini belum aktif sebagai affiliate (mungkin masa aktif berakhir atau dinonaktifkan). Hubungi admin.';return}
  await refresh()};
 const go=async()=>{const {email,password}=val();st.style.color='var(--red)';if(!email||!password){st.textContent=k==='aff'?'Isi username dan password.':'Isi email dan password.';return}$('lgBtn_'+k).disabled=true;st.style.color='var(--muted,#666)';st.textContent='Memeriksa...';
  try{const {error}=await sb.auth.signInWithPassword({email,password});if(error){st.style.color='var(--red)';st.textContent=error.message==='Invalid login credentials'?(k==='aff'?'Username atau password salah.':'Email atau password salah.'):error.message;return}st.textContent='Berhasil, memuat data...';await done()}
  catch(err){st.style.color='var(--red)';st.textContent='Gagal: '+(err&&err.message||err);console.error(err)}
  finally{if($('lgBtn_'+k))$('lgBtn_'+k).disabled=false}};
 $('lgBtn_'+k).onclick=go;$('lgPass_'+k).addEventListener('keydown',e=>{if(e.key==='Enter')go()});}
async function logout(){await sb.auth.signOut();resetSession();await refresh()}

/* ---------- Dashboard affiliate ---------- */
function renderAffiliatePicker(){if(activeView==='affiliate')renderAffiliateDashboard()}
function renderAffiliateDashboard(){
 let a=getAffiliate(session.aff);const root=$('affiliatePanel');if(a&&['deleted','disabled','pending'].includes(activeStatus(a)))a=null;if(!a){$('affHeadRight').innerHTML='';root.innerHTML=loginForm('aff');bindLogin('aff');return}
 const status=activeStatus(a);$('affHeadRight').innerHTML=badge(status)+' <button class="secondary" id="affLogout">Keluar</button>';$('affLogout').onclick=logout;const orders=db.orders;const comm=db.commissions;const bal=affBalance(a.id);const ready=bal.ready;const pending=bal.pending;const paid=bal.paid;const correction=comm.filter(c=>c.status==='reversed').reduce((n,c)=>n+(Number(c.correctionOutstanding)||0),0);
 const referralUrl=baseUrl()+'?ref='+encodeURIComponent(a.code);
 root.innerHTML=`<div class="stats"><div class="stat"><div class="label">Pesanan teratribusi</div><div class="value">${orders.length}</div></div><div class="stat"><div class="label">Komisi tertunda</div><div class="value">${money(pending)}</div></div><div class="stat"><div class="label">Siap dibayar</div><div class="value" style="${bal.net<0?'color:#b3261e':''}">${moneySigned(bal.net)}</div>${bal.debt?'<div class="sub">Setelah koreksi retur '+money(bal.debt)+'</div>':''}</div><div class="stat"><div class="label">Sudah dibayar</div><div class="value">${money(paid)}</div></div></div>
 <div class="panel"><div class="panel-head"><div><h3>Link referral (katalog untuk pelanggan)</h3><div class="muted">Link ini membuka katalog produk saja. Kirim ke calon pembeli.</div></div>${badge(status)}</div><div class="inline"><input id="referralLink" value="${esc(referralUrl)}" readonly style="flex:1;min-width:180px;padding:10px;border:1px solid var(--line);border-radius:9px"></div><div class="actions" style="margin-top:10px"><button id="shareReferral">Bagikan link</button><button class="secondary" id="openReferral">Buka link</button><button class="secondary" id="copyReferral">Salin</button></div><div class="muted" style="margin-top:8px">Kode: ${esc(a.code)} · Aktif sampai: ${esc(a.endDate||'-')} · Komisi Anda: ${esc(affiliateCommLabel(a))}</div></div>
 <div class="panel"><div class="panel-head"><div><h3>Stok gambar produk</h3><div class="muted">Stok gambar untuk affiliate: simpan lalu unggah di media sosial Anda bersama link referral. Terbagi dua: Foto asli dan Mock up.</div></div></div>${db.assetsErr?'<div class="notice">Stok gambar belum aktif. Minta admin menjalankan update_stock_images.sql di Supabase.</div>':''}<div class="grid">${db.products.map(p=>`<article class="product" data-stokcard="${p.id}" tabindex="0" role="button"><div class="photo">${productImg(p)?`<img src="${esc(thumbUrl(productImg(p)))}" data-full="${esc(productImg(p))}" onerror="var d=this.dataset;if(!d.t){d.t=1;this.src=this.src.replace('_s.jpg','_t.jpg')}else if(d.full&&this.src!==d.full){this.src=d.full}" alt="${esc(p.name)}" loading="lazy" decoding="async">`:'<div class="no-photo">Foto produk</div>'}</div><div class="pbody"><div class="muted">${esc(p.category)}</div><h3>${esc(p.name)}</h3><div class="ast-count">Foto asli ${assetsOf(p.id,'original').length} · Mock up ${assetsOf(p.id,'mockup').length}</div><button type="button" style="margin-top:10px">Stok gambar</button></div></article>`).join('')||'<div class="empty">Belum ada produk.</div>'}</div></div>
 <div class="panel"><h3>Panduan affiliate</h3><ol style="margin:8px 0 0;padding-left:20px;line-height:1.6"><li><b>Link referral Anda adalah link jualan.</b> Saat dibuka pelanggan, yang tampil hanya katalog produk (bukan dashboard ini).</li><li><b>Bagikan</b> lewat tombol <i>Bagikan link</i> ke WhatsApp, Instagram, atau grup. Gunakan <i>Buka link</i> untuk melihat tampilan yang dilihat pelanggan.</li><li>Pelanggan memilih produk, mengisi data, lalu membayar sesuai petunjuk di layar. Pesanan <b>otomatis tercatat atas nama Anda</b> selama dipesan lewat link Anda di browser yang sama.</li><li>Setelah pelanggan membayar, tekan <i>Konfirmasi bayar</i> pada pesanan di Riwayat pesanan. Admin memeriksa pembayaran; stok sudah otomatis berkurang saat pesanan dibuat.</li><li>Admin menandai <i>Paket diterima</i> setelah pelanggan menerima barangnya. <b>Komisi baru masuk pada tahap ini</b> sebagai <i>tertunda</i>, lalu disetujui admin dan ditransfer ke Anda. Selama paket belum diterima, komisi belum tercatat.</li></ol><div class="notice" style="margin-top:10px">Jangan bagikan username dan password dashboard Anda. Yang dibagikan ke pelanggan hanya link referral di atas. Pesanan yang masuk tanpa link Anda tidak menghasilkan komisi.</div></div>
 <div class="panel"><div class="panel-head"><div><h3>Riwayat pesanan</h3><div class="muted">Pantau status pesanan dari link referral Anda. Status hanya diubah oleh admin. Nomor HP dan alamat pelanggan tidak ditampilkan.</div></div></div>${orders.length?`<div class="table-wrap"><table><thead><tr><th>No. pesanan</th><th>Pelanggan</th><th>Ringkasan</th><th>Total</th><th>Status</th></tr></thead><tbody>${orders.map(o=>`<tr><td>${esc(o.orderNo)}</td><td>${esc(o.customerName)}</td><td><div class="rowline" style="flex-wrap:nowrap;gap:8px">${orderThumb(o)}<div>${esc(o.productName)}<br><span class="muted">${esc(itemsText(o))}</span></div></div></td><td>${money(o.total)}</td><td>${badge(o.status)}${['ready','paid'].includes(o.status)?'<br><small class="muted">Komisi masuk setelah pesanan diterima</small>':o.status==='completed'?'<br><small class="muted">Komisi sudah tercatat</small>':''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada pesanan yang teratribusi.</div>'}</div>
 <div class="panel"><div class="panel-head"><div><h3>Riwayat komisi</h3><div class="muted">Saldo siap dibayar hanya mencakup komisi yang disetujui admin.</div></div></div>${comm.length?`<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Pesanan</th><th>Nilai</th><th>Status</th><th>Catatan</th></tr></thead><tbody>${comm.map(c=>`<tr><td>${new Date(c.createdAt).toLocaleDateString('id-ID')}</td><td>${esc(c.orderNo||'-')}</td><td>${money(c.amount)}</td><td>${badge(c.status)}</td><td>${esc(c.note||'-')}${c.status==='reversed'&&c.correctionOutstanding>0?'<br><span class="muted">Koreksi belum terpotong '+money(c.correctionOutstanding)+'</span>':''}${c.status==='approved'&&paidOf(c)>0?'<br><span class="muted">Terbayar '+money(paidOf(c))+' dari '+money(c.amount)+'</span>':''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada komisi.</div>'}</div>
 ${bal.debt?`<div class="notice"><b>Koreksi retur: ${money(bal.debt)}.</b> Admin mencatat potongan komisi (misalnya karena retur pesanan). Jumlah ini otomatis dipotong dari komisi Anda berikutnya${bal.net<0?' (saldo Anda saat ini '+moneySigned(bal.net)+')':''}.</div>`:''}`;
 root.querySelectorAll('[data-stokcard]').forEach(c=>{c.onclick=()=>openAssets(c.dataset.stokcard);c.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openAssets(c.dataset.stokcard)}}});

 $('copyReferral').onclick=()=>copyText(referralUrl,'Link referral disalin.');
 $('openReferral').onclick=()=>{const w=window.open(referralUrl,'_blank');if(w){try{w.opener=null}catch(_){}}else alert('Pop-up diblokir browser. Izinkan pop-up atau salin link lalu buka manual.')};
 $('shareReferral').onclick=async()=>{const data={title:'KABAURIA Kaos Tambang',text:'Lihat koleksi kaos KABAURIA Kaos Tambang di sini:',url:referralUrl};
  if(navigator.share){try{await navigator.share(data)}catch(e){if(e&&e.name!=='AbortError')copyText(referralUrl,'Tidak bisa membuka menu bagikan. Link disalin, silakan tempel manual.')}}
  else copyText(referralUrl,'Browser ini belum mendukung menu bagikan. Link disalin, silakan tempel di WhatsApp atau media lain.')};
}

/* ---------- Dashboard admin ---------- */
function setAdminView(view,anim,writeUrl=true){
 const valid=['overview','products','affiliates','orders','commissions','payments','saleslink','settings','reviews'];
 if(!valid.includes(view))view='overview';
 const bs=[...document.querySelectorAll('#adminTabs button')];
 const dir=anim?Math.sign(bs.findIndex(b=>b.dataset.adminview===view)-bs.findIndex(b=>b.dataset.adminview===activeAdminView)):0;
 const tb=$('adminTabs');
 const sib=()=>[...tb.parentElement.children].filter(e=>e!==tb&&!!(tb.compareDocumentPosition(e)&4)&&!e.classList.contains('panel-head'));
 if(dir){swapTab(sib(),dir,()=>setAdminView(view,false,writeUrl),sib);return}
 activeAdminView=view;
 document.querySelectorAll('#adminTabs button').forEach(b=>b.classList.toggle('active',b.dataset.adminview===view));
 if(writeUrl){const url=new URL(location.href);url.searchParams.set('view','admin');url.searchParams.set('tab',view);history.pushState({kabauriaView:'admin',kabauriaTab:view},'',url)}
 renderAdmin();
}
document.querySelectorAll('#adminTabs button').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.adminview!==activeAdminView)setAdminView(b.dataset.adminview,true,true)}));
function syncAdminTabFromUrl(){
 const params=new URLSearchParams(location.search);
 if(params.get('view')!=='admin')return false;
 const allowed=['overview','products','affiliates','orders','commissions','payments','saleslink','settings','reviews'];
 activeView='admin';
 document.querySelectorAll('#mainTabs button').forEach(b=>b.classList.toggle('active',b.dataset.view==='admin'));
 ['catalog','affiliate','admin'].forEach(v=>$('view-'+v).classList.toggle('hidden',v!=='admin'));
 setAdminView(allowed.includes(params.get('tab'))?params.get('tab'):'overview',false,false);
 return true;
}
window.addEventListener('popstate',()=>{
 if(syncAdminTabFromUrl())return;
 const params=new URLSearchParams(location.search);
 if(params.get('view')==='affiliate')setView('affiliate');else setView('catalog');
});
function renderAdmin(){const root=$('adminContent');{const rb=$('revBadge');if(rb){const n=session.admin?db.reviews.filter(r=>r.status!=='approved').length:0;rb.textContent=n||''}}$('adminTabs').classList.toggle('hidden',!session.admin);$('adminHead').innerHTML=session.admin?'<button class="secondary" id="admLogout">Keluar</button>':'';if(!session.admin){root.innerHTML=loginForm('admin');bindLogin('admin');return}$('admLogout').onclick=logout;const active=db.affiliates.filter(a=>activeStatus(a)==='active').length;const ready=db.commissions.reduce((n,c)=>n+remainOf(c),0);
 if(activeAdminView==='overview'){root.innerHTML=`<div class="stats"><div class="stat dashboard-stat" role="button" tabindex="0" data-dashboard-tab="products" style="cursor:pointer"><div class="label">Produk</div><div class="value">${db.products.length}</div></div><div class="stat dashboard-stat" role="button" tabindex="0" data-dashboard-tab="affiliates" style="cursor:pointer"><div class="label">Affiliate aktif</div><div class="value">${active}</div><div class="sub">Masa aktif 6 bulan</div></div><div class="stat dashboard-stat" role="button" tabindex="0" data-dashboard-tab="orders" style="cursor:pointer"><div class="label">Pesanan</div><div class="value">${db.orders.length}</div></div><div class="stat dashboard-stat" role="button" tabindex="0" data-dashboard-tab="commissions" style="cursor:pointer"><div class="label">Komisi siap dibayar</div><div class="value">${money(ready)}</div></div></div><div class="panel"><h3>Ringkasan alur kerja</h3><p class="muted">1. Kelola produk dan stok. 2. Tambah affiliate dan atur komisi. 3. Konfirmasi pembayaran pelanggan setelah memeriksa stok. 4. Tandai <b>Paket diterima</b> setelah pelanggan menerima barang; komisi affiliate baru masuk pada tahap ini. 5. Setujui komisi secara manual. 6. Transfer komisi dan catat pembayaran.</p><div class="notice">Jika pembayaran diterima tetapi stok tidak cukup, sistem menandai pesanan untuk penyelesaian admin. Lakukan refund bila diperlukan.</div></div><div class="panel"><h3>Aktivitas terbaru</h3>${db.audit.slice(0,8).map(l=>`<div class="affiliate-card"><div class="grow"><strong>${esc(l.action)}</strong><small>${esc(l.detail)} · ${new Date(l.date).toLocaleString('id-ID')}</small></div></div>`).join('')||'<div class="empty">Belum ada aktivitas.</div>'}</div>`}
 else if(activeAdminView==='products')renderProductsAdmin(root);
 else if(activeAdminView==='affiliates')renderAffiliatesAdmin(root);
 else if(activeAdminView==='orders')renderOrdersAdmin(root);
 else if(activeAdminView==='reviews')renderReviewsAdmin(root);
 else if(activeAdminView==='commissions')renderCommissionsAdmin(root);
 else if(activeAdminView==='payments')renderPaymentsAdmin(root);
 else if(activeAdminView==='saleslink')renderSalesLinkAdmin(root);
 else if(activeAdminView==='settings')renderSettingsAdmin(root);
 if(activeAdminView==='overview')root.querySelectorAll('[data-dashboard-tab]').forEach(card=>{
  const open=()=>setAdminView(card.dataset.dashboardTab,true,true);
  card.addEventListener('click',open);
  card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}});
 });
}

/* --- Produk --- */
function renderProductsAdmin(root){root.innerHTML=`<div class="panel-head"><div><h3>Produk dan stok</h3><div class="muted">Total stok dijumlahkan dari seluruh variasi produk.</div></div><button id="addProduct">+ Tambah produk</button></div>${db.products.length?`<div class="table-wrap"><table><thead><tr><th>Produk</th><th>Harga</th><th>Variasi / stok</th><th>Komisi</th><th>Aksi</th></tr></thead><tbody>${db.products.map(p=>`<tr><td><strong>${esc(p.name)}</strong><br><span class="muted">${esc(p.category)} · ${esc(p.type)}</span><br><span class="muted">Stok gambar: ${assetsOf(p.id,'original').length} asli · ${assetsOf(p.id,'mockup').length} mock up</span></td><td>${money(p.price)}</td><td>${(p.variants||[]).map(v=>`${esc([v.group,v.type,v.color,v.size].filter(Boolean).join(' / '))}: <b>${v.stock}</b>`).join('<br>')}<br><b>Total ${stock(p)} pcs</b></td><td>${p.commissionMode==='default'?'Default':p.commissionMode==='fixed'?money(p.commissionValue):p.commissionValue+'%'}</td><td><div class="actions"><button class="secondary" data-editproduct="${p.id}">Edit</button><button class="danger" data-delproduct="${p.id}">Hapus</button></div></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada produk.</div>'}`;
 $('addProduct').onclick=()=>openProductForm();root.querySelectorAll('[data-editproduct]').forEach(b=>b.onclick=()=>openProductForm(b.dataset.editproduct));root.querySelectorAll('[data-delproduct]').forEach(b=>b.onclick=()=>deleteProduct(b.dataset.delproduct));
}
function openProductForm(id=''){const p=id?getProduct(id):null;$('productForm').reset();$('productId').value=p?.id||'';$('productModalTitle').textContent=p?'Edit produk':'Tambah produk';$('pName').value=p?.name||'';$('pCategory').value=p?.category||'';$('pPrice').value=p?.price??135000;$('pType').value=p?.type||'';$('pSale').value=p?.saleType||'ready';$('pSold').value=p?.soldCount||0;loadAttrDraft(p);$('pCommissionMode').value=p?.commissionMode||'default';$('pCommissionValue').value=p?.commissionValue||0;$('pImageUrl').value='';assetDraft.original.concat(assetDraft.mockup).forEach(x=>x.prev&&URL.revokeObjectURL(x.prev));assetDraft={original:p?assetsOf(p.id,'original').map(x=>({url:x.url})):[],mockup:p?assetsOf(p.id,'mockup').map(x=>({url:x.url})):[]};renderAssetDraft('original');renderAssetDraft('mockup');productImages=productImgs(p).slice();renderImageList();variantDraft=p?(p.variants||[]).map(v=>({...v})):[{type:'Boxy Fit',color:'Hitam',size:'M',stock:0}];editGroup=null;renderVariantEditor();$('productStatus').textContent='';$('productModal').classList.add('show')}
const grpKey=v=>(v.group||'').trim();
function groupsOf(){const o=[];variantDraft.forEach(v=>{const g=grpKey(v);if(!o.includes(g))o.push(g)});return o}
function addVariantTo(g){const same=variantDraft.filter(v=>grpKey(v)===g),base=same[same.length-1];variantDraft.push({group:g,type:(base&&base.type)||$('pType').value||'',color:'',size:'',stock:0});editGroup=g;renderVariantEditor()}
function renderVariantEditor(){
 let gs=groupsOf();if(!gs.length)gs=[''];
 if(editGroup===null||!gs.includes(editGroup))editGroup=gs[0];
 const cnt=g=>variantDraft.filter(v=>grpKey(v)===g).length;
 const tabs='<div class="vtabs etabs">'+gs.map((g,k)=>'<button type="button" class="vtab'+(g===editGroup?' on':'')+'" data-etab="'+k+'">'+esc(g||'Tanpa kelompok')+'<span class="tbadge" style="display:inline-grid">'+cnt(g)+'</span></button>').join('')+'<button type="button" class="vtab add" id="addGroupBtn">+ Kelompok</button></div>';
 const head='<div class="egroup-head"><div class="field" style="flex:1;min-width:0"><label>Nama kelompok (teks bebas, kosongkan = tanpa kelompok)</label><input id="grpName" value="'+esc(editGroup)+'" placeholder="mis. Ukuran M" autocomplete="off"></div><button type="button" class="danger" id="delGroupBtn" style="flex:0 0 auto">Hapus kelompok</button></div>';
 const gv=variantDraft.filter(v=>grpKey(v)===editGroup),gimgs=[...new Set(gv.map(v=>v.image||''))],gimg=gimgs.length===1?gimgs[0]:'';
 const gphoto='<div class="gphoto"><div class="gphoto-t"><b>Foto kelompok</b><span class="muted">Satu foto untuk semua sub varian di kelompok ini (kalau foto sub varian kosong atau sama semua).</span></div><div class="vphoto-row"><label class="vphoto-btn"><input type="file" accept="image/*" id="grpImg" hidden>'+(gimg?'<img src="'+esc(gimg)+'" alt="">':'')+'<span>'+(gimg?'Ganti':'+ Unggah')+'</span></label></div></div>';
 const cards=variantDraft.map((v,i)=>grpKey(v)!==editGroup?'':`<div class="variant-editor"><div class="variant-row" data-vi="${i}"><div><label>Varian 1</label><input data-v="type" value="${esc(v.type||'')}" placeholder="mis. Boxy Fit" autocomplete="off"></div><div><label>Varian 2</label><input data-v="color" value="${esc(v.color||'')}" placeholder="mis. Hitam" autocomplete="off"></div><div class="vphoto"><label>Foto</label><div class="vphoto-row"><label class="vphoto-btn"><input type="file" accept="image/*" data-vimg="${i}" hidden>${v.image?`<img src="${esc(v.image)}" alt="">`:''}<span>${v.image?'Ganti':'+ Unggah'}</span></label>${v.image?`<button type="button" class="danger vphoto-del" data-vimgdel="${i}" aria-label="Hapus foto">✕</button>`:''}</div></div><div><label>Stok</label><input data-v="stock" type="number" min="0" value="${Number(v.stock)||0}"></div><button type="button" class="danger remove-v" data-remove="${i}">Hapus</button></div></div>`).join('');
 const add='<button type="button" class="secondary" id="addInGroupBtn" style="width:100%;margin-top:4px">+ Tambah variasi'+(editGroup?' di '+esc(editGroup):'')+'</button>';
 const ed=$('variantEditor');ed.innerHTML=tabs+head+gphoto+cards+add;
 ed.querySelectorAll('[data-etab]').forEach(b=>b.onclick=()=>{editGroup=gs[Number(b.dataset.etab)];renderVariantEditor()});
 $('addGroupBtn').onclick=()=>{let n=gs.length+1,nm='Kelompok '+n;while(gs.includes(nm))nm='Kelompok '+(++n);addVariantTo(nm)};
 $('addInGroupBtn').onclick=()=>addVariantTo(editGroup);
 $('grpName').addEventListener('change',e=>{const nv=e.target.value.trim(),old=editGroup;if(nv===old)return;variantDraft.forEach(v=>{if(grpKey(v)===old)v.group=nv});editGroup=nv;renderVariantEditor()});
 $('delGroupBtn').onclick=()=>{const n=cnt(editGroup);if(n&&!confirm('Hapus kelompok "'+(editGroup||'Tanpa kelompok')+'" beserta '+n+' variasinya?'))return;variantDraft=variantDraft.filter(v=>grpKey(v)!==editGroup);editGroup=null;renderVariantEditor()};
 ed.querySelectorAll('[data-v]').forEach(el=>el.addEventListener('input',()=>{const row=el.closest('[data-vi]');const i=Number(row.dataset.vi),key=el.dataset.v;variantDraft[i][key]=key==='stock'?Math.max(0,Number(el.value)||0):el.value}));
 ed.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{variantDraft.splice(Number(b.dataset.remove),1);renderVariantEditor()});
 const gi=$('grpImg');if(gi)gi.addEventListener('change',async()=>{const f=gi.files?.[0];if(!f||!f.type.startsWith('image/'))return;try{const img=await compressImage(f,1600),rows=variantDraft.filter(v=>grpKey(v)===editGroup);if(!rows.length){alert('Tambahkan sub varian dulu.');return}const uniq=[...new Set(rows.map(v=>v.image||''))];let all=true;if(uniq.length>1&&uniq.some(x=>x)){all=confirm('Sebagian sub varian sudah punya foto yang berbeda.\n\nOK = timpa SEMUA dengan foto ini\nBatal = isi yang masih kosong saja')}rows.forEach(v=>{if(all||!v.image)v.image=img});renderVariantEditor()}catch(e){alert('Gagal memproses gambar.')}});
 ed.querySelectorAll('[data-vimg]').forEach(el=>el.addEventListener('change',async()=>{const f=el.files?.[0];if(!f||!f.type.startsWith('image/'))return;try{variantDraft[Number(el.dataset.vimg)].image=await compressImage(f,1600);renderVariantEditor()}catch(e){alert('Gagal memproses gambar.')}}));
 ed.querySelectorAll('[data-vimgdel]').forEach(b=>b.onclick=()=>{variantDraft[Number(b.dataset.vimgdel)].image='';renderVariantEditor()})}
$('addVariant').onclick=()=>addVariantTo(editGroup===null?(groupsOf()[0]??''):editGroup);
$('cancelProduct').onclick=()=>{$('productForm').reset();variantDraft=[];$('productModal').classList.remove('show')};
$('pAssetsOriginalFile').addEventListener('change',e=>{const fl=[...(e.target.files||[])];e.target.value='';addAssetFiles('original',fl)});$('pAssetsMockupFile').addEventListener('change',e=>{const fl=[...(e.target.files||[])];e.target.value='';addAssetFiles('mockup',fl)});
$('pImage').addEventListener('change',async e=>{const fl=[...(e.target.files||[])];e.target.value='';await addProductImages(fl,1200)});
function compressImage(file,max=1600){return new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=reject;r.onload=()=>{const im=new Image();im.onerror=reject;im.onload=()=>{const sc=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*sc);c.height=Math.round(im.height*sc);const cx=c.getContext('2d');cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality='high';cx.drawImage(im,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.88))};im.src=r.result};r.readAsDataURL(file)})}
$('productForm').addEventListener('submit',async e=>{e.preventDefault();const st=$('productStatus');st.style.color='var(--red)';const name=$('pName').value.trim(),category=$('pCategory').value.trim(),price=Number($('pPrice').value),type=$('pType').value.trim();if(!name||!category||!type||price<0||!variantDraft.length){st.textContent='Lengkapi data produk dan minimal satu variasi.';return}const imgs0=productImages.slice();const imgUrl=$('pImageUrl').value.trim();if(imgUrl&&imgs0.length<MAX_IMG)imgs0.push(imgUrl);if(!imgs0.length){st.textContent='Unggah minimal 1 foto produk (maksimal '+MAX_IMG+').';return}for(const v of variantDraft){if(![v.type,v.color].some(x=>String(x||'').trim())){st.textContent='Isi minimal Varian 1 atau Varian 2 pada setiap variasi.';return}}
 const btn=$('productForm').querySelector('button[type=submit]');btn.disabled=true;st.style.color='var(--green)';st.textContent='Menyimpan...';
 try{await syncAuthRole();if(!session.admin)throw new Error('Sesi admin tidak aktif atau kedaluwarsa. Silakan login kembali melalui Dashboard admin.');const id=$('productId').value;const imgs=[];for(const s of imgs0)imgs.push(s.startsWith('data:')?await uploadWithThumb(s,'products'):s);
  const attrsOut=await buildAttrs();const row={name,category,price,type,attrs:attrsOut,...((Number($('pSold').value)>0||(id&&getProduct(id)&&getProduct(id).soldCount))?{sold_count:Math.max(0,Math.floor(Number($('pSold').value)||0))}:{}),...(($('pSale').value!=='ready'||(id&&getProduct(id)&&getProduct(id).saleType!=='ready'))?{sale_type:$('pSale').value}:{}),image_url:imgs[0]||'',image_urls:imgs,commission_mode:$('pCommissionMode').value,commission_value:Math.max(0,Number($('pCommissionValue').value)||0)};let pid=id;
  if(id){const {error}=await sb.from('products').update(row).eq('id',id);if(error)throw error}else{const {data,error}=await sb.from('products').insert(row).select('id').single();if(error)throw error;pid=data.id}
  if(id){const keep=variantDraft.filter(v=>v.id).map(v=>v.id);const gone=(getProduct(id)?.variants||[]).map(v=>v.id).filter(x=>!keep.includes(x));if(gone.length){const {error}=await sb.from('product_variants').delete().in('id',gone);if(error)throw error}}
  for(let i=0;i<variantDraft.length;i++){const v=variantDraft[i];let vi=v.image||'';if(vi.startsWith('data:'))vi=await uploadWithThumb(vi,'variants');const r={product_id:pid,group_name:(v.group||'').trim(),type:(v.type||'').trim(),color:(v.color||'').trim(),size:'',image_url:vi,stock:Math.max(0,Number(v.stock)||0),sort_order:i};const res=v.id?await sb.from('product_variants').update(r).eq('id',v.id):await sb.from('product_variants').insert(r);if(res.error)throw res.error}
  {const rows=[];const keepUrls=new Set();let up=0;const total=assetDraft.original.length+assetDraft.mockup.length;
   for(const k of ['original','mockup']){for(let i=0;i<assetDraft[k].length;i++){const it=assetDraft[k][i];let u=it.url;if(it.file){st.textContent='Mengunggah stok gambar '+(++up)+'...';u=await uploadAssetFile(it.file,k);it.url=u;it.file=null}keepUrls.add(u);rows.push({product_id:pid,kind:k,url:u,sort_order:i})}}
   const old=(db.assets||[]).filter(x=>x.product_id===pid);
   if(old.length||rows.length){const rp=await sb.rpc('admin_set_assets',{p_product:pid,p_rows:rows.map(r=>({kind:r.kind,url:r.url,sort_order:r.sort_order}))});
    if(rp.error){const m=rp.error.message||'';if(/admin_set_assets|schema cache|PGRST202/i.test(m)||rp.error.code==='PGRST202'){const d=await sb.from('product_assets').delete().eq('product_id',pid);if(d.error)throw new Error('Stok gambar gagal disimpan ('+d.error.message+'). Jalankan update_assets_rpc.sql di Supabase.');if(rows.length){const ins=await sb.from('product_assets').insert(rows);if(ins.error)throw new Error('Stok gambar gagal disimpan: '+ins.error.message+' (jalankan update_assets_rpc.sql di Supabase)')}}else throw new Error('Stok gambar gagal disimpan: '+m)}}
   const gone=old.filter(x=>!keepUrls.has(x.url)).map(x=>assetPathOf(x.url)).filter(Boolean);if(gone.length){try{await sb.storage.from('media').remove(gone)}catch(_){}}}
  await adminLog(id?'Produk diperbarui':'Produk ditambahkan',name);$('productModal').classList.remove('show');await refresh()}
 catch(err){st.style.color='var(--red)';st.textContent='Gagal menyimpan: '+(err.message||err)}finally{btn.disabled=false}});
async function deleteProduct(id){const p=getProduct(id);if(!p)return;const open=db.orders.filter(o=>o.productId===id&&['awaiting_payment','payment_claimed'].includes(o.status));if(open.length)return alert('Ada '+open.length+' pesanan yang belum selesai untuk produk ini ('+open.map(o=>o.orderNo).join(', ')+'). Batalkan atau selesaikan pesanan itu dulu.');const n=db.orders.filter(o=>o.productId===id).length;if(!confirm('Hapus produk "'+p.name+'" secara permanen?'+(n?'\n\n'+n+' pesanan lama tetap tersimpan sebagai riwayat.':'')))return;const {error}=await sb.from('products').delete().eq('id',id);if(error)return alert(error.message);await adminLog('Produk dihapus',p.name);await refresh()}

/* --- Affiliate --- */
function renderAffiliatesAdmin(root){root.innerHTML=`<div class="panel-head"><div><h3>Manajemen affiliate</h3><div class="muted">Buat username dan password untuk affiliate di sini, lalu berikan keduanya kepada affiliate. Affiliate login lewat tab Dashboard affiliate. Untuk mengganti password, tekan Edit dan isi password baru.</div></div><button id="addAffiliate">+ Tambah affiliate</button></div><div class="commission-box" style="margin:12px 0"><strong>Link login affiliate</strong><div class="muted">Bagikan link ini ke semua affiliate. Halaman yang terbuka hanya dashboard affiliate. Berikan juga username dan password masing-masing.</div><div class="inline" style="margin-top:8px"><input id="affLoginLink" readonly value="${esc(affLoginLink())}" style="flex:1;min-width:180px;padding:10px;border:1px solid var(--line);border-radius:9px"><button id="copyAffLogin">Salin link</button></div></div><div class="toolbar"><input id="affiliateSearch" placeholder="Cari nama, email, kode..."><select id="affiliateStatusFilter"><option value="">Semua status</option><option value="active">Aktif</option><option value="pending">Menunggu</option><option value="expired">Kedaluwarsa</option><option value="disabled">Dinonaktifkan</option><option value="deleted">Dihapus</option></select></div><div id="affiliateAdminList"></div>`;
 const draw=()=>{const q=$('affiliateSearch').value.toLowerCase(),f=$('affiliateStatusFilter').value;const list=db.affiliates.filter(a=>[a.name,a.username,a.code].join(' ').toLowerCase().includes(q)&&(!f||activeStatus(a)===f));$('affiliateAdminList').innerHTML=list.length?list.map(a=>`<div class="affiliate-card"><div class="avatar">${esc(a.name.slice(0,1).toUpperCase())}</div><div class="grow"><strong>${esc(a.name)} · ${esc(a.code)}</strong><small>Username: <b>${esc(a.username||'-')}</b> · Mulai: ${esc(a.startDate||'-')} · Berakhir: ${esc(a.endDate||'-')}</small><div style="margin-top:5px">${badge(activeStatus(a))} <span class="badge blue">Komisi: ${esc(affiliateCommLabel(a))}</span> <span class="badge ${a.userId?'green':'amber'}">${a.userId?'Akun login aktif':'Belum ada akun login'}</span></div></div><div class="actions">${activeStatus(a)==='pending'?`<button class="success" data-approve="${a.id}">Setujui</button>`:''}${activeStatus(a)!=='deleted'?`<button class="success" data-editaffiliate="${a.id}">Atur komisi</button><button class="secondary" data-editaffiliate="${a.id}">Edit</button><button class="secondary" data-copylogin="${a.id}">Salin info login</button><button class="secondary" data-toggle="${a.id}">${a.status==='disabled'?'Aktifkan':'Nonaktifkan'}</button><button class="danger" data-deleteaffiliate="${a.id}">Hapus</button>`:''}</div></div>`).join(''):'<div class="empty">Tidak ada affiliate untuk filter ini.</div>';
 const L=$('affiliateAdminList');
 L.querySelectorAll('[data-approve]').forEach(b=>b.onclick=async()=>{const a=getAffiliate(b.dataset.approve);const {error}=await sb.from('affiliates').update({status:'active',start_date:today(),end_date:plusMonths(today(),6)}).eq('id',a.id);if(error)return alert(error.message);await adminLog('Affiliate disetujui',a.name);await refresh()});
 L.querySelectorAll('[data-editaffiliate]').forEach(b=>b.onclick=()=>openAffiliateForm(b.dataset.editaffiliate));
 L.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=async()=>{const a=getAffiliate(b.dataset.toggle);if(!a)return;const upd={status:a.status==='disabled'?'active':'disabled'};if(upd.status==='active'&&(!a.endDate||a.endDate<today())){upd.start_date=today();upd.end_date=plusMonths(today(),6)}const {error}=await sb.from('affiliates').update(upd).eq('id',a.id);if(error)return alert(error.message);await adminLog('Status affiliate diubah',a.name+' → '+upd.status);await refresh()});
 L.querySelectorAll('[data-copylogin]').forEach(b=>b.onclick=()=>{const x=getAffiliate(b.dataset.copylogin);if(x)copyText('Login dashboard affiliate KABAURIA:\n'+affLoginLink()+'\nUsername: '+x.username+'\nPassword: (dari admin)\nLink referral Anda: '+baseUrl()+'?ref='+x.code,'Info login disalin. Tambahkan password lalu kirim ke affiliate.')});
 L.querySelectorAll('[data-deleteaffiliate]').forEach(b=>b.onclick=()=>deleteAffiliate(b.dataset.deleteaffiliate));
 };
 $('addAffiliate').onclick=()=>openAffiliateForm();$('copyAffLogin').onclick=()=>copyText(affLoginLink(),'Link login affiliate disalin.');$('affiliateSearch').addEventListener('input',draw);$('affiliateStatusFilter').addEventListener('change',draw);draw();
}
function openAffiliateForm(id=''){const a=id?getAffiliate(id):null;$('affiliateForm').reset();$('aId').value=a?.id||'';$('affiliateModalTitle').textContent=a?'Edit affiliate':'Tambah affiliate';$('aName').value=a?.name||'';$('aEmail').value=a?.username||'';$('aEmail').readOnly=!!a;$('aEmail').closest('.field').querySelector('label').innerHTML=a?'Username login <span class="muted">(tidak bisa diubah setelah dibuat)</span>':'Username login * <span class="muted">(huruf kecil/angka, tanpa spasi)</span>';$('aPass').value='';$('aPass').required=!a;$('aPass').placeholder=a?'Kosongkan jika tidak diganti':'min. 6 karakter';$('aCode').value=a?.code||'KBR'+Math.random().toString(36).slice(2,6).toUpperCase();$('aStatus').value=a?.status||'active';$('aStart').value=a?.startDate||today();$('aEnd').value=a?.endDate||plusMonths($('aStart').value,6);$('aCommMode').value=a?.commissionMode||'default';$('aCommValue').value=a?.commissionValue||0;syncCommInput();$('affiliateFormStatus').textContent='';$('affiliateModal').classList.add('show')}
function syncCommInput(){const d=$('aCommMode').value==='default';$('aCommValue').disabled=d;if(d)$('aCommValue').value=0}
$('aCommMode').addEventListener('change',syncCommInput);
$('setSixMonths').onclick=()=>{$('aEnd').value=plusMonths($('aStart').value||today(),6)};
$('aStart').addEventListener('change',()=>{if(!$('aId').value)$('aEnd').value=plusMonths($('aStart').value,6)});
$('affiliateForm').addEventListener('submit',async e=>{e.preventDefault();const st=$('affiliateFormStatus');st.style.color='var(--red)';
 const id=$('aId').value,name=$('aName').value.trim(),username=$('aEmail').value.trim().toLowerCase(),code=$('aCode').value.trim().toUpperCase(),pass=$('aPass').value;
 if(!id&&!/^[a-z0-9._-]{3,30}$/.test(username))return st.textContent='Username 3-30 karakter: huruf kecil, angka, titik, strip, atau garis bawah (tanpa spasi).';
 if(db.affiliates.some(a=>a.code.toUpperCase()===code&&a.id!==id&&!a.deletedAt))return st.textContent='Kode referral sudah digunakan.';
 if(!id&&db.affiliates.some(a=>(a.username||'')===username))return st.textContent='Username sudah dipakai.';
 if(!id&&pass.length<6)return st.textContent='Password minimal 6 karakter.';
 if(id&&pass&&pass.length<6)return st.textContent='Password baru minimal 6 karakter.';
 const mode=$('aCommMode').value;const val=mode==='default'?0:Math.max(0,Number($('aCommValue').value)||0);if(mode==='percent'&&val>100)return st.textContent='Persentase komisi maksimal 100%.';
 const row={name,code,status:$('aStatus').value,start_date:$('aStart').value,end_date:$('aEnd').value,commission_mode:mode,commission_value:val};
 const btn=$('affiliateForm').querySelector('button[type=submit]');btn.disabled=true;st.style.color='var(--green)';st.textContent='Menyimpan...';
 try{
  if(id){const {error}=await sb.from('affiliates').update(row).eq('id',id);if(error)throw error;
   if(pass){const a=getAffiliate(id);if(!a||!a.userId)throw new Error('Affiliate ini belum punya akun login.');const r=await sb.rpc('admin_set_affiliate_password',{p_aff:id,p_password:pass});if(r.error)throw r.error}
   await adminLog('Affiliate diperbarui'+(pass?' (password diganti)':''),name+' ('+code+')')}
  else{
   const email=userToEmail(username);
   const tmp=window.supabase.createClient(CFG_URL,CFG_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   const {data,error}=await tmp.auth.signUp({email,password:pass});
   if(error)throw new Error(/registered|already/i.test(error.message)?'Username sudah dipakai.':error.message);
   if(!data.user||(data.user.identities&&data.user.identities.length===0))throw new Error('Username sudah dipakai.');
   const ins=await sb.from('affiliates').insert({...row,user_id:data.user.id,email,username});
   if(ins.error)throw new Error(ins.error.code==='23505'?'Kode atau username sudah digunakan.':ins.error.message);
   await adminLog('Affiliate dibuat',name+' ('+username+', '+code+')');
   if(!data.session)alert('Akun dibuat, tetapi Supabase masih meminta konfirmasi email sehingga affiliate belum bisa login. Matikan "Confirm email" di Supabase: Authentication > Sign In / Providers > Email (lihat README).')}
  $('affiliateModal').classList.remove('show');await refresh()}
 catch(err){st.style.color='var(--red)';st.textContent=err.message||String(err)}finally{btn.disabled=false}});
async function deleteAffiliate(id){const a=getAffiliate(id);if(!a)return;if(!confirm('Hapus affiliate '+a.name+'? Akun akan diarsipkan, transaksi dan riwayat komisi tetap disimpan.'))return;const {error}=await sb.from('affiliates').update({status:'deleted',deleted_at:new Date().toISOString(),code:'ARCHIVED-'+a.code+'-'+Date.now().toString().slice(-4)}).eq('id',id);if(error)return alert(error.message);await adminLog('Affiliate dihapus/diarsipkan',a.name);await refresh()}

/* --- Pesanan --- */
const ORDER_ACTS=[['awaiting_payment',o=>'Menunggu konfirmasi'],['ready',o=>'Pesanan ready'],['paid',o=>'Dibayar'],['completed',o=>'Pesanan diterima (komisi masuk)'],['cancelled',o=>'Dibatalkan'],['delete',o=>'Hapus pesanan (permanen)']];
const ORDER_ACT_INFO={awaiting_payment:'Stok dikembalikan jika sudah berkurang, dan komisi affiliate dibatalkan jika sudah masuk.',ready:'Stok sudah dikurangi otomatis saat pelanggan memesan. Komisi affiliate belum masuk.',paid:'Stok tetap ditahan sejak pesanan dibuat. Komisi affiliate belum masuk.',completed:'Stok tetap ditahan, dan komisi affiliate masuk sesuai mekanisme yang berlaku.',cancelled:'Stok yang sudah dikurangi saat pemesanan dikembalikan. Komisi mengikuti mekanisme pembatalan yang berlaku.',delete:'PESANAN DIHAPUS PERMANEN dari riwayat. Stok dikembalikan jika sudah berkurang, dan komisi pesanan ini ikut terhapus. Tidak bisa dibatalkan.'};
/* ---------- Ulasan pelanggan ---------- */
const fmtDate=d=>new Date(d).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'});
function renderReviews(){const box=$('reviewsBox');if(!box)return;const L=db.reviews.filter(r=>r.status==='approved');
 box.innerHTML=`<div class="rev-wrap"><div class="rev-head"><div><h3>Ulasan pelanggan</h3><div class="muted">Cerita dari pelanggan KABAURIA.</div></div><button type="button" id="openReview" class="secondary">✍️ Tulis ulasan</button></div>${L.length?`<div class="rev-grid">${L.map(r=>`<article class="rev-card">${r.photo_url?`<img data-zoom="${esc(r.photo_url)}" ${thAttr(r.photo_url)} alt="Foto ulasan ${esc(r.name)}" loading="lazy" decoding="async">`:''}<div class="rb"><b>${esc(r.name)}</b>${r.body?`<p>${esc(r.body)}</p>`:''}<small>${fmtDate(r.created_at)}</small></div></article>`).join('')}</div>`:'<div class="empty" style="margin-top:12px">Belum ada ulasan. Jadilah yang pertama!</div>'}</div>`;
 $('openReview').onclick=()=>{$('rvStatus').textContent='';$('reviewModal').classList.add('show')}}
function bindReviewForm(){const f=$('reviewForm');if(!f)return;$('rvPhoto').addEventListener('change',e=>{const file=e.target.files[0];$('rvPrev').innerHTML=file?'<div class="pimg"><img src="'+URL.createObjectURL(file)+'" alt=""></div>':''});
 f.addEventListener('submit',async e=>{e.preventDefault();const st=$('rvStatus');st.style.color='var(--red)';const name=$('rvName').value.trim(),body=$('rvBody').value.trim(),file=$('rvPhoto').files[0];
  if(name.length<2){st.textContent='Isi nama Anda.';return}if(!body&&!file){st.textContent='Tulis ulasan atau tambahkan foto.';return}
  try{const last=Number(localStorage.getItem('kabauria_rev_t')||0);if(Date.now()-last<60000){st.textContent='Mohon tunggu semenit sebelum mengirim ulasan lagi.';return}}catch(_){}
  const btn=$('rvSubmit');btn.disabled=true;st.style.color='var(--muted,#666)';st.textContent='Mengirim...';
  try{let url=null;if(file)url=await uploadWithThumb(await compressImage(file,1200),'reviews');const {error}=await sb.rpc('submit_review',{p_name:name,p_body:body,p_photo_url:url});if(error)throw error;
   try{localStorage.setItem('kabauria_rev_t',String(Date.now()))}catch(_){}f.reset();$('rvPrev').innerHTML='';st.style.color='var(--green,#1f7a45)';st.textContent='Terima kasih atas ulasan anda!';setTimeout(()=>{$('reviewModal').classList.remove('show');st.textContent=''},1800)}
  catch(err){st.style.color='var(--red)';st.textContent=/submit_review|schema cache|function/i.test(err.message||'')?'Fitur ulasan belum aktif. Admin perlu menjalankan update_reviews.sql di Supabase.':(err.message||'Gagal mengirim ulasan.')}finally{btn.disabled=false}})}
function bindReviewEdit(){const f=$('reviewEditForm');if(!f)return;f.addEventListener('submit',async e=>{e.preventDefault();const st=$('reStatus');st.style.color='var(--red)';const r=db.reviews.find(x=>x.id===$('reId').value);if(!r)return;const name=$('reName').value.trim(),body=$('reBody').value.trim(),file=$('rePhoto').files[0],del=$('reDelPhoto').checked;
  if(name.length<2){st.textContent='Nama minimal 2 karakter.';return}let photo=del?null:r.photo_url;if(file)photo=null;if(!body&&!photo&&!file){st.textContent='Isi ulasan atau pertahankan foto.';return}
  const btn=$('reSave');btn.disabled=true;st.style.color='var(--muted,#666)';st.textContent='Menyimpan...';
  try{let url=photo;if(file)url=await uploadWithThumb(await compressImage(file,1200),'reviews');const {error}=await sb.from('reviews').update({name,body,photo_url:url||null}).eq('id',r.id);if(error)throw error;
   if(r.photo_url&&r.photo_url!==url){const p=assetPathOf(r.photo_url);if(p){try{await sb.storage.from('media').remove([p])}catch(_){}}}
   await adminLog('Ulasan diedit',name);$('reviewEditModal').classList.remove('show');await refresh()}
  catch(err){st.style.color='var(--red)';st.textContent=err.message||'Gagal menyimpan.'}finally{btn.disabled=false}})}
function renderReviewsAdmin(root){const L=db.reviews,pend=L.filter(r=>r.status!=='approved').length;
 root.innerHTML=`<div class="panel-head"><div><h3>Ulasan pelanggan</h3><div class="muted">Ulasan baru berstatus Menunggu. Hanya ulasan yang disetujui tampil di halaman penjualan.</div></div><span class="badge">${pend} menunggu · ${L.length-pend} tampil</span></div>${L.length?L.map(r=>`<div class="rev-adm">${r.photo_url?`<img data-zoom="${esc(r.photo_url)}" src="${esc(r.photo_url)}" alt="">`:'<div class="ph">Tanpa foto</div>'}<div><b>${esc(r.name)}</b> <span class="badge ${r.status==='approved'?'green':'amber'}">${r.status==='approved'?'Tampil':'Menunggu'}</span><div class="muted">${fmtDate(r.created_at)}</div>${r.body?`<div style="margin:6px 0;white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.body)}</div>`:''}<div class="actions">${r.status==='approved'?`<button class="secondary" data-revset="${r.id}" data-to="pending">Sembunyikan</button>`:`<button class="success" data-revset="${r.id}" data-to="approved">Setujui</button>`}<button class="secondary" data-revedit="${r.id}">Edit</button><button class="danger" data-revdel="${r.id}">Hapus</button></div></div></div>`).join(''):'<div class="empty">Belum ada ulasan.</div>'}`;
 root.querySelectorAll('[data-revset]').forEach(b=>b.onclick=async()=>{const r=db.reviews.find(x=>x.id===b.dataset.revset);const {error}=await sb.from('reviews').update({status:b.dataset.to}).eq('id',b.dataset.revset);if(error){alert(error.message);return}await adminLog(b.dataset.to==='approved'?'Ulasan disetujui':'Ulasan disembunyikan',r?r.name:'');await refresh()});
 root.querySelectorAll('[data-revedit]').forEach(b=>b.onclick=()=>{const r=db.reviews.find(x=>x.id===b.dataset.revedit);if(!r)return;$('reId').value=r.id;$('reName').value=r.name;$('reBody').value=r.body||'';$('rePhoto').value='';$('reDelPhoto').checked=false;$('reStatus').textContent='';$('rePrev').innerHTML=r.photo_url?'<div class="pimg"><img src="'+esc(r.photo_url)+'" alt=""></div>':'<div class="muted">Tanpa foto.</div>';$('reviewEditModal').classList.add('show')});
 root.querySelectorAll('[data-revdel]').forEach(b=>b.onclick=async()=>{const r=db.reviews.find(x=>x.id===b.dataset.revdel);if(!r||!confirm('Hapus ulasan dari '+r.name+'? Tidak bisa dibatalkan.'))return;const {error}=await sb.from('reviews').delete().eq('id',r.id);if(error){alert(error.message);return}const p=assetPathOf(r.photo_url||'');if(p){try{await sb.storage.from('media').remove([p])}catch(_){}}await adminLog('Ulasan dihapus',r.name);await refresh()})}
function renderOrdersAdmin(root){root.innerHTML=`<div class="panel-head"><div><h3>Pesanan pelanggan</h3><div class="muted">Pembayaran dikonfirmasi manual. Stok otomatis berkurang saat pelanggan memesan. Urutan status: Menunggu konfirmasi → Pesanan ready → Dibayar → Pesanan diterima (komisi masuk). Dibatalkan mengembalikan stok. Admin bebas mengganti status kapan saja.</div></div><span class="badge">${db.orders.length} pesanan</span></div>${db.orders.length?`<div class="table-wrap"><table><thead><tr><th>Pesanan</th><th>Pelanggan</th><th>Produk</th><th>Total</th><th>Sumber / bayar</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${db.orders.map(o=>{const a=getAffiliate(o.affiliateId);const cb=getAffiliate(o.claimedBy);return `<tr><td><strong>${esc(o.orderNo)}</strong><br><span class="muted">${new Date(o.createdAt).toLocaleString('id-ID')}</span></td><td>${esc(o.customerName)}<br><span class="muted">📞 ${esc(o.phone||'-')}</span><br><span class="muted">📍 ${esc(o.address||'-')}</span><br><span class="muted">${esc(o.note||'Tanpa catatan')}</span></td><td><div class="rowline" style="flex-wrap:nowrap;gap:8px">${orderThumb(o)}<div>${esc(o.productName)}<br><span class="muted">${esc(itemsText(o))}</span></div></div></td><td>${money(o.total)}</td><td>${o.source==='admin'?'<span class="badge green">Link admin</span>':a?esc(a.name)+' ('+esc(a.code)+')':o.affiliateCode?esc(o.affiliateCode):'Tanpa referral'}<br>${['awaiting_payment','payment_claimed','ready','paid'].includes(o.status)?`<span class="muted">Bayar:</span> <select data-paymethod="${o.id}" style="padding:4px 6px;border:1px solid var(--line);border-radius:8px">${['qris','transfer','cash','cod'].filter(k=>k===o.paymentMethod||db.settings.payments[k]?.enabled).map(k=>`<option value="${k}" ${k===o.paymentMethod?'selected':''}>${payLabel(k)}</option>`).join('')}</select>`:`<span class="muted">Bayar: ${payLabel(o.paymentMethod)}</span>`}</td><td>${badge(o.status)}${o.status==='payment_claimed'?'<br><small class="muted">Dikonfirmasi affiliate '+esc(cb?.name||'')+'</small>':''}${o.stockDeducted?'<br><small class="muted">Stok dipotong</small>':''}${['ready','paid'].includes(o.status)&&o.affiliateId?'<br><small class="muted">Komisi masuk setelah pesanan diterima</small>':''}${o.status==='completed'&&o.receivedAt?'<br><small class="muted">Diterima '+new Date(o.receivedAt).toLocaleDateString('id-ID')+'</small>':''}${o.adminNote?'<br><small class="muted">'+esc(o.adminNote)+'</small>':''}</td><td><select data-setstatus="${o.id}" style="padding:6px 8px;border:1px solid var(--line);border-radius:8px;max-width:210px"><option value="">Pilih aksi…</option>${ORDER_ACTS.filter(x=>x[0]!==o.status).map(x=>`<option value="${x[0]}">${x[1](o)}</option>`).join('')}</select>${o.status==='payment_claimed'?`<div class="actions" style="margin-top:6px"><button class="secondary" data-rejectclaim="${o.id}">Tolak klaim</button></div>`:''}</div></td></tr>`}).join('')}</tbody></table></div>`:'<div class="empty">Belum ada pesanan. Buat pesanan dari katalog untuk mencoba alur.</div>'}`;
 const ord=id=>db.orders.find(x=>x.id===id);
 root.querySelectorAll('[data-paymethod]').forEach(s=>s.onchange=async()=>{const o=ord(s.dataset.paymethod);if(!o)return;if(!confirm('Ubah metode pembayaran '+o.orderNo+' dari '+payLabel(o.paymentMethod)+' ke '+payLabel(s.value)+'?')){s.value=o.paymentMethod;return}const {error}=await sb.from('orders').update({payment_method:s.value}).eq('id',o.id);if(error){alert(error.message);s.value=o.paymentMethod;return}await adminLog('Metode pembayaran diubah (admin)',o.orderNo+' → '+s.value);await refresh()});
 root.querySelectorAll('[data-setstatus]').forEach(s=>s.onchange=async()=>{const o=ord(s.dataset.setstatus),to=s.value;if(!o||!to)return;const act=ORDER_ACTS.find(x=>x[0]===to);if(!confirm('Ubah status '+o.orderNo+' menjadi "'+act[1](o)+'"?\n\n'+ORDER_ACT_INFO[to])){s.value='';return}const r=to==='delete'?await call('admin_delete_order',{p_order_id:o.id}):await call('admin_set_order_status',{p_order_id:o.id,p_status:to});if(!r.ok)s.value=''});
 root.querySelectorAll('[data-confirm]').forEach(b=>b.onclick=async()=>{const r=await call('admin_confirm_payment',{p_order_id:b.dataset.confirm});if(r.ok&&r.data==='stock_issue')alert('Stok tidak mencukupi. Konfirmasi ditolak dan pesanan ditandai untuk penyelesaian admin. Refund mungkin diperlukan.')});
 root.querySelectorAll('[data-rejectclaim]').forEach(b=>b.onclick=()=>{const r=prompt('Alasan menolak klaim pembayaran:','Pembayaran belum diterima');if(r===null)return;call('admin_reject_claim',{p_order_id:b.dataset.rejectclaim,p_reason:r})});
 root.querySelectorAll('[data-cancelorder]').forEach(b=>b.onclick=()=>{const o=ord(b.dataset.cancelorder);if(o&&confirm('Batalkan pesanan '+o.orderNo+'?'))call('admin_cancel_order',{p_order_id:o.id})});
 root.querySelectorAll('[data-refund]').forEach(b=>b.onclick=()=>call('admin_mark_refund_done',{p_order_id:b.dataset.refund}));
 root.querySelectorAll('[data-finish]').forEach(b=>b.onclick=()=>{const o=ord(b.dataset.finish);if(o&&confirm('Tandai paket pesanan '+o.orderNo+' sudah DITERIMA pelanggan?'+(o.affiliateId?' Komisi affiliate akan masuk (menunggu persetujuan).':'')))call('admin_complete_order',{p_order_id:o.id})});
}

/* --- Komisi & transfer --- */
function balancePanelHtml(){const rows=db.affiliates.filter(a=>activeStatus(a)!=='deleted').map(a=>({a,b:affBalance(a.id)}));
 return `<div class="panel"><div class="panel-head"><div><h3>Saldo affiliate &amp; transfer</h3><div class="muted">Admin bebas menentukan nominal transfer per affiliate, selama tidak melebihi saldo (komisi disetujui dikurangi koreksi). Nominal dialokasikan ke komisi tertua lebih dulu. Jika saldo minus karena retur, selisihnya otomatis dipotong dari komisi berikutnya.</div></div></div>${rows.length?`<div class="table-wrap"><table><thead><tr><th>Affiliate</th><th>Menunggu persetujuan</th><th>Disetujui</th><th>Koreksi retur</th><th>Saldo bersih</th><th>Sudah dibayar</th><th>Aksi</th></tr></thead><tbody>${rows.map(({a,b})=>`<tr><td><strong>${esc(a.name)}</strong><br><span class="muted">${esc(a.code)}</span></td><td>${money(b.pending)}</td><td>${money(b.ready)}</td><td>${b.debt?money(b.debt):'-'}</td><td><b style="${b.net<0?'color:#b3261e':''}">${moneySigned(b.net)}</b>${b.net<0?'<br><small class="muted">Minus: dipotong dari komisi berikutnya</small>':''}</td><td>${money(b.paid)}</td><td><div class="actions"><button data-transfer="${a.id}" ${b.balance>0?'':'disabled'}>Transfer</button><button class="secondary" data-adjust="${a.id}">Potong / tambah</button></div></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada saldo affiliate.</div>'}</div>`}
function renderCommissionsAdmin(root){const pending=db.commissions.filter(c=>c.status==='pending_review'),approved=db.commissions.filter(c=>c.status==='approved'),reversed=db.commissions.filter(c=>c.status==='reversed');root.innerHTML=`<div class="stats"><div class="stat"><div class="label">Menunggu persetujuan</div><div class="value">${money(pending.reduce((n,c)=>n+c.amount,0))}</div><div class="sub">${pending.length} komisi</div></div><div class="stat"><div class="label">Siap dibayar</div><div class="value">${money(approved.reduce((n,c)=>n+remainOf(c),0))}</div></div><div class="stat"><div class="label">Sudah dibayar</div><div class="value">${money(db.commissions.reduce((n,c)=>n+paidOf(c),0))}</div></div><div class="stat"><div class="label">Koreksi tercatat</div><div class="value">${money(reversed.reduce((n,c)=>n+(Number(c.correctionOutstanding)||0),0))}</div></div></div>${balancePanelHtml()}<div class="panel-head"><div><h3>Komisi affiliate</h3><div class="muted">Admin menyetujui komisi manual dan menandai transfer setelah benar-benar dibayar.</div></div></div>${db.commissions.length?`<div class="table-wrap"><table><thead><tr><th>Affiliate</th><th>Pesanan</th><th>Komisi</th><th>Status</th><th>Catatan</th><th>Aksi</th></tr></thead><tbody>${db.commissions.map(c=>{const a=getAffiliate(c.affiliateId);return `<tr><td>${esc(a?.name||'Affiliate diarsipkan')}<br><span class="muted">${esc(a?.code||'')}</span></td><td>${esc(c.orderNo||'-')}</td><td>${money(c.amount)}</td><td>${badge(c.status)}</td><td>${esc(c.note||'')}${c.status==='reversed'&&c.correctionOutstanding>0?'<br><span class="muted">Koreksi belum terpotong '+money(c.correctionOutstanding)+'</span>':''}${c.status==='approved'&&paidOf(c)>0?'<br><span class="muted">Terbayar '+money(paidOf(c))+' dari '+money(c.amount)+'</span>':''}</td><td><div class="actions">${c.status==='pending_review'?`<button class="success" data-approvecom="${c.id}">Setujui</button><button class="danger" data-rejectcom="${c.id}">Tolak</button>`:''}</div></td></tr>`}).join('')}</tbody></table></div>`:'<div class="empty">Belum ada komisi. Komisi tertunda muncul setelah admin menandai pesanan beratribusi affiliate sebagai paket diterima.</div>'}`;
 root.querySelectorAll('[data-approvecom]').forEach(b=>b.onclick=()=>call('admin_set_commission',{p_commission_id:b.dataset.approvecom,p_approve:true,p_reason:''}));
 root.querySelectorAll('[data-rejectcom]').forEach(b=>b.onclick=()=>{const r=prompt('Alasan penolakan komisi:','Pesanan tidak memenuhi syarat');if(r===null)return;call('admin_set_commission',{p_commission_id:b.dataset.rejectcom,p_approve:false,p_reason:r})});
 root.querySelectorAll('[data-transfer]').forEach(b=>b.onclick=()=>openPayout(b.dataset.transfer));
 root.querySelectorAll('[data-adjust]').forEach(b=>b.onclick=()=>openAdjust(b.dataset.adjust));
}

/* --- Penyesuaian komisi manual (potong / tambah) --- */
function openAdjust(id){const a=getAffiliate(id);if(!a)return;const b=affBalance(id);$('adAff').value=id;$('adAmount').value='';$('adNote').value='';$('adStatus').textContent='';document.querySelector('input[name=adType][value=cut]').checked=true;
 $('adSummary').innerHTML='<strong>'+esc(a.name)+' · '+esc(a.code)+'</strong><div class="muted" style="margin-top:4px">Komisi disetujui '+money(b.ready)+(b.debt?' − koreksi '+money(b.debt):'')+'</div><div class="muted">Saldo bersih saat ini</div><div class="big" style="'+(b.net<0?'color:#b3261e':'')+'">'+moneySigned(b.net)+'</div>';$('adjustModal').classList.add('show')}
$('adjustForm').addEventListener('submit',async e=>{e.preventDefault();const st=$('adStatus');st.style.color='var(--red)';const id=$('adAff').value,a=getAffiliate(id),type=document.querySelector('input[name=adType]:checked').value,x=Math.round(Number($('adAmount').value)||0),note=$('adNote').value.trim();
 if(!a)return;if(x<=0){st.textContent='Nominal harus lebih dari 0.';return}if(!note){st.textContent='Isi alasan penyesuaian.';return}
 const b=affBalance(id),after=type==='cut'?b.net-x:b.net+x;
 if(!confirm((type==='cut'?'Potong komisi ':'Tambah komisi ')+a.name+' sebesar '+money(x)+'?\nSaldo bersih: '+moneySigned(b.net)+' → '+moneySigned(after)+(after<0?'\nSaldo minus akan dipotong dari komisi berikutnya.':'')))return;
 const row=type==='cut'?{affiliate_id:id,amount:0,paid_amount:0,correction_outstanding:x,status:'reversed',note:'Potongan manual '+money(x)+': '+note}:{affiliate_id:id,amount:x,paid_amount:0,correction_outstanding:0,status:'approved',note:'Penambahan manual '+money(x)+': '+note};
 const btn=$('adjustForm').querySelector('button[type=submit]');btn.disabled=true;st.style.color='var(--green)';st.textContent='Menyimpan...';
 const {error}=await sb.from('commissions').insert(row);btn.disabled=false;if(error){st.style.color='var(--red)';st.textContent='Gagal: '+error.message;return}
 await adminLog(type==='cut'?'Komisi dipotong manual':'Komisi ditambah manual',a.name+' '+money(x)+' - '+note);$('adjustModal').classList.remove('show');await refresh()});
function openPayout(id){const a=getAffiliate(id);if(!a)return;const b=affBalance(id);if(b.balance<=0)return;$('poAff').value=id;$('poNote').value='';$('poAmount').max=b.balance;$('poAmount').value=b.balance;$('poStatus').textContent='';
 $('poSummary').innerHTML=`<strong>${esc(a.name)} · ${esc(a.code)}</strong><div class="muted" style="margin-top:4px">Komisi disetujui ${money(b.ready)}${b.debt?' − koreksi '+money(b.debt):''}</div><div class="muted">Saldo bisa ditransfer</div><div class="big">${money(b.balance)}</div>`;$('payoutModal').classList.add('show')}
$('poAll').onclick=()=>{$('poAmount').value=affBalance($('poAff').value).balance};
$('poHalf').onclick=()=>{$('poAmount').value=Math.floor(affBalance($('poAff').value).balance/2)};
$('payoutForm').addEventListener('submit',async e=>{e.preventDefault();const id=$('poAff').value,b=affBalance(id),x=Math.round(Number($('poAmount').value)||0);if(x<=0){$('poStatus').textContent='Nominal harus lebih dari 0.';return}if(x>b.balance){$('poStatus').textContent='Nominal melebihi saldo ('+money(b.balance)+').';return}
 if(!confirm('Tandai transfer '+money(x)+' ke '+(getAffiliate(id)?.name||'affiliate')+' sebagai sudah dibayar?'+(b.debt?' Koreksi '+money(b.debt)+' akan dipotong dari saldo.':'')+' Pastikan transfer aktual sudah dilakukan.'))return;
 const r=await call('admin_payout',{p_aff:id,p_amount:x,p_note:$('poNote').value.trim()});if(r.ok)$('payoutModal').classList.remove('show')});

/* --- Pembayaran --- */
function renderPaymentsAdmin(root){const P=db.settings.payments;let img=P.qris.image||'';
 const prev=()=>{$('pqPrev').innerHTML=img?`<img src="${esc(img)}" alt="QRIS" style="width:220px;border:1px solid var(--line);border-radius:10px"><br><button type="button" class="danger" id="pqDel" style="margin-top:8px">Hapus gambar</button>`:'<div class="muted">Belum ada gambar QRIS.</div>';if($('pqDel'))$('pqDel').onclick=()=>{img='';prev()}};
 root.innerHTML=`<div class="panel-head"><div><h3>Metode pembayaran</h3><div class="muted">Aktifkan metode yang boleh dipilih pelanggan.</div></div></div>
 <div class="panel"><label class="payopt"><input type="checkbox" id="pqOn"> <b>QRIS</b></label><div class="field"><label>Gambar QRIS (unggah dari perangkat)</label><input type="file" id="pqFile" accept="image/*"></div><div id="pqPrev" style="margin-top:10px"></div></div>
 <div class="panel"><label class="payopt"><input type="checkbox" id="ptOn"> <b>Transfer bank</b></label><div class="form-grid"><div class="field"><label>Nama bank</label><input id="ptBank"></div><div class="field"><label>Nomor rekening</label><input id="ptNum" inputmode="numeric"></div><div class="field full"><label>Atas nama</label><input id="ptHolder"></div></div></div>
 <div class="panel"><label class="payopt"><input type="checkbox" id="pcOn"> <b>Tunai</b></label><div class="field"><label>Keterangan untuk pelanggan</label><textarea id="pcNote"></textarea></div></div>
 <div class="panel"><label class="payopt"><input type="checkbox" id="pdOn"> <b>COD (bayar di tempat)</b></label><div class="field"><label>Keterangan untuk pelanggan (mis. area COD)</label><textarea id="pdNote"></textarea></div></div>
 <button id="paySave">Simpan metode pembayaran</button> <span id="paySt" class="status"></span>`;
 $('pqOn').checked=P.qris.enabled;$('ptOn').checked=P.transfer.enabled;$('pcOn').checked=P.cash.enabled;$('pdOn').checked=!!P.cod.enabled;$('pdNote').value=P.cod.note||COD_NOTE;$('ptBank').value=P.transfer.bank||'';$('ptNum').value=P.transfer.number||'';$('ptHolder').value=P.transfer.holder||'';$('pcNote').value=P.cash.note||'';prev();
 $('pqFile').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;if(!f.type.startsWith('image/'))return alert('Pilih file gambar.');try{img=await compressImage(f);prev()}catch(err){alert('Gagal memproses gambar.')}});
 $('paySave').onclick=async()=>{const st=$('paySt');st.style.color='var(--red)';const t={enabled:$('ptOn').checked,bank:$('ptBank').value.trim(),number:$('ptNum').value.trim(),holder:$('ptHolder').value.trim()};if(t.enabled&&!t.number){st.textContent='Isi nomor rekening untuk mengaktifkan transfer.';return}if($('pqOn').checked&&!img){st.textContent='Unggah gambar QRIS untuk mengaktifkan QRIS.';return}
  $('paySave').disabled=true;st.style.color='var(--green)';st.textContent='Menyimpan...';
  try{let qimg=img;if(qimg.startsWith('data:'))qimg=await uploadImage(qimg,'qris');const payments={qris:{enabled:$('pqOn').checked,image:qimg},transfer:t,cash:{enabled:$('pcOn').checked,note:$('pcNote').value.trim()},cod:{enabled:$('pdOn').checked,note:$('pdNote').value.trim()}};const {error}=await sb.from('settings').update({payments}).eq('id',1);if(error)throw error;await adminLog('Metode pembayaran diperbarui','QRIS / transfer / tunai');await refresh();setTimeout(()=>{if($('paySt')){$('paySt').style.color='var(--green)';$('paySt').textContent='Tersimpan.'}},0)}
  catch(err){st.style.color='var(--red)';st.textContent='Gagal: '+(err.message||err)}finally{if($('paySave'))$('paySave').disabled=false}}}

/* --- Link penjualan admin --- */
function renderSalesLinkAdmin(root){const url=baseUrl()+'?sales=admin',list=db.orders.filter(o=>o.source==='admin'),tot=list.filter(o=>['ready','paid','completed'].includes(o.status)).reduce((n,o)=>n+o.total,0);
 root.innerHTML=`<div class="panel-head"><div><h3>Link penjualan admin</h3><div class="muted">Bagikan link ini untuk penjualan oleh admin sendiri. Pesanan lewat link ini ditandai "Link admin" dan tidak menghasilkan komisi affiliate.</div></div></div><div class="inline"><input id="admLink" readonly value="${esc(url)}" style="flex:1;min-width:180px;padding:10px;border:1px solid var(--line);border-radius:9px"><button id="admCopy">Salin link</button></div><div class="stats" style="margin-top:16px"><div class="stat"><div class="label">Pesanan via link admin</div><div class="value">${list.length}</div></div><div class="stat"><div class="label">Sudah dibayar</div><div class="value">${money(tot)}</div></div></div>${list.length?`<div class="table-wrap"><table><thead><tr><th>Pesanan</th><th>Pelanggan</th><th>Total</th><th>Bayar</th><th>Status</th></tr></thead><tbody>${list.map(o=>`<tr><td><div class="rowline" style="flex-wrap:nowrap;gap:8px">${orderThumb(o,40)}<div>${esc(o.orderNo)}<br><span class="muted">${esc(o.productName)}</span></div></div></td><td>${esc(o.customerName)}</td><td>${money(o.total)}</td><td>${payLabel(o.paymentMethod)}</td><td>${badge(o.status)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada pesanan lewat link admin.</div>'}`;
 $('admCopy').onclick=()=>copyText(url,'Link penjualan admin disalin.')}

/* --- Pengaturan --- */
function renderSettingsAdmin(root){root.innerHTML=`<h3>Pengaturan komisi dan program</h3><div class="form-grid"><div class="field"><label>Komisi default</label><select id="sMode"><option value="fixed">Nominal tetap per pcs (Rp)</option><option value="percent">Persentase harga produk (%)</option></select></div><div class="field"><label>Nilai default</label><input id="sValue" type="number" min="0"></div><div class="field"><label>Masa aktif affiliate (bulan)</label><input type="number" value="6" readonly><div class="muted">Ditetapkan 6 bulan.</div></div><div class="field full"><label>Catatan aturan atribusi</label><input value="Sesi browser saja; tidak berlaku lintas sesi" readonly></div><div class="field full"><button id="saveSettings">Simpan pengaturan</button> <span id="settingsStatus" class="status"></span></div></div><div class="notice" style="margin-top:16px">Komisi per affiliate diatur lewat menu Affiliate → Atur komisi. Urutan prioritas: komisi khusus affiliate → komisi produk → default. Perubahan tidak mengubah komisi pesanan lama.</div>
 <div class="panel" style="margin-top:16px"><h3>Atribut kaos (maks. 3, diketik manual)</h3><div class="muted">Maksimal 3 atribut, semua diketik manual dan opsional: ketik nama atributnya, lalu pilihannya (nama, deskripsi, gambar). Saat tambah/edit produk, admin memilih satu pilihan per atribut. Tampil di jendela Pesan produk.</div><div id="attrBox"></div></div>
 <div class="panel" style="margin-top:16px"><h3>Gambar banner beranda</h3><div class="muted">Hingga 5 gambar landscape (tersusun melengkung setengah lingkaran, berputar pelan dari atas ke bawah. Setiap gambar otomatis dipotong rasio 5:3 dari titik tengah (1200x720); gambar di tengah berhenti 11 detik dengan zoom in/out). Berputar pelan dari atas ke bawah. Jika kosong, tampil kotak Selamat Datang.</div><div id="bnEditor"></div><span id="bnStatus" class="status"></span></div>
 <div class="panel" style="margin-top:16px"><h3>Thumbnail katalog (50%)</h3><div class="muted">Otomatis: foto produk/varian/banner dibuatkan versi kecil 50% untuk tampilan depan. Foto asli tetap dipakai saat diperbesar. <span id="shrinkSt" class="status"></span></div></div>
 <div class="panel" style="margin-top:16px"><h3>Ganti password admin</h3><div class="form-grid"><div class="field"><label>Password baru (min. 8 karakter)</label><input id="sNewPass" type="password" autocomplete="new-password"></div></div><button id="sPassBtn" style="margin-top:10px">Ganti password</button> <span id="sPassSt" class="status"></span></div>
 <div class="panel" style="margin-top:16px"><h3>Riwayat pembayaran komisi</h3>${db.payouts.length?`<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Affiliate</th><th>Komisi bruto</th><th>Koreksi</th><th>Ditransfer</th><th>Metode</th><th>Catatan</th></tr></thead><tbody>${db.payouts.map(p=>`<tr><td>${new Date(p.date).toLocaleString('id-ID')}</td><td>${esc(getAffiliate(p.affiliateId)?.name||'Affiliate diarsipkan')}</td><td>${money(p.amount)}</td><td>${money(p.correctionDeducted)}</td><td>${money(p.netAmount)}</td><td>${esc(p.method)}</td><td>${esc(p.note||'-')}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada catatan pembayaran komisi.</div>'}</div>`;
 bannerEditor();attrsAdmin();$('sMode').value=db.settings.commissionMode;$('sValue').value=db.settings.commissionValue;
 $('saveSettings').onclick=async()=>{const {error}=await sb.from('settings').update({commission_mode:$('sMode').value,commission_value:Math.max(0,Number($('sValue').value)||0)}).eq('id',1);if(error){$('settingsStatus').style.color='var(--red)';$('settingsStatus').textContent=error.message;return}await adminLog('Pengaturan diubah','Komisi default diperbarui');await refresh();if($('settingsStatus')){$('settingsStatus').style.color='var(--green)';$('settingsStatus').textContent='Pengaturan disimpan.'}};
 $('sPassBtn').onclick=async()=>{const pw=$('sNewPass').value,st=$('sPassSt');if(pw.length<8){st.style.color='var(--red)';st.textContent='Minimal 8 karakter.';return}const {error}=await sb.auth.updateUser({password:pw});st.style.color=error?'var(--red)':'var(--green)';st.textContent=error?error.message:'Password diganti.';if(!error)$('sNewPass').value=''}
}

/* ---------- Utilitas UI umum ---------- */
document.addEventListener('click',e=>{const z=e.target.closest&&e.target.closest('[data-zoom]');if(!z)return;$('imgBig').src=z.dataset.zoom;$('imgModal').classList.add('show')});
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).classList.remove('show')));
document.querySelectorAll('.overlay').forEach(o=>o.addEventListener('click',e=>{if(e.target===o)o.classList.remove('show')}));
window.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.overlay.show').forEach(o=>o.classList.remove('show'))});
function vGroupsHtml(p,cb){const order=[],map=Object.create(null);p.variants.forEach((x,i)=>{const g=(x.group||'').trim();if(!(g in map)){map[g]=[];order.push(g)}map[g].push(i)});const multi=order.length>1||order[0]!=='';const grid=g=>'<div class="vgrid">'+map[g].map(i=>cb(p.variants[i],i)).join('')+'</div>'+(map[g].length>6?'<div class="vhint">Geser ke samping untuk variasi lainnya ›</div>':'');if(!multi)return grid(order[0]);let act=0;try{const q=orderContext&&orderContext.qty;if(q){const f=order.findIndex(g=>map[g].some(i=>q[i]>0));if(f>=0)act=f}}catch(e){}return '<div class="vtabs">'+order.map((g,k)=>'<button type="button" class="vtab'+(k===act?' on':'')+'" data-vtab="'+k+'" data-items="'+map[g].join(',')+'">'+esc(g||'Lainnya')+'<span class="tbadge"></span></button>').join('')+'</div>'+order.map((g,k)=>'<div class="vpanel'+(k===act?' on':'')+'" data-vp="'+k+'">'+grid(g)+'</div>').join('')}
function refreshTabBadges(){document.querySelectorAll('#orderProductSummary [data-vtab]').forEach(b=>{const n=b.dataset.items.split(',').reduce((a,i)=>a+(orderContext.qty[i]||0),0);const t=b.querySelector('.tbadge');t.textContent=n;t.style.display=n?'inline-grid':'none'})}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-vtab]');if(!t)return;const box=t.closest('#orderProductSummary');if(!box)return;box.querySelectorAll('[data-vtab]').forEach(b=>b.classList.toggle('on',b===t));box.querySelectorAll('[data-vp]').forEach(d=>d.classList.toggle('on',d.dataset.vp===t.dataset.vtab));try{t.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'})}catch(_){}});

/* ---------- Referral & start ---------- */
async function processReferralQuery(){const q=new URLSearchParams(location.search);const note=t=>{const n=document.createElement('div');n.className='notice';n.innerHTML=t;document.querySelector('header').after(n)};
 if(q.get('sales')==='admin'){SS.setItem('kabauria_sales_admin','1');SS.removeItem('kabauria_referral_session');note('Anda berbelanja lewat <b>link penjualan admin</b> KABAURIA.');return}
 const ref=q.get('ref');if(!ref)return;const {data}=await sb.rpc('check_referral',{p_code:ref});
 if(data){SS.setItem('kabauria_referral_session',ref.trim().toUpperCase());SS.removeItem('kabauria_sales_admin');note('Referral aktif: <b>'+esc(ref.trim().toUpperCase())+'</b>. Berlaku pada sesi browser ini.')}}
async function init(){
 renderCatalog();applyMode();
 if(!sb){$('setupNotice').innerHTML='<div class="notice"><b>Belum tersambung ke Supabase.</b> '+esc(cfgWhy)+'</div>';renderAdmin();return}
 try{await refreshRole()}catch(e){console.error(e)}
 await refresh();
 try{await processReferralQuery()}catch(e){console.error(e)}
 /* Pulihkan subtab dari URL setelah role admin diketahui dan data selesai dimuat. */
 if(session.admin){
  const p=new URLSearchParams(location.search);
  if(p.get('view')==='admin')syncAdminTabFromUrl();
 }
}
init();
(function(){const b=document.getElementById('openTrack');if(!b)return;b.onclick=()=>{try{const l=JSON.parse(localStorage.getItem('kabauria_last_order')||'null');if(l&&!document.getElementById('tNo').value){document.getElementById('tNo').value=l.no;document.getElementById('tPhone').value=l.phone}}catch(_){}document.getElementById('trackModal').classList.add('show')};document.getElementById('trackForm').addEventListener('submit',e=>{e.preventDefault();doTrack(document.getElementById('tNo').value,document.getElementById('tPhone').value)})})();
(function(){const b=document.getElementById('openCart'),c=document.getElementById('cartBar');if(b)b.onclick=()=>openOrder(null);if(c)c.onclick=()=>openOrder(null)})();
try{bindReviewForm()}catch(_){}
try{bindReviewEdit()}catch(_){}

/* ===== Banner beranda ===== */
let bnTimer=null,bnIdx=0,bnSig='';
let bnToken=0,bnRO=null;
function renderBanner(){
 const ub=(db.banners||[]).filter(Boolean),box=$('heroBanner'),act=$('heroActions');if(!box)return;
 const sig=ub.join('|');{const bl=$('bannerLoad');if(bl)bl.hidden=!loading||!sb}
 if(!ub.length){bnToken++;clearInterval(bnTimer);bnTimer=null;bnSig='';box.hidden=true;act.hidden=true;return}
 box.hidden=false;act.hidden=true;
 if(sig===bnSig&&bnTimer)return;bnSig=sig;bnTimer=1;const my=++bnToken;
 box.style.aspectRatio='7/5';$('hbDots').innerHTML='';
 const tr=$('hbTrack'),n=ub.length,TH=38,DWELL=11000,MOVE=3200;
 tr.style.cssText='position:absolute;inset:0;display:block;transform:none;transition:none;height:auto';
 tr.innerHTML='<div class="hb-disc"></div><div class="hb-brand">KABAURIA<small>KAOS TAMBANG</small></div>'+ub.map(u=>`<div class="hb-w"><img src="${esc(u)}" alt="Banner KABAURIA" draggable="false" decoding="async"></div>`).join('');
 const items=[...tr.querySelectorAll('.hb-w')],imgs=items.map(x=>x.firstChild),disc=tr.querySelector('.hb-disc');
 items.forEach(el=>{el.style.transition='none'});
 const half=Math.floor(n/2),lo=-half-.5,hi=n-1-half+.5;
 const wrap=x=>((x-lo)%n+n)%n+lo;
 const ease=u=>u*u*u*(u*(u*6-15)+10);
 let t=0,phase='dwell',el0=performance.now(),last=el0,W=0,H=0;
 const measure=()=>{W=box.clientWidth;H=box.clientHeight;sized=false};
 let sized=false;
 const size=()=>{const w=W*.85,h=W*.51;items.forEach(el=>{el.style.width=w+'px';el.style.height=h+'px';el.style.left='0px';el.style.top='0px';el.style.willChange='transform,opacity'});const r=Math.min(H*.5,W*.46);disc.style.width=disc.style.height=(r*2)+'px';disc.style.left=(W*.5-r)+'px';disc.style.top=(H/2-r)+'px';sized=true};
 const draw=(zoomU)=>{if(!W)return;if(!sized)size();const w=W*.85,h=W*.51,Rx=W*.6,Ry=W*.38,cx=W*-.04,cy=H/2;
  for(let i=0;i<items.length;i++){const el=items[i],d=wrap(t-i),ad=Math.abs(d),ph=d*TH*Math.PI/180;
   const x=cx+Rx*Math.cos(ph)-w/2,y=cy+Ry*Math.sin(ph)-h/2,sc=1-.5*Math.min(ad,1)-.08*Math.max(0,Math.min(ad-1,1)),tilt=d*TH*.2;
   const edge=Math.max(0,Math.min(1,Math.min(d-lo,hi-d)/.5)),base=ad<=1?1-.1*ad:Math.max(0,.9*(2-ad));
   el.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${tilt.toFixed(2)}deg) scale(${sc.toFixed(4)})`;el.style.opacity=(edge*base).toFixed(3);el.style.zIndex=ad<.5?3:2;
   imgs[i].style.transform='scale(1)'}};
 measure();if(bnRO)bnRO.disconnect();try{bnRO=new ResizeObserver(()=>{measure();draw(0)});bnRO.observe(box)}catch(_){}
 draw(0);
 let ps=0,t0=0;
 const frame=now=>{if(my!==bnToken)return;const dt=Math.min(now-last,100);last=now;el0+=dt;
  if(n<2){draw((el0%DWELL)/DWELL);requestAnimationFrame(frame);return}
  if(phase==='dwell'){const u=Math.min(1,(el0-ps)/DWELL);draw(u);if(u>=1){phase='move';ps=el0;t0=t}}
  else{const u=Math.min(1,(el0-ps)/MOVE);t=t0+ease(u);draw(null);if(u>=1){t=Math.round(t);phase='dwell';ps=el0}}
  requestAnimationFrame(frame)};
 ps=el0;
 requestAnimationFrame(frame);
}
document.addEventListener('click',e=>{const a=e.target.closest('#openCart2,#openTrack2');if(!a)return;e.preventDefault();const t=a.id==='openCart2'?$('openCart'):$('openTrack');if(t)t.click()});
function bannerEditor(){
 const box=$('bnEditor');if(!box)return;let list=(db.banners||[]).slice(0,5);
 const draw=()=>{box.innerHTML=Array.from({length:5},(_,i)=>`<div class="bn-slot">${list[i]?`<img src="${esc(list[i])}">`:'<img alt="">'}<div><b>Gambar ${i+1}</b><div class="muted">${list[i]?'Terpasang':'Kosong'}</div><input type="file" accept="image/*" data-bnup="${i}"> ${list[i]?`<button type="button" class="secondary" data-bndel="${i}">Hapus</button>`:''}</div></div>`).join('')};
 draw();const st=$('bnStatus');
 const save=async(msg)=>{st.style.color='var(--green)';st.textContent='Menyimpan...';const {error}=await sb.rpc('admin_set_banners',{p_banners:list.filter(Boolean)});if(error){st.style.color='var(--red)';st.textContent=error.message+' (jalankan update_banners.sql)';return false}db.banners=list.filter(Boolean);try{await adminLog('Banner beranda',msg)}catch(_){}renderBanner();st.textContent=msg;return true};
 box.onchange=async e=>{const f=e.target.closest('[data-bnup]');if(!f||!f.files[0])return;const i=+f.dataset.bnup;st.style.color='var(--green)';st.textContent='Mengunggah...';
  try{const d=await bannerCrop(f.files[0]);const url=await uploadImage(d,'banners');const old=list[i];const nl=list.slice();nl[i]=url;list=nl.filter(Boolean);if(await save('Gambar '+(i+1)+' disimpan.')){if(old){const p=assetPathOf(old);if(p)try{await sb.storage.from('media').remove([p])}catch(_){}}}draw()}catch(err){st.style.color='var(--red)';st.textContent=err.message||'Gagal unggah'}};
 box.onclick=async e=>{const b=e.target.closest('[data-bndel]');if(!b)return;const i=+b.dataset.bndel,old=list[i];list.splice(i,1);if(await save('Gambar dihapus.')){const p=assetPathOf(old);if(p)try{await sb.storage.from('media').remove([p])}catch(_){}}draw()};
}
function bannerCrop(file){return new Promise((res,rej)=>{const r=new FileReader();r.onerror=rej;r.onload=()=>{const im=new Image();im.onerror=rej;im.onload=()=>{const W=1200,H=720,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.imageSmoothingQuality='high';const k=Math.max(W/im.width,H/im.height),w=im.width*k,h=im.height*k;x.drawImage(im,(W-w)/2,(H-h)/2,w,h);res(c.toDataURL('image/jpeg',.8))};im.src=r.result};r.readAsDataURL(file)})}

const THUMB_RX=/\/storage\/v1\/object\/public\/media\/.+\.(jpe?g|png|webp|gif)(\?|$)/i;
const thumbUrl=u=>THUMB_RX.test(u||'')?u.replace(/\.(jpe?g|png|webp|gif)(\?|$)/i,'_s.jpg$2'):(u||'');
const thumbPath=p=>p.replace(/\.(jpe?g|png|webp|gif)$/i,'')+'_s.jpg';
const TH_ERR="var d=this.dataset;if(!d.t){d.t=1;this.src=this.src.replace('_s.jpg','_t.jpg')}else if(d.full&&this.src!==d.full){this.src=d.full}";
const thAttr=u=>`src="${esc(thumbUrl(u))}" data-full="${esc(u)}" onerror="${TH_ERR}"`;
function shrinkDataUrl(dataUrl,factor,maxSide){return new Promise((res,rej)=>{const im=new Image();im.onerror=rej;im.onload=()=>{const m=Math.max(im.naturalWidth,im.naturalHeight);const f=maxSide?Math.min(1,maxSide/m):factor;const c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*f));c.height=Math.max(1,Math.round(im.naturalHeight*f));const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',maxSide?.75:.82))};im.src=dataUrl})}
async function uploadWithThumb(dataUrl,folder){const url=await uploadImage(dataUrl,folder);try{const t=await shrinkDataUrl(dataUrl,0,400),path=thumbPath(assetPathOf(url)),blob=await (await fetch(t)).blob();await sb.storage.from('media').upload(path,blob,{contentType:'image/jpeg',cacheControl:'31536000',upsert:true})}catch(_){}return url}
async function loadImg(url){return new Promise((res,rej)=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>res(i);i.onerror=rej;i.src=url})}
async function makeThumbFor(url){const path=assetPathOf(url);if(!path||!THUMB_RX.test(url))return false;
 try{await loadImg(thumbUrl(url)+'?chk='+Date.now());return false}catch(_){}
 const im=await loadImg(url+'?nc='+Date.now());const sc=Math.min(1,400/Math.max(im.naturalWidth,im.naturalHeight));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*sc));c.height=Math.max(1,Math.round(im.naturalHeight*sc));const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(im,0,0,c.width,c.height);
 const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.75));const {error}=await sb.storage.from('media').upload(thumbPath(path),blob,{contentType:'image/jpeg',cacheControl:'31536000',upsert:true});if(error)throw error;return true}
async function shrinkOldImages(setMsg){
 let n=0;
 for(const r of (db.reviews||[])){if(r.photo_url)try{if(await makeThumbFor(r.photo_url))n++}catch(_){}}
 for(const p of db.products){setMsg('Memproses '+p.name+'...');for(const u of p.images||[]){try{if(await makeThumbFor(u))n++}catch(_){}}for(const v of p.variants||[]){if(v.image)try{if(await makeThumbFor(v.image))n++}catch(_){}}}
 const bl=[],rm=[];let bch=false;for(const u of db.banners||[]){let nu=u;try{if(assetPathOf(u)){const im=await loadImg(u+'?nc='+Date.now());if(im.naturalWidth>1300){const d=await shrinkDataUrl(await (async()=>{const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);return c.toDataURL('image/jpeg',.9)})(),.5);nu=await uploadImage(d,'banners');rm.push(assetPathOf(u));n++}}}catch(_){}if(nu!==u)bch=true;bl.push(nu)}
 if(bch){const {error}=await sb.rpc('admin_set_banners',{p_banners:bl});if(error)throw error;try{await sb.storage.from('media').remove(rm.filter(Boolean))}catch(_){}}
 return n;
}

let autoThumbBusy=false;
async function autoThumbs(){if(autoThumbBusy||!session.admin)return;autoThumbBusy=true;try{const n=await shrinkOldImages(m=>{const e=$('shrinkSt');if(e)e.textContent=m});const e=$('shrinkSt');if(e)e.textContent=n?'('+n+' gambar diproses)':''}catch(_){}autoThumbBusy=false}

/* ===== Atribut kaos (daftar di Pengaturan, dipilih di produk) ===== */
const ATTR_KINDS=[['type','Atribut 1'],['sablon','Atribut 2'],['tebal','Atribut 3']];
function syncAttrLabels(){ATTR_KINDS.forEach((x,i)=>{const g=(db.attrGroups||[]).find(g=>g.slot===x[0]);x[1]=(g&&g.title&&g.title.trim())||'Atribut '+(i+1)})}
const attrOf=id=>(db.attrs||[]).find(a=>a.id===id);
let attrSel={type:[],sablon:[],tebal:[]};
function loadAttrDraft(p){const a=(p&&p.attrs)||{};attrSel={};ATTR_KINDS.forEach(([k])=>{attrSel[k]=(Array.isArray(a[k])?a[k]:[]).filter(id=>attrOf(id)).slice(0,1)});drawAttrEditor()}
function drawAttrEditor(){const box=$('pAttrsBox');if(!box)return;
 box.innerHTML=ATTR_KINDS.map(([k,l])=>{const L=(db.attrs||[]).filter(a=>a.kind===k);return `<div class="attr-ed"><div class="attr-ed-h"><b>${l}</b> <span class="muted">(opsional, pilih salah satu)</span></div>${L.length?`<select data-asel="${k}"><option value="">— Tidak ditampilkan —</option>${L.map(a=>`<option value="${esc(a.id)}" ${attrSel[k][0]===a.id?'selected':''}>${esc(a.name)}</option>`).join('')}</select>`:'<div class="muted">Belum ada pilihan. Tambahkan di Pengaturan → Atribut kaos.</div>'}</div>`}).join('')}
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.asel)return;attrSel[t.dataset.asel]=t.value?[t.value]:[]});
async function buildAttrs(){const out={};ATTR_KINDS.forEach(([k])=>{out[k]=(db.attrs||[]).filter(a=>a.kind===k&&attrSel[k].includes(a.id)).slice(0,1).map(a=>a.id)});return out}
function attrsAdmin(){
 const box=$('attrBox');if(!box)return;let editing=null;
 const draw=()=>{
  box.innerHTML=ATTR_KINDS.map(([k,l])=>{const L=(db.attrs||[]).filter(a=>a.kind===k);const gt=((db.attrGroups||[]).find(g=>g.slot===k)||{}).title||'';return `<div class="attr-ed"><div class="field"><label>Nama ${l} (ketik manual, opsional)</label><div style="display:flex;gap:8px"><input data-gtitle="${k}" value="${esc(gt)}" placeholder="Contoh: Type / ukuran"><button type="button" class="secondary" data-gsave="${k}">Simpan nama</button></div></div>${L.length?L.map(a=>`<div class="bn-slot">${a.image_url?`<img src="${esc(a.image_url)}" style="aspect-ratio:1;width:64px">`:''}<div style="flex:1;min-width:140px"><b>${esc(a.name)}</b><div class="muted">${esc(a.description||'')}</div></div><button type="button" class="secondary" data-atedit="${esc(a.id)}">Edit</button> <button type="button" class="secondary" data-atdel="${esc(a.id)}">Hapus</button></div>`).join(''):'<div class="muted">Belum ada pilihan.</div>'}</div>`}).join('')+
  `<div class="panel" style="margin-top:14px"><h4 style="margin:0 0 8px">${editing?'Edit pilihan':'Tambah pilihan'}</h4><div class="form-grid"><div class="field"><label>Kelompok</label><select id="atKind">${ATTR_KINDS.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></div><div class="field"><label>Nama *</label><input id="atName" placeholder="Contoh: Oversize / Plastisol / Cotton Combed 24s"></div><div class="field full"><label>Deskripsi (teks)</label><textarea id="atDesc" placeholder="Penjelasan singkat"></textarea></div><div class="field full"><label>Gambar (1 gambar, tampil besar di bawah teks)</label><input id="atFile" type="file" accept="image/*"><div id="atCur" class="muted"></div></div></div><button type="button" id="atSave" style="margin-top:8px">Simpan pilihan</button> <button type="button" id="atCancel" class="secondary hidden" style="margin-top:8px">Batal</button> <span id="atStatus" class="status"></span></div>`;
  if(editing){$('atKind').value=editing.kind;$('atName').value=editing.name;$('atDesc').value=editing.description||'';$('atCur').innerHTML=editing.image_url?`Gambar terpasang. <label><input type="checkbox" id="atRmImg"> hapus gambar</label>`:'';$('atCancel').classList.remove('hidden')}
 };
 draw();
 box.onclick=async e=>{
  const gs=e.target.closest('[data-gsave]');if(gs){const k=gs.dataset.gsave,v=(box.querySelector('[data-gtitle="'+k+'"]').value||'').trim();const {error}=await sb.from('attr_groups').upsert({slot:k,title:v});if(error){alert(error.message+' (sudah menjalankan update_attrs.sql?)');return}try{await adminLog('Atribut kaos','Nama '+k+': '+v)}catch(_){}await refresh();return}
  const ed=e.target.closest('[data-atedit]'),dl=e.target.closest('[data-atdel]');
  if(ed){editing=attrOf(ed.dataset.atedit);draw();$('atName').focus();return}
  if(e.target.id==='atCancel'){editing=null;draw();return}
  if(dl){const a=attrOf(dl.dataset.atdel);if(!a||!confirm('Hapus pilihan "'+a.name+'"? Produk yang memakainya tidak lagi menampilkannya.'))return;const {error}=await sb.from('product_attrs').delete().eq('id',a.id);if(error){alert(error.message);return}const pth=a.image_url&&assetPathOf(a.image_url);if(pth)try{await sb.storage.from('media').remove([pth])}catch(_){}try{await adminLog('Atribut kaos','Hapus: '+a.name)}catch(_){}await refresh();return}
  if(e.target.id==='atSave'){
   const st=$('atStatus'),name=$('atName').value.trim();st.style.color='var(--red)';if(!name){st.textContent='Nama wajib diisi.';return}
   e.target.disabled=true;st.style.color='var(--green)';st.textContent='Menyimpan...';
   try{const f=$('atFile').files[0];let img=editing?editing.image_url:'';const old=img;
    if($('atRmImg')&&$('atRmImg').checked)img='';
    if(f)img=await uploadImage(await compressImage(f,1000),'attrs');
    const row={kind:$('atKind').value,name,description:$('atDesc').value.trim(),image_url:img};
    const r=editing?await sb.from('product_attrs').update(row).eq('id',editing.id):await sb.from('product_attrs').insert(row);
    if(r.error)throw r.error;
    if(old&&old!==img){const pth=assetPathOf(old);if(pth)try{await sb.storage.from('media').remove([pth])}catch(_){}}
    try{await adminLog('Atribut kaos',(editing?'Edit: ':'Tambah: ')+name)}catch(_){}
    editing=null;await refresh()}catch(err){st.style.color='var(--red)';st.textContent=(err.message||'Gagal')+' (sudah menjalankan update_attrs.sql?)';e.target.disabled=false}
  }
 };
}
function attrsBoxHtml(p){
 const A=p.attrs||{};const groups=ATTR_KINDS.map(([k,l])=>({k,l,items:(Array.isArray(A[k])?A[k]:[]).map(attrOf).filter(x=>x&&x.name)})).filter(g=>g.items.length);
 const photos=assetsOf(p.id,'original').map(x=>x.url).filter(Boolean);if(photos.length)groups.push({k:'asli',l:'Foto produk',items:[],photos});
 if(!groups.length)return '';
 const pane=(g,gi)=>`<div class="attr-pane${gi?' hidden':''}" data-attrpane="${gi}">${g.photos?`<div class="attr-photos">${g.photos.map(u=>`<img class="attr-ph" data-zoom="${esc(u)}" src="${esc(u)}" alt="Foto produk" title="Klik untuk memperbesar" loading="lazy" decoding="async">`).join('')}</div><div class="muted" style="margin-top:6px">Klik gambar untuk melihat ukuran asli.</div>`:''}${g.items.length>1?`<div class="attr-tabs sub">${g.items.map((x,i)=>`<button type="button" class="attr-tab sm${i?'':' on'}" data-attrsub="${gi}:${i}">${esc(x.name)}</button>`).join('')}</div>`:''}${g.items.map((x,i)=>`<div class="attr-sub${i?' hidden':''}" data-attrsubpane="${gi}:${i}"><div class="attr-name">${esc(x.name)}</div>${x.description?`<div class="attr-desc">${esc(x.description)}</div>`:''}${x.image_url?`<img class="attr-img" src="${esc(x.image_url)}" alt="${esc(x.name)}" loading="lazy">`:''}</div>`).join('')}</div>`;
 return `<div class="attrbox" id="attrBoxEl"><button type="button" class="attr-toggle" data-attrtoggle aria-expanded="false"><span>Deskripsi kaos</span><span class="attr-arrow">▾</span></button><div class="attr-body hidden"><div class="attr-tabs">${groups.map((g,i)=>`<button type="button" class="attr-tab${i?'':' on'}" data-attrtab="${i}">${g.l}</button>`).join('')}</div>${groups.map(pane).join('')}</div></div>`;
}
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-attrtoggle]');
 if(t){const box=t.closest('.attrbox'),body=box.querySelector('.attr-body'),open=body.classList.contains('hidden');body.classList.toggle('hidden',!open);t.setAttribute('aria-expanded',open);t.querySelector('.attr-arrow').textContent=open?'▴':'▾';return}
 const tb=e.target.closest('[data-attrtab]');
 if(tb){const box=tb.closest('.attrbox'),i=tb.dataset.attrtab;box.querySelectorAll('.attr-body>.attr-tabs [data-attrtab]').forEach(x=>x.classList.toggle('on',x===tb));box.querySelectorAll('[data-attrpane]').forEach(x=>x.classList.toggle('hidden',x.dataset.attrpane!==i));return}
 const sb2=e.target.closest('[data-attrsub]');
 if(sb2){const box=sb2.closest('.attr-pane'),v=sb2.dataset.attrsub;box.querySelectorAll('[data-attrsub]').forEach(x=>x.classList.toggle('on',x===sb2));box.querySelectorAll('[data-attrsubpane]').forEach(x=>x.classList.toggle('hidden',x.dataset.attrsubpane!==v))}
});
