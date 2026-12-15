// Mono 화면 로직
/* ---------- vocabulary ---------- */
// 분류는 설정에서 바꿀 수 있다. 서버에서 받아 오기 전까지 쓰는 기본값.
import { localApi, COLORS, DEFAULT_CATS } from "./local.js";
const COLOR_NAMES = {"lemon": "레몬", "amber": "앰버", "cherry": "체리 레드", "rose": "핫핑크", "violet": "바이올렛", "iris": "인디고", "royal": "로열 블루", "sky": "스카이", "aqua": "터쿼이즈", "emerald": "에메랄드", "lime": "라임"};
const IN_KEYS = ["월급","급여","보너스","상여","용돈","이자","환급","입금","수입","부수입","캐시백","받음","받았","들어옴","정산"];
const INCOME = "수입", FALLBACK = "기타";
const allCats = () => [...S.cats.map(c=>c.name), INCOME];
const catByName = n => S.cats.find(c=>c.name===n);
const FILLER = /(썼음|썼어요?|썼다|씀|사용|결제함?|지출|냈음|냈어|샀음|샀어|구매|했음|에서|으로|에)(?=\s|$)/g;

/* ---------- utils ---------- */
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2,"0");
const ymd = d => d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const won = n => Math.round(n).toLocaleString("ko-KR");
const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,6);
// 카테고리 색: 팔레트 이름이면 토큰, 직접 고른 색(#RRGGBB)이면 그대로
const colorValue = c => /^#[0-9a-f]{6}$/i.test(c||"") ? c : `var(--k-${c||"lime"})`;
const color = n => n===INCOME ? "var(--k-teal)" : colorValue((catByName(n)||{}).color);
const today = new Date(); today.setHours(0,0,0,0);
const TODAY = ymd(today), THIS_YM = TODAY.slice(0,7);
const daysIn = ym => { const [y,m]=ym.split("-").map(Number); return new Date(y,m,0).getDate(); };
const shiftYm = (ym,n) => { const [y,m]=ym.split("-").map(Number); const t=new Date(y,m-1+n,1); return t.getFullYear()+"-"+pad(t.getMonth()+1); };
const WD = ["일","월","화","수","목","금","토"];
function dayLabel(d){
  if(d===TODAY) return "오늘";
  const y=new Date(today); y.setDate(y.getDate()-1); if(d===ymd(y)) return "어제";
  const t=new Date(d+"T00:00:00"), yy=t.getFullYear()!==today.getFullYear() ? t.getFullYear()+"년 " : ""; // 다른 해면 연도도 (검색 결과용)
  return yy+(t.getMonth()+1)+"월 "+t.getDate()+"일 "+WD[t.getDay()]+"요일";
}

/* ---------- natural language ---------- */
function cut(text, m){ return (text.slice(0,m.index)+" "+text.slice(m.index+m[0].length)).replace(/\s+/g," ").trim(); }
function parseDate(text){
  let d = new Date(today), m;
  if((m = text.match(/(오늘|어제|그제|그저께|엊그제)/))){
    d.setDate(d.getDate() - ({"오늘":0,"어제":1,"그제":2,"그저께":2,"엊그제":2}[m[1]]));
  } else if((m = text.match(/(\d{1,2})\s*일\s*전/))){
    d.setDate(d.getDate() - +m[1]);
  } else if((m = text.match(/(지난주|저번주|이번주)?\s*([월화수목금토일])요일/))){
    const target = WD.indexOf(m[2]);
    if(m[1]==="지난주"||m[1]==="저번주"){
      const mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay()+6)%7) - 7);
      d = new Date(mon); d.setDate(mon.getDate() + ((target+6)%7));
    } else {
      let back = (d.getDay() - target + 7) % 7; d.setDate(d.getDate()-back);
    }
  } else if((m = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/)) || (m = text.match(/(?<![\d.,])(\d{1,2})\s*[\/.]\s*(\d{1,2})(?![\d만천원])/))){
    d = new Date(today.getFullYear(), +m[1]-1, +m[2]);
    if(d > today) d.setFullYear(d.getFullYear()-1);
  } else if((m = text.match(/(?<![\d.,])(\d{1,2})\s*일(?![\d가-힣])/))){
    d = new Date(today.getFullYear(), today.getMonth(), +m[1]);
    if(d > today) d.setMonth(d.getMonth()-1);
  }
  return m ? {date:ymd(d), rest:cut(text,m)} : {date:TODAY, rest:text};
}
function parseAmount(text){
  const re = /(\d[\d,]*(?:\.\d+)?)\s*만(?:\s*(\d[\d,]*)\s*(천)?)?\s*원?|(\d[\d,]*(?:\.\d+)?)\s*천\s*원?|(\d[\d,]*)\s*원?/g;
  let m, last=null;
  while((m = re.exec(text))) if(m[0].trim()) last = m;
  if(!last) return {amount:0, rest:text};
  const n = s => parseFloat(String(s).replace(/,/g,""));
  let v;
  if(last[1]!==undefined){ v = n(last[1])*1e4; if(last[2]) v += n(last[2])*(last[3]?1000:1); }
  else if(last[4]!==undefined) v = n(last[4])*1000;
  else v = n(last[5]);
  return {amount: isFinite(v)?Math.round(v):0, rest: cut(text,last)};
}
function localCat(memo, type){
  if(type==="in") return "수입";
  const low = memo.toLowerCase();
  for(const c of S.cats) if(c.keys.some(k=>k && low.includes(k.toLowerCase()))) return c.name;
  const prev = items().find(i=>i.m.toLowerCase()===low && i.c!==FALLBACK && catByName(i.c));
  return prev ? prev.c : null;
}
// 결제수단은 단어 단위로만 찾는다 ("현대카드" 속의 "카드"는 무시)
const reEsc = k => k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const PAY_TAIL = "(?:으로|로|결제|에서)?";
function parseMethod(text){
  const keys = [];
  S.methods.forEach(m=>[m.name,...m.alias].forEach(k=>{ k=k.trim(); if(k) keys.push([k,m]); }));
  keys.sort((a,b)=>b[0].length-a[0].length);
  for(const [k,m] of keys){
    const hit = text.match(new RegExp("(^|\\s)"+reEsc(k)+PAY_TAIL+"(?=\\s|$)","i"));
    if(hit) return {method:m, rest:cut(text,hit)};
  }
  // 별칭은 단어 안에 들어 있어도 그 수단으로 ("현대" 별칭 → "현대카드로", "현대카드" 모두) — 그 단어는 메모에서 뺀다
  const aliases = [];
  S.methods.forEach(m=>m.alias.forEach(k=>{ k=k.trim(); if(k) aliases.push([k,m]); }));
  aliases.sort((a,b)=>b[0].length-a[0].length);
  for(const [k,m] of aliases){
    const hit = text.match(new RegExp("(^|\\s)(\\S*"+reEsc(k)+"\\S*)(?=\\s|$)","i"));
    if(hit) return {method:m, rest:cut(text,hit)};
  }
  // 등록 안 된 카드·간편결제 이름: 상호로 착각하지 않게 떼어 두고 이름만 남긴다
  const other = text.match(new RegExp("(^|\\s)([^\\s\\d]{1,10}?(?:카드|페이|pay|뱅크))"+PAY_TAIL+"(?=\\s|$)","i"));
  // 등록한 이름으로 시작하면 그 수단 (예: "토스" → "토스뱅크")
  const owner = other && S.methods.find(m=>m.name.length>1 && other[2].toLowerCase().startsWith(m.name.toLowerCase()));
  if(owner) return {method:owner, rest:cut(text,other)};
  if(other) return {method:{id:null,name:other[2]}, rest:cut(text,other), unregistered:true};
  return {method:methodById(S.def)||S.methods[0]||null, rest:text, fallback:true};
}
// 이름이나 별칭으로 등록된 결제수단 찾기
function matchMethod(name){
  const n = String(name||"").toLowerCase().replace(/\s/g,"");
  if(!n) return null;
  const norm = k=>String(k).toLowerCase().replace(/\s/g,"");
  return S.methods.find(m=>[m.name,...m.alias].some(k=>{ k=norm(k); return k && k===n; }))
    // 별칭이 결제 이름 안에 들어 있으면 그 수단 (예: 별칭 "현대" → "현대카드")
    || S.methods.find(m=>m.alias.some(k=>{ k=norm(k); return k && n.includes(k); })) || null;
}
const methodById = id => S.methods.find(m=>m.id===id);
const methodName = it => (methodById(it.p)||{}).name || it.pn || "";
function parse(raw){
  let text = raw.trim(); if(!text) return null;
  let type = "out";
  if(/^\+/.test(text)){ type="in"; text=text.slice(1).trim(); }
  const pm = parseMethod(text); text = pm.rest;
  const dt = parseDate(text);
  const am = parseAmount(dt.rest);
  let memo = am.rest.replace(FILLER," ").replace(/\s+/g," ").trim();
  if(type==="out" && IN_KEYS.some(k=>memo.includes(k))) type="in";
  const cat = localCat(memo, type);
  return {date:dt.date, amount:am.amount, type, memo: memo || (type==="in"?"수입":"지출"), cat, raw, method:pm.method, methodGuessed:!!pm.fallback, unregistered:!!pm.unregistered};
}

/* ---------- state + server ---------- */
const S = { months:{}, budget:1500000, view:THIS_YM, ai:false,
  methods:[{id:"card",name:"카드",alias:["체크","신용"]},{id:"cash",name:"현금",alias:[]}], def:"card",
  cats: DEFAULT_CATS.map(c=>({...c, keys:c.keys.slice()})), recurring: [] };
function items(ym){ return (ym ? (S.months[ym]||[]) : Object.values(S.months).flat()).slice().sort((a,b)=>b.d.localeCompare(a.d)||b.ts-a.ts); }
// 모든 기록은 이 기기 안(local.js)에 저장한다
const api = (method, path, body) => localApi(method, path, body ? JSON.parse(JSON.stringify(body)) : undefined);
const fail = () => flash("저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.");
const saveSettings = (extra) => api("PUT","settings",{budget:S.budget, methods:S.methods, def:S.def, cats:S.cats, recurring:S.recurring, skin:S.skin, links:S.links, inPick:!!S.inPick, ...extra}).catch(fail);
// 테마(default / liquid): <html data-skin>으로 켜고, 다음 실행 때 바로 칠하도록 localStorage에도
const SKINS=[["default","default"],["liquid","liquid"]];
function applySkin(k){
  S.skin = SKINS.some(s=>s[0]===k) ? k : "default";
  if(S.skin==="default") delete document.documentElement.dataset.skin; else document.documentElement.dataset.skin=S.skin;
  try{ localStorage.setItem("mono-skin", S.skin); }catch(e){}
  wall(S.skin==="liquid");
}
const wall = (()=>{
  const cv = document.getElementById("wall"), ctx = cv.getContext("2d"), K = .25; // 1/4 해상도
  const dark = matchMedia("(prefers-color-scheme: dark)"), still = matchMedia("(prefers-reduced-motion: reduce)");
  // 묵직한 공(진한 색, 또렷한 덩어리) → 캔버스 전체를 CSS로 세게 흐림 → 그 위에 반투명 흰 막
  const LIGHT = ["#F4A487","#F6C6A4","#EDB5C4","#CBC0EC","#F4D3AE"], DARK = ["#8A4A35","#6A3E4E","#9A5A3E","#463E6E","#74503A"]; // 채도 낮춤
  const BASE = { light:"#FBF2EC", dark:"#140F0D" }, VEIL = { light:"rgba(255,251,248,.55)", dark:"rgba(18,13,11,.55)" };
  const PAD = 120; // 흐림이 화면 가장자리에서 옅어지지 않게 캔버스를 화면보다 크게
  let on=false, raf=0, last=0, W=0, H=0, T=0, balls=[];
  const size = ()=>{ W=innerWidth+PAD*2; H=innerHeight+PAD*2; cv.width=Math.ceil(W*K); cv.height=Math.ceil(H*K); };
  const seed = ()=>{
    const m=Math.min(W,H);
    balls = [.34,.28,.3,.24,.22].map((r,i)=>{ const a=Math.random()*Math.PI*2, sp=7+Math.random()*6; // 크고 느리게 (묵직하게)
      return { r:m*r, x:Math.random()*W, y:Math.random()*H, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp, c:i, ph:Math.random()*99, sp:9+Math.random()*10 }; });
  };
  const step = dt=>{
    T += dt;
    for(const b of balls){
      // 자유롭게 떠돌기: 방향이 천천히 휘고, 빨라졌다 느려졌다 (공마다 다른 리듬)
      const turn = (Math.sin(T*.23+b.ph)+Math.sin(T*.61+b.ph*1.7)*.6)*.9*dt;
      const c=Math.cos(turn), sn=Math.sin(turn), vx=b.vx*c-b.vy*sn, vy=b.vx*sn+b.vy*c;
      const want = b.sp*(1+Math.sin(T*.17+b.ph*2.3)*.6), cur=Math.hypot(vx,vy)||1, k=1+(want/cur-1)*Math.min(1,dt*.8);
      b.vx=vx*k; b.vy=vy*k;
      b.x+=b.vx*dt; b.y+=b.vy*dt;
      const e=-b.r*.2; // 공이 대부분 화면 안에 머물게
      if(b.x<-e&&b.vx<0||b.x>W+e&&b.vx>0) b.vx*=-1;
      if(b.y<-e&&b.vy<0||b.y>H+e&&b.vy>0) b.vy*=-1;
    }
    // 서로 부딪히기: 보이는 크기의 절반쯤에서 탄성 충돌 (같은 무게)
    for(let i=0;i<balls.length;i++) for(let j=i+1;j<balls.length;j++){
      const a=balls[i], b=balls[j], dx=b.x-a.x, dy=b.y-a.y, d=Math.hypot(dx,dy)||1, min=(a.r+b.r)*.5; // 살짝 겹쳐도 됨 (더 자유롭게)
      if(d>=min) continue;
      const nx=dx/d, ny=dy/d, rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
      if(rel<0){ a.vx+=rel*nx; a.vy+=rel*ny; b.vx-=rel*nx; b.vy-=rel*ny; }
      const push=(min-d)/2; a.x-=nx*push; a.y-=ny*push; b.x+=nx*push; b.y+=ny*push;
    }
  };
  const draw = ()=>{
    const mode = dark.matches ? "dark" : "light", pal = mode==="dark" ? DARK : LIGHT;
    ctx.globalAlpha=1; ctx.fillStyle=BASE[mode]; ctx.fillRect(0,0,cv.width,cv.height);
    for(const b of balls){
      // 속이 꽉 찬 공: 가운데가 살짝 밝은 입체감, 가장자리까지 진하게
      const x=b.x*K, y=b.y*K, r=b.r*K, g=ctx.createRadialGradient(x-r*.3,y-r*.35,r*.1,x,y,r);
      g.addColorStop(0, pal[b.c]+"CC"); g.addColorStop(.75, pal[b.c]); g.addColorStop(1, pal[b.c]);
      ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
    }
    ctx.fillStyle=VEIL[mode]; ctx.fillRect(0,0,cv.width,cv.height); // 흰 막
  };
  const tick = t=>{ // 약 30fps로만 다시 그린다
    if(!on) return;
    if(t-last >= 32){ step(Math.min(.1,(t-last)/1000)); last=t; draw(); }
    raf=requestAnimationFrame(tick);
  };
  addEventListener("resize", ()=>{ if(on){ size(); draw(); } });
  document.addEventListener("visibilitychange", ()=>{ if(!on) return; cancelAnimationFrame(raf); if(document.visibilityState==="visible" && !still.matches){ last=performance.now(); raf=requestAnimationFrame(tick); } });
  dark.addEventListener?.("change", ()=>on&&draw());
  return go=>{
    if(go===on) return; on=go; cancelAnimationFrame(raf);
    if(!on) return;
    size(); if(!balls.length) seed(); draw();
    if(!still.matches){ last=performance.now(); raf=requestAnimationFrame(tick); }
  };
})();
function applySettings(v){
  if(typeof v.budget==="number") S.budget=v.budget;
  if(Array.isArray(v.methods)) S.methods=v.methods.map(m=>({id:m.id,name:m.name,alias:Array.isArray(m.alias)?m.alias.slice():[],...(m.kind?{kind:m.kind}:{}),...(m.skip?{skip:true}:{})}));
  if(typeof v.def==="string") S.def=v.def;
  if(typeof v.skin==="string") applySkin(v.skin);
  S.inPick = v.inPick===true; // 편집 창 카테고리 휠에 '수입'을 넣을지 (기본: 안 넣음)
  if(v.links && typeof v.links==="object") S.links={pay:+v.links.pay||0, sms:+v.links.sms||0, app:+v.links.app||0};
  if(Array.isArray(v.recurring)) S.recurring=v.recurring.map(r=>({...r}));
  if(Array.isArray(v.cats) && v.cats.length) S.cats=v.cats.map(c=>({id:c.id,name:c.name,color:c.color||"gray",keys:Array.isArray(c.keys)?c.keys.slice():[],...(c.skip?{skip:true}:{})}));
}
async function boot(){
  renderHome();
  await load();
}
// 서버에서 내역과 설정을 다시 받는다 (정기 결제는 이때 서버가 자동 기록)
async function load(){
  try{
    const s = await api("GET","state");
    S.months = {};
    s.items.forEach(i=>(S.months[i.d.slice(0,7)] ||= []).push(i));
    applySettings(s.settings); S.ai = s.ai;
    loaded = true;
    $("ai").textContent = s.aiBad ? "Gemini 키가 올바르지 않아요 · 설정에서 다시 넣어 주세요" : aiText(s.ai, s.aiSet, s.aiAgreed); if(s.aiBad) S.ai=false;
  }catch(e){ flash("저장된 기록을 불러오지 못했어요. 개인정보 보호 모드에서는 저장이 안 될 수 있어요."); }
  renderHome(); if(sheetOpen) renderSheet();
  setTimeout(()=>retryUnsorted(), 2500);
}

/* ---------- home ---------- */
const q=$("q"), under=$("under"), go=$("go");
let draft=null, lastAdded=null, flashTimer;
function preview(){
  $("qClr").hidden = !q.value; // 글자가 있을 때만 전부 지우기 버튼
  draft = parse(q.value);
  go.hidden = !(draft && draft.amount>0);
  // 한글 조합 중에 iOS가 글자를 잠깐 지웠다 다시 넣는 순간(예: '엊' → '어제')이 있어서,
  // 비우는 건 아주 잠깐 미뤘다가 정말 비어 있을 때만 한다 → 애니메이션이 다시 시작되지 않게
  clearTimeout(preview.clr);
  if(!draft){ preview.clr = setTimeout(()=>{ if(q.value.trim()) return; under.innerHTML=""; under.classList.remove("enter"); $("cam").hidden=false; }, 160); return; }
  $("cam").hidden = true;
  const c = draft.cat || "카테고리 자동";
  const pm = draft.method ? `<span class="sep">·</span><span class="tag" style="${draft.methodGuessed?"":"color:var(--label)"}">${esc(draft.method.name)}${draft.unregistered?" (미등록)":""}</span>` : "";
  // 비어 있다가 처음 뜰 때만 움직인다 (타자 칠 때마다 다시 움직이지 않게)
  const entering = !under.firstChild;
  under.innerHTML =
    `<span class="amt num ${draft.type}">${draft.amount ? (draft.type==="in"?"+":"")+won(draft.amount)+"원" : "금액?"}</span><span class="sep">·</span>`+
    `<span class="tag"><span class="dot" style="background:${draft.cat?color(draft.cat):"var(--label3)"}"></span>${esc(c)}</span>${pm}<span class="sep">·</span>`+
    `<span>${dayLabel(draft.date)}</span><span class="sep">·</span><span>${esc(draft.memo)}</span>`;
  // 처음 뜰 때만 아래에서 살짝 올라오고, 이후 글자를 칠 때는 제자리에서 글자만 바뀐다
  if(entering){ under.classList.remove("enter"); void under.offsetWidth; under.classList.add("enter"); }
  else under.classList.remove("enter");
}
q.addEventListener("input", ()=>{ lastAdded=null; preview(); });
// 첫 화면 입력창: 전부 지우기
$("qClr").addEventListener("pointerdown", e=>e.preventDefault()); // 눌러도 키보드가 내려가지 않게
$("qClr").onclick=()=>{ q.value=""; q.dispatchEvent(new Event("input")); q.focus(); };
// 첫 화면의 빈 곳을 누르면 키보드 내리기
document.querySelector(".home").addEventListener("pointerdown", e=>{ if(!e.target.closest("form, button, a")) q.blur(); });
// 글로 적은 한 줄을 기록 (입력칸과 같은 규칙) — 단축어 "빠른 기록"으로 들어온 것도 이걸로
function recordText(text, ts){
  const d = parse(text); if(!d || !(d.amount>0)) return null;
  const it = {id:uid(), ts:ts||Date.now(), d:d.date, t:d.type, a:d.amount, c:d.cat||FALLBACK, m:d.memo, r:d.raw};
  if(d.method){ it.p = d.method.id; it.pn = d.method.name; }
  (S.months[it.d.slice(0,7)] ||= []).push(it);
  api("POST","items",it).then(()=>understandItem(it, d)).catch(fail);
  return it;
}
$("form").addEventListener("submit", e=>{
  e.preventDefault();
  if(!q.value.trim()){ q.blur(); return; } // 빈 칸에서 ✓: 키보드 내리기
  if(!draft || !(draft.amount>0)){ flash("금액을 함께 적어 주세요. 예: 점심 9,000원"); return; }
  const it = {id:uid(), ts:Date.now(), d:draft.date, t:draft.type, a:draft.amount, c:draft.cat||FALLBACK, m:draft.memo};
  if(draft.method){ it.p = draft.method.id; it.pn = draft.method.name; }
  it.r = draft.raw;
  const ym = it.d.slice(0,7);
  (S.months[ym] ||= []).push(it);
  const d = draft;
  clearTimeout(preview.clr); q.value=""; go.hidden=true; $("cam").hidden=false; $("qClr").hidden=true; lastAdded=it;
  showDone(it, !d.cat);
  renderHome(); if(sheetOpen) renderSheet();
  api("POST","items",it).then(()=>understandItem(it, d)).catch(fail);
});
function showDone(it, pending){
  const mn = methodName(it);
  under.innerHTML = `<span class="done"><span class="tag"><span class="dot" style="background:${pending?"var(--label3)":color(it.c)}"></span><b class="m"></b></span> · ${pending?"알아보는 중…":esc(it.c)} · ${it.t==="in"?"+":""}${won(it.a)}원${mn?" · "+esc(mn):""} · ${dayLabel(it.d)}</span> <button id="undo">실행 취소</button>`;
  under.querySelector(".m").textContent = it.m;
  $("undo").onclick = ()=>{ remove(it.id); under.innerHTML=""; q.focus(); };
  clearTimeout(flashTimer); flashTimer=setTimeout(()=>{ if(lastAdded && lastAdded.id===it.id) under.innerHTML=""; },5000);
}
// 서버에 물어본다: 기억해 둔 상호면 즉시, 처음 보는 상호면 Gemini
async function understandItem(it, d, retry){
  const patch = {};
  try{
    const r = await api("POST","understand",{text:d.raw, memo:d.memo, methods:S.methods.map(m=>m.name)});
    // Gemini가 붐벼서 실패하면 20초 뒤 한 번 더
    if(r.badKey){ if(!understandItem.warned){ understandItem.warned=true; flash("Gemini 키가 올바르지 않아요. 설정 › Gemini에서 키를 다시 넣어 주세요."); } return; }
    if(r.source==="error" && !retry) setTimeout(()=>{ if(find(it.id)[0]) understandItem(it, d, true); }, 20000);
    if(r.source==="memory" || r.source==="gemini"){
      // 결제수단을 입력에서 못 찾았는데 Gemini가 찾았으면 반영
      if(r.payment && (d.methodGuessed || d.unregistered)){
        const m = matchMethod(r.payment);
        if(m){ patch.p=m.id; patch.pn=m.name; }
        else if(d.methodGuessed){ patch.p=null; patch.pn=r.payment; }
      }
      if(r.category && allCats().includes(r.category) && r.category!==it.c && !(d.type==="in" && r.category!==INCOME)){ patch.c=r.category; patch.t=r.category===INCOME?"in":"out"; }
      if(r.merchant && r.merchant!==it.m) patch.m=r.merchant;
      if(r.guess && r.category!==FALLBACK) resortSave(o=>{ o.guess[it.id] = r.category; });
    }
  }catch(e){}
  if(Object.keys(patch).length) update(it.id, patch);
  if(lastAdded && lastAdded.id===it.id){ lastAdded={...lastAdded,...patch}; showDone(lastAdded,false); }
}
// '기타'로 남은 지출을 앱을 열 때 다시 물어본다 (답을 기다리다 앱을 나갔거나 Gemini가 붐볐던 것).
// 직접 '기타'로 고른 상호는 기억에 있어서 그대로 '기타'로 돌아온다 → 바뀌지 않음. 한 건에 다섯 번까지만
// 빠른 모델이 짐작으로 고른 것(guess)도 정확한 모델이 답할 때까지 다시 묻는다. 그 사이 손으로 고쳤으면 건드리지 않음
function resortLoad(){ let o={}; try{ o = JSON.parse(localStorage.getItem("monoResort")||"{}"); }catch{} return { tries:o.tries||{}, guess:o.guess||{}, next:o.next||0 }; }
function resortSave(fn){ const o = resortLoad(); fn(o); try{ localStorage.setItem("monoResort", JSON.stringify(o)); }catch{} }
let resorting = false, resortAt = 0;
async function retryUnsorted(){
  if(resorting || !loaded || !S.ai || Date.now()-resortAt < 60000) return;
  resorting = true; resortAt = Date.now();
  const { tries, guess, next } = resortLoad(); // next: 한 번 물어본 것은 이때까지 쉬었다가 (하루 한도 아끼기)
  const now = Date.now();
  const wait = items().filter(i=>i.t==="out" && (i.c===FALLBACK || guess[i.id]===i.c) && i.m && i.m!=="지출" && now-i.ts>40000 && now-i.ts<45*864e5 && (tries[i.id]||0)<5 && (!tries[i.id] || now>next)).slice(0,8);
  const done = [];
  try{
    for(const it of wait){
      const r = await api("POST","understand",{text:it.r||it.m, memo:it.m, methods:S.methods.map(m=>m.name)});
      if(r.source!=="memory" && r.source!=="gemini") break; // 끊김·한도: 다음에 다시
      resortSave(o=>{ o.tries[it.id] = (o.tries[it.id]||0)+1; o.next = Date.now()+4*3600e3; if(!r.guess) delete o.guess[it.id]; });
      const [ym,k] = find(it.id); if(!ym || S.months[ym][k].c!==it.c) continue; // 그 사이 지웠거나 고침
      if(r.guess && it.c!==FALLBACK) continue; // 짐작을 다른 짐작으로 바꾸지 않는다
      if(r.guess && r.category!==FALLBACK) resortSave(o=>{ o.guess[it.id] = r.category; });
      if(r.category && r.category!==it.c && r.category!==FALLBACK && r.category!==INCOME && allCats().includes(r.category)){ update(it.id, {c:r.category}); done.push(`${it.m} → ${r.category}`); }
    }
  }catch(e){} finally{
    const alive = new Set(items().map(i=>i.id));
    resortSave(o=>{ for(const k of ["tries","guess"]) for(const id in o[k]) if(!alive.has(id)) delete o[k][id]; });
    resorting = false;
  }
  if(done.length && !q.value && !under.firstChild){ const msg = done.length===1 ? done[0] : `${done.length}건을 다시 분류했어요`; flash(msg); clearTimeout(flashTimer); flashTimer = setTimeout(()=>{ if(under.textContent===msg) under.innerHTML=""; }, 5000); }
}
function flash(msg){ clearTimeout(preview.clr); under.innerHTML=`<span class="done"></span>`; under.firstChild.textContent=msg; }
// 화살표: 목록은 iOS처럼 가늘고 연한 화살표, 첫 화면 '내역 보기' 하나만 동그란 원 화살표
const CHEV = `<svg class="chv" width="7" height="12" viewBox="0 0 7 12" aria-hidden="true"><path d="M1.2 1.2 5.8 6l-4.6 4.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CHEV_ROUND = `<svg class="chv-round" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle class="chv-bg" cx="9" cy="9" r="9"/><path d="M7.6 5.6 11 9l-3.4 3.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
let shownOut = null, animId = 0, loaded = false;
// 총액에서 빼기: 카테고리나 결제수단에 켜 두면 합계·예산·달력·분석에 안 들어간다 (내역에는 흐리게 '총액 제외'로 남음)
const skipped = i => !!(S.cats.find(c=>c.name===i.c)?.skip || (i.p && methodById(i.p)?.skip));
const counted = list => list.filter(i=>!skipped(i));
function renderHome(){
  const list = items(THIS_YM);
  const out = counted(list).filter(i=>i.t==="out").reduce((s,i)=>s+i.a,0);
  // 기록을 불러온 뒤에 비어 있으면 0원에서 시작: 이번 달 첫 기록도 숫자가 올라가게
  if(!list.length){ $("open").innerHTML = `내역 보기 ${CHEV_ROUND}`; shownOut = loaded ? 0 : null; return; }
  $("open").innerHTML = `이번 달 <b class="num" id="outNum"></b> 사용 ${CHEV_ROUND}`;
  countTo(out);
}
// 금액이 바뀌면 숫자가 굴러가듯 바뀐다 (처음 열 때는 바로 표시)
function countTo(target){
  const el = $("outNum");
  cancelAnimationFrame(animId);
  const from = shownOut ?? target;
  if(from===target){ shownOut = target; el.textContent = won(target)+"원"; return; }
  // 숫자가 올라가는 건 항상, 커졌다 작아지는 효과는 '동작 줄이기'가 꺼져 있을 때만
  if(target>from && !matchMedia("(prefers-reduced-motion: reduce)").matches){ el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); }
  const t0 = performance.now(), dur = 900;
  const step = now=>{
    const p = Math.min(1,(now-t0)/dur), e = 1-Math.pow(1-p,3);
    shownOut = Math.round(from+(target-from)*e);
    el.textContent = won(shownOut)+"원";
    if(p<1) animId = requestAnimationFrame(step); else setTimeout(()=>el.classList.remove("bump"), 300);
  };
  animId = requestAnimationFrame(step);
}

/* ---------- 결제 알림 (단축어 → iOS 앱 → 여기) ---------- */
// iOS 쪽이 Preferences(monoPending)에 쌓아 둔 결제를 읽어서 기록한다.
// approved: 알림에서 [기록]을 누름 → 바로 기록 / review·pending: 앱 안에서 다시 묻기 / ignored: 버림
const nativePrefs = ()=> window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.Preferences;
// 영수증을 읽는 동안 앱을 나갔다가 돌아오면: 네이티브가 저장해 둔 결과를 입력칸에 채운다
async function takeSavedReceipt(){
  const P = nativePrefs();
  if(!P || $("cam").classList.contains("busy")) return; // 아직 읽는 중이면 그쪽이 직접 채운다
  const { value } = await P.get({ key:"monoReceipt" }).catch(()=>({}));
  if(!value) return;
  await P.remove({ key:"monoReceipt" }).catch(()=>{});
  let r; try{ r = JSON.parse(value); }catch{ return; }
  if(Date.now() - (r.ts||0) > 15*60*1000) return;
  if(r.readable===false || !(r.total>0)) return flash("영수증 금액을 읽지 못했어요. 다시 찍어 주세요.");
  q.value = receiptLine({ merchant:r.merchant, total:Math.round(r.total), date:/^\d{4}-\d{2}-\d{2}$/.test(r.date||"") ? r.date : "", payment:r.payment||"" });
  preview(); // 앱으로 돌아왔을 때 키보드는 올리지 않는다
}
async function readPending(P){ const {value} = await P.get({key:"monoPending"}); try{ return JSON.parse(value||"[]"); }catch(e){ return []; } }
let syncing = false;
async function syncPending(){
  const P = nativePrefs();
  if(!P || syncing || !document.documentElement.classList.contains("splash-done")) return;
  syncing = true;
  try{
    const q = await readPending(P);
    if(!q.length) return;
    const handled = new Set(q.map(x=>x.id));
    noteLinks(q);
    const added = [];
    // 단축어 '빠른 기록'으로 직접 적은 글은 바로 기록
    for(const x of q.filter(x=>x.status==="input")){ const it = recordText(x.text, x.ts); if(it) added.push(it); }
    // 결제 알림은 바로 기록하지 않고 입력칸 아래 '받은 결제'에 쌓는다 → 누르면 입력칸으로, 고치고 ✓
    const lines = []; let noAmount = 0;
    for(const x of q.filter(x=>["approved","review","pending"].includes(x.status))){
      const r = await api("POST","payment/parse",{text:x.text, fast:true});
      if(!r.cancel && r.total>0) lines.push({ merchant:r.merchant || "결제", total:r.total, date:r.date || ymd(new Date(x.ts || Date.now())), payment:r.payment || "", src:"pay" });
      else if(!r.cancel && /잔액|누적|승인|결제/.test(x.text)) noAmount++; // 결제 같은데 금액이 안 온 알림: 말없이 버리지 않는다
    }
    // 처리한 것만 지운다 (그 사이 새로 들어온 건 남김)
    const latest = await readPending(P);
    await P.set({key:"monoPending", value: JSON.stringify(latest.filter(x=>!handled.has(x.id)))});
    renderHome(); if(sheetOpen) renderSheet();
    if(added.length===1){ lastAdded = added[0]; showDone(added[0], false); }
    else if(added.length>1) flash(`${added.length}건 기록했어요.`);
    if(lines.length){ if(sheetOpen) closeSheet(); addInbox(lines); }
    if(noAmount && !lines.length && !added.length) flash(`금액이 없는 결제 알림이 ${noAmount}건 왔어요. 직접 적어 주세요.`);
  } finally { syncing = false; }
}
// 문자인지 애플페이인지 대강 가려서 마지막으로 들어온 때를 남긴다 (설정에 '연결됨' 표시용)
function noteLinks(q){
  S.links = S.links || {pay:0, sms:0, app:0};
  let changed=false;
  for(const x of q){
    // 문자([Web발신]) / 카드·은행 앱 알림(승인·일시불 등) / 그 밖은 애플페이(월렛)
    const k = /Web발신/.test(x.text) ? "sms" : /승인|일시불|할부|누적|잔액|\[.*카드\]|결제/.test(x.text) ? "app" : "pay";
    const t = x.ts || Date.now();
    if(t > (S.links[k]||0)){ S.links[k]=t; changed=true; }
  }
  if(changed) saveSettings();
}
window.addEventListener("monoPending", ()=>syncPending());
// 아이콘 길게 누르기 메뉴: 빠른 기록 → 입력칸 / 영수증 스캔 → 카메라·사진 고르기
async function takeQuickAction(){
  const P = nativePrefs(); if(!P || !document.documentElement.classList.contains("splash-done")) return;
  const { value } = await P.get({ key:"monoAction" }).catch(()=>({}));
  if(!value) return;
  await P.remove({ key:"monoAction" }).catch(()=>{});
  if(sheetOpen) closeSheet();
  if(value==="scan") $("camFile").click(); else q.focus();
}
window.addEventListener("monoAction", ()=>takeQuickAction());
document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState==="visible"){ syncPending(); takeSavedReceipt(); setTimeout(()=>retryUnsorted(), 2500); } });

/* ---------- 첫 화면 로고: 쫀득 합체 ---------- */
// 글자 4개(m·o·n·o)가 가운데로 모여 울퉁불퉁한 반죽 덩이(구멍 없음)가 됐다가, 꾹 눌리고, 쫀득하게 떨어진다.
// 구이(goo) 필터: 흐리게 한 뒤 투명도를 잘라서 가까운 글자끼리 붙어 보이게 + 자르는 기준을 바꿔 두께도 조절.
// 각 글자에 반죽 원을 하나씩 달아 모였을 때 빈틈·o 구멍을 메운다 (큰 타원 하나로 메우면 너무 매끈해서).
// 덜컥 없이 시작·끝: 필터 결과 = 원래 글자 위에 구이를 겹친 것. 처음·끝에는 구이를 원래 글자보다 가늘게(자르는 기준↑) 해서
// 겉모습이 원래 로고와 똑같다 → 그 상태에서 필터를 켜고 끄고, 사이에서 구이 두께를 부드럽게 올렸다 내린다.
// 앱을 열 때 한 번, 로고를 누르면 한 번 (반복하지 않음). 움직임 줄이기 설정이면 안 움직임.
const logoMotion = (()=>{
  const svg = $("logoMark"), g = $("lmG"), uses = [...g.querySelectorAll(":scope > use")], fills = [...$("lmFill").children];
  const bl = $("lmBl"), cm = $("lmCm");
  const C = [[80,170],[135,140],[172,180],[260,168]], R = [30,20,24,30], MID = [167,168], T = 4.4;
  const ease = t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  const spring = t=>1-Math.exp(-5.5*t)*Math.cos(13*t);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0, t0 = 0;
  function frame(now){
    const t = (now-t0)/1000, p = t/T;
    if(p>=1){ rest(); return; }
    let pull=0, sc=1, sq=0, th=0, blob=0, spin=0;
    if(p<.1){}
    else if(p<.4){ const k=ease((p-.1)/.3); pull=k*.7; sc=1-k*.18; th=k*2.4; blob=k; }
    else if(p<.54){ const k=(p-.4)/.14; pull=.7; sc=.82; sq=Math.sin(k*Math.PI); th=2.4+sq*.8; blob=1; spin=Math.sin(k*Math.PI*2)*7; }
    else{ const k=(p-.54)/.46, s=spring(k*1.2); pull=.7*(1-s); sc=.82+.18*s; blob=Math.max(0,1-k*3.4); th=2.4*(1-spring(k*1.05))-Math.sin(Math.min(1,k*2.6)*Math.PI)*2.6;
      th *= Math.max(0, 1-Math.max(0,k-.7)/.3); } // 끝에서는 원래 두께로 부드럽게
    const pos = [];
    uses.forEach((u,i)=>{
      const [cx,cy]=C[i], dx=(MID[0]-cx)*pull+Math.sin(t*2.3+i*2.1)*pull*10, dy=(MID[1]-cy)*pull+Math.cos(t*2.7+i)*pull*8, w=Math.sin(t*3+i*1.7)*pull*18;
      pos.push([cx+dx, cy+dy]);
      u.setAttribute("transform", `translate(${cx+dx} ${cy+dy}) rotate(${w+spin}) scale(${sc*(1+sq*.2)} ${sc*(1-sq*.24)}) translate(${-cx} ${-cy})`);
    });
    fills.forEach((f,i)=>{
      if(i<4){ f.setAttribute("cx", pos[i][0]); f.setAttribute("cy", pos[i][1]+sq*6); f.setAttribute("r", blob*R[i]*(1+Math.sin(t*4+i*2)*.12)); }
      else{ f.setAttribute("cx", MID[0]+Math.sin(t*1.9)*10); f.setAttribute("cy", MID[1]+6); f.setAttribute("r", blob*26); }
    });
    // 구이가 드러나는 정도: 처음 0.1 동안 서서히 켜고, 마지막 0.12 동안 서서히 끈다 (꺼진 상태 = 원래 로고 그대로)
    const sm = x=>{ x=Math.min(1,Math.max(0,x)); return x*x*(3-2*x); };
    const on = sm(p/.1) * sm((1-p)/.12);
    bl.setAttribute("stdDeviation", 5+blob*3);
    cm.setAttribute("values", `1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 22 ${-18+(8+th+blob*2)*on}`);
    raf = requestAnimationFrame(frame);
  }
  // 멈춰 있을 때는 필터 없이 원래 로고 그대로 (또렷하게)
  function rest(){
    cancelAnimationFrame(raf); raf = 0;
    g.removeAttribute("filter"); uses.forEach(u=>u.removeAttribute("transform")); fills.forEach(f=>f.setAttribute("r",0));
    cm.setAttribute("values", "1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 22 -18");
  }
  function play(){
    if(raf || still.matches || document.visibilityState!=="visible") return;
    g.setAttribute("filter","url(#lmGoo)"); t0 = performance.now(); raf = requestAnimationFrame(frame);
  }
  svg.addEventListener("click", play);
  document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState!=="visible" && raf) rest(); });
  return { play, soon: ()=>setTimeout(play, 500) };
})();

/* ---------- 시작 애니메이션 ---------- */
let appReady = false;
function runSplash(){
  const sp = $("splash"), svg = $("splashSvg"), logoImg = document.querySelector(".logo .mark");
  const finish = ()=>{ document.documentElement.classList.add("splash-done"); syncPending(); logoMotion.soon(); }; // 키보드는 자동으로 올리지 않는다 (입력창을 눌러야 올라옴)
  if(!sp) return finish();
  if(sp.dataset.style==="fade") return splashFade(sp, logoImg, finish);
  if(sp.dataset.style==="none") return splashNone(logoImg, finish);
  const set = (id, k, v)=>$(id).setAttribute(k, v);
  const ease = t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2, out = t=>1-Math.pow(1-t,3), clamp = t=>Math.min(1,Math.max(0,t));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t0 = performance.now();
  let shrinkAt = null;
  const frame = now=>{
    const t = now - t0;
    // 1) o가 구멍에서 그대로 미끄러져 나오며 mono가 된다 (0.15~0.9초)
    const p = reduce ? 1 : ease(clamp((t-150)/750));
    set("spM","transform",`translate(${118.44*(1-p)} 0)`); set("spN","transform",`translate(${-6.93*(1-p)} 0)`);
    set("spO1","cx",245.03+6.93*p); set("spO2","cx",370.96+132.86*p);
    const moving = t >= 150 || reduce;
    set("spH1","opacity",moving?0:1); set("spH2","opacity",moving?0:1);
    // 겹친 곳 빼기: 움직이는 동안만 켠다 (멈춰 있을 땐 구멍을 꽉 채운 모양 그대로)
    if(moving && !$("spGlyphs").hasAttribute("mask")){ set("spGlyphs","mask","url(#spMaskG)"); set("spOs","mask","url(#spMaskO)"); }
    set("spMO1","cx",245.03+6.93*p); set("spMO2","cx",370.96+132.86*p);
    set("spMM","transform",`translate(${118.44*(1-p)} 0)`); set("spMN","transform",`translate(${-6.93*(1-p)} 0)`);
    // 2) n 아래 홈이 위에서 아래로 열린다 (0.9~1.25초)
    set("spSlotRect","y", 170 + 32*(reduce ? 1 : out(clamp((t-900)/350))));
    // 3) 기록을 다 불러왔고 최소 1.5초가 지나면(늦어도 3초) 검색창 위 로고 자리로 줄어든다
    if(shrinkAt===null && ((appReady && logoImg.getBoundingClientRect().width>0 && t>=1500) || t>=3000)) shrinkAt = t;
    if(shrinkAt!==null) return shrink();
    requestAnimationFrame(frame);
  };
  // 3) 줄어들기: 위치는 한 번만 재고, 주황 판과 글자를 transform만으로 옮긴다 (레이아웃·clip-path 없음 → 안 버벅임)
  //    크기에 스프링을 곱해서, 줄어드는 도중에 비율은 그대로 조금 더 작아졌다가 살짝 커지며 자리 잡는다 (쫀득)
  function shrink(){
    $("spGlyphs").removeAttribute("mask"); $("spOs").removeAttribute("mask"); // 움직임이 끝났으니 무거운 마스크는 뗀다
    const W = innerWidth, H = innerHeight, lg = logoImg.getBoundingClientRect();
    const w0 = Math.min(230, W*.62), h0 = w0*254.52/615.97, sF = lg.width / w0;
    const c1x = lg.left + lg.width/2, c1y = lg.top + lg.height/2;
    const bg = document.createElement("div"); bg.className = "sp-bg"; sp.prepend(bg); sp.style.background = "transparent";
    svg.style.transition = "none";
    const MOVE = reduce ? 200 : 560, END = reduce ? 200 : 1100, t0 = performance.now();
    const step = now=>{
      const t = now - t0, p = out(clamp(t/MOVE));
      let k = 1; // 스프링: 0.24초부터 출렁 (최저 약 0.87 → 약 1.03 → 1)
      if(!reduce){ const u = (t-240)/1000; if(u>0) k = 1 - .26*Math.exp(-4.5*u)*Math.sin(10.5*u); }
      const cx = W/2 + (c1x - W/2)*p, cy = H/2 + (c1y - H/2)*p;
      const bw = (W + (lg.width - W)*p)*k, bh = (H + (lg.height - H)*p)*k, gs = (1 + (sF-1)*p)*k;
      bg.style.transform = `translate(${cx-bw/2}px, ${cy-bh/2}px) scale(${bw/W}, ${bh/H})`;
      svg.style.transform = `translate(${cx - W/2 - w0*gs/2}px, ${cy - H/2 - h0*gs/2}px) scale(${gs})`;
      if(t >= END) return finish();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  requestAnimationFrame(frame);
}

// C · 스플래시 없이: 처음엔 배경만 → 0.6초 쉬고 → 로고 → 입력창 → 안내 → 아래 글이 차례로 떠오른다
//   키보드(커서)는 입력창이 다 자리 잡은 뒤에 올린다: 움직이는 중에 올리면 iOS가 커서를 엉뚱한 곳(글자 사이)에 그린다
function splashNone(logoImg, finish){
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t0 = performance.now(), E = "cubic-bezier(.32,.72,0,1)", HOLD = 600, GAP = 160, DUR = 800;
  const wait = ()=>{
    if(!((appReady && performance.now()-t0 >= HOLD) || performance.now()-t0 >= 1800)) return requestAnimationFrame(wait);
    const els = [logoImg, document.querySelector(".field"), $("ai"), document.querySelector(".foot")];
    if(reduce) return finish();
    els.forEach((el,k)=>el?.animate([{opacity:0,transform:"translateY(12px)"},{opacity:1,transform:"none"}],{duration:DUR,delay:k*GAP,easing:E,fill:"backwards"}));
    document.documentElement.classList.add("splash-done"); syncPending(); logoMotion.soon(); setTimeout(takeSavedReceipt, GAP*4 + DUR); setTimeout(takeQuickAction, GAP + DUR + 50);
  };
  requestAnimationFrame(wait);
}
// A · 조용히 녹아들기: 완성된 mono 글자가 떠 있다가, 주황이 스르르 걷히며 로고가 제자리에 내려앉고 입력창·아래 글이 뒤따라 떠오른다
function splashFade(sp, logoImg, finish){
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t0 = performance.now(), E = "cubic-bezier(.32,.72,0,1)";
  const wait = ()=>{
    const t = performance.now() - t0;
    if(!((appReady && logoImg.getBoundingClientRect().width>0 && t>=700) || t>=2500)) return requestAnimationFrame(wait);
    if(reduce){ sp.animate([{opacity:1},{opacity:0}],{duration:200,fill:"forwards"}).onfinish = finish; return; }
    document.documentElement.classList.add("splash-fading");
    sp.animate([{opacity:1},{opacity:0}],{duration:650,easing:"ease",fill:"forwards"});
    $("splashSvg").animate([{opacity:1,transform:"translate(-50%,-50%) scale(1)"},{opacity:0,transform:"translate(-50%,-50%) scale(.94)"}],{duration:420,easing:"ease",fill:"forwards"});
    logoImg.animate([{opacity:0,transform:"scale(1.18)"},{opacity:1,transform:"scale(1)"}],{duration:720,delay:120,easing:E,fill:"backwards"});
    [document.querySelector(".field"), $("ai"), document.querySelector(".foot")].forEach((el,k)=>{
      el?.animate([{opacity:0,transform:"translateY(8px)"},{opacity:1,transform:"none"}],{duration:620,delay:280+k*90,easing:E,fill:"backwards"});
    });
    setTimeout(()=>{ document.documentElement.classList.remove("splash-fading"); finish(); }, 760);
  };
  requestAnimationFrame(wait);
}

/* ---------- 영수증 ---------- */
// 사진을 줄여서(긴 변 1280px JPEG) Gemini에 보낸다: 글자는 충분히 읽히고 올리는 양은 절반 가까이 줄어든다
async function shrinkImage(file){
  const url = URL.createObjectURL(file);
  try{
    const img = await new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=no; i.src=url; });
    const k = Math.min(1, 1280/Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth*k); c.height = Math.round(img.naturalHeight*k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return { mime:"image/jpeg", data: c.toDataURL("image/jpeg", .75).split(",")[1] };
  } finally { URL.revokeObjectURL(url); }
}
// 읽은 결과를 입력칸에 한 줄로: 확인하고 ✓를 누르면 기록
function receiptLine(r){
  const parts = [];
  if(r.date && r.date!==TODAY){ const [,m,d] = r.date.split("-").map(Number); parts.push(`${m}월 ${d}일`); }
  parts.push(r.merchant || "영수증", won(r.total)+"원");
  if(r.payment) parts.push(r.payment);
  return parts.join(" ");
}
$("camFile").addEventListener("change", async e=>{
  const files = [...e.target.files]; e.target.value = "";
  if(!files.length) return;
  // 읽는 동안: 아이콘엔 주황 스캔선, 입력창 안내 글은 "영수증 읽는 중…" (점이 하나씩 늘어남)
  // 1장이면 읽은 결과를 바로 입력칸에, 여러 장이면 읽히는 대로 입력칸 아래 '받은 결제'에 카드로 쌓는다
  const cam = $("cam"), form = $("form"), ph = q.placeholder, many = files.length>1;
  cam.classList.add("busy"); form.classList.add("reading");
  let n = 0, k = 0; const tick = ()=>{ q.placeholder = "영수증 읽는 중" + (many ? ` ${k+1}/${files.length}` : "") + ".".repeat(n++ % 4); };
  tick(); const dots = setInterval(tick, 400);
  let ok = 0, bad = 0, err = "";
  try{
    for(k=0; k<files.length; k++){
      try{
        const r = await api("POST","receipt", await shrinkImage(files[k]));
        if(r.error){ bad++; err = r.error; if(!ok && /키|한도/.test(r.error)) break; } // 키·한도 문제면 다음 장도 실패하니 멈춤
        else if(many){ ok++; addInbox([{ ...r, src:"receipt" }]); }
        else { ok++; q.value = receiptLine(r); preview(); q.focus(); }
      }catch(x){ bad++; }
    }
  }finally{ clearInterval(dots); q.placeholder = ph; cam.classList.remove("busy"); form.classList.remove("reading"); }
  if(!ok) flash(err || "영수증을 읽지 못했어요. 다시 찍어 주세요.");
  else if(bad) flash(`영수증 ${bad}장은 읽지 못했어요.`);
});

/* ---------- 받은 결제함: 입력칸 아래에 쌓이는 카드 (아이폰 알림 센터처럼) ---------- */
// 결제 알림·영수증 여러 장은 바로 기록하지 않고 여기에 쌓는다. 카드를 누르면 입력칸으로 옮겨지고(고친 뒤 ✓로 기록),
// 왼쪽으로 밀면 기록하지 않고 지운다 (아이폰 알림처럼). 2건 이상이면 겹쳐 쌓인 모양 → 누르면 아래로 펼쳐져서 아무 건이나 고른다.
// 펼쳐도 입력칸·로고는 움직이지 않는다: 카드 더미는 자리를 차지하지 않고 아래로만, '내역 보기' 위까지 (넘치면 스크롤 + 아래 흐림).
const INBOX_KEY = "monoInbox";
let inbox = (()=>{ try{ const v = JSON.parse(localStorage.getItem(INBOX_KEY)||"[]"); return Array.isArray(v) ? v : []; }catch(e){ return []; } })();
let inboxOpen = false;
const saveInbox = ()=>{ try{ localStorage.setItem(INBOX_KEY, JSON.stringify(inbox)); }catch(e){} };
const IB_ICON = {
  pay: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/></svg>`,
  receipt: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z"/><path d="M9 8.5h6M9 12h6M9 15.5h3"/></svg>`,
};
// list: [{merchant, total, payment, date, src:"pay"|"receipt"}]
function addInbox(list){
  const add = list.filter(r=>r && r.total>0).map(r=>({ id:uid(), ts:Date.now(), src:r.src||"pay", m:r.merchant || (r.src==="receipt"?"영수증":"결제"), a:Math.round(r.total), p:r.payment||"", d:/^\d{4}-\d{2}-\d{2}$/.test(r.date||"") ? r.date : "" }));
  if(!add.length) return;
  inbox = [...add.reverse(), ...inbox]; // 새로 온 게 맨 위
  saveInbox(); renderInbox("fresh");
}
function takeInbox(id){
  const x = inbox.find(v=>v.id===id); if(!x) return;
  inbox = inbox.filter(v=>v!==x); if(inbox.length<2) inboxOpen = false;
  saveInbox(); renderInbox();
  clearTimeout(preview.clr); under.innerHTML = ""; lastAdded = null;
  q.value = receiptLine({ merchant:x.m, total:x.a, date:x.d, payment:x.p }); preview(); q.focus();
}
function dropInbox(id){
  inbox = inbox.filter(v=>v.id!==id); if(inbox.length<2) inboxOpen = false;
  saveInbox(); renderInbox();
}
// 더미째 밀면 모두 지움 → 입력칸 아래에 '실행 취소'
function dropAllInbox(){
  const gone = inbox; inbox = []; inboxOpen = false; saveInbox(); renderInbox();
  clearTimeout(preview.clr);
  under.innerHTML = `<span class="done">받은 결제 ${gone.length}건을 지웠어요</span> <button type="button" class="ib-undo">실행 취소</button>`;
  under.querySelector(".ib-undo").onclick = ()=>{ inbox = gone.concat(inbox); saveInbox(); under.innerHTML = ""; renderInbox("fresh"); };
  preview.clr = setTimeout(()=>{ if(under.querySelector(".ib-undo")) under.innerHTML = ""; }, 6000);
}
const IB_TRASH = `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5 5.5l.8 10.2a1.5 1.5 0 0 0 1.5 1.3h5.4a1.5 1.5 0 0 0 1.5-1.3L15 5.5M8.3 8.5v5.5M11.7 8.5v5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const IB_SPRING = "cubic-bezier(.3,1.35,.45,1)"; // 살짝 지나쳤다 돌아오는 쫀득한 느낌
// anim: "fresh"(새로 들어옴) · "open"(펼침) · "close"(접힘)
function renderInbox(anim){
  const box = $("inbox"), n = inbox.length;
  const prevTop = box.querySelector(".ib-sw")?.getBoundingClientRect().top; // 맨 위 카드가 있던 자리 (펼치고 접을 때 기준)
  if(!n){ box.hidden = true; box.innerHTML = ""; return; }
  const many = n>1, open = inboxOpen && many;
  box.hidden = false; box.classList.toggle("open", open);
  const shown = open ? inbox : inbox.slice(0,1);
  box.innerHTML =
    (open ? `<div class="ib-head"><span>받은 결제 ${n}건</span><button type="button" class="ib-fold">접기</button></div>` : "") +
    shown.map((x,i)=>`<div class="ib-sw">${!i && many && !open ? `<div class="ib-plate p1"></div>${n>2?`<div class="ib-plate p2"></div>`:""}` : ""}<div class="ib-del" aria-hidden="true">${IB_TRASH}${!i && many && !open ? `<span>모두</span>` : ""}</div><div class="ib-card" data-ib="${x.id}" role="button" tabindex="0"><span class="ib-ic">${IB_ICON[x.src]||IB_ICON.pay}</span><span class="ib-t"><b></b><small></small></span><span class="ib-a num"></span></div></div>`).join("");
  box.querySelectorAll(".ib-card").forEach(el=>{
    const x = inbox.find(v=>v.id===el.dataset.ib);
    el.querySelector("b").textContent = x.m;
    el.querySelector(".ib-a").textContent = won(x.a)+"원";
    const sub = [x.p, x.d && x.d!==TODAY ? dayLabel(x.d) : "", x.src==="receipt" ? "영수증" : "결제 알림"].filter(Boolean);
    if(many && !open) sub.push(`${n-1}건 더`);
    el.querySelector("small").textContent = sub.join(" · ");
  });
  fitInbox();
  if(anim==="fresh"){ box.classList.remove("enter"); void box.offsetWidth; box.classList.add("enter"); }
  const sws = [...box.querySelectorAll(".ib-sw")];
  if(anim==="open" && prevTop!=null){
    // 펼치기: 모든 카드가 더미 자리(맨 위 카드 + 뒤로 살짝 겹친 자리)에서 출발해 제자리로 쫀득하게
    sws.forEach((w,i)=>{
      const k = Math.min(i,2), dy = prevTop - w.getBoundingClientRect().top + k*8;
      w.style.zIndex = n-i;
      w.animate([{ transform:`translateY(${dy}px) scale(${1-k*.05})`, opacity: i>2?0:1 }, { transform:"none", opacity:1 }],
        { duration: 560, delay: Math.min(i,6)*28, easing: IB_SPRING, fill:"backwards" }).onfinish = ()=>{ w.style.zIndex = ""; };
    });
    box.querySelector(".ib-head")?.animate([{opacity:0, transform:"translateY(6px)"},{opacity:1, transform:"none"}], {duration:260, easing:"ease-out"});
  }
  if(anim==="close" && sws[0]){
    // 접힌 직후: 맨 위 카드만 살짝 내려앉았다 올라온다 (모양은 그대로, 위치만)
    sws[0].animate([{ transform:"none" }, { transform:"translateY(3px)" }, { transform:"none" }], { duration: 300, easing: "ease-out" });
  }
}
// 접기: 아래 카드들이 맨 위 카드 밑으로 들어가며 더미 판(p1·p2)과 똑같은 자리·폭이 된 뒤 더미로 바꾼다 → 바뀌는 순간 모양 차이 없음
function foldInbox(){
  const box = $("inbox"), sws = [...box.querySelectorAll(".ib-sw")];
  if(sws.length<2){ inboxOpen = false; return renderInbox(); }
  box.scrollTop = 0; box.classList.remove("fade");
  const head = box.querySelector(".ib-head");
  const lift = head ? sws[0].getBoundingClientRect().top - head.getBoundingClientRect().top : 0; // 머리줄이 빠지면 올라갈 만큼
  const r0 = sws[0].getBoundingClientRect(), W = r0.width;
  const D = 320, EASE = "cubic-bezier(.5,0,.3,1)";
  head?.animate([{opacity:1},{opacity:0}], {duration:160, fill:"forwards"});
  sws[0].style.zIndex = 50;
  sws[0].animate([{ transform:"none" }, { transform:`translateY(${-lift}px)` }], { duration: D, easing: EASE, fill:"forwards" });
  let last;
  sws.forEach((w,i)=>{
    if(!i) return;
    const k = Math.min(i,2), r = w.getBoundingClientRect();
    // 더미 판 자리: 맨 위 카드 바닥에서 k*8px 아래가 바닥, 양쪽 k*10px 좁게
    const dy = (r0.bottom - lift + k*8) - r.bottom, sx = (W - k*20)/W;
    w.style.zIndex = 50-i; w.style.transformOrigin = "50% 100%";
    w.querySelectorAll(".ib-card > *").forEach(c=>c.animate([{opacity:1},{opacity:0}], {duration:D*.6, fill:"forwards"})); // 글자는 먼저 사라짐 (유리 뒤로 비치지 않게)
    // 끝에선 더미 판처럼 바닥 8px만 남김 (반투명 유리가 겹쳐 보이지 않게)
    last = w.animate([{ transform:"none", opacity:1, clipPath:"inset(-30px -30px -30px -30px)" }, { transform:`translateY(${dy}px) scaleX(${sx})`, opacity: i>2?0:(k===2?.7:1), clipPath:`inset(${r.height-8}px -30px -30px -30px)` }],
      { duration: D, easing: EASE, fill:"forwards" });
  });
  last.onfinish = ()=>{ inboxOpen = false; renderInbox("close"); };
}
// 카드 더미 높이: '내역 보기' 버튼 위까지. 넘치면 스크롤되고 아래쪽은 흐려진다
function fitInbox(){
  const box = $("inbox"); if(box.hidden) return;
  box.style.maxHeight = "";
  const top = box.getBoundingClientRect().top, foot = document.querySelector(".foot").getBoundingClientRect().top;
  box.style.maxHeight = Math.max(80, foot - top - 4) + "px";
  box.classList.toggle("fade", box.scrollHeight > box.clientHeight + 1);
}
addEventListener("resize", fitInbox);
new ResizeObserver(fitInbox).observe($("under")); // 입력 미리보기 줄이 늘면 더미도 내려가니 다시 잰다
// 왼쪽으로 밀어 지우기 (내역처럼): 밀수록 오른쪽에 빨간 휴지통이 늘어나고, 충분히 밀었거나 휙 튕기면 날아가며 지워진다
let ibSwipe = null, ibSwipedAt = 0;
const IB_GAP = 8; // 카드와 휴지통 사이
$("inbox").addEventListener("pointerdown", e=>{
  const card = e.target.closest(".ib-card"); if(!card) return;
  const all = inbox.length>1 && !inboxOpen; // 더미 상태에서 밀면 전부
  ibSwipe = { card, all, plates: all ? [...card.parentElement.querySelectorAll(".ib-plate")] : [], sw:card.parentElement, del:card.previousElementSibling, id:e.pointerId, x:e.clientX, y:e.clientY, dx:0, on:false, lx:e.clientX, lt:performance.now(), v:0, armed:false };
});
function ibPaint(s, dx){
  const w = s.card.offsetWidth, pull = Math.max(0, -dx - IB_GAP);
  s.card.style.transform = dx ? `translateX(${dx}px)` : "";
  s.plates.forEach(pl=>{ pl.style.transition = "none"; pl.style.transform = dx ? `translateX(${dx}px)` : ""; });
  s.del.style.width = pull + "px";
  const armed = -dx > w*.4;
  s.del.classList.toggle("armed", armed);
  if(armed !== s.armed){ s.armed = armed; if(armed) tick(); } // 지워질 만큼 밀면 '톡'
  for(const c of s.del.children) c.style.opacity = Math.min(1, pull/36);
}
$("inbox").addEventListener("pointermove", e=>{
  const s = ibSwipe; if(!s || e.pointerId!==s.id) return;
  const dx = e.clientX-s.x, dy = e.clientY-s.y;
  if(!s.on){
    if(Math.abs(dx)>8 && Math.abs(dx)>Math.abs(dy)*1.2){ s.on = true; s.card.setPointerCapture(e.pointerId); s.card.style.transition = s.del.style.transition = "none"; }
    else if(Math.abs(dy)>8) ibSwipe = null; // 세로로 움직이면 스크롤
    return;
  }
  const now = performance.now(); s.v = (e.clientX-s.lx)/Math.max(1, now-s.lt); s.lx = e.clientX; s.lt = now;
  s.dx = dx<0 ? dx : dx*.15; // 오른쪽은 살짝만 (고무줄)
  ibPaint(s, s.dx);
});
const ibSwipeEnd = e=>{
  const s = ibSwipe; if(!s || e.pointerId!==s.id) return; ibSwipe = null;
  if(!s.on) return;
  ibSwipedAt = Date.now();
  if(performance.now()-s.lt > 80) s.v = 0; // 멈췄다가 놓으면 '휙'이 아님
  const w = s.card.offsetWidth;
  const ease = "cubic-bezier(.3,.7,.3,1)";
  s.card.style.transition = `transform .26s ${ease}, opacity .26s`; s.del.style.transition = `width .26s ${ease}, opacity .26s`;
  if(e.type!=="pointercancel" && (s.dx < -w*.4 || (s.dx < -30 && s.v < -.5))){ // 시스템이 터치를 끊으면(취소) 지우지 않고 제자리로
    // 지우기: 카드는 왼쪽으로 날아가고 휴지통이 그 자리를 채운 뒤, 줄이 접히며 사라진다
    s.card.style.transform = `translateX(${-w-40}px)`; s.card.style.opacity = "0";
    s.plates.forEach(pl=>{ pl.style.transition = s.card.style.transition; pl.style.transform = `translateX(${-w-40}px)`; pl.style.opacity = "0"; });
    s.del.classList.add("armed"); s.del.style.width = w + "px";
    setTimeout(()=>{
      const h = s.sw.offsetHeight;
      s.sw.animate([{ height:h+"px", marginBottom:"0px", opacity:1 }, { height:"0px", marginBottom:-IB_GAP+"px", opacity:0 }], { duration: 220, easing: "ease-in", fill:"forwards" })
        .onfinish = ()=> s.all ? dropAllInbox() : dropInbox(s.card.dataset.ib);
    }, 200);
  }else{
    s.card.style.transition = s.del.style.transition = `transform .36s ${IB_SPRING}, width .36s ${IB_SPRING}`;
    s.card.style.transform = ""; s.del.style.width = "0px"; s.del.classList.remove("armed"); s.armed = false;
    s.plates.forEach(pl=>{ pl.style.transition = `transform .36s ${IB_SPRING}`; pl.style.transform = ""; });
  }
};
$("inbox").addEventListener("pointerup", ibSwipeEnd);
$("inbox").addEventListener("pointercancel", ibSwipeEnd);
$("inbox").addEventListener("click", e=>{
  if(Date.now()-ibSwipedAt < 350) return; // 밀고 난 직후의 클릭은 무시
  if(e.target.closest(".ib-fold")) return foldInbox();
  const card = e.target.closest(".ib-card"); if(!card) return;
  if(inbox.length>1 && !inboxOpen){ inboxOpen = true; return renderInbox("open"); } // 쌓인 상태: 먼저 펼친다
  takeInbox(card.dataset.ib);
});
$("inbox").addEventListener("keydown", e=>{
  if(!e.target.classList.contains("ib-card")) return;
  if(e.key==="Enter"){ e.preventDefault(); e.target.click(); }
  if(e.key==="Delete" || e.key==="Backspace"){ e.preventDefault(); dropInbox(e.target.dataset.ib); } // 키보드로 지우기
});
renderInbox();

/* ---------- edits ---------- */
function find(id){ for(const ym in S.months){ const i=S.months[ym].findIndex(x=>x.id===id); if(i>-1) return [ym,i]; } return [null,-1]; }
// 날짜 바꾸기: 달이 바뀌면 그 달 목록으로 옮긴다
// Mono 스타일 날짜 고르기: 오늘·어제·그제 바로 고르기 + 내역 달력과 같은 모양의 달력 (미래는 못 고름)
function openDatePicker(cur, onPick, onCancel){
  let sel = cur, ym = cur.slice(0,7);
  const as = showAS(`<form class="g" id="dpForm"><div class="dp-head"><b id="dpTitle"></b></div>
    <div class="dp-nav"><button type="button" id="dpPrev" aria-label="이전 달"><svg width="8" height="13" viewBox="0 0 10 16" aria-hidden="true"><path d="M7.5 2 1.5 8l6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="button" id="dpNext" aria-label="다음 달"><svg width="8" height="13" viewBox="0 0 10 16" aria-hidden="true"><path d="M2.5 2l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
    <div class="dp-wk">${WD.map(w=>`<span>${w}</span>`).join("")}</div><div class="dp-grid" id="dpGrid"></div>
    <button class="btn b" type="submit" id="dpOk"></button></form><div class="g"><button class="btn b" type="button" id="dpCancel">취소</button></div>`);
  const draw = ()=>{
    const [y,m] = ym.split("-").map(Number), first = new Date(y,m-1,1).getDay(), dim = daysIn(ym);
    $("dpTitle").textContent = `${y}년 ${m}월`;
    let h = ""; for(let i=0;i<first;i++) h += `<span></span>`;
    for(let d=1; d<=dim; d++){ const ds=`${ym}-${String(d).padStart(2,"0")}`;
      h += `<button type="button" class="dp-d${ds===TODAY?" today":""}${ds===sel?" sel":""}" data-d="${ds}" ${ds>TODAY?"disabled":""}><span>${d}</span></button>`; }
    $("dpGrid").innerHTML = h;
    $("dpNext").disabled = ym >= THIS_YM;
    const [, sm, sd] = sel.split("-").map(Number);
    $("dpOk").textContent = sel===cur ? "닫기" : `${sm}월 ${sd}일로 바꾸기`;
  };
  $("dpGrid").addEventListener("click", e=>{ const b=e.target.closest("[data-d]"); if(b && !b.disabled){ sel=b.dataset.d; draw(); } });
  $("dpPrev").onclick=()=>{ ym=shiftYm(ym,-1); draw(); };
  $("dpNext").onclick=()=>{ if(ym<THIS_YM){ ym=shiftYm(ym,1); draw(); } };
  // X 없이: 바깥을 누르면 편집 창으로 돌아간다
  as.querySelector(".pop-x")?.remove();
  const done = fn=>()=>{ $("scrim2").onclick = dismissAS; fn(); };
  $("scrim2").onclick = done(onCancel);
  $("dpForm").onsubmit=e=>{ e.preventDefault(); done(()=>onPick(sel))(); };
  $("dpCancel").onclick=done(onCancel);
  draw();
}
function moveDate(id, d){
  const [ym,i]=find(id); if(!ym) return;
  const it=S.months[ym][i]; it.d=d;
  const nym=d.slice(0,7);
  if(nym!==ym){ S.months[ym].splice(i,1); (S.months[nym] ||= []).push(it); }
  api("PATCH","items/"+id,{d}).catch(fail);
  renderHome(); if(sheetOpen) renderSheet();
}
function update(id, patch, learn){
  const [ym,i]=find(id); if(!ym) return;
  Object.assign(S.months[ym][i],patch);
  api("PATCH","items/"+id,{...patch, learn:!!learn}).catch(fail);
  renderHome(); if(sheetOpen) renderSheet();
}
function remove(id){
  const [ym,i]=find(id); if(!ym) return;
  S.months[ym].splice(i,1);
  api("DELETE","items/"+id).catch(fail);
  renderHome(); if(sheetOpen) renderSheet();
}

/* ---------- sheet ---------- */
let sheetOpen=false, editingBudget=false, view="list", txOpen=false, selDay=null;
let txMode = "list"; // 내역은 목록이 기본, 달력은 아이콘을 눌렀을 때만
function openSheet(v){
  q.blur(); window.scrollTo(0,0); txOpen=false; selDay=null; txMode="list"; filter=null; sheetOpen=true; view=v||"list"; S.view=THIS_YM; renderSheet();
  $("scroll").scrollTop = 0;
  animateMeter();
  const sh=$("sheet"); sh.classList.add("fresh"); clearTimeout(openSheet.t); openSheet.t=setTimeout(()=>sh.classList.remove("fresh"), 1400);
  requestAnimationFrame(()=>{ $("scrim").classList.add("on"); $("sheet").classList.add("on"); flyLogo(true); });
}
function closeSheet(){ sheetOpen=false; editingBudget=false; $("scrim").classList.remove("on"); $("sheet").classList.remove("on"); flyLogo(false); closeAS(); q.focus(); }
// 로고: 시트가 올라오면 작아지며 시트 위 빈 곳 가운데로, 내려가면 제자리로
let flyTimer=null, flyGeo=null;
const flyAt=(p)=>{ // p: 0=위쪽 가운데, 1=제자리
  const {a,b}=flyGeo, k=v=>a[v]+(b[v]-a[v])*p;
  return `translate(${k("x")}px, ${k("y")}px) scale(${k("s")})`;
};
function flyLogo(open){
  const real=document.querySelector(".logo .mark"), fl=$("flyLogo");
  clearTimeout(flyTimer);
  if(open){
    const r=real.getBoundingClientRect(); if(!r.width) return;
    const sheetTop=parseFloat(getComputedStyle($("sheet")).top)||57, h=15, s=h/r.height, w=r.width*s;
    flyGeo={ a:{x:(innerWidth-w)/2, y:sheetTop-28.5-h/2, s}, b:{x:r.left, y:r.top, s:1} };
    fl.style.width=r.width+"px"; fl.style.transition="none"; fl.style.transform=flyAt(1);
    fl.classList.add("on"); real.style.visibility="hidden"; void fl.offsetWidth;
    fl.style.transition=""; fl.style.transform=flyAt(0);
  }else{
    if(!fl.classList.contains("on") || !flyGeo) return;
    fl.style.transition=""; fl.style.transform=flyAt(1);
    flyTimer=setTimeout(()=>{ real.style.visibility=""; fl.classList.remove("on"); }, 620);
  }
}
// 화면 폭이 바뀌면(회전·창 크기) 위쪽 가운데 자리를 다시 잡는다
addEventListener("resize", ()=>{
  const fl=$("flyLogo"); if(!sheetOpen || !flyGeo || !fl.classList.contains("on")) return;
  const real=document.querySelector(".logo .mark"), r=real.getBoundingClientRect(), {s}=flyGeo.a, w=parseFloat(fl.style.width)*s;
  flyGeo.a.x=(innerWidth-w)/2; flyGeo.a.y=(parseFloat(getComputedStyle($("sheet")).top)||57)-28.5-15/2;
  if(r.width) flyGeo.b={x:r.left, y:r.top, s:1};
  fl.style.transition="none"; fl.style.transform=flyAt(0);
});
// 시트를 끌어내리는 동안 로고도 손가락을 따라 내려온다
function flyDrag(p){ const fl=$("flyLogo"); if(!flyGeo || !fl.classList.contains("on")) return; fl.style.transition = p===null ? "" : "none"; fl.style.transform = flyAt(p===null ? 0 : p); }
$("open").onclick=()=>openSheet();
{
  const sheet = $("sheet"), scrim = $("scrim");
  let drag = null;
  const start = e=>{
    if(e.target.closest("button, a, input, label")) return;
    drag = {y:e.clientY, t:performance.now(), dy:0};
    sheet.style.transition = "none"; scrim.style.transition = "none";
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = e=>{
    if(!drag) return;
    drag.dy = Math.max(0, e.clientY - drag.y);
    sheet.style.transform = `translateY(${drag.dy}px)`;
    scrim.style.opacity = String(Math.max(0, 1 - drag.dy / sheet.offsetHeight));
    flyDrag(Math.min(1, drag.dy / sheet.offsetHeight));
  };
  const end = ()=>{
    if(!drag) return;
    const fast = drag.dy / Math.max(1, performance.now()-drag.t) > .5;
    const close = drag.dy > 110 || (fast && drag.dy > 30);
    drag = null;
    sheet.style.transition = ""; scrim.style.transition = "";
    sheet.style.transform = ""; scrim.style.opacity = "";
    if(close) closeSheet(); else flyDrag(null);
  };
  for(const el of [sheet.querySelector(".grab"), sheet.querySelector(".bar")]){
    el.addEventListener("pointerdown", start);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }
} $("close").onclick=closeSheet; $("scrim").onclick=closeSheet;
// 화면 전환: 앞으로 가면 새 화면이 오른쪽에서 밀려 들어오고, 뒤로 가면 왼쪽에서 (iOS 방식)
let sliding = false;
function slide(dir, render){
  const sc = $("scroll"), sheet = $("sheet"), bar = sheet.querySelector(".bar");
  if(sliding || matchMedia("(prefers-reduced-motion: reduce)").matches){ render(); return; }
  sliding = true;
  const scrollY = sc.scrollTop;
  // 지금 화면을 본뜬 그림자 화면을 얹고, 진짜 화면에는 새 내용을 그린다
  const ghost = sc.cloneNode(true);
  ghost.removeAttribute("id"); ghost.querySelectorAll("[id]").forEach(e=>e.removeAttribute("id"));
  ghost.className = "scroll ghost";
  ghost.style.top = sc.offsetTop+"px";
  sheet.appendChild(ghost);
  ghost.scrollTop = scrollY;
  // 상단바 왼쪽 글자(설정 / ‹ 내역): 나가는 글자를 본떠 두고 밀면서 사라지게
  const leftOld = [$("barLeft"), $("back")].find(b=>!b.hidden);
  const rOld = leftOld.getBoundingClientRect(), rBar = bar.getBoundingClientRect();
  const oldLabel = leftOld.cloneNode(true);
  oldLabel.removeAttribute("id"); oldLabel.hidden = false;
  oldLabel.style.cssText = `position:absolute;left:${rOld.left-rBar.left}px;top:${rOld.top-rBar.top}px;margin:0;pointer-events:none`;
  bar.appendChild(oldLabel);
  render();
  const leftNew = [$("barLeft"), $("back")].find(b=>!b.hidden);
  // 위로 덮는 화면에 불투명 바탕과 왼쪽 그림자 (앞으로: 새 화면이 위, 뒤로: 나가는 화면이 위)
  const top = dir>0 ? sc : ghost, under = dir>0 ? ghost : sc;
  sc.style.position = "relative";
  top.style.zIndex = "2"; under.style.zIndex = "1";
  top.style.background = "var(--sheet-solid)";
  top.style.webkitBackdropFilter = top.style.backdropFilter = "var(--slide-blur, none)"; // liquid: 덮는 화면도 유리
  top.style.boxShadow = "-10px 0 30px rgba(0,0,0,.08)";
  top.style.clipPath = "inset(0 0 0 -40px)"; // 그림자는 왼쪽 가장자리에만
  // 위쪽 가장자리를 부드럽게 흐려서 상단바와 경계선이 생기지 않게
  top.style.webkitMaskImage = top.style.maskImage = "linear-gradient(to bottom, transparent 0, #000 10px)";
  const ease = "transform .42s cubic-bezier(.32,.72,0,1), opacity .42s";
  const shift = 22;
  sc.style.transition = "none"; sc.style.transform = `translateX(${dir>0 ? 100 : -22}%)`;
  ghost.style.transition = "none"; ghost.style.transform = "translateX(0)";
  leftNew.style.transition = "none"; leftNew.style.transform = `translateX(${dir*shift}px)`; leftNew.style.opacity = "0";
  sc.offsetWidth; // 시작 위치를 먼저 그리게
  for(const el of [sc, ghost, leftNew]) el.style.transition = ease;
  oldLabel.style.transition = "transform .3s cubic-bezier(.32,.72,0,1), opacity .16s"; // 나가는 글자는 빨리 사라지게
  leftNew.style.transition = "transform .42s cubic-bezier(.32,.72,0,1), opacity .26s .1s"; // 들어오는 글자는 살짝 늦게
  sc.style.transform = "translateX(0)";
  ghost.style.transform = `translateX(${dir>0 ? -22 : 100}%)`; ghost.style.opacity = dir>0 ? ".6" : "1";
  // liquid: 덮는 화면이 반투명이라 밑으로 깔리는 이전 화면이 비쳐 보인다 → 이전 화면은 빠르게 투명하게 빠지게
  // liquid: 시트가 반투명이라 화면을 덧칠하지 않고, 나가는 화면은 어느 방향이든 빠르게 투명해지며 빠진다 (흰 판·겹쳐 보임 없이)
  if(S.skin==="liquid"){ top.style.boxShadow="none"; ghost.style.transition = "transform .42s cubic-bezier(.32,.72,0,1), opacity .12s ease-out"; ghost.style.opacity = "0"; }
  leftNew.style.transform = "translateX(0)"; leftNew.style.opacity = "1";
  oldLabel.style.transform = `translateX(${-dir*shift}px)`; oldLabel.style.opacity = "0";
  const done = ()=>{
    ghost.remove(); oldLabel.remove();
    for(const k of ["transition","transform","position","zIndex","background","backdropFilter","webkitBackdropFilter","boxShadow","clipPath","maskImage","webkitMaskImage"]) sc.style[k] = "";
    for(const k of ["transition","transform","opacity"]) leftNew.style[k] = "";
    sliding = false;
  };
  setTimeout(done, 440);
}
$("gear").onclick=()=>slide(1, ()=>{ view="settings"; renderSheet(); });
$("search").onclick=()=>{ listScroll=$("scroll").scrollTop; slide(1, ()=>{ view="search"; renderSheet(); }); setTimeout(()=>$("sq")?.focus(), 450); };
// 뒤로: 상세 → (들어온 곳: 분석 또는 내역), 분석·설정 → 내역
let filterFrom = "list";
// 내역을 열 때: 예산 막대(주황)가 0에서 지금 비율까지 채워진다
function animateMeter(){
  const i = document.querySelector("#scroll .meter i");
  if(!i || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  i.animate([{width:"0%"},{width:i.style.width}],{duration:850, delay:280, easing:"cubic-bezier(.32,.72,0,1)", fill:"backwards"});
}
// 월 이동: 내용이 이동 방향에서 살짝 밀려 들어오며 나타난다
function monthSlide(dir){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const sc=$("scroll"), h1=sc.querySelector(".title-row h1");
  const els=[h1, ...[...sc.children].slice(1)].filter(Boolean);
  els.forEach((el,k)=>el.animate([{opacity:0, transform:`translateX(${dir*18}px)`},{opacity:1, transform:"none"}],{duration:340, delay:Math.min(k,4)*25, easing:"cubic-bezier(.32,.72,0,1)", fill:"backwards"}));
  animateMeter();
}
// 목록 ↔ 달력: 달력은 위에서 살짝 펼쳐지듯, 날짜 칸은 차례로 / 목록은 아래에서 떠오르듯
function txSwitchAnim(){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const sc=$("scroll"), E="cubic-bezier(.32,.72,0,1)";
  const cal=sc.querySelector(".cal");
  if(cal){
    // B: 오른쪽 위 달력 버튼 자리에서 동그랗게 피어나 카드로
    const B="cubic-bezier(.3,1.3,.5,1)", br=getComputedStyle(cal).borderRadius;
    cal.style.transformOrigin="100% 0";
    cal.animate([{opacity:0, transform:"scale(.15)", borderRadius:"50%"},{opacity:1, transform:"none", borderRadius:br}],{duration:520, easing:B, fill:"backwards"}).onfinish=()=>{ cal.style.transformOrigin=""; };
    // D: 오늘(없으면 고른 날)부터 동심원처럼 날짜가 퍼짐
    const days=[...cal.querySelectorAll(".cal-grid > *")];
    let from=days.findIndex(d=>d.classList.contains("today")); if(from<0) from=days.findIndex(d=>d.classList.contains("sel")); if(from<0) from=0;
    const fr=Math.floor(from/7), fc=from%7;
    days.forEach((d,k)=>{ if(!d.classList.contains("cal-d")) return; const dist=Math.hypot(Math.floor(k/7)-fr, k%7-fc);
      d.animate([{opacity:0, transform:"scale(.5)"},{opacity:1, transform:"none"}],{duration:380, delay:180+dist*40, easing:B, fill:"backwards"}); });
  }
  const groups=[...sc.querySelectorAll(".sec-row ~ .cap, .sec-row ~ .group:not(.cal), .sec-row ~ .cal-empty, .sec-row ~ .empty")];
  groups.forEach((g,k)=>g.animate([{opacity:0, transform:"translateY(8px)"},{opacity:1, transform:"none"}],{duration:320, delay:(cal?200:0)+Math.min(k,6)*30, easing:E, fill:"backwards"}));
}
function calCloseAnim(){
  const cal=$("scroll").querySelector(".cal");
  if(!cal || matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
  const E="cubic-bezier(.4,0,.7,.2)", days=[...cal.querySelectorAll(".cal-grid > *")];
  let from=days.findIndex(d=>d.classList.contains("today")); if(from<0) from=days.findIndex(d=>d.classList.contains("sel")); if(from<0) from=0;
  const fr=Math.floor(from/7), fc=from%7;
  const dists=days.map((d,k)=>Math.hypot(Math.floor(k/7)-fr, k%7-fc)), far=Math.max(...dists);
  days.forEach((d,k)=>{ if(d.classList.contains("cal-d"))
    d.animate([{opacity:1, transform:"none"},{opacity:0, transform:"scale(.5)"}],{duration:220, delay:(far-dists[k])*22, easing:E, fill:"forwards"}); });
  cal.style.transformOrigin="100% 0";
  const br=getComputedStyle(cal).borderRadius;
  const a=cal.animate([{opacity:1, transform:"none", borderRadius:br},{opacity:0, transform:"scale(.15)", borderRadius:"50%"}],{duration:300, delay:far*22*.6, easing:E, fill:"forwards"});
  // 아래 목록·안내 글도 살짝 비켜 줌
  [...$("scroll").querySelectorAll(".sec-row ~ :not(.cal)")].forEach(el=>el.animate([{opacity:1},{opacity:0}],{duration:200, fill:"forwards"}));
  return a.finished.catch(()=>{});
}
// 분석 띠 등장 (C): 주황 한 덩어리로 쓱 늘어난 뒤 → 카테고리 색으로 물들며 조각 사이 틈이 생긴다
function animateSegbar(){
  const b = document.querySelector("#scroll .segbar");
  if(!b || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const segs = [...b.children], cols = segs.map(e=>e.style.background), E = "cubic-bezier(.32,.72,0,1)";
  b.style.gap = "0px";
  segs.forEach((e,k)=>{ e.style.background = "var(--accent)"; e.style.borderRadius = k===0 ? "999px 0 0 999px" : k===segs.length-1 ? "0 999px 999px 0" : "0"; });
  if(segs.length===1) segs[0].style.borderRadius = "999px";
  b.style.clipPath = "inset(0 100% 0 0 round 999px)";
  setTimeout(()=>{ // 화면이 옆으로 밀려 들어오는 동안은 기다렸다가, 회색 바탕 위로 주황이 채워진다
    b.animate([{clipPath:"inset(0 100% 0 0 round 999px)"},{clipPath:"inset(0 0% 0 0 round 999px)"}],{duration:700, easing:E, fill:"forwards"}).onfinish = ()=>{
      b.style.clipPath = ""; b.style.transition = `gap .45s ${E}`; b.style.gap = "2px";
      segs.forEach((e,k)=>{ e.style.transition = `background .45s ease, border-radius .45s ${E}`; e.style.background = cols[k]; e.style.borderRadius = "999px"; });
    };
  }, 260);
}
$("back").onclick=()=>slide(-1, ()=>{
  const from = view, to = view==="filter" ? filterFrom : view==="connect"||view==="privacy" ? "settings" : "list";
  view = to; filter = null; renderSheet();
  if(to==="list" && (from==="filter" || from==="analysis" || from==="search")) $("scroll").scrollTop = listScroll;
});
document.addEventListener("keydown",e=>{ if(e.key==="Escape"){ if(asOpen()) closeAS(); else if(sheetOpen) closeSheet(); } });

function sumBy(list, key){
  const o={}; list.forEach(i=>{ const k=key(i); o[k]=(o[k]||0)+i.a; });
  return Object.entries(o).sort((a,b)=>b[1]-a[1]);
}
function dayGroups(list){
  let h = "";
  const days={}; list.forEach(i=>(days[i.d] ||= []).push(i));
  Object.keys(days).sort().reverse().forEach(d=>{
    const net=counted(days[d]).reduce((s,i)=>s+(i.t==="in"?i.a:-i.a),0);
    h += `<div class="cap"><span>${dayLabel(d)}</span><span class="num">${net>0?"+":""}${won(net)}원</span></div><div class="group">`+
      days[d].map(i=>{ const mn=methodName(i);
        return `<div class="sw" data-sw="${i.id}"><button class="sw-del" type="button" tabindex="-1" aria-label="삭제"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5 5.5l.8 10.2a1.5 1.5 0 0 0 1.5 1.3h5.4a1.5 1.5 0 0 0 1.5-1.3L15 5.5M8.3 8.5v5.5M11.7 8.5v5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button class="cell${skipped(i)?" skip":""}" data-id="${i.id}"><span class="cdot" style="background:${color(i.c)}"></span><span class="t"><span>${esc(i.m)}</span><small>${esc(i.c)}${mn?" · "+esc(mn):""}${i.rec?" · 정기":""}${skipped(i)?" · 총액 제외":""}</small></span><span class="r num ${i.t}">${i.t==="in"?"+":"-"}${won(i.a)}원</span></button></div>`; }).join("")+`</div>`;
  });
  return h;
}
const CAL_ICON = `<svg class="pi" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 9.8h17M8.2 3v3.6M15.8 3v3.6"/><path d="M7.6 13.4h.01M12 13.4h.01M16.4 13.4h.01M7.6 17h.01M12 17h.01"/></svg>`;
// 달력: 날짜 아래에 그날 쓴 금액, 날짜를 누르면 그날 내역만 아래에
const shortWon = v=>v>=10000 ? (v/10000).toFixed(v%10000?1:0).replace(/\.0$/,"")+"만" : v>=1000 ? (v/1000).toFixed(v%1000?1:0).replace(/\.0$/,"")+"천" : String(v);
function calendar(ym, list){
  const [y,m] = ym.split("-").map(Number), first = new Date(y,m-1,1).getDay(), dim = daysIn(ym);
  const byDay = {}; list.forEach(i=>{ const d=+i.d.slice(8); (byDay[d] ||= {out:0,inc:0,items:[]}); byDay[d].items.push(i); if(skipped(i)) return; if(i.t==="in") byDay[d].inc+=i.a; else byDay[d].out+=i.a; });
  const isNow = ym===THIS_YM, td = today.getDate();
  // 고른 날이 없으면: 이번 달은 오늘, 지난 달은 마지막으로 기록한 날
  if(!selDay || selDay.slice(0,7)!==ym){
    const lastDay = Object.keys(byDay).map(Number).sort((a,b)=>b-a)[0];
    selDay = `${ym}-${pad(isNow ? td : (lastDay||1))}`;
  }
  const sd = +selDay.slice(8);
  let h = `<div class="group cal"><div class="cal-wk">${WD.map(w=>`<span>${w}</span>`).join("")}</div><div class="cal-grid">`;
  for(let i=0;i<first;i++) h += `<span></span>`;
  for(let d=1; d<=dim; d++){
    const b = byDay[d], future = isNow && d>td;
    const amt = b ? (b.out ? "-"+shortWon(b.out) : b.inc ? "+"+shortWon(b.inc) : "") : "";
    h += `<button class="cal-d${isNow&&d===td?" today":""}${future?" future":""}${d===sd?" sel":""}" data-day="${ym}-${pad(d)}"${future?" disabled":""}><span class="n">${d}</span><span class="m${b&&!b.out?" in":""}">${amt}</span></button>`;
  }
  h += `</div></div>`;
  const dayItems = byDay[sd]?.items || [];
  h += dayItems.length ? dayGroups(dayItems) : `<div class="cap"><span>${dayLabel(selDay)}</span></div><div class="cal-empty">기록이 없어요</div>`;
  return h;
}
// 분석에서 카테고리·결제수단을 누르면 그 내역만 모아 보기
let filter = null, listScroll = 0;
// 검색: 모든 달의 내역에서 이름·카테고리·결제수단·금액으로 찾고, 최근 순으로 보여 준다
let searchQ = "";
function renderSearch(){
  $("scroll").innerHTML = `<h1>검색</h1>
    <label class="search-in"><svg width="17" height="17" viewBox="0 0 17 17" aria-hidden="true"><circle cx="7.2" cy="7.2" r="5.7" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M11.4 11.4 15.6 15.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg><input id="sq" type="search" enterkeyhint="search" autocomplete="off" placeholder="가게, 카테고리, 결제수단, 금액" aria-label="내역 검색"><button class="clr" id="sqClr" type="button" aria-label="지우기" hidden><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></label>
    <div id="sres"></div>`;
  const inp=$("sq"), clr=$("sqClr");
  inp.value = searchQ;
  const run = ()=>{ searchQ = inp.value; clr.hidden = !searchQ; $("sres").innerHTML = searchResults(searchQ); };
  inp.addEventListener("input", run);
  inp.addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); inp.blur(); } });
  clr.onclick = ()=>{ inp.value=""; run(); inp.focus(); };
  run();
}
function searchResults(q){
  const t = q.trim().toLowerCase().replace(/\s+/g," ");
  if(!t) return `<div class="search-hint">모든 달의 내역에서 찾아요.<br>예: 스타벅스, 식비, 현대카드, 5800</div>`;
  const digits = t.replace(/[,원\s]/g,"");
  const hit = i => {
    const hay = [i.m, i.c, methodName(i), i.r].filter(Boolean).join(" ").toLowerCase();
    if(t.split(" ").every(w=>hay.includes(w))) return true;
    return /^\d+$/.test(digits) && String(i.a).includes(digits);
  };
  const list = items().filter(hit); // items()는 최근 순 (날짜 → 입력 시각)
  if(!list.length) return `<div class="search-hint">"${esc(q.trim())}"에 맞는 내역이 없어요.</div>`;
  const cl = counted(list), out = cl.filter(i=>i.t==="out").reduce((s,i)=>s+i.a,0), inc = cl.filter(i=>i.t==="in").reduce((s,i)=>s+i.a,0);
  const shown = list.slice(0,300);
  return `<div class="search-sum">${list.length}건 · 지출 ${won(out)}원${inc?` · 수입 +${won(inc)}원`:""}${list.length>shown.length?` · 최근 ${shown.length}건만 보여요`:""}</div>` + dayGroups(shown);
}
// 분석: 카테고리 비율 띠 + 카테고리별 + 결제수단별 (내역 요약을 눌러 들어옴)
function renderAnalysis(){
  const ym=S.view, list=items(ym), [y,m]=ym.split("-");
  const cl=counted(list), outs=cl.filter(i=>i.t==="out"), out=outs.reduce((s,i)=>s+i.a,0);
  const inc=cl.filter(i=>i.t==="in").reduce((s,i)=>s+i.a,0);
  const skipOut=list.filter(i=>i.t==="out" && skipped(i)).reduce((s,i)=>s+i.a,0);
  let h = `<div class="title-row"><h1>${+m}월${y!=String(today.getFullYear())?` <span style="color:var(--label2);font-weight:600;font-size:22px">${y}</span>`:""}</h1><div class="mnav"><button id="aprev" aria-label="이전 달"><svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M7.5 2 1.5 8l6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button id="anext" aria-label="다음 달"><svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M2.5 2l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div></div>`;
  h += `<div class="sum"><span class="v num">${won(out)}원</span></div>`;
  if(!outs.length) h += `<div class="empty">${+m}월에는 지출이 없어요.</div>`;
  else{
    const cats=sumBy(outs, i=>i.c);
    h += `<div class="segtrack"><div class="segbar" role="img" aria-label="카테고리 비율">${cats.map(([c,v])=>`<i style="flex:${v};background:${color(c)}"></i>`).join("")}</div></div>`;
    h += `<div class="cap"><span>카테고리</span><span class="num">${inc?"수입 +"+won(inc)+"원":""}</span></div><div class="group">`+
      cats.map(([c,v])=>`<button class="cell" data-fc="${esc(c)}"><span class="cdot" style="background:${color(c)}"></span><span class="t"><span>${esc(c)}</span></span><span class="r num">${won(v)}원 · ${Math.round(v/out*100)}% ${CHEV}</span></button>`).join("")+`</div>`;
    const pays=sumBy(outs, i=>methodName(i)||"미지정");
    h += `<div class="cap"><span>결제수단</span></div><div class="group">`+
      pays.map(([n,v])=>`<button class="cell" data-fp="${esc(n)}">${payTile(kindOf(methodByName(n)||{name:n}), methodByName(n)?.id===S.def)}<span class="t"><span>${esc(n)}</span></span><span class="r num">${won(v)}원 · ${Math.round(v/out*100)}% ${CHEV}</span></button>`).join("")+`</div>`;
  }
  if(skipOut) h += `<div class="cap"><span>총액 제외</span><span class="num">${won(skipOut)}원</span></div>`;
  $("scroll").innerHTML = h;
  $("aprev").onclick=()=>{ S.view=shiftYm(S.view,-1); renderSheet(); monthSlide(-1); };
  $("anext").disabled = ym>=THIS_YM;
  $("anext").onclick=()=>{ if(S.view<THIS_YM){ S.view=shiftYm(S.view,1); renderSheet(); monthSlide(1); } };
}
function renderFilter(){
  const [, m] = S.view.split("-");
  const match = filter.kind==="c" ? (i=>i.c===filter.value) : (i=>(methodName(i)||"미지정")===filter.value);
  const list = items(S.view).filter(match);
  const out = list.filter(i=>i.t==="out").reduce((s,i)=>s+i.a,0);
  const dot = filter.kind==="c" ? `<span class="cdot" style="background:${color(filter.value)};width:14px;height:14px"></span>` : "";
  let h = `<div class="title-row"><h1 style="display:flex;align-items:center;gap:10px">${dot}${esc(filter.value)}</h1></div>`;
  h += `<div class="sum"><span class="k">${+m}월 · ${list.length}건</span><span class="v num">${won(out)}원</span></div>`;
  h += list.length ? dayGroups(list) : `<div class="empty">내역이 없어요.</div>`;
  $("scroll").innerHTML = h;
  $("scroll").scrollTop = 0;
}
function renderSheet(){
  $("barLeft").hidden = view!=="list"; $("back").hidden = view==="list";
  $("back").lastChild.textContent = view==="filter" && filterFrom==="analysis" ? "분석" : view==="connect"||view==="privacy" ? "설정" : "내역";
  if(view==="settings") return renderSettings();
  if(view==="connect") return renderConnect();
  if(view==="privacy") return renderPrivacy();
  if(view==="analysis") return renderAnalysis();
  if(view==="search") return renderSearch();
  if(view==="filter") return renderFilter();
  const ym=S.view, list=items(ym), [y,m]=ym.split("-");
  const cl = counted(list), outs = cl.filter(i=>i.t==="out");
  const out = outs.reduce((s,i)=>s+i.a,0);
  const inc = cl.filter(i=>i.t==="in").reduce((s,i)=>s+i.a,0);
  const left = S.budget-out, isNow = ym===THIS_YM, dim=daysIn(ym);
  const perDay = isNow ? Math.max(0,left)/(dim-today.getDate()+1) : out/dim;
  const pct = S.budget ? Math.min(100,out/S.budget*100) : 0;

  let h = `<div class="title-row"><h1>${+m}월${y!=String(today.getFullYear())?` <span style="color:var(--label2);font-weight:600;font-size:22px">${y}</span>`:""}</h1><div class="mnav" id="mnav"><button id="prev" aria-label="이전 달"><svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M7.5 2 1.5 8l6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button id="next" aria-label="다음 달"><svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M2.5 2l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div></div>`;
  // 크게: 이 달에 쓴 돈 / 작게: 남은 예산·하루 쓸 수 있는 돈
  // 크게: 쓴 돈 / 예산, 아래 한 줄: 남은 예산 · 하루
  // 요약을 누르면 분석 화면으로 (기록이 있을 때)
  h += `<div class="sum${list.length?" tap":""}" ${list.length?`data-ana role="button" tabindex="0" aria-label="분석 보기"`:""}><span class="v num">${won(out)}원<small class="of"> / ${won(S.budget)}원</small>${list.length?`<span class="ana">분석 ${CHEV}</span>`:""}</span>
    <div class="meter"><i class="${out>S.budget?"over":""}" style="width:${pct}%"></i></div>
    <div class="row"><span>${left>=0?`남은 예산 <b class="num">${won(left)}원</b>`:`<b class="num" style="color:var(--red)">${won(-left)}원 초과</b>`}</span>
    <span>${isNow?"하루":"하루 평균"} <b class="num">${won(perDay)}원</b></span></div></div>`;

  // 내역 제목과 달력 버튼은 기록이 없는 달에도 늘 보인다 (분석은 위 요약을 누르면 따로)
  h += `<div class="sec-row"><h2 class="sec">내역</h2><button class="txm${txMode==="cal"?" on":""}" data-txm="${txMode==="cal"?"list":"cal"}" aria-label="${txMode==="cal"?"목록으로 보기":"달력으로 보기"}" aria-pressed="${txMode==="cal"}">${CAL_ICON}</button></div>`;
  if(txMode==="cal") h += calendar(ym, list);          // 기록이 없어도 빈 달력
  else if(!list.length) h += `<div class="empty">${+m}월에는 기록이 없어요.</div>`;
  else h += dayGroups(list);
  $("scroll").innerHTML = h;
  // 목록/달력 전환, 달력에서 날짜 고르기
  $("scroll").querySelectorAll("[data-txm]").forEach(b=>b.onclick=async ()=>{
    if(b.dataset.busy) return;
    // 달력 → 목록: 등장의 반대로 (날짜가 바깥부터 오늘 쪽으로 사라지고, 카드가 버튼 자리로 쏙 들어감)
    if(txMode==="cal"){ b.dataset.busy="1"; await calCloseAnim(); }
    txMode=b.dataset.txm; const y=$("scroll").scrollTop; renderSheet(); $("scroll").scrollTop=y; txSwitchAnim(); });
  $("scroll").querySelectorAll("[data-day]").forEach(b=>b.onclick=()=>{ selDay=b.dataset.day; const y=$("scroll").scrollTop; renderSheet(); $("scroll").scrollTop=y; });
  const tt = $("txToggle");
  if(tt){
    const last = list[0];
    tt.querySelector("small").textContent = `최근: ${last.m} ${last.t==="in"?"+":"-"}${won(last.a)}원 · ${dayLabel(last.d)}`;
    tt.onclick = ()=>{ txOpen = !txOpen; const y = $("scroll").scrollTop; renderSheet(); $("scroll").scrollTop = y; };
  }
  $("prev").onclick=()=>{ S.view=shiftYm(S.view,-1); selDay=null; renderSheet(); monthSlide(-1); };
  $("next").disabled = ym>=THIS_YM;
  $("next").onclick=()=>{ if(S.view<THIS_YM){ S.view=shiftYm(S.view,1); selDay=null; renderSheet(); monthSlide(1); } };
}
// 결제수단 아이콘: 종류 4가지(카드·현금·간편결제·계좌), 회색 타일 안의 선 아이콘. 색은 카테고리 전용이라 쓰지 않는다
const PAY_KINDS = [["card","카드"],["cash","현금"],["pay","간편결제"],["bank","계좌"],["point","포인트·상품권"]];
const PAY_PATHS = {
  card:'<rect x="3" y="5.5" width="18" height="13" rx="2.6"/><path d="M3 9.8h18M6.5 15h3.5"/>',
  cash:'<rect x="2.8" y="6" width="18.4" height="12" rx="2.2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.3 12h.01M17.7 12h.01"/>',
  pay:'<rect x="6.5" y="3" width="11" height="18" rx="2.8"/><path d="M10.5 18h3"/>',
  bank:'<path d="M3.5 9.3 12 4.5l8.5 4.8z"/><path d="M6 11.5v5.5M10 11.5v5.5M14 11.5v5.5M18 11.5v5.5M3.5 19.5h17"/>',
  point:'<circle cx="12" cy="12" r="8.6"/><path d="M10 16.3V7.9h2.7a2.4 2.4 0 0 1 0 4.8H10"/>'
};
// 종류를 정하지 않았으면 이름으로 짐작
const guessKind = name => /현금|cash/i.test(name||"") ? "cash" : /포인트|상품권|기프티|point|gift/i.test(name||"") ? "point" : /페이|pay/i.test(name||"") ? "pay" : /계좌|이체|은행|bank/i.test(name||"") ? "bank" : "card";
const kindOf = m => m?.kind || guessKind(m?.name);
const payGlyph = kind => `<svg class="pi" viewBox="0 0 24 24" aria-hidden="true">${PAY_PATHS[kind]||PAY_PATHS.card}</svg>`;
const payTile = (kind, isDef) => `<span class="ptile${isDef?" def":""}">${payGlyph(kind)}</span>`;
const methodByName = n => S.methods.find(m=>m.name===n);

/* ---------- settings ---------- */
let catsOpen = (()=>{ try{ return localStorage.getItem("moa-cats-open")==="1"; }catch(e){ return false; } })();
function renderSettings(){
  let h = `<h1>설정</h1>`;
  h += `<div class="cap"><span>월 예산</span></div><div class="group"><form class="cell" id="bForm"><span class="t"><input class="inline num" id="bIn" inputmode="numeric" value="${won(S.budget)}" aria-label="월 예산"></span><span class="r">원</span></form></div>`;
  h += `<div class="cap"><span>결제수단</span></div><div class="group">`+
    S.methods.map(m=>`<button class="cell" data-m="${m.id}">${payTile(kindOf(m), m.id===S.def)}<span class="t"><span></span><small></small></span><span class="r">${m.id===S.def?"기본 ":""}${CHEV}</span></button>`).join("")+
    `<button class="cell" data-m="__new"><span class="t"><span style="color:var(--accent)">결제수단 추가</span></span></button></div>`;
  h += `<p class="foot-note">입력에 결제수단 이름이나 별칭이 들어 있으면 그 수단으로 기록해요. 없으면 기본 수단으로 기록해요.</p>`;
  // 결제 알림 자동 기록 (단축어 연결 안내)
  const native = !!window.Capacitor?.isNativePlatform?.();
  const LN = {app:"카드 앱", sms:"문자", pay:"애플페이"};
  const on = Object.keys(LN).filter(k=>S.links?.[k]), last = Math.max(0, ...on.map(k=>S.links[k]));
  h += `<div class="cap"><span>결제 알림 자동 기록</span></div><div class="group">
    <button class="cell" data-setup="1"><span class="t"><span>${on.length?"결제 알림":"결제 알림 연결하기"}</span><small>${on.length?`<span class="linked">${on.map(k=>LN[k]).join(" · ")}</span> · 마지막 ${linkWhen(last)}`:"단축어 하나만 넣으면 입력칸 아래로 쌓여요"}</small></span><span class="r">${CHEV}</span></button></div>
    ${native ? "" : `<p class="foot-note">아이폰 앱(Mono)에서만 쓸 수 있어요.</p>`}`;
  const recTotal = S.recurring.filter(r=>!r.paused).reduce((a,r)=>a+r.amount,0);
  h += `<div class="cap"><span>정기 결제</span><span class="num">${S.recurring.length?"매월 "+won(recTotal)+"원":""}</span></div><div class="group">`+
    S.recurring.slice().sort((a,b)=>a.day-b.day).map(r=>`<button class="cell" data-rec="${esc(r.id)}"><span class="cdot" style="background:${r.paused?"var(--label3)":color(r.cat)}"></span><span class="t"><span></span><small></small></span><span class="r num">${won(r.amount)}원 ${CHEV}</span></button>`).join("")+
    `<button class="cell" data-rec="__new"><span class="t"><span style="color:var(--accent)">정기 결제 추가</span></span></button></div>`;
  h += `<p class="foot-note">매월 결제일이 되면 내역에 자동으로 기록돼요. 앱을 며칠 안 열어도 다음에 열 때 빠짐없이 채워져요.</p>`;
  h += `<div class="cap"><span>카테고리</span></div><div class="group">
    <button class="cell toggle" id="catToggle" aria-expanded="${catsOpen}"><span class="t"><span>카테고리 ${S.cats.length}개</span><small>${esc(S.cats.map(c=>c.name).join(", "))}</small></span><span class="r chev${catsOpen?" open":""}">${CHEV}</span></button>`+
    (catsOpen ? S.cats.map(c=>`<button class="cell" data-cat="${c.id}"><span class="cdot" style="background:${color(c.name)}"></span><span class="t"><span>${esc(c.name)}</span><small>${c.keys.length?esc(c.keys.slice(0,4).join(", "))+(c.keys.length>4?` 외 ${c.keys.length-4}개`:""):"키워드 없음"}</small></span><span class="r">${CHEV}</span></button>`).join("")+
    `<button class="cell" data-cat="__new"><span class="t"><span style="color:var(--accent)">카테고리 추가</span></span></button>` : "")+`</div>`;
  h += `<div class="group"><label class="cell swc" for="inPickSw"><span class="t"><span>수입 항목 추가하기</span></span><input type="checkbox" id="inPickSw" role="switch"${S.inPick?" checked":""}><span class="tg"></span></label></div>`;
  h += `<p class="foot-note">키워드가 들어 있는 입력은 바로 그 카테고리로 들어가요. 키워드에 없는 상호는 Gemini가 이 카테고리 중에서 골라요.</p>`;
  h += `<div class="cap"><span>Gemini</span></div><div class="group" id="gGroup"></div>
    <p class="foot-note" id="gNote">키는 이 기기 안에만 저장되고 백업 파일에도 들어가지 않아요. <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">키 발급받기</a></p>`;
  const CK = `<svg class="ck" width="16" height="13" viewBox="0 0 16 13" aria-hidden="true"><path d="M1.5 7 6 11.2 14.5 1.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  h += `<div class="cap"><span>테마</span></div><div class="group" role="radiogroup" aria-label="테마">`+
    SKINS.map(([k,n])=>`<button class="cell" data-skin="${k}" role="radio" aria-checked="${S.skin===k}"><span class="t"><span>${n}</span></span>${S.skin===k?CK:""}</button>`).join("")+`</div>`;
  h += `<div class="cap"><span>백업</span></div><div class="group">
    <button class="cell" id="exp"><span class="t"><span style="color:var(--accent)">백업 파일 내보내기</span></span></button>
    <label class="cell" for="impFile"><span class="t"><span style="color:var(--accent)">백업 파일에서 가져오기</span></span></label></div>
    <input type="file" id="impFile" accept="application/json,.json" hidden>
    <p class="foot-note">기록은 이 기기 안에만 있어요. 홈 화면 아이콘을 지우면 기록도 지워지니 가끔 내보내기로 백업해 두세요.</p>`;
  h += `<div class="cap"><span>정보</span></div><div class="group"><button class="cell" data-privacy="1"><span class="t"><span>개인정보처리방침</span></span><span class="r">${CHEV}</span></button></div>`;
  $("scroll").innerHTML = h;
  setupGemini(); setupBackup();
  $("scroll").querySelector("[data-privacy]").onclick = ()=>slide(1, ()=>{ view="privacy"; renderSheet(); $("scroll").scrollTop=0; });
  $("scroll").querySelectorAll("[data-skin]").forEach(b=>b.onclick=()=>{ applySkin(b.dataset.skin); saveSettings(); renderSheet(); });
  $("scroll").querySelectorAll("[data-m]").forEach(b=>{
    const m = methodById(b.dataset.m); if(!m) return;
    b.querySelector(".t span").textContent = m.name;
    b.querySelector(".t small").textContent = m.alias.length ? "별칭: "+m.alias.join(", ") : "별칭 없음";
  });
  $("scroll").querySelectorAll("[data-rec]").forEach(b=>{
    const r = S.recurring.find(x=>x.id===b.dataset.rec); if(!r) return;
    b.querySelector(".t span").textContent = r.name;
    const mn = (methodById(r.p)||{}).name;
    b.querySelector(".t small").textContent = `매월 ${r.day}일 · ${r.cat}${mn?" · "+mn:""}${r.paused?" · 일시정지":""}`;
  });
  $("inPickSw").onchange=e=>{ S.inPick=e.target.checked; saveSettings(); };
  $("catToggle").onclick=()=>{ catsOpen=!catsOpen; try{ localStorage.setItem("moa-cats-open", catsOpen?"1":""); }catch(e){} renderSettings(); };
  const bIn=$("bIn");
  const commit=()=>{ const v=parseAmount(bIn.value).amount; if(v>0 && v!==S.budget){ S.budget=v; saveSettings(); } bIn.value=won(S.budget); };
  $("bForm").onsubmit=e=>{ e.preventDefault(); commit(); bIn.blur(); };
  bIn.onblur=commit;
}

// Gemini: 키가 있으면 [Gemini 사용 스위치] + [API 키 ›] 두 줄. 꺼도 키는 남는다.
// 키는 설정 화면에서 바로 고치지 않고, 눌러서 뜨는 창에서만 바꾸거나 지운다 (실수로 지워지지 않게)
function aiText(on, set, agreed=true){ return on ? "Gemini가 텍스트를 인식해요" : set && !agreed ? "Gemini 꺼짐 · 설정에서 전송에 동의하면 켜져요" : set ? "Gemini 꺼짐 · 설정에서 켤 수 있어요" : "Gemini 꺼짐 · 설정에서 키를 넣으면 켜져요"; }
// Gemini로 무엇을 어디에 보내는지 먼저 보여 주고 동의를 받는다. 동의하면 true
function askGeminiConsent(){
  return new Promise(done=>{
    showAS(`<div class="g"><div class="h">Gemini로 보내는 정보</div>
      <dl class="consent"><div><dt>보내는 것</dt><dd>적은 기록 문장, 결제 알림 글, 영수증 사진, 카테고리·결제수단 이름</dd></div>
        <div><dt>받는 곳</dt><dd>Google Gemini<br>미국 등 해외 서버</dd></div>
        <div><dt>쓰는 곳</dt><dd>카테고리 분류, 금액·상호 읽기</dd></div>
        <div><dt>보관</dt><dd>Google 약관을 따라요. 무료 키는 Google이 서비스 개선에 쓸 수 있어요.</dd></div></dl>
      <p class="more-tip">만 18세 이상만 쓸 수 있어요. 설정에서 끄면 그때부터 보내지 않아요. <a href="#" id="cPriv">개인정보처리방침</a></p>
      <button class="btn" id="cOk">동의하고 켜기</button></div><div class="g"><button class="btn b" id="cNo">동의 안 함</button></div>`);
    asOnDismiss = ()=>done(false);
    $("cOk").onclick = ()=>{ closeAS(); done(true); };
    $("cNo").onclick = ()=>{ closeAS(); done(false); };
    $("cPriv").onclick = e=>{ e.preventDefault(); closeAS(); done(false); slide(1, ()=>{ view="privacy"; renderSheet(); $("scroll").scrollTop=0; }); };
  });
}
async function setupGemini(){
  const g = await api("GET","gemini"), box=$("gGroup"); if(!box) return;
  S.ai = g.on && !g.bad; $("ai").textContent = g.bad ? "Gemini 키가 올바르지 않아요 · 설정에서 다시 넣어 주세요" : aiText(g.on, g.set, g.agreed);
  box.innerHTML = g.set
    ? `<label class="cell swc" for="gOnSw"><span class="t"><span>Gemini 사용</span></span><input type="checkbox" id="gOnSw" role="switch"${g.on?" checked":""}><span class="tg"></span></label>
       <button class="cell" id="gKeyBtn" type="button"><span class="t"><span>API 키</span></span><span class="r"><span class="gv"></span> ${CHEV}</span></button>`
    : `<button class="cell" id="gKeyBtn" type="button"><span class="t"><span style="color:var(--accent)">API 키 넣기</span></span><span class="r">${CHEV}</span></button>`;
  if(g.set){
    const gv=box.querySelector(".gv"); gv.textContent = g.bad ? "키 확인 필요" : g.hint; if(g.bad) gv.style.color="var(--red)";
    $("gOnSw").onchange = async e=>{
      const on=e.target.checked;
      // 아직 동의 전이면: 스위치는 꺼 둔 채로 동의 창부터
      if(on && !g.agreed){ e.target.checked=false; if(!(await askGeminiConsent())) return; await api("PUT","gemini",{on:true, agree:true}); setupGemini(); flash("Gemini를 켰어요."); return; }
      await api("PUT","gemini",{on}); S.ai=on && !g.bad; $("ai").textContent=aiText(on, true); flash(on ? "Gemini를 켰어요." : "Gemini를 껐어요. 키는 그대로 있어요.");
    };
  }
  // 처음 키를 넣을 때는 동의 창을 먼저 (동의 안 하면 키 창도 안 열림)
  $("gKeyBtn").onclick = async ()=>{ if(!g.set && !g.agreed && !(await askGeminiConsent())) return; openGeminiKey(g, !g.agreed); };
}
function openGeminiKey(g, agree=false){
  const as = showAS(`<form class="g" id="gForm"><div class="h">Gemini API 키</div>
    <div class="fields"><input id="gKey" type="password" autocomplete="off" spellcheck="false" aria-label="Gemini API 키"></div>
    ${g.set?`<div class="hint-line" id="gNow"></div>`:""}
    <button class="btn b" type="submit">${g.set?"바꾸기":"저장"}</button>
  </form><div class="g"><button class="btn b" id="gCancel" type="button">취소</button></div>`, g.set ? {onTrash: async ()=>{
      // 지우기: 바로 지우되, 알림에서 되돌릴 수 있다
      const r = await api("DELETE","gemini"); closeAS(); setupGemini();
      sheetToast("Gemini 키를 지웠어요", async ()=>{ await api("PUT","gemini",{key:r.undo.key, on:!r.undo.off, agree:!!r.undo.agreed, skipCheck:true}); setupGemini(); });
    }} : {});
  $("gKey").placeholder = g.set ? "새 키 붙여넣기" : "API 키 붙여넣기";
  if(g.set) $("gNow").textContent = g.bad ? "지금 저장된 키가 올바르지 않아요. AI Studio에서 전체 키를 복사해 붙여넣어 주세요." : `지금 키: ${g.hint}`;
  const input=$("gKey"), btn=as.querySelector(".pop-foot .primary");
  input.oninput=()=>input.setCustomValidity("");
  $("gForm").onsubmit = async e=>{
    e.preventDefault();
    const key = input.value.trim();
    if(!key) return input.focus(); // 빈 칸으로는 아무것도 바뀌지 않는다
    const label=btn?.textContent; if(btn){ btn.disabled=true; btn.textContent="확인 중…"; } // 저장 전에 Google에 키가 맞는지 물어본다
    const r = await api("PUT","gemini",agree ? {key, agree:true} : {key}).catch(()=>({error:"저장하지 못했어요. 다시 시도해 주세요."}));
    if(btn){ btn.disabled=false; btn.textContent=label; }
    if(r.error){ input.setCustomValidity(r.error); input.reportValidity(); return; }
    closeAS(); setupGemini();
    flash(g.set ? "Gemini 키를 바꿨어요." : "Gemini 키를 저장했어요.");
  };
  $("gCancel").onclick=closeAS;
}
function setupBackup(){
  $("exp").onclick = async ()=>{
    const data = await api("GET","export");
    const name = `mono-backup-${TODAY}.json`;
    // iOS 앱: 임시 폴더에 파일을 쓰고 공유 시트로 넘긴다
    const P = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins;
    if(P && P.Filesystem && P.Share){
      try{
        const w = await P.Filesystem.writeFile({path:name, data:JSON.stringify(data), directory:"CACHE", encoding:"utf8"});
        await P.Share.share({title:name, files:[w.uri]});
      }catch(e){ if(!/cancel/i.test(e?.message||"")) flash("백업 파일을 만들지 못했어요."); }
      return;
    }
    const file = new File([JSON.stringify(data)], name, {type:"application/json"});
    // 웹(아이폰 Safari): 공유 시트로 파일 앱·AirDrop에 저장 / 그 밖: 바로 다운로드
    try{ if(navigator.canShare && navigator.canShare({files:[file]})) return await navigator.share({files:[file], title:name}); }catch(e){ if(e.name==="AbortError") return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
  };
  $("impFile").onchange = async e=>{
    const f = e.target.files[0]; if(!f) return;
    try{
      const data = JSON.parse(await f.text());
      const n = (data.items||[]).length;
      showAS(`<div class="g"><div class="h">이 기기의 기록을 백업 파일(${n}건)로 바꿀까요? 지금 기록은 지워져요.</div>
        <button class="btn red" id="impOk">바꾸기</button></div><div class="g"><button class="btn b" id="impNo">취소</button></div>`);
      $("impNo").onclick = closeAS;
      $("impOk").onclick = async ()=>{
        try{ await api("POST","import",data); closeAS(); await load(); renderSheet(); flash(`${n}건을 가져왔어요.`); }
        catch(err){ closeAS(); flash(err.message); }
      };
    }catch(err){ flash("백업 파일을 읽지 못했어요."); }
    e.target.value = "";
  };
}

/* ---------- action sheets ---------- */
const asOpen = () => $("as").classList.contains("on");
// 가운데 팝업: 각 창의 버튼을 '부가 동작(작은 글자)'과 '취소 | 확인' 줄로 정리한다
function showAS(html, opts={}){
  const as=$("as"); as.innerHTML=html; asOnDismiss=null;
  const groups=[...as.querySelectorAll(":scope > .g")];
  const main=groups[0], last=groups.length>1 ? groups[groups.length-1] : null;
  const cancel=last?.querySelector(".btn");
  const btns=[...main.querySelectorAll(":scope > .btn")];
  // 확인 버튼: 폼 안의 submit만 (폼이 아닌 창의 버튼은 기본 type이 submit이라 따로 구분)
  let primary=(main.tagName==="FORM" && btns.find(b=>b.getAttribute("type")==="submit")) || null;
  let others=btns.filter(b=>b!==primary);
  if(!primary && others.length===1 && main.querySelectorAll("input,textarea,.chips").length===0){ primary=others[0]; others=[]; }
  // 삭제(빨간 동작)는 늘 아래 알약 줄 왼쪽에 연한 알약으로: [삭제] [저장]
  const softDanger = others.find(b=>b.classList.contains("red")) || null;
  others = others.filter(b=>b!==softDanger);
  if(others.length){
    const extra=document.createElement("div"); extra.className="pop-extra";
    others.forEach(b=>{ b.className = b.classList.contains("red") ? "red" : ""; extra.appendChild(b); });
    main.appendChild(extra);
  }
  // 닫기/취소는 오른쪽 위 ✕로 (원래 버튼은 숨겨 두고 그 동작을 그대로 씀)
  // opts.done: 고친 내용이 바로 저장되는 창은 ✕ 대신 ✓ (닫으면 저장)
  const x=document.createElement("button"); x.type="button"; x.className="pop-x"+(opts.done?" done":""); x.setAttribute("aria-label", opts.done ? "완료" : (cancel?.textContent || "닫기"));
  x.innerHTML = opts.done
    ? '<svg width="13" height="10" viewBox="0 0 13 10" aria-hidden="true"><path d="M1.3 5.2 4.8 8.6 11.7 1.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    : '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  x.onclick=()=> cancel ? cancel.click() : closeAS();
  main.style.position="relative"; main.appendChild(x);
  if(opts.onTrash){ // 삭제는 ✓ 옆 작은 휴지통 아이콘 (지운 뒤 실행 취소 가능)
    const t=document.createElement("button"); t.type="button"; t.className="pop-trash"; t.setAttribute("aria-label","삭제");
    t.innerHTML='<svg width="15" height="16" viewBox="0 0 15 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 3.8h12M5.5 3.8V2.3c0-.5.4-.8.8-.8h2.4c.4 0 .8.3.8.8v1.5M3 3.8l.7 9.4c0 .7.6 1.3 1.3 1.3h5c.7 0 1.3-.6 1.3-1.3l.7-9.4M6.2 6.8v4.6M8.8 6.8v4.6"/></svg>';
    t.onclick=opts.onTrash; main.appendChild(t);
  }
  if(cancel){ cancel.type="button"; cancel.hidden=true; main.appendChild(cancel); }
  // 아래에는 주요 버튼 하나만 알약으로
  const foot=document.createElement("div"); foot.className="pop-foot";
  if(softDanger){ softDanger.className="danger-soft"; foot.appendChild(softDanger); }
  if(primary){ primary.className="primary"+(primary.classList.contains("red")?" red":""); foot.appendChild(primary); }
  main.appendChild(foot);
  last?.remove();
  $("scrim2").classList.add("on"); as.classList.add("on");
  return as;
}
// 팝업이 닫힐 때 한 번 할 일 (예: 고친 이름 저장) — 어떤 방법으로 닫혀도
let asBeforeClose=null;
// 팝업 내용 바꾸기를 이어지는 움직임으로: 창 높이는 부드럽게 바뀌고, 새 내용은 옆(dir)에서 밀려 들어온다
function swapAS(render, dir){
  const as=$("as"), reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const h0=as.offsetHeight, old=as.firstElementChild?.cloneNode(true);
  render();
  if(reduce || !as.classList.contains("on")) return;
  const h1=as.offsetHeight, E="cubic-bezier(.32,.72,0,1)";
  as.style.overflow="hidden";
  as.animate([{height:h0+"px"},{height:h1+"px"}],{duration:360, easing:E}).onfinish=()=>{ as.style.overflow=""; };
  // 나가는 내용: 반대쪽으로 살짝 밀리며 사라짐 (복제본을 위에 겹쳐서)
  if(old){
    old.style.cssText="position:absolute;left:0;right:0;top:0;pointer-events:none"; as.appendChild(old);
    old.animate([{opacity:1, transform:"none"},{opacity:0, transform:`translateX(${-dir*24}px)`}],{duration:220, easing:E, fill:"forwards"}).onfinish=()=>old.remove();
  }
  as.firstElementChild?.animate([{opacity:0, transform:`translateX(${dir*24}px)`},{opacity:1, transform:"none"}],{duration:340, delay:60, easing:E, fill:"backwards"});
}
// 바깥(배경)을 눌러 닫을 때만 할 일 (예: 휠로 바꾼 카테고리·결제수단을 원래대로) — ✓로 닫으면 안 함
let asOnDismiss=null;
function closeAS(){ asOnDismiss=null; const f=asBeforeClose; asBeforeClose=null; f?.(); $("as").classList.remove("on"); $("scrim2").classList.remove("on"); }
function dismissAS(){ const f=asOnDismiss; asOnDismiss=null; f?.(); closeAS(); }
$("scrim2").onclick=dismissAS;
// 시트 안에서 입력칸을 누르면 그 칸이 보이게
$("as").addEventListener("focusin", e=>{ setTimeout(()=>e.target.scrollIntoView({block:"nearest"}), 300); });

/* ---------- 내역 밀어서 삭제 ---------- */
// 행을 오른쪽→왼쪽으로 밀면 뒤에 휴지통. 반 넘게 밀거나 휙 밀면 멈춤, 끝까지 밀면 바로 삭제, 지운 뒤엔 실행 취소
let swOpen=null, swBlockClick=0;
const SW_W=76;
function swSet(sw, x, anim){
  const cell=sw.querySelector(".cell"), del=sw.querySelector(".sw-del");
  cell.style.transition = del.style.transition = anim ? "transform .34s cubic-bezier(.3,1.25,.5,1), width .34s cubic-bezier(.3,1.25,.5,1)" : "none";
  cell.style.transform = x ? `translateX(${x}px)` : "";
  del.style.width = Math.max(0,-x)+"px";
}
function swClose(){ if(swOpen){ swSet(swOpen, 0, true); swOpen=null; } }
function swDelete(sw){
  const id=sw.dataset.sw, [ym,i]=find(id); if(!ym) return;
  const it={...S.months[ym][i]};
  swOpen=null;
  sw.style.height=sw.offsetHeight+"px"; void sw.offsetHeight;
  sw.classList.add("gone"); sw.style.height="0px";
  setTimeout(()=>{ remove(id); sheetToast(`${it.m} ${won(it.a)}원 삭제했어요`, ()=>restoreItem(it)); }, 240);
}
function restoreItem(it){
  (S.months[it.d.slice(0,7)] ||= []).push(it);
  api("POST","items",it).catch(fail);
  renderHome(); if(sheetOpen) renderSheet();
}
// 시트 아래쪽에 잠깐 뜨는 알림 (실행 취소)
let toastTimer=null;
function sheetToast(msg, undo){
  let t=$("sheetToast");
  if(!t){ t=document.createElement("div"); t.id="sheetToast"; t.className="sheet-toast"; t.setAttribute("role","status"); $("sheet").appendChild(t); }
  t.innerHTML=`<span></span>${undo?`<button type="button">실행 취소</button>`:""}`;
  t.firstChild.textContent=msg;
  if(undo) t.querySelector("button").onclick=()=>{ t.classList.remove("on"); undo(); };
  t.classList.add("on"); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove("on"), 4000);
}
{
  const sc=$("scroll"); let g=null;
  sc.addEventListener("pointerdown", e=>{
    const sw=e.target.closest(".sw");
    if(swOpen && swOpen!==sw){ swClose(); swBlockClick=Date.now()+300; }
    if(!sw || e.target.closest(".sw-del")) return;
    g={sw, x0:e.clientX, y0:e.clientY, t0:performance.now(), base: swOpen===sw ? -SW_W : 0, dx:0, horiz:null, id:e.pointerId};
  });
  sc.addEventListener("pointermove", e=>{
    if(!g || e.pointerId!==g.id) return;
    const mx=e.clientX-g.x0, my=e.clientY-g.y0;
    if(g.horiz===null){ if(Math.abs(mx)<8 && Math.abs(my)<8) return; g.horiz = Math.abs(mx)>Math.abs(my); if(g.horiz){ g.sw.querySelector(".cell").setPointerCapture?.(e.pointerId); } }
    if(!g.horiz){ g=null; return; }
    e.preventDefault();
    const w=g.sw.offsetWidth;
    g.dx=Math.max(-w*.92, Math.min(0, g.base+mx));
    swSet(g.sw, g.dx, false);
  });
  const end=e=>{
    if(!g) return; const s=g; g=null;
    if(!s.horiz) return;
    swBlockClick=Date.now()+300;
    const w=s.sw.offsetWidth, v=(e.clientX-s.x0)/Math.max(1,performance.now()-s.t0);
    if(s.dx < -w*.6){ swSet(s.sw, -w, true); return swDelete(s.sw); }
    if(s.dx < -SW_W/2 || v < -.5){ swSet(s.sw, -SW_W, true); swOpen=s.sw; }
    else { swSet(s.sw, 0, true); if(swOpen===s.sw) swOpen=null; }
  };
  sc.addEventListener("pointerup", end); sc.addEventListener("pointercancel", end);
  sc.addEventListener("scroll", ()=>{ if(swOpen && !g) swClose(); sc.classList.toggle("scrolled", sc.scrollTop > 2); }, {passive:true});
}

$("scroll").addEventListener("click", e=>{
  if(Date.now() < swBlockClick){ e.preventDefault(); return; }
  const del=e.target.closest(".sw-del"); if(del) return swDelete(del.closest(".sw"));
  const t=e.target.closest("[data-id]"); if(t) return openTx(t.dataset.id);
  const fc=e.target.closest("[data-fc]"), fp=e.target.closest("[data-fp]");
  if(e.target.closest("[data-ana]")){ listScroll = $("scroll").scrollTop; return slide(1, ()=>{ view="analysis"; renderSheet(); animateSegbar(); }); }
  if(fc||fp){ if(view==="list") listScroll = $("scroll").scrollTop; filterFrom = view; filter = fc ? {kind:"c", value:fc.dataset.fc} : {kind:"p", value:fp.dataset.fp}; return slide(1, ()=>{ view="filter"; renderSheet(); }); }
  const m=e.target.closest("[data-m]"); if(m) return openMethod(m.dataset.m);
  const c=e.target.closest("[data-cat]"); if(c) return openCat(c.dataset.cat);
  const r=e.target.closest("[data-rec]"); if(r) return openRec(r.dataset.rec);
  if(e.target.closest("[data-setup]")){ suStep = ["app","sms","pay"].some(k=>S.links?.[k]) ? 2 : 0; return slide(1, ()=>{ view="connect"; renderSheet(); $("scroll").scrollTop=0; }); }
});
/* ---------- 휠 (아이폰 알람 시간처럼 돌려서 고르기) ---------- */
const WHEEL_H=36, WHEEL_OVER=30; // 양 끝 여유: 끝을 넘어 밀리다가 스냅이 제자리로 튕겨 돌려놓는다
// 칸이 바뀔 때마다 '톡' (아이폰 앱: @capacitor/haptics, 없으면 조용히 넘어감)
// (@capacitor/haptics는 selectionStart로 진동기를 먼저 준비해 둬야 selectionChanged가 울린다 → 처음 한 번 준비)
let hapReady=false;
const tick=()=>{ try{ const H=window.Capacitor?.Plugins?.Haptics;
  if(H){ if(!hapReady){ hapReady=true; H.selectionStart(); } H.selectionChanged(); } else navigator.vibrate?.(4); }catch(e){} };
const wheelRow=(key,label)=>`<button type="button" class="t-row" data-row="${key}" aria-expanded="false"><span class="k">${label}</span><span class="v">${key==="c"?"<i></i>":""}<span class="vt"></span></span><svg class="chev" width="8" height="13" viewBox="0 0 8 13" aria-hidden="true"><path d="M1.5 1.5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="wheel-wrap" data-for="${key}"><div class="wheel" role="listbox" aria-label="${label}"></div></div>`;
// list: [{v, label, dot?}], cur: 지금 값, onPick(v): 돌리다 멈춘 자리의 값이 바뀌었을 때
function mountWheel(wrap, list, cur, onPick){
  const wh=wrap.querySelector(".wheel");
  wh.innerHTML = `<div class="wlist"><div class="wpad"></div>${list.map((o,i)=>`<div class="wi" role="option" data-i="${i}">${o.dot?`<i style="background:${o.dot}"></i>`:""}<span></span></div>`).join("")}<div class="wpad"></div></div>`;
  const items=[...wh.querySelectorAll(".wi")];
  items.forEach((el,i)=>el.querySelector("span").textContent=list[i].label);
  let value=cur, center=-1, raf=0, settle=0, touched=false; // 사람이 돌렸을 때만 저장 (처음 맞춰 둘 때는 저장하지 않음)
  for(const ev of ["pointerdown","touchstart","wheel"]) wh.addEventListener(ev, ()=>touched=true, {passive:true});
  const pos=()=>(wh.scrollTop-WHEEL_OVER)/WHEEL_H;
  const idxNow=()=>Math.max(0, Math.min(items.length-1, Math.round(pos())));
  // 가운데에서 멀수록 눕히고 흐리게: 원통을 굴리는 느낌
  const paint=()=>{ raf=0;
    const mid=pos();
    items.forEach((el,i)=>{ const d=i-mid, a=Math.min(Math.abs(d),3);
      el.style.transform=`rotateX(${Math.max(-75,Math.min(75,-d*22))}deg) translateZ(0)`;
      el.style.opacity=String(1-a*.28); });
    const c=idxNow();
    if(c!==center){ if(center>=0 && touched) tick(); items[center]?.classList.remove("on"); items[c].classList.add("on"); items[c].setAttribute("aria-selected","true"); items[center]?.removeAttribute("aria-selected"); center=c; }
  };
  // 창이 닫힌 뒤(바깥을 눌러 취소)엔 저장하지 않음
  const commit=()=>{ if(!touched || !$("as").classList.contains("on")) return; const v=list[idxNow()].v; if(v!==value){ value=v; onPick(v); } };
  wh.addEventListener("scroll", ()=>{ if(!raf) raf=requestAnimationFrame(paint); clearTimeout(settle); settle=setTimeout(commit, 160); }, {passive:true});
  wh.addEventListener("click", e=>{ const it=e.target.closest(".wi"); if(it){ touched=true; wh.scrollTo({top:WHEEL_OVER+(+it.dataset.i)*WHEEL_H, behavior:"smooth"}); } });
  const start=Math.max(0, list.findIndex(o=>o.v===cur));
  wh.scrollTop=WHEEL_OVER+start*WHEEL_H; paint();
  // 코드에서 값 맞추기 (예: 이름을 보고 카테고리 짐작) — 저장 콜백은 부르지 않는다
  return { set(v){ const i=list.findIndex(o=>o.v===v); if(i<0) return; value=v; wh.scrollTop=WHEEL_OVER+i*WHEEL_H; } };
}
// 접힌 줄을 누르면 그 자리에서 휠이 펼쳐진다 (한 창에서 한 번에 하나만)
function wheelRows(as){
  as.querySelectorAll(".t-row").forEach(row=>row.onclick=()=>{
    document.activeElement?.blur?.(); // 키보드가 떠 있으면 내린다
    const open = row.getAttribute("aria-expanded")!=="true";
    as.querySelectorAll(".t-row").forEach(r=>{ const on = r===row && open; r.setAttribute("aria-expanded", on); as.querySelector(`[data-for="${r.dataset.row}"]`).classList.toggle("open", on); });
  });
}
function openTx(id, orig){
  const [ym,i]=find(id); if(!ym) return; const it=S.months[ym][i];
  orig = orig || {c:it.c, t:it.t, p:it.p, pn:it.pn}; // 창을 열 때의 카테고리·결제수단
  const as = showAS(`<div class="g"><button type="button" class="t-meta" id="tDateBtn" aria-label="날짜 바꾸기"><span class="t-date"></span><svg width="9" height="6" viewBox="0 0 9 6" aria-hidden="true"><path d="M1 1l3.5 3.5L8 1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <label class="t-amt ${it.t}"><span class="sign">${it.t==="in"?"+":""}</span><input id="tAmt" class="num" inputmode="numeric" enterkeyhint="done" autocomplete="off" aria-label="금액"><span class="won">원</span></label>
    <div class="fields"><input id="tName" maxlength="40" enterkeyhint="done" autocomplete="off" aria-label="내역 이름"></div>
    <div class="t-rows">${wheelRow("c","카테고리")}${wheelRow("p","결제수단")}</div>
    </div><div class="g"><button class="btn b" id="asCancel">완료</button></div>`, {done:true, onTrash:()=>{
      asBeforeClose=null; const [y,j]=find(id); const copy = y ? {...S.months[y][j]} : null;
      remove(id); closeAS(); if(copy) sheetToast(`${copy.m} ${won(copy.a)}원 삭제했어요`, ()=>restoreItem(copy)); }});
  // 날짜: 맨 위 날짜를 누르면 Mono 달력 창 → 고르면 다시 이 편집 창으로
  as.querySelector(".t-date").textContent = dayLabel(it.d);
  $("tDateBtn").onclick=()=>{ saveName(); asBeforeClose=null;
    swapAS(()=>openDatePicker(it.d, d=>{ if(d!==it.d) moveDate(id, d); swapAS(()=>openTx(id, orig), -1); }, ()=>swapAS(()=>openTx(id, orig), -1)), 1); };
  // 금액(크게)·이름: 바로 고칠 수 있게. 창을 닫거나 다른 걸 고를 때 함께 저장
  const name=$("tName"), amt=$("tAmt"); name.value=it.m;
  // 입력칸 폭을 글자 폭에 딱 맞춰서 "원"이 숫자 바로 뒤에 붙게
  const ctx=document.createElement("canvas").getContext("2d");
  const fit=()=>{ const cs=getComputedStyle(amt), v=amt.value||"0"; ctx.font=cs.font;
    amt.style.width = Math.ceil(ctx.measureText(v).width + v.length*(parseFloat(cs.letterSpacing)||0))+1+"px"; }; // 자간(-0.02em)까지 빼서 계산
  amt.value=won(it.a); fit();
  amt.addEventListener("input", ()=>{ const n=amt.value.replace(/[^\d]/g,"").slice(0,10); amt.value = n ? won(+n) : ""; fit(); });
  amt.addEventListener("focus", ()=>setTimeout(()=>amt.setSelectionRange(amt.value.length, amt.value.length), 0));
  const saveName=()=>{
    const patch={}, v=name.value.trim(), a=+amt.value.replace(/[^\d]/g,"");
    if(v && v!==it.m) patch.m=v;
    if(a>0 && a!==it.a) patch.a=a;
    if(Object.keys(patch).length) update(id, patch);
  };
  // ✓(또는 다른 방법)으로 닫기: 이름·금액 저장, 카테고리를 바꿨으면 그때 상호 기억에 반영
  asBeforeClose = ()=>{ saveName(); const [y,j]=find(id); if(y && S.months[y][j].c!==orig.c) update(id,{c:S.months[y][j].c},true); };
  // 바깥을 눌러 닫기: 휠로 바꾼 카테고리·결제수단은 원래대로 (이름·금액은 그대로 저장)
  asOnDismiss=()=>{ const [y,j]=find(id); if(!y) return; const cur=S.months[y][j], back={};
    for(const k of ["c","t","p","pn"]) if(cur[k]!==orig[k]) back[k]=orig[k];
    if(Object.keys(back).length) update(id, back); };
  for(const el of [name, amt]) el.addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); closeAS(); } });
  // 카테고리·결제수단: 한 줄씩 접어 두고, 누르면 그 자리에서 휠이 펼쳐진다. 돌려서 멈추면 바로 저장 (창은 그대로)
  const amtLabel=as.querySelector(".t-amt");
  const cats=allCats().filter(c=>c!==INCOME || S.inPick || it.c===INCOME), pays=S.methods;
  const showC=c=>{ const r=as.querySelector('[data-row="c"] .v'); r.querySelector("i").style.background=color(c); r.querySelector(".vt").textContent=c; };
  const showP=()=>{ const r=as.querySelector('[data-row="p"] .v'); r.querySelector(".vt").textContent=methodName(it)||"없음"; };
  showC(it.c); showP();
  mountWheel(as.querySelector('[data-for="c"]'), cats.map(c=>({v:c, label:c, dot:color(c)})), it.c, c=>{
    saveName(); const t=c===INCOME?"in":"out"; update(id,{c,t}); showC(c);
    amtLabel.className="t-amt "+t; amtLabel.querySelector(".sign").textContent = t==="in"?"+":"";
  });
  mountWheel(as.querySelector('[data-for="p"]'), pays.map(m=>({v:m.id, label:m.name})), it.p, pid=>{
    const m=methodById(pid); if(!m) return; saveName(); update(id,{p:m.id,pn:m.name}); showP();
  });
  wheelRows(as);
  $("asCancel").onclick=closeAS;
}
function openMethod(mid){
  const isNew = mid==="__new";
  const m = isNew ? {id:uid(),name:"",alias:[]} : methodById(mid);
  const as = showAS(`<form class="g" id="mForm"><div class="h">${isNew?"결제수단 추가":"결제수단 편집"}</div>
    <div class="fields"><input id="mName" placeholder="이름 (예: 현대카드)" aria-label="이름"><input id="mAlias" placeholder="별칭, 쉼표로 구분 (예: 현대, 더블레드)" aria-label="별칭"></div>
    <div class="kinds" role="radiogroup" aria-label="종류">${PAY_KINDS.map(([k,l])=>`<button type="button" role="radio" data-kind="${k}" aria-label="${l}" title="${l}">${payGlyph(k)}</button>`).join("")}</div>
    <div class="t-rows"><label class="sw-row" for="mDefSw"><span>기본 결제수단</span><input type="checkbox" id="mDefSw" role="switch"><span class="tg"></span></label><label class="sw-row" for="mSkipSw"><span>총액에서 제외</span><input type="checkbox" id="mSkipSw" role="switch"><span class="tg"></span></label></div>
    <button class="btn b" type="submit">저장</button>
    ${!isNew && S.methods.length>1?`<button class="btn red" type="button" id="mDel">삭제</button>`:""}
  </form><div class="g"><button class="btn b" id="mCancel" type="button">취소</button></div>`);
  $("mName").value=m.name; $("mAlias").value=m.alias.join(", ");
  const defSw=$("mDefSw"); defSw.checked = !isNew && m.id===S.def;
  if(S.methods.length<=1 && !isNew) defSw.disabled = true; // 하나뿐이면 늘 기본
  $("mSkipSw").checked = !!m.skip;
  // 종류: 직접 고르기 전까지는 이름으로 짐작해서 표시
  let kind = m.kind || (isNew ? "card" : guessKind(m.name)), kindPicked = !!m.kind;
  const paintKind = ()=>as.querySelectorAll("[data-kind]").forEach(b=>{ b.classList.toggle("sel", b.dataset.kind===kind); b.setAttribute("aria-checked", b.dataset.kind===kind); });
  as.querySelectorAll("[data-kind]").forEach(b=>b.onclick=()=>{ kind=b.dataset.kind; kindPicked=true; paintKind(); });
  $("mName").addEventListener("input", ()=>{ if(!kindPicked){ kind=guessKind($("mName").value); paintKind(); } });
  paintKind();
  // 키보드는 자동으로 올리지 않는다 (칸을 눌러야 올라옴)
  $("mForm").onsubmit=e=>{
    e.preventDefault();
    const name=$("mName").value.trim(); if(!name){ $("mName").focus(); return; }
    m.name=name; m.alias=$("mAlias").value.split(",").map(s=>s.trim()).filter(Boolean); m.kind=kind;
    if($("mSkipSw").checked) m.skip=true; else delete m.skip;
    if(isNew) S.methods.push(m);
    // 스위치: 켜면 기본으로, 기본이던 걸 끄면 다른 첫 수단이 기본
    if(defSw.checked) S.def=m.id;
    else if(S.def===m.id) S.def=(S.methods.find(v=>v.id!==m.id)||m).id;
    saveSettings(); closeAS(); renderSheet(); renderHome(); // 총액에서 빼기가 바뀌면 첫 화면 합계도
  };
  const x=$("mDel"); if(x) x.onclick=()=>{ S.methods=S.methods.filter(v=>v.id!==m.id); if(S.def===m.id) S.def=S.methods[0].id; saveSettings(); closeAS(); renderSheet(); };
  $("mCancel").onclick=closeAS;
}

function openCat(cid){
  const isNew = cid==="__new";
  const c = isNew ? {id:uid(),name:"",color:COLORS.find(k=>!S.cats.some(x=>x.color===k))||"royal",keys:[]} : S.cats.find(x=>x.id===cid);
  if(!c) return;
  const used = items().filter(i=>i.c===c.name).length;
  let pick = c.color;
  const as = showAS(`<form class="g" id="cForm"><div class="h">${isNew?"카테고리 추가":"카테고리 편집"}</div>
    <div class="fields"><input id="cName" placeholder="이름 (예: 반려동물)" aria-label="이름" maxlength="10">
    <textarea id="cKeys" placeholder="키워드, 쉼표로 구분 (예: 사료, 동물병원, 간식)" aria-label="키워드"></textarea></div>
    <div class="swatches">${COLORS.map(k=>`<button type="button" data-col="${k}" aria-label="${COLOR_NAMES[k]||k}" class="${k===pick?"sel":""}" style="background:var(--k-${k})"></button>`).join("")}<label id="cSpec" aria-label="직접 고르기"><i></i><input type="color" id="cCustom"></label></div>
    <div class="t-rows"><label class="sw-row" for="cSkipSw"><span>총액에서 제외</span><input type="checkbox" id="cSkipSw" role="switch"><span class="tg"></span></label></div>
    <button class="btn b" type="submit">저장</button>
    ${!isNew && c.name!==FALLBACK?`<button class="btn red" type="button" id="cDel">삭제</button>`:""}
  </form><div class="g"><button class="btn b" id="cCancel" type="button">취소</button></div>`);
  $("cName").value=c.name; $("cKeys").value=c.keys.join(", "); $("cSkipSw").checked=!!c.skip;
  if(c.name===FALLBACK) $("cName").disabled=true;
  // 직접 고른 색: 스펙트럼 칸 가운데가 그 색으로 채워진다
  const spec=$("cSpec"), custom=$("cCustom");
  const paintSel=()=>{
    as.querySelectorAll("[data-col]").forEach(x=>x.classList.toggle("sel", x.dataset.col===pick));
    const isCustom=/^#/.test(pick); spec.classList.toggle("sel", isCustom);
    spec.querySelector("i").style.background = isCustom ? pick : "";
  };
  if(/^#/.test(pick)) custom.value=pick;
  as.querySelectorAll("[data-col]").forEach(b=>b.onclick=()=>{ pick=b.dataset.col; paintSel(); });
  custom.addEventListener("input", ()=>{ pick=custom.value.toUpperCase(); paintSel(); });
  paintSel();
  // 키보드는 자동으로 올리지 않는다 (칸을 눌러야 올라옴)
  $("cForm").onsubmit=async e=>{
    e.preventDefault();
    const name=$("cName").value.trim();
    if(!name){ $("cName").focus(); return; }
    if(name===INCOME || S.cats.some(x=>x!==c && x.name===name)){ $("cName").setCustomValidity("이미 있는 이름이에요."); $("cName").reportValidity(); $("cName").oninput=()=>$("cName").setCustomValidity(""); return; }
    const old=c.name;
    c.name=name; c.color=pick; c.keys=$("cKeys").value.split(/[,\n]/).map(s=>s.trim()).filter(Boolean);
    if($("cSkipSw").checked) c.skip=true; else delete c.skip;
    if(isNew) S.cats.splice(Math.max(0,S.cats.findIndex(x=>x.name===FALLBACK)),0,c);
    await saveSettings();
    if(!isNew && old!==name) await renameCat(old,name);
    closeAS(); renderSheet(); renderHome(); // 총액에서 빼기가 바뀌면 첫 화면 합계도
  };
  const del=$("cDel"); if(del) del.onclick=async()=>{
    S.cats=S.cats.filter(x=>x!==c);
    await saveSettings(); await renameCat(c.name,FALLBACK);
    closeAS(); renderSheet();
  };
  $("cCancel").onclick=closeAS;
}
function openRec(rid){
  const isNew = rid==="__new";
  const r = isNew ? {id:uid(), name:"", amount:0, day:today.getDate(), cat:null, p:S.def, paused:false} : S.recurring.find(x=>x.id===rid);
  if(!r) return;
  let cat = r.cat || FALLBACK, pay = r.p, day = r.day;
  const as = showAS(`<form class="g" id="rForm"><div class="h">${isNew?"정기 결제 추가":"정기 결제 편집"}</div>
    <div class="fields">
      <input id="rName" placeholder="이름 (예: iCloud)" aria-label="이름" maxlength="30">
      <input id="rAmt" class="num" inputmode="numeric" placeholder="금액 (예: 4,400)" aria-label="금액">
    </div>
    <div class="t-rows">${wheelRow("d","결제일")}${wheelRow("c","카테고리")}${wheelRow("p","결제수단")}<label class="sw-row" for="rOnSw"><span>자동 기록</span><input type="checkbox" id="rOnSw" role="switch"><span class="tg"></span></label></div>
    <div class="hint-line" id="rHint"></div>
    <button class="btn b" type="submit">저장</button>
    ${!isNew?`<button class="btn red" type="button" id="rDel">삭제</button>`:""}
  </form><div class="g"><button class="btn b" id="rCancel" type="button">취소</button></div>`);
  $("rName").value=r.name; $("rAmt").value=r.amount?won(r.amount):"";
  $("rOnSw").checked = !r.paused;
  // 결제일·카테고리·결제수단: 편집 창과 같은 접힌 줄 + 휠
  const paint=()=>{
    as.querySelector('[data-row="d"] .vt').textContent=`매월 ${day}일`;
    const c=as.querySelector('[data-row="c"] .v'); c.querySelector("i").style.background=color(cat); c.querySelector(".vt").textContent=cat;
    as.querySelector('[data-row="p"] .vt').textContent=methodById(pay)?.name||"없음";
    $("rHint").textContent = isNew ? (day<=today.getDate() ? `이번 달 ${day}일 분은 저장하면 바로 기록돼요.` : `이번 달 ${day}일부터 기록돼요.`) : "";
  };
  mountWheel(as.querySelector('[data-for="d"]'), Array.from({length:31},(_,i)=>({v:i+1, label:`${i+1}일`})), day, v=>{ day=v; paint(); });
  const catWheel = mountWheel(as.querySelector('[data-for="c"]'), S.cats.map(c=>({v:c.name, label:c.name, dot:color(c.name)})), cat, v=>{ cat=v; catPicked=true; paint(); });
  mountWheel(as.querySelector('[data-for="p"]'), S.methods.map(m=>({v:m.id, label:m.name})), pay, v=>{ pay=v; paint(); });
  wheelRows(as);
  // 이름을 적으면 분류를 짐작해 휠도 미리 돌려 둔다 (직접 고르면 그대로)
  let catPicked = !!r.cat;
  $("rName").oninput=()=>{ if(catPicked) return; const g=localCat($("rName").value,"out"); if(g && g!==cat){ cat=g; catWheel.set(g); paint(); } };
  paint();
  // 키보드는 자동으로 올리지 않는다 (칸을 눌러야 올라옴)
  $("rForm").onsubmit=async e=>{
    e.preventDefault();
    const name=$("rName").value.trim(), amount=parseAmount($("rAmt").value).amount;
    if(!name) return $("rName").focus();
    if(!(amount>0)) return $("rAmt").focus();
    Object.assign(r,{name,amount,day,cat,p:pay,paused:!$("rOnSw").checked});
    if(isNew) S.recurring.push(r);
    await saveSettings(); await load();
    closeAS(); renderSheet();
  };
  const del=$("rDel"); if(del) del.onclick=async()=>{ S.recurring=S.recurring.filter(x=>x!==r); await saveSettings(); closeAS(); renderSheet(); };
  $("rCancel").onclick=closeAS;
}
// 단축어 자동화 설정 안내
function linkWhen(t){
  const d=new Date(t), p=n=>String(n).padStart(2,"0"), hm=`${p(d.getHours())}:${p(d.getMinutes())}`;
  const ds=ymd(d), td=ymd(new Date());
  return ds===td ? `오늘 ${hm}` : `${d.getMonth()+1}/${d.getDate()} ${hm}`;
}
/* ---------- 결제 알림 연결 (단축어 하나로) ----------
   크게 크게, 세 단계: ① 단축어 추가(영상으로 미리 보여 줌) ② 즉시 실행 확인 ③ 준비 끝
   (예전엔 영상을 PiP로 띄웠지만, 소리 없는 영상에 백그라운드 오디오 권한이 필요해 App Store 심사(2.5.4)에 걸려서 뺐다)
   SHORTCUT_URL: 아이폰 단축어 앱에서 만든 'Mono 결제 알림 자동 기록'을 공유 › iCloud 링크 복사한 주소 */
const SHORTCUT_URL = "https://www.icloud.com/shortcuts/4ad24c96cc534158b958ef3363f831fa"; // 카드·은행 앱 + 메시지('승인') 알림
// 설정 시트 안에서 한 화면씩 옆으로 넘어간다 (뒤로 = 설정)
let suStep = 0, suAway = false;
const suVid = ()=>$("scroll").querySelector(".su video");
const suGoto = (n)=>slide(n>suStep?1:-1, ()=>{ suStep = n; renderConnect(); $("scroll").scrollTop = 0; });
function renderConnect(){
  const L = S.links || {}, st = k=>L[k] ? `<small class="ok">연결됨 · ${linkWhen(L[k])}</small>` : "";
  const steps = [
    ()=>`<h2>결제 알림을<br>Mono로 받아요</h2><p class="su-d">단축어 하나만 넣으면, 카드·은행 앱 알림이 입력칸 아래로 쌓여요.</p>
      <div class="su-vid"><video src="guide/auto.mp4" muted loop playsinline webkit-playsinline autoplay preload="auto"></video></div>
      <div class="su-bottom"><button type="button" class="su-btn" id="suGo">단축어 넣으러 가기</button><p class="su-hint">'단축어 추가' → 오른쪽 위 ✓ 만 누르면 끝</p></div>`,
    ()=>`<h2>'즉시 실행'만<br>켜져 있으면 돼요</h2><p class="su-d">단축어 앱 › 자동화 › 'Mono 결제 알림'을 눌러 확인해 주세요.</p>
      <div class="su-shot" aria-hidden="true"><div class="su-group"><div class="su-row"><span>확인 후 실행</span><i class="su-radio"></i></div><div class="su-row on"><span>즉시 실행</span><i class="su-radio on"></i></div></div>
      <div class="su-group"><div class="su-row"><span>실행 시 알림</span><i class="su-sw"></i></div></div></div>
      <p class="su-note">'실행 시 알림'은 꺼 두는 게 좋아요. 결제할 때마다 알림이 두 번 뜨지 않게요.</p>
      <div class="su-bottom"><button type="button" class="su-btn" id="suNext">확인했어요</button><button type="button" class="su-link" id="suOpen">단축어 앱 열기</button></div>`,
    ()=>`<h2>${L.app||L.sms||L.pay ? "결제 알림" : "다 됐어요"}</h2><p class="su-d">결제하면 이렇게 쌓여요. 눌러서 고치고 ✓ 하면 기록돼요.</p>
      <div class="su-home"><img src="logo.svg" alt=""><div class="su-field">어제 H&amp;M 59,900원</div>
        <div class="ib-sw"><div class="ib-plate p1"></div><div class="ib-card"><span class="ib-ic">${IB_ICON.pay}</span><span class="ib-t"><b>스타벅스</b><small>현대카드 · 결제 알림</small></span><span class="ib-a num">6,800원</span></div></div></div>
      <div class="su-cap">이 단축어 하나로 다 받아요</div>
      <div class="su-group"><div class="su-row"><span>카드·은행 앱</span>${st("app") || `<small>첫 알림 기다리는 중</small>`}</div>
        <div class="su-row"><span>카드 문자</span>${st("sms") || `<small>'승인' 문자 기다리는 중</small>`}</div>
        <div class="su-row"><span>애플페이</span>${st("pay") || `<small>카드 앱 알림으로 같이 와요</small>`}</div>
        <button type="button" class="su-row" data-su="more"><span>다른 앱 추가하기</span>${CHEV}</button></div>
      <p class="su-note">같은 카드의 앱 알림과 문자를 둘 다 받고 있다면 하나는 꺼 주세요. 두 번 쌓여요.</p>
      <div class="su-bottom"></div>`,
  ];
  // 위: 눌러서 오갈 수 있는 단계 표시 / 아래: 이전·다음
  const NAMES = ["단축어 넣기","즉시 실행","받을 곳"];
  const ARW = d=>`<svg width="8" height="13" viewBox="0 0 8 13" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const nav = `<div class="su-nav">${suStep?`<button type="button" data-step="${suStep-1}">${ARW("M6.5 1.5 1.5 6.5l5 5")}이전</button>`:"<span></span>"}${suStep<2?`<button type="button" data-step="${suStep+1}">다음${ARW("M1.5 1.5l5 5-5 5")}</button>`:"<span></span>"}</div>`;
  $("scroll").innerHTML = `<div class="su"><div class="su-steps" role="tablist">${NAMES.map((n,k)=>`<button type="button" role="tab" aria-selected="${k===suStep}" class="${k===suStep?"on":k<suStep?"done":""}" data-step="${k}"><i>${k<suStep?"✓":k+1}</i>${n}</button>`).join(`<span class="su-line"></span>`)}</div>${steps[suStep]().replace(/<\/div>\s*$/, nav+"</div>")}</div>`;
  $("scroll").querySelectorAll("[data-step]").forEach(b=>b.onclick = ()=>{ const n=+b.dataset.step; if(n!==suStep) suGoto(n); });
  const go = $("suGo"); if(go) go.onclick = ()=>{
    if(!SHORTCUT_URL){ go.textContent = "단축어 링크를 준비하고 있어요"; go.disabled = true; return; }
    suAway = true; location.href = SHORTCUT_URL;
  };
  const op = $("suOpen"); if(op) op.onclick = ()=>{ location.href = "shortcuts://"; };
  const nx = $("suNext"); if(nx) nx.onclick = ()=>suGoto(2);
  const more = $("scroll").querySelector('[data-su="more"]');
  if(more) more.onclick = ()=>{
    showAS(`<div class="g"><div class="h">다른 앱도 받기</div>
      <ol class="more-steps"><li><b>1</b><span>단축어 앱에서<br><em>Mono 결제 알림 자동 기록</em> 열기</span></li>
        <li><b>2</b><span>앱 목록 끝의 <em>＋</em>를 눌러<br>쓰는 카드·은행 앱 추가</span></li></ol>
      <p class="more-tip"><b>카카오톡</b>으로 오는 카드는 카카오톡을 넣고 <b>'승인' 포함</b> 필터를 두세요. 친구 대화는 쌓이지 않아요.</p>
      <button class="btn" id="kOpen">단축어 앱 열기</button></div>`);
    $("kOpen").onclick = ()=>{ closeAS(); location.href = "shortcuts://"; };
  };
  suVid()?.play?.().catch(()=>{});
}
// 단축어 앱에 다녀오면 다음 단계로
document.addEventListener("visibilitychange", ()=>{
  if(document.visibilityState!=="visible" || !suAway) return;
  suAway = false;
  if(sheetOpen && view==="connect" && suStep===0) suGoto(1);
});
// 개인정보처리방침: 웹에 올리는 privacy.html과 같은 글을 앱 안에서 (인터넷 없어도 보이게)
async function renderPrivacy(){
  $("scroll").innerHTML = `<div class="doc"></div>`;
  try{
    const html = await (await fetch("privacy.html")).text();
    const main = new DOMParser().parseFromString(html, "text/html").querySelector("main");
    main.querySelectorAll("a[href^='http']").forEach(a=>{ a.target="_blank"; a.rel="noopener"; });
    if(view==="privacy") $("scroll").querySelector(".doc").innerHTML = main.innerHTML;
  }catch(e){ if(view==="privacy") $("scroll").querySelector(".doc").innerHTML = `<p>개인정보처리방침을 불러오지 못했어요. <a href="https://0zae.github.io/mono/privacy.html">웹에서 보기</a></p>`; }
}
// 분류 이름이 바뀌거나 지워지면 내역과 기억해 둔 상호도 함께 옮긴다
async function renameCat(from,to){
  Object.values(S.months).flat().forEach(i=>{ if(i.c===from) i.c=to; });
  S.recurring.forEach(r=>{ if(r.cat===from) r.cat=to; });
  await api("POST","categories/rename",{from,to}).catch(fail);
  renderHome();
}

// 첫 화면 높이는 키보드가 없을 때 높이로 고정: 키보드가 떠서 화면이 줄어도 로고와 입력창이 움직이지 않게
let homeH = window.innerHeight;
const setHomeH = ()=>document.documentElement.style.setProperty("--homeH", homeH+"px");
setHomeH();
// 아래 안전 영역(홈 인디케이터) 높이도 처음 값으로 고정
{ const probe = document.createElement("div"); probe.style.cssText = "position:fixed;bottom:0;height:env(safe-area-inset-bottom,0px)";
  document.body.appendChild(probe); document.documentElement.style.setProperty("--sab", probe.offsetHeight+"px"); probe.remove(); }
window.addEventListener("resize", ()=>{ if(window.innerHeight > homeH){ homeH = window.innerHeight; setHomeH(); } });
window.addEventListener("orientationchange", ()=>setTimeout(()=>{ homeH = window.innerHeight; setHomeH(); }, 400));
boot().then(()=>{ appReady = true; });
runSplash();

const setKb = kb=>{
  // 키보드 높이: '내역 보기', 아래에서 올라오는 시트, 설정 목록을 그만큼 위로
  document.documentElement.style.setProperty("--kb", kb+"px");
  document.documentElement.classList.toggle("kb-open", kb > 80);
};
// iOS 앱: 키보드가 화면 위에 그냥 겹쳐 뜨게 하고(뒤에 바탕이 깔리지 않게), 높이는 플러그인이 알려 준다
const KB = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.Keyboard;
if(KB){
  KB.setScroll?.({isDisabled:true}).catch?.(()=>{});
  KB.addListener("keyboardWillShow", info=>setKb(info.keyboardHeight||0));
  KB.addListener("keyboardWillHide", ()=>setKb(0));
}
// 웹: 키보드 높이는 visualViewport로
const pinLogo = ()=>{
  if(KB) return;
  const vv = window.visualViewport;
  setKb(vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0);
};
window.addEventListener("resize", pinLogo);
window.visualViewport?.addEventListener("resize", pinLogo);
window.visualViewport?.addEventListener("scroll", pinLogo);
// 첫 화면이 통째로 밀려 올라가지 않게
window.addEventListener("scroll", ()=>{ if(window.scrollY) window.scrollTo(0,0); });

// iOS 앱 안에서는 파일이 이미 앱에 들어 있어서 서비스 워커가 필요 없다
if("serviceWorker" in navigator && !window.Capacitor?.isNativePlatform?.() && (location.protocol==="https:" || location.hostname==="localhost")) navigator.serviceWorker.register("./sw.js").catch(()=>{});
