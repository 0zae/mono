// Mono 기기 안 저장소
// 서버 없이 브라우저(IndexedDB)에 모든 기록을 두고, Gemini는 이 기기에서 직접 호출한다.
// app.js는 예전 서버 API와 같은 모양(method, path, body)으로 localApi를 부른다.

export const COLORS = ["lemon","amber","cherry","rose","violet","iris","royal","sky","aqua","emerald","lime"];
// 예전 색 이름 → 새 팔레트 (이미 쓰던 기기의 카테고리 색을 옮길 때)
const OLD_COLORS = {"orange": "amber", "brown": "iris", "cyan": "sky", "pink": "rose", "indigo": "royal", "purple": "violet", "green": "emerald", "red": "cherry", "mint": "aqua", "gray": "lime", "yellow": "lemon", "blue": "royal"};
const isHex = (c) => /^#[0-9a-f]{6}$/i.test(c || "");
export const DEFAULT_CATS = [
  {id:"food",name:"식비",color:"amber",keys:["점심","저녁","아침","밥","식당","김밥","치킨","피자","배달","배민","쿠팡이츠","요기요","맥도날드","버거","라면","분식","국밥","마트","장보기","이마트","홈플러스","편의점","gs25","cu","세븐일레븐","식사","도시락","떡볶이","초밥","고기","삼겹살","짜장","짬뽕","냉면","샐러드","야식"]},
  {id:"cafe",name:"카페",color:"iris",keys:["커피","카페","스타벅스","스벅","라떼","아메리카노","디저트","빵","베이커리","케이크","투썸","메가커피","컴포즈","빽다방","이디야","블루보틀","바나프레소","음료"]},
  {id:"move",name:"교통",color:"sky",keys:["택시","버스","지하철","주유","기름","카카오t","기차","ktx","srt","주차","톨게이트","통행료","교통","따릉이","항공","비행기"]},
  {id:"shop",name:"쇼핑",color:"rose",keys:["옷","신발","쿠팡","무신사","다이소","올리브영","쇼핑","가방","화장품","29cm","지그재그","이케아","전자","애플"]},
  {id:"life",name:"생활",color:"royal",keys:["관리비","전기","가스","수도","통신","핸드폰","휴대폰","인터넷","월세","세탁","생필품","보험","미용실","헤어"]},
  {id:"fun",name:"문화",color:"violet",keys:["영화","cgv","메가박스","넷플릭스","유튜브","구독","공연","책","게임","스포티파이","멜론","전시","티빙","쿠팡플레이","여행","숙소","호텔"]},
  {id:"med",name:"의료",color:"emerald",keys:["병원","약국","약","치과","한의원","안과","진료","피부과"]},
  {id:"meet",name:"모임",color:"cherry",keys:["술","맥주","소주","회식","모임","선물","경조사","축의금","부조","생일"]},
  {id:"night",name:"유흥",color:"aqua",keys:["노래방","코인노래방","클럽","라운지","펍","포차","이자카야","호프","술집","와인바","칵테일","pc방","피시방","당구","볼링","오락실","방탈출"]},
  {id:"etc",name:"기타",color:"lime",keys:[]}
];
const INCOME = "수입";
const FALLBACK = "기타";
const GEMINI_MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-flash-lite-latest"];
const DEFAULT_SETTINGS = {
  budget: 1500000,
  methods: [{ id: "card", name: "카드", alias: ["체크", "신용"], kind: "card" }, { id: "cash", name: "현금", alias: [], kind: "cash" }],
  def: "card",
  cats: DEFAULT_CATS,
  recurring: [],
};

/* ---------- IndexedDB ---------- */
const dbp = new Promise((resolve, reject) => {
  const r = indexedDB.open("mono", 1);
  r.onupgradeneeded = () => {
    const d = r.result;
    d.createObjectStore("items", { keyPath: "id" });
    d.createObjectStore("merchants", { keyPath: "key" });
    d.createObjectStore("kv");
  };
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const store = async (name, mode = "readonly") => (await dbp).transaction(name, mode).objectStore(name);
const get = async (st, k) => req((await store(st)).get(k));
const getAll = async (st) => req((await store(st)).getAll());
const put = async (st, v, k) => req(k === undefined ? (await store(st, "readwrite")).put(v) : (await store(st, "readwrite")).put(v, k));
const del = async (st, k) => req((await store(st, "readwrite")).delete(k));
const clear = async (st) => req((await store(st, "readwrite")).clear());

// 브라우저가 공간이 부족할 때 이 사이트 데이터를 지우지 않도록 요청
try { navigator.storage?.persist?.(); } catch {}

const settings = async () => ({ ...DEFAULT_SETTINGS, ...((await get("kv", "settings")) || {}) });
const saveSettings = (s) => put("kv", s, "settings");
const catNames = (s) => [...s.cats.map((c) => c.name), INCOME];
// off: 사용자가 'Gemini 사용'을 끈 상태 — 키는 그대로 두고 쓰지만 않는다
// agreed: Google로 보내는 정보에 동의한 시각. 동의 전에는 키가 있어도 아무것도 보내지 않는다 (App Store 5.1.2 · 국외 이전 고지)
const geminiRec = async () => (await get("kv", "gemini")) || {};
const geminiKey = async () => { const g = await geminiRec(); return g.off || !g.agreed ? "" : g.key || ""; };
// 붙여넣은 키 정리: 앞뒤 공백·따옴표, ".env"에서 통째로 복사한 "GEMINI_API_KEY=" 같은 앞부분을 뗀다
export const cleanKey = (raw) => String(raw || "").trim().replace(/^["']|["']$/g, "").replace(/^(export\s+)?[A-Z_]+\s*=\s*/, "").replace(/\s+/g, "").replace(/^["']|["']$/g, "");
// 키 모양 검사: 가려진 키(… 포함)나 이상한 글자가 있으면 진짜 키가 아니다
const keyShapeOk = (k) => /^[A-Za-z0-9_.\-]{20,}$/.test(k);
// Google에 실제로 물어보기: ok(쓸 수 있음) / bad(키를 안 받음) / unknown(인터넷·서버 문제로 확인 못 함)
async function checkKey(key) {
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(8000) });
    if (res.ok) return "ok";
    return [400, 401, 403].includes(res.status) ? "bad" : "unknown";
  } catch { return "unknown"; }
}
// Gemini 실패를 사람 말로: 키 문제 / 한도 / 붐빔 / 그 밖
function geminiErrorText(e, what) {
  const st = e?.status || +(String(e?.message || "").match(/Gemini (?:[\w.\-]+ )?(\d{3})/) || [])[1] || 0;
  if ([400, 401, 403].includes(st)) return "Gemini 키가 올바르지 않아요. 설정 › Gemini에서 키를 다시 넣어 주세요.";
  if (st === 429) return `Gemini 사용 한도에 걸렸어요. 잠시 뒤 다시 ${what} 주세요.`;
  if (st >= 500 || /all models failed|timed? ?out|abort/i.test(String(e?.message || ""))) return `Gemini가 지금 붐벼요. 잠시 뒤 다시 ${what} 주세요.`;
  return `${what === "찍어" ? "영수증을" : ""} 읽지 못했어요. 잠시 뒤 다시 ${what} 주세요.`.trim();
}

/* ---------- 상호명 기억 ---------- */
const norm = (s) => String(s || "").toLowerCase().replace(/[\s.,·\-_'"()[\]]/g, "");
async function learn(s, memo, name, cat, src) {
  const key = norm(memo);
  if (!key || !catNames(s).includes(cat)) return;
  for (const k of new Set([key, norm(name)])) {
    if (!k) continue;
    const old = await get("merchants", k);
    if (old && old.src === "user" && src !== "user") continue; // 직접 고친 기억은 Gemini가 덮어쓰지 않는다
    await put("merchants", { key: k, name: name || memo, cat, src, updated: Date.now() });
  }
}

// 앱 업데이트로 새로 생긴 기본 카테고리를 이미 쓰던 기기에도 한 번만 추가 (지운 뒤에는 다시 넣지 않는다)
const NEW_DEFAULT_CATS = ["night"];
async function addNewDefaultCats() {
  const saved = await get("kv", "settings");
  if (!saved || !Array.isArray(saved.cats)) return;
  if (saved.cats.some((c) => OLD_COLORS[c.color])) {
    saved.cats = saved.cats.map((c) => (OLD_COLORS[c.color] ? { ...c, color: OLD_COLORS[c.color] } : c));
    await saveSettings(saved);
  }
  const seeded = new Set(saved.seeded || []);
  let changed = false;
  for (const id of NEW_DEFAULT_CATS) {
    if (seeded.has(id)) continue;
    seeded.add(id); changed = true;
    const def = DEFAULT_CATS.find((c) => c.id === id);
    if (def && !saved.cats.some((c) => c.id === id || c.name === def.name)) {
      const at = saved.cats.findIndex((c) => c.name === FALLBACK);
      saved.cats.splice(at < 0 ? saved.cats.length : at, 0, { ...def, keys: def.keys.slice() });
    }
  }
  if (changed) await saveSettings({ ...saved, seeded: [...seeded] });
}

/* ---------- 정기 결제 ---------- */
const pad2 = (n) => String(n).padStart(2, "0");
const ymOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
const shiftYm = (ym, n) => { const [y, m] = ym.split("-").map(Number); return ymOf(new Date(y, m - 1 + n, 1)); };
const daysIn = (ym) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m, 0).getDate(); };

// 결제일이 지난 달마다 한 번씩 기록한다. 이미 기록한 달(last)은 다시 만들지 않아서 지운 항목이 되살아나지 않는다.
async function materializeRecurring() {
  const s = await settings();
  if (!s.recurring?.length) return;
  const now = new Date(), thisYm = ymOf(now);
  let changed = false;
  for (const r of s.recurring) {
    if (r.paused) continue;
    for (let ym = r.last ? shiftYm(r.last, 1) : r.start || thisYm; ym <= thisYm; ym = shiftYm(ym, 1)) {
      const day = Math.min(r.day, daysIn(ym));
      if (ym === thisYm && now.getDate() < day) break;
      const id = `rec-${r.id}-${ym}`;
      if (!(await get("items", id))) {
        const method = s.methods.find((x) => x.id === r.p);
        await put("items", { id, d: `${ym}-${pad2(day)}`, t: "out", a: r.amount, c: r.cat || FALLBACK, m: r.name,
          p: r.p || null, pn: method?.name || null, r: "정기 결제", ts: Date.now(), rec: r.id });
      }
      r.last = ym; changed = true;
    }
  }
  if (changed) await saveSettings(s);
}

/* ---------- Gemini ---------- */
// 한 모델에 한 번 요청. parts는 텍스트·이미지 조각, schema는 받고 싶은 JSON 모양
// tools: [{ google_search: {} }] 처럼 넣으면 구글 검색을 해 보고 답한다 (Gemini 3부터 JSON 응답과 함께 쓸 수 있음)
async function geminiOnce(key, model, parts, schema, timeoutMs, outer, extra, tools) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      ...(tools ? { tools } : {}),
      generationConfig: {
        temperature: 0,
        // 깊은 생각은 필요 없다: 3.x Flash 계열은 생각을 최소로 해서 빠르게
        ...(/^gemini-3\.\d+-flash/.test(model) ? { thinkingConfig: { thinkingLevel: "minimal" } } : {}),
        responseMimeType: "application/json",
        responseSchema: schema,
        ...(extra || {}),
      },
    }),
    signal: outer ? AbortSignal.any([AbortSignal.timeout(timeoutMs), outer]) : AbortSignal.timeout(timeoutMs),
  }).catch((e) => { e.retryable = true; throw e; });
  if (!res.ok) {
    const err = new Error(`Gemini ${model} ${res.status}: ${(await res.text()).slice(0, 300)}`);
    err.status = res.status;
    err.retryable = res.status === 429 || res.status === 404 || res.status >= 500;
    throw err;
  }
  const data = await res.json();
  return JSON.parse(data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "{}");
}

// 앞 모델이 붐비거나 한도에 걸리면 다음 모델로. 503(일시적 혼잡)은 같은 모델로 한 번 더
async function gemini(key, parts, schema, timeoutMs = 12000, tools, models = GEMINI_MODELS) {
  let lastErr;
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try { return await geminiOnce(key, model, parts, schema, timeoutMs, null, null, tools); }
      catch (e) {
        lastErr = e;
        if (!e.retryable) throw e;
        if (attempt === 0 && e.status === 503) { await new Promise((r) => setTimeout(r, 1500)); continue; }
        break;
      }
    }
  }
  throw lastErr;
}

// 사진 읽기용: 빠른 lite 모델부터 보내고, 4초 안에 답이 없으면 다른 모델도 같이 보내서 먼저 온 답을 쓴다
// (한 모델이 붐벼서 오래 걸려도 기다리지 않게). 답이 오면 나머지 요청은 취소
async function geminiRace(key, parts, schema, timeoutMs = 25000) {
  const order = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-lite-latest"];
  const ctl = new AbortController();
  return new Promise((resolve, reject) => {
    let next = 0, running = 0, done = false, lastErr, timer;
    const t0 = performance.now();
    // 다음 모델 출발: 4초마다, 또는 앞 모델이 실패하면 기다리지 않고 바로
    const launch = () => {
      if (done || next >= order.length) return;
      const model = order[next++]; running++;
      clearTimeout(timer); timer = setTimeout(launch, 4000);
      geminiOnce(key, model, parts, schema, timeoutMs, ctl.signal, { mediaResolution: "MEDIA_RESOLUTION_MEDIUM" })
        .then((r) => { if (done) return; done = true; clearTimeout(timer); ctl.abort(); console.log(`[receipt] ${model} ${Math.round(performance.now() - t0)}ms`); resolve(r); })
        .catch((e) => { running--; lastErr = e; console.warn(`[receipt] ${model} 실패`, e.status || e.message); if (done) return;
          if (next < order.length) launch(); else if (running === 0) { clearTimeout(timer); reject(lastErr); } });
    };
    launch();
  });
}

const catLines = (s) => [
  ...s.cats.map((c) => `   - ${c.name}${c.keys.length ? ` (${c.keys.slice(0, 8).join(", ")})` : ""}`),
  `   - ${INCOME}`,
];

// search: true면 구글 검색으로 그 가게가 뭘 하는 곳인지 찾아본 뒤 답한다 (처음 답이 '기타'거나 자신 없을 때만)
function askGemini(key, s, text, memo, methods, search = false, models = GEMINI_MODELS) {
  const prompt = [
    "너는 한국어 가계부 입력을 이해하는 도우미다.",
    `오늘 날짜: ${new Date().toISOString().slice(0, 10)}`,
    `사용자가 쓴 한 줄: "${text}"`,
    `금액·날짜·결제수단을 뺀 나머지: "${memo}"`,
    `사용자의 결제수단: ${methods.join(", ") || "(없음)"}`,
    ...(search ? ["", `먼저 구글에서 "${memo}"를 검색해 어떤 가게·서비스인지(업종, 파는 것) 확인하고 그 결과로 답하라. 한국 가게를 우선으로 본다.`] : []),
    "",
    "할 일 (이 순서대로 생각해서 채운다):",
    "1. merchant: 상호명이나 지출 대상을 찾아 널리 쓰이는 정식 이름으로 바꿔라. 줄임말·오타·영문 표기·지점명을 바로잡아라 (예: 스벅→스타벅스, 맥날→맥도날드, 다이소 강남점→다이소). 확실히 아는 상호가 아니면 사용자가 쓴 그대로 두고, 이름을 지어내거나 덧붙이지 마라. 상호가 없으면 품목이나 용도를 짧게 적어라 (예: 점심, 택시).",
    "2. kind: 그 가게나 항목의 업종을 2~6자로 (예: 커피전문점, 편의점, 택시, 술집). 모르는 상호라도 이름에 든 단서(카페·커피·호프·포차·치킨·마트·약국·헤어 같은 말, 가게 이름에 흔한 표현)로 가장 그럴듯한 업종을 짐작하라. 그런 단서가 하나도 없는 낯선 고유 이름이면 동네에 가장 흔한 음식점이나 카페로 보고, 옷가게·서점처럼 근거 없는 특정 업종을 지어내지 마라.",
    "3. confident: 상호와 업종을 확실히 안다면 true, 짐작이면 false.",
    "4. category: 위 kind에 맞는 분류를 아래에서 정확히 하나. 괄호는 그 분류에 속하는 예시일 뿐 전부가 아니다. 월급·환급·용돈처럼 돈이 들어온 경우만 수입. 짐작이라도 가장 그럴듯한 분류를 고르고, " + FALLBACK + "는 가게 이름도 품목도 아닌 글(뜻을 알 수 없는 글자, 개인 송금 등)에만 쓴다. 처음 보는 가게 이름이라는 이유로 쓰지 마라.",
    ...catLines(s),
    "5. payment: 카드사·간편결제·현금 같은 결제수단이 적혀 있으면 그 이름 (예: 현대카드, 토스페이), 없으면 빈 문자열. merchant에는 결제수단·금액·날짜를 절대 넣지 마라.",
  ].join("\n");
  const schema = {
    type: "OBJECT",
    properties: {
      merchant: { type: "STRING" }, kind: { type: "STRING" }, confident: { type: "BOOLEAN" },
      category: { type: "STRING", enum: catNames(s) }, payment: { type: "STRING" },
    },
    required: ["merchant", "kind", "confident", "category", "payment"],
    propertyOrdering: ["merchant", "kind", "confident", "category", "payment"], // 업종을 먼저 정하고 분류를 고르게
  };
  // 검색은 Gemini 3 계열만 JSON 응답과 함께 된다 → 3.x 모델만 시도
  return search
    ? gemini(key, [{ text: prompt }], schema, 20000, [{ google_search: {} }], GEMINI_MODELS.filter((m) => /^gemini-3/.test(m)))
    : gemini(key, [{ text: prompt }], schema, 12000, undefined, models);
}

// 정확한 모델(3.5-flash)은 가끔 10초 넘게 답이 없다 → 3.5초 뒤 빠른 lite에도 같이 묻는다.
// 정확한 답이 오면 그걸, lite가 확실하다고 하면 기다리지 않고 그걸, 아니면 정확한 쪽을 기다렸다가 정한다
function askBest(key, s, text, memo, methods) {
  const ask = (models) => askGemini(key, s, text, memo, methods, false, models).then((r) => ({ r }), (e) => ({ e }));
  const [best, ...quick] = GEMINI_MODELS;
  return new Promise((resolve, reject) => {
    let open = 1, sure, guess, err, started = false;
    const take = (kind) => (x) => {
      open--;
      if (x.r) {
        if (kind === "best") x.r.best = true; // 정확한 모델의 답
        if (kind === "best" || (x.r.confident && x.r.category !== FALLBACK)) sure = x.r; else guess = x.r;
      } else if (!err?.status) err = x.e;
      if (sure) { clearTimeout(timer); return resolve(sure); }
      if (kind === "best" && !started) return startQuick();
      // lite도 모르는 상호인데 정확한 쪽이 멈춰 있으면 한 번 더 묻는다 (새 요청은 보통 1~2초에 답이 온다)
      if (kind === "quick" && x.r && open) { open++; ask([best]).then(take("best")); return; }
      if (!open) guess ? resolve(guess) : reject(err);
    };
    const startQuick = () => { if (started) return; started = true; clearTimeout(timer); open++; ask(quick).then(take("quick")); };
    const timer = setTimeout(startQuick, 3500);
    ask([best]).then(take("best"));
  });
}
let searchOffUntil = 0; // 구글 검색 한도가 없는 키(무료)면 한동안 검색을 시도하지 않는다

// 영수증 사진 읽기: 상호, 최종 결제 금액, 날짜, 결제수단
// 결제 알림 글(애플페이 정보, 카드 승인 문자) 해석. Gemini가 있으면 Gemini, 없으면 규칙
// 가맹점 이름 뒤에 붙는 결제대행사 꼬리표 떼기: 쿠팡전용_KCP → 쿠팡
function cleanMerchant(m) {
  const c = String(m || "").replace(/(전용)?\s*[_\-]\s*(KCP|NHN\s?KCP|이니시스|KG이니시스|INICIS|나이스|NICE|토스페이먼츠|다날|페이플)\s*$/i, "").trim();
  return c || String(m || "");
}
export function parsePaymentRule(text) {
  // 잔액·누적·한도 금액은 결제 금액이 아니다 (토스: "8,560원 결제 / 토스뱅크 체크카드 | 쿠팡전용_KCP / 잔액 52,087원")
  const t = text.replace(/\s+/g, " ").replace(/(잔액|누적|잔여|한도)(금액|액)?\s*[:：]?\s*₩?\s*[0-9][0-9,]*\s*원?/g, " ");
  const cancel = /취소|승인거절|거절/.test(t);
  // 금액: "원"이 붙은 숫자 → ₩숫자 → (애플페이처럼) 날짜·시간·카드번호가 아닌 100 이상 숫자
  const amt = (t.match(/([0-9][0-9,]*)\s*원/) || t.match(/₩\s*([0-9][0-9,]*)/) ||
    t.replace(/\(\d+\)|\d{1,2}[\/.]\d{1,2}|\d{1,2}:\d{2}/g, " ").match(/(?:^|\s)(\d[\d,]{2,})(?=\s|$)/) || [])[1];
  // 은행 체크카드는 은행 이름으로 ("토스뱅크 체크카드" → 토스뱅크)
  const bank = t.match(/([가-힣A-Za-z]{1,8}뱅크)(?:\s*체크카드|\s*카드)?/);
  const card = bank ? bank[1] : (t.match(/([가-힣A-Za-z]{1,8}(?:카드|페이|체크))/) || [])[1] || "";
  let date = "";
  const md = t.match(/(\d{1,2})[\/.](\d{1,2})(?!\d)/);
  if (md) { const y = new Date().getFullYear(); date = `${y}-${pad2(+md[1])}-${pad2(+md[2])}`; }
  // 상호: 금액·카드·날짜·시간·흔한 문구를 뺀 나머지에서 마지막 덩어리
  let rest = t.replace(/\[[^\]]*\]/g, " ").replace(/\([^)]*\)/g, " ").replace(/([0-9][0-9,]*)\s*원/g, " ").replace(/₩\s*[0-9,]+/g, " ")
    .replace(/\d{1,2}[\/.]\d{1,2}/g, " ").replace(/\d{1,2}:\d{2}/g, " ").replace(bank ? bank[0] : card, " ")
    .replace(/(승인|일시불|할부|\d+개월|누적|잔액|체크|신용|사용|결제|Web발신|국외|해외|\*+|[가-힣]\*[가-힣]?님?)/g, " ");
  const words = rest.replace(/[()\[\]·,:|]/g, " ").split(" ").map((w) => w.trim()).filter((w) => w && !/^[\d,]+$/.test(w) && w !== "취소");
  return { merchant: cleanMerchant(words.slice(-2).join(" ")), total: amt ? Number(amt.replace(/,/g, "")) : 0, date, payment: card, cancel };
}
async function parsePayment(key, s, text) {
  if (!key) return parsePaymentRule(text);
  const prompt = [
    "아래는 한국의 결제 알림 글이다(애플페이 거래 정보이거나 카드사 승인 문자). 가계부에 기록할 정보를 뽑아라.",
    `오늘 날짜: ${new Date().toISOString().slice(0, 10)}`,
    `글: """${text}"""`,
    "1. merchant: 가맹점 정식 상호(지점명·법인 표기 제외). 2. total: 실제 결제 금액(원, 숫자). 누적·잔액·한도 금액이 아니다. 결제 금액이 글에 없으면 0.",
    "3. date: 결제 날짜 YYYY-MM-DD(없으면 빈 문자열). 4. payment: 카드사·결제수단 이름 그대로(예: 현대카드).",
    "5. category: 아래 중 하나.", ...catLines(s),
    "6. cancel: 승인 취소·거절 문자면 true. 7. isPayment: 결제 알림이 아니면 false.",
  ].join("\n");
  try {
    const r = await gemini(key, [{ text: prompt }], {
      type: "OBJECT",
      properties: { merchant: { type: "STRING" }, total: { type: "NUMBER" }, date: { type: "STRING" }, payment: { type: "STRING" },
        category: { type: "STRING", enum: catNames(s) }, cancel: { type: "BOOLEAN" }, isPayment: { type: "BOOLEAN" } },
      required: ["merchant", "total", "date", "payment", "category", "cancel", "isPayment"],
    });
    if (!r.isPayment) return { ...parsePaymentRule(text), total: 0 };
    return { ...r, merchant: cleanMerchant(r.merchant) };
  } catch (e) { return parsePaymentRule(text); }
}

export async function readReceipt(key, s, { data, mime }) {
  const prompt = [
    "이 사진은 한국 영수증이거나 결제 내역 화면이다(카드 전표, 배달 앱 영수증, 카드사 앱·문자의 결제 알림 스크린샷 포함). 가계부에 한 줄로 기록할 정보를 뽑아라. 여러 건이 보이면 가장 위(최근) 한 건만.",
    `오늘 날짜: ${new Date().toISOString().slice(0, 10)}`,
    `사용자의 결제수단: ${s.methods.map((m) => m.name).join(", ") || "(없음)"}`,
    "",
    "1. merchant: 가게의 정식 상호. 지점명·법인 표기(주식회사, (주))·사업자 정보는 빼라 (예: 스타벅스 강남R점 → 스타벅스).",
    "2. total: 실제로 결제한 최종 금액(합계, 받을금액, 결제금액, 승인금액). 할인 뒤 금액이고 원 단위 숫자만. 부가세·공급가액·개별 품목 금액이 아니다.",
    "3. date: 결제 날짜 YYYY-MM-DD. 연도가 없으면 오늘 기준 가장 최근 날짜. 안 보이면 빈 문자열.",
    "4. payment: 영수증에 찍힌 카드사·결제수단 이름 그대로 (예: 현대카드, 신한카드, 카카오페이, 현금). \"카드\"처럼 뭉뚱그리지 마라. 안 보이면 빈 문자열.",
    "5. category: 아래 분류 중 정확히 하나.",
    ...catLines(s),
    "6. readable: 영수증으로 읽을 수 있으면 true, 영수증이 아니거나 금액을 못 읽으면 false.",
  ].join("\n");
  const schema = {
    type: "OBJECT",
    properties: {
      merchant: { type: "STRING" }, total: { type: "NUMBER" }, date: { type: "STRING" }, payment: { type: "STRING" },
      category: { type: "STRING", enum: catNames(s) }, readable: { type: "BOOLEAN" },
    },
    required: ["merchant", "total", "date", "payment", "category", "readable"],
  };
  // 아이폰 앱: 네이티브가 요청을 보낸다 → 읽는 중에 앱을 나가도 끝까지 읽고 알림을 띄운다
  // (앱 안에 직접 넣은 플러그인이라 Capacitor.Plugins 목록에는 없다 → 브리지에 이름으로 바로 요청)
  const C = window.Capacitor;
  if (C?.isNativePlatform?.() && C.nativePromise) {
    const { result } = await C.nativePromise("MonoReceipt", "read", { key, prompt, schema, data, mime: mime || "image/jpeg" });
    window.Capacitor.Plugins.Preferences?.remove({ key: "monoReceipt" }).catch?.(() => {}); // 바로 받았으니 저장본은 지운다
    return result;
  }
  return geminiRace(key, [{ text: prompt }, { inline_data: { mime_type: mime || "image/jpeg", data } }], schema);
}

async function understand({ text = "", memo = "", methods = [] }) {
  const s = await settings();
  const hit = await get("merchants", norm(memo));
  // 예전에 Gemini가 '기타'로 기억해 둔 건 무시하고 다시 묻는다 (사용자가 직접 기타로 고친 건 그대로)
  if (hit && catNames(s).includes(hit.cat) && (hit.cat !== FALLBACK || hit.src === "user")) return { merchant: hit.name, category: hit.cat, source: "memory" };
  const key = await geminiKey();
  if (!key || !memo.trim()) return { source: "none" };
  let r = await askBest(key, s, text, memo, methods);
  if (!catNames(s).includes(r.category)) r.category = FALLBACK;
  // 처음 답이 '기타'거나 모르는 상호면 구글 검색으로 한 번 더 (예: 미스터몽크처럼 동네 가게 이름)
  if ((r.category === FALLBACK || !r.confident) && Date.now() > searchOffUntil) {
    try {
      const g = await askGemini(key, s, text, memo, methods, true);
      if (catNames(s).includes(g.category) && (g.category !== FALLBACK || r.category === FALLBACK)) r = g;
    } catch (e) { if (e.status === 429) searchOffUntil = Date.now() + 6 * 3600e3; console.warn("[gemini] 검색 실패", e.status || e.message); }
  }
  const base = (r.payment ? memo.replace(r.payment, " ") : memo).replace(/\s+/g, " ").trim() || memo;
  if (!r.confident || !r.merchant?.trim()) r.merchant = base;
  // '기타'는 기억하지 않는다: 기억해 두면 다음부터 Gemini에 다시 묻지 않고 계속 기타로 들어간다
  // 짐작(confident=false)도 기억하지 않는다: 틀린 짐작이 굳지 않게
  if (r.category !== FALLBACK && r.confident) await learn(s, base, r.merchant, r.category, "gemini");
  return { merchant: r.merchant, category: r.category, kind: r.kind, confident: r.confident, payment: r.payment || "", source: "gemini",
    guess: !r.confident && !r.best }; // guess: 빠른 모델의 짐작 → 앱을 다음에 열 때 정확한 모델에 다시 묻는다
}

/* ---------- 설정 정리 ---------- */
function cleanSettings(s, b) {
  if (Number(b.budget) > 0) s.budget = Math.round(Number(b.budget));
  if (Array.isArray(b.methods)) s.methods = b.methods.filter((x) => x && x.id && x.name)
    .map((x) => ({ id: String(x.id), name: String(x.name), alias: Array.isArray(x.alias) ? x.alias.map(String) : [],
      ...(["card", "cash", "pay", "bank", "point"].includes(x.kind) ? { kind: x.kind } : {}), ...(x.skip === true ? { skip: true } : {}) }));
  if (typeof b.def === "string") s.def = b.def;
  if (["default", "liquid"].includes(b.skin)) s.skin = b.skin;
  if (typeof b.inPick === "boolean") s.inPick = b.inPick; // 편집 창 카테고리 휠에 수입 보이기
  if (b.links && typeof b.links === "object") s.links = { pay: Number(b.links.pay) || 0, sms: Number(b.links.sms) || 0 };
  if (Array.isArray(b.cats)) {
    const seen = new Set([INCOME]);
    const cats = b.cats.filter((c) => c && c.id && String(c.name || "").trim())
      .map((c) => ({ id: String(c.id), name: String(c.name).trim().slice(0, 10), color: COLORS.includes(c.color) || isHex(c.color) ? c.color : (OLD_COLORS[c.color] || "lime"),
        keys: Array.isArray(c.keys) ? c.keys.map((k) => String(k).trim()).filter(Boolean).slice(0, 200) : [], ...(c.skip === true ? { skip: true } : {}) }))
      .filter((c) => !seen.has(c.name) && seen.add(c.name));
    if (!cats.some((c) => c.name === FALLBACK)) cats.push({ id: "etc", name: FALLBACK, color: "lime", keys: [] });
    s.cats = cats;
  }
  if (Array.isArray(b.recurring)) {
    const prev = new Map((s.recurring || []).map((r) => [r.id, r]));
    const thisYm = ymOf(new Date());
    s.recurring = b.recurring.filter((r) => r && r.id && String(r.name || "").trim() && Number(r.amount) > 0).map((r) => {
      const old = prev.get(String(r.id));
      return {
        id: String(r.id), name: String(r.name).trim().slice(0, 30), amount: Math.round(Number(r.amount)),
        day: Math.min(31, Math.max(1, Math.round(Number(r.day) || 1))),
        cat: catNames(s).includes(r.cat) ? r.cat : FALLBACK, p: r.p ? String(r.p) : null, paused: !!r.paused,
        start: old?.start || thisYm,
        // 일시정지했다가 다시 시작하면 멈춰 있던 달은 채우지 않는다
        last: old?.paused && !r.paused ? [old.last, shiftYm(thisYm, -1)].filter(Boolean).sort().pop() : old?.last || null,
      };
    });
  }
  return s;
}
const ITEM_FIELDS = ["d", "t", "a", "c", "m", "p", "pn", "r", "ts", "rec"];
function cleanItem(b, names) {
  const it = {};
  for (const k of ITEM_FIELDS) if (b[k] !== undefined) it[k] = b[k];
  if (it.a !== undefined) it.a = Math.round(Number(it.a)) || 0;
  if (it.t !== undefined && it.t !== "in") it.t = "out";
  if (it.c !== undefined && !names.includes(it.c)) it.c = FALLBACK;
  return it;
}

/* ---------- 예전 서버 API와 같은 모양 ---------- */
export async function localApi(method, path, body = {}) {
  const [name, id] = path.split("/");
  const s = await settings();

  if (name === "state" && method === "GET") {
    await addNewDefaultCats();
    await materializeRecurring();
    const items = (await getAll("items")).sort((a, b) => b.d.localeCompare(a.d) || b.ts - a.ts);
    return { items, settings: await settings(), ai: !!(await geminiKey()), aiAgreed: !!(await geminiRec()).agreed, aiSet: !!(await geminiRec()).key, aiBad: !!(await geminiRec()).key && !keyShapeOk((await geminiRec()).key) };
  }
  if (name === "items" && method === "POST") {
    if (!body.id || !body.d || !body.a) throw new Error("id, d, a가 필요해요.");
    const it = { p: null, pn: null, r: null, ts: Date.now(), t: "out", c: FALLBACK, m: "", ...cleanItem(body, catNames(s)), id: body.id };
    await put("items", it);
    return it;
  }
  if (name === "items" && id && method === "PATCH") {
    const cur = await get("items", id);
    if (!cur) throw new Error("없는 항목이에요.");
    const next = { ...cur, ...cleanItem(body, catNames(s)) };
    await put("items", next);
    // 직접 분류를 고치면 그 상호는 다음부터 이 분류로
    if (body.learn && body.c) await learn(s, next.m, next.m, next.c, "user");
    return next;
  }
  if (name === "items" && id && method === "DELETE") { await del("items", id); return { ok: true }; }

  if (name === "settings" && method === "PUT") { const n = cleanSettings(s, body); await saveSettings(n); return n; }

  if (name === "categories" && id === "rename" && method === "POST") {
    const { from, to } = body;
    for (const it of await getAll("items")) if (it.c === from) await put("items", { ...it, c: to });
    for (const m of await getAll("merchants")) if (m.cat === from) await put("merchants", { ...m, cat: to });
    if (s.recurring?.some((r) => r.cat === from)) { s.recurring.forEach((r) => { if (r.cat === from) r.cat = to; }); await saveSettings(s); }
    return { ok: true };
  }

  if (name === "receipt" && method === "POST") {
    const key = await geminiKey();
    if (!key) return { error: "설정에서 Gemini 키를 넣으면 영수증을 읽을 수 있어요." };
    try {
      const r = await readReceipt(key, s, body);
      if (!r.readable || !(r.total > 0)) return { error: "영수증 금액을 읽지 못했어요. 영수증 전체가 보이게 다시 찍어 주세요." };
      return { merchant: r.merchant, total: Math.round(r.total), date: /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : "", payment: r.payment || "", category: r.category };
    } catch (e) {
      console.warn("[receipt]", e.message);
      return { error: geminiErrorText(e, "찍어") };
    }
  }
  if (name === "payment" && id === "parse" && method === "POST") {
    // fast: 규칙으로 바로 읽히면(금액·가게가 다 나오면) Gemini를 기다리지 않는다 → 알림 눌러 들어오자마자 뜨게
    const text = String(body.text || "");
    const rule = body.fast ? parsePaymentRule(text) : null;
    const r = rule && rule.total > 0 && rule.merchant ? { ...rule, rule: true } : await parsePayment(await geminiKey(), s, text);
    return { ...r, date: /^\d{4}-\d{2}-\d{2}$/.test(r.date || "") ? r.date : "", total: Math.round(r.total || 0) };
  }
  if (name === "understand" && method === "POST") {
    try { return await understand(body); }
    catch (e) { console.warn("[understand]", e.message); return { source: "error", error: e.message, badKey: [400, 401, 403].includes(e.status) }; }
  }

  // Gemini 키: 이 기기 안에만 저장, 백업 파일에도 넣지 않는다
  if (name === "gemini" && method === "GET") {
    const g = await geminiRec(), k = g.key || "";
    // bad: 예전에 저장된 키가 진짜 키 모양이 아니면(가려진 키를 붙여넣은 경우 등) 화면에 알린다
    return { set: !!k, on: !!k && !g.off && !!g.agreed, agreed: !!g.agreed, bad: !!k && !keyShapeOk(k), hint: k ? k.slice(0, 4) + "…" + k.slice(-4) : "" };
  }
  // 키 바꾸기 {key}, 켜기/끄기 {on}. 빈 키로는 지우지 않는다 (지우기는 DELETE만 — 실수로 날아가지 않게)
  if (name === "gemini" && method === "PUT") {
    const g = await geminiRec();
    const key = cleanKey(body.key);
    if (key) {
      // 저장 전에 확인: 모양이 틀리면 바로 거절, Google이 안 받는 키도 거절 (인터넷 문제로 확인 못 하면 저장은 한다)
      if (!keyShapeOk(key)) return { error: /…|\.\.\./.test(key) ? "가려진 키(…)예요. 전체 키를 복사해 붙여넣어 주세요." : "키 모양이 아니에요. AI Studio에서 키를 다시 복사해 주세요." };
      if (!body.skipCheck && (await checkKey(key)) === "bad") return { error: "Google이 이 키를 받지 않아요. 키를 다시 복사해 주세요." };
      g.key = key; delete g.off;
    }
    if (body.agree === true) g.agreed = g.agreed || Date.now();
    if (typeof body.on === "boolean" && g.key) { if (body.on) delete g.off; else g.off = true; }
    if (g.key) await put("kv", g, "gemini");
    return { set: !!g.key, on: !!g.key && !g.off && !!g.agreed, agreed: !!g.agreed };
  }
  // 지우기: 되돌리기용으로 지운 키를 돌려준다 (화면에 남기지 않고 실행 취소에만 씀)
  if (name === "gemini" && method === "DELETE") { const g = await geminiRec(); await del("kv", "gemini"); return { set: false, on: false, undo: g }; }

  if (name === "export" && method === "GET")
    return { app: "mono", version: 1, exportedAt: new Date().toISOString(), settings: s, items: await getAll("items"), merchants: await getAll("merchants") };
  if (name === "import" && method === "POST") {
    if (body.app !== "mono" || !Array.isArray(body.items)) throw new Error("Mono 백업 파일이 아니에요.");
    await clear("items"); await clear("merchants");
    for (const it of body.items) if (it && it.id && it.d) await put("items", it);
    for (const m of body.merchants || []) if (m && m.key) await put("merchants", m);
    await saveSettings({ ...DEFAULT_SETTINGS, ...(body.settings || {}) });
    return { ok: true, items: body.items.length };
  }
  throw new Error("없는 경로예요: " + path);
}
