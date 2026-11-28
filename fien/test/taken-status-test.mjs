// node fien/test/taken-status-test.mjs — akkoord dat Fien al heeft (taken-status.json) laat een taak niet opnieuw om akkoord vragen.
import {readFileSync} from 'node:fs';import {createContext,runInContext} from 'node:vm';
let store={};let srv={};let fetches=0;let posts=0;
const ctx=createContext({console,module:{exports:{}},exports:{},window:undefined,Date,Object,JSON,
  get:async k=>store[k],put:async(k,v)=>{store[k]=JSON.parse(JSON.stringify(v))},
  fetch:async u=>{fetches++;if(u!=='taken-status.json')throw new Error('url '+u);return{ok:true,json:async()=>srv}},
  aiPost:async()=>{posts++;return true},render:async()=>{},document:{getElementById:()=>null}});
ctx.globalThis=ctx;runInContext(readFileSync(new URL('../taken.js',import.meta.url),'utf8'),ctx);
runInContext("globalThis.__t={takenLoad,takenAkkoord,takenToon,takenSrvNorm,reset:()=>{TAKEN_SRV=null;TAKEN_SRV_T=0},VAST:TAKEN_VAST}",ctx);
const {takenLoad,takenAkkoord,takenToon,takenSrvNorm,reset,VAST}=ctx.__t;
let n=0,ok=0;const t=(c,m)=>{n++;if(c)ok++;else console.log('FOUT',m)};
const echt=JSON.parse(readFileSync(new URL('../taken-status.json',import.meta.url),'utf8'));
t(echt.kaartstijl.antwoord==='ja'&&echt['pepernoten-blog'].antwoord==='ja','taken-status.json bevat beide akkoorden');
t(Object.keys(takenSrvNorm({_uitleg:'x','Fout ID':{antwoord:'ja'},x1:{antwoord:'misschien'},goed:{antwoord:'anders',id:'bla'}})).join()==='goed'&&takenSrvNorm({goed:{antwoord:'anders',id:'bla'}}).goed.id==='','alleen geldige regels, geen rare ids');
// telefoon zonder eigen geheugen (bv. nieuwe app op beginscherm)
const taak={id:'probeer',titel:'Proef',status:'wacht'};VAST.push(taak);
srv={probeer:{antwoord:'ja',id:'FA-ABC123',t:'2026-11-28T18:53:46Z'}};reset();store={};
let all=await takenLoad();let s=takenToon(taak,all.probeer);
t(!s.open&&s.klaarLijst&&s.label==='Doorgegeven aan Fien','server-akkoord → taak staat bij Klaar, geen knoppen');
await takenAkkoord('probeer','ja');t(posts===0,'geen tweede akkoord verstuurd');
// lokaal mislukte verzending wordt overschreven door wat Fien al heeft
store={takenAkkoord:{probeer:{antwoord:'ja',verzonden:false,id:'FA-LOKAAL'}}};reset();all=await takenLoad();
t(all.probeer.verzonden===true&&all.probeer.id==='FA-ABC123','"Fien krijgt het zo" verdwijnt als Fien het al heeft');
// lokaal antwoord gaat voor (bv. 'anders' met toelichting)
store={takenAkkoord:{probeer:{antwoord:'anders',notitie:'warmer',verzonden:true,id:'FA-LOK2'}}};reset();all=await takenLoad();
t(all.probeer.antwoord==='anders'&&all.probeer.notitie==='warmer','eigen antwoord op de telefoon blijft staan');
// zonder server-akkoord: gewoon vragen + versturen
srv={};reset();store={};all=await takenLoad();t(takenToon(taak,all.probeer).open,'zonder akkoord: taak open');
await takenAkkoord('probeer','ja');t(posts===1,'eerste akkoord gaat wél weg');
// server onbereikbaar: niets kapot
reset();ctx.fetch=async()=>{throw new Error('offline')};store={};all=await takenLoad();t(typeof all==='object'&&!all.probeer,'offline: lege lijst, geen fout');
// cache: niet bij elke render opnieuw ophalen
ctx.fetch=async()=>{fetches++;return{ok:true,json:async()=>({})}};reset();const f0=fetches;await takenLoad();await takenLoad();await takenLoad();t(fetches-f0===1,'één keer ophalen per 5 minuten');
console.log(`${ok}/${n}`);process.exit(ok===n?0:1);
