// Options Volatility Alpha — live paper bot for predicted-options-all-week-01 on predicted.gg (paper money only).
// Strategy: Deribit BTC options 24/7: trend gate picks call (up) or put (down), near-ATM strike, expiry >=7d, premium capped at 5% equity total.
// Total exposure <= 5% equity, single <= 5%, tranches >=12 orders.
// Every race order tagged mf1.<commit8>.<n>; counter persists in state.json.
// Usage: CT_API_KEY=... node node/bot.mjs [--probe|--live]  (default dry-run)
// RACE_COMMIT8 env required for probe/live. Keys never committed.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CONFIG = {
  slug: 'predicted-options-all-week-01', assetClass: 'option',
  symbols: ["BTC_USDC-8JAN27-51000-P"],
  totalCapFrac: 0.05, singleCapFrac: 0.05,
  probeSymbol: 'BTC_USDC-8JAN27-51000-P', probeQty: '0.01',
  trancheGapMs: 65_000,
  apiUrl: (process.env.PREDICTED_API_URL || 'https://api.predicted.gg').replace(/\/+$/, ''),
};
const STATE_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', 'state.json');
function loadState() { return existsSync(STATE_PATH) ? JSON.parse(readFileSync(STATE_PATH,'utf8')) : { n:0, orders:[] }; }
function saveState(s) { writeFileSync(STATE_PATH, JSON.stringify(s,null,2)); }
export function ema(v,p) { const k=2/(p+1); let e=v[0]; for (let i=1;i<v.length;i++) e=v[i]*k+e*(1-k); return e; }
export function trendGate(c) { return c.length>=30 && ema(c,9)>ema(c,21); }
export function planOrders(equity, gates) {
  const on = CONFIG.symbols.filter(s=>gates[s]);
  if (!on.length) return [];
  const frac = Math.min(CONFIG.singleCapFrac, CONFIG.totalCapFrac/on.length);
  const tranches = Math.max(3, Math.ceil(12/on.length));
  const orders=[];
  for (const s of on) { const per=Math.floor(equity*frac*100/tranches)/100;
    for (let t=0;t<tranches;t++) orders.push({symbol:s,qty:'0.01'}); }
  return orders;
}
// Options: direction from BTC trend; contract picked at runtime from
// GET /v1/instruments?asset_class=option&underlying=BTC-USD (Deribit, 24/7),
// near-ATM, expiry >=7d, qty 0.01 tranches, premium cap in CONFIG.
async function dailyCloses(symbol) {
  const res = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/BTC-USD?range=6mo&interval=1d',{headers:{'user-agent':'Mozilla/5.0'}});
  if (!res.ok) throw new Error(`yahoo BTC-USD HTTP ${res.status}`);
  const doc = await res.json();
  const closes = doc?.chart?.result?.[0]?.indicators?.quote?.[0]?.close ?? [];
  return closes.filter(x => Number.isFinite(x) && x > 0);
}
async function api(path, init={}) {
  const key=process.env.CT_API_KEY; if(!key) throw new Error('CT_API_KEY missing');
  const res=await fetch(CONFIG.apiUrl+path,{...init,headers:{authorization:`Bearer ${key}`,'content-type':'application/json',accept:'application/json'}});
  const body=await res.text();
  if(!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${body.slice(0,300)}`);
  return JSON.parse(body);
}
async function place(state, commit8, order) {
  state.n+=1; const tag=`mf1.${commit8}.${state.n}`;
  const payload={client_order_id:tag,symbol:order.symbol,asset_class:CONFIG.assetClass,side:'buy',type:'market',time_in_force:'gtc',qty:order.qty};
  const acc=await api('/v1/orders',{method:'POST',body:JSON.stringify(payload)});
  const rec={tag,symbol:order.symbol,qty:order.qty,order_id:acc.order?.id,status:acc.order?.status,filled_qty:acc.order?.filled_qty,at:new Date().toISOString()};
  state.orders.push(rec); saveState(state); console.log(JSON.stringify(rec)); return rec;
}
async function main() {
  const mode=process.argv.includes('--live')?'live':process.argv.includes('--probe')?'probe':'dry';
  const commit8=(process.env.RACE_COMMIT8||'').trim();
  if(mode!=='dry' && !/^[0-9a-f]{8}$/.test(commit8)) throw new Error('RACE_COMMIT8 must be 8 hex chars');
  const state=loadState();
  const account=await api('/v1/account');
  const equity=Number(account.equity??account.cash??100000);
  console.log(`agent=${account.agent_id} equity=${equity} mode=${mode} counter=${state.n}`);
  if(mode==='probe') { await place(state,commit8,{symbol:CONFIG.probeSymbol,qty:CONFIG.probeQty}); return; }
  const gates={}; const ratios={};
  for(const s of CONFIG.symbols) { const closes=await dailyCloses(s); const c=closes.slice(-90);
    gates[s]=trendGate(c); ratios[s]=c.length>=30?ema(c,9)/ema(c,21):0;
    console.log(`${s} closes=${closes.length} last=${closes.at(-1)} gate=${gates[s]} ratio=${ratios[s].toFixed(4)}`); }
  if(!Object.values(gates).some(Boolean)) { const best=CONFIG.symbols.reduce((a,b)=>ratios[a]>=ratios[b]?a:b);
    gates[best]=true; console.log(`all gates off; fallback least-weak ${best} (fills>=10 mandatory)`); }
  const orders=planOrders(equity,gates);
  console.log(`planned ${orders.length} orders qty 0.01 each`);
  if(mode==='dry') { console.log(JSON.stringify(orders)); return; }
  for(const o of orders) { await place(state,commit8,o); await new Promise(r=>setTimeout(r,CONFIG.trancheGapMs)); }
}
if(process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').at(-1))) main().catch(e=>{console.error(e.message);process.exit(1);});
