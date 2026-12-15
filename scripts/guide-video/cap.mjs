import { spawn } from "node:child_process"; import fs from "node:fs";
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new","--remote-debugging-port=9333","--user-data-dir="+process.cwd()+"/prof","--window-size=540,810","--hide-scrollbars","about:blank"], {stdio:"ignore"});
for(let k=0;k<40;k++){ try{ await fetch("http://127.0.0.1:9333/json/version"); break; }catch{ await new Promise(r=>setTimeout(r,250)); } }
const list = await (await fetch("http://127.0.0.1:9333/json/list")).json();
const ws = new WebSocket(list.find(t=>t.type==="page").webSocketDebuggerUrl);
await new Promise(r=>ws.onopen=r);
let id=0; const pend=new Map();
ws.onmessage=e=>{ const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){ pend.get(m.id)(m.result); pend.delete(m.id);} };
const send=(method,params={})=>new Promise(r=>{ const i=++id; pend.set(i,r); ws.send(JSON.stringify({id:i,method,params})); });
await send("Emulation.setDeviceMetricsOverride",{width:540,height:810,deviceScaleFactor:1,mobile:false});
await send("Page.navigate",{url:"file://"+process.cwd()+"/demo.html"});
await new Promise(r=>setTimeout(r,1200));
fs.mkdirSync("frames",{recursive:true});
const FPS=24, N=12*FPS;
for(let i=0;i<N;i++){
  await send("Runtime.evaluate",{expression:`render(${i/FPS})`});
  const r = await send("Page.captureScreenshot",{format:"png"});
  fs.writeFileSync(`frames/f${String(i).padStart(4,"0")}.png`, Buffer.from(r.data,"base64"));
}
ws.close(); chrome.kill(); console.log("frames", N);
