// node test/push-test.mjs — ochtendseintje tegen test-prefix (test-push/, test-chat/), nep-R2, nep-pushdienst. Wegwerp-sleutels, niets echt verstuurd.
// Ontsleutelt met een onafhankelijke bibliotheek (http_ece) als die er is: NODE_PATH=/tmp/pushtest/node_modules
import {createRequire} from 'node:module';import nodeCrypto from 'node:crypto';
import worker from '../index.js';
import {ochtend,ochtendTekst,amsterdam,geldigAbo,PP} from '../push.js';
const require=createRequire(import.meta.url);let ece=null;try{ece=require('http_ece')}catch{}
const store=new Map();
const FIEN={async put(k,v,o){store.set(k,{v:String(v),m:o&&o.customMetadata||{}})},async delete(k){store.delete(k)},
 async get(k){const x=store.get(k);return x?{text:async()=>x.v,json:async()=>JSON.parse(x.v)}:null},async head(k){return store.has(k)?{}:null},
 async list({prefix}){return{objects:[...store.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key,customMetadata:store.get(key).m})),truncated:false}}};
let ok=0,n=0;const t=(c,m)=>{n++;if(c)ok++;else console.log('FOUT',m)};
// wegwerp VAPID-sleutel (de echte staat alleen in de secrets, deze test raakt hem niet)
const vk=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);const jwk=await crypto.subtle.exportKey('jwk',vk.privateKey);
const pubRaw=Buffer.from(await crypto.subtle.exportKey('raw',vk.publicKey)).toString('base64url');
const env={FIEN,CHAT_PREFIX:'test-chat/',PUSH_PREFIX:'test-push/',PIN:'testpin',FIEN_PENDING_KEY:'lokaal-test-sleutel-0123456789abcdef',
 VAPID_PRIVATE_JWK:JSON.stringify({kty:'EC',crv:'P-256',d:jwk.d,x:jwk.x,y:jwk.y}),VAPID_PUBLIC:pubRaw,PUSH_UUR:'8'};
// telefoon (abonnee)
const tel=nodeCrypto.createECDH('prime256v1');tel.generateKeys();const auth=nodeCrypto.randomBytes(16);
const sub={endpoint:'https://push.test.local/abo/suzan-telefoon',keys:{p256dh:tel.getPublicKey().toString('base64url'),auth:auth.toString('base64url')}};
const weg={endpoint:'https://push.test.local/abo/oude-telefoon',keys:{p256dh:sub.keys.p256dh,auth:sub.keys.auth}};
// nep-pushdienst
const ontvangen=[];globalThis.fetch=async(url,o)=>{ontvangen.push({url:String(url),h:o.headers,body:Buffer.from(o.body)});return new Response(null,{status:String(url).includes('oude')?410:201})};
const ORIGIN='https://actiontakers.github.io';
const post=(p,b,o=ORIGIN)=>worker.fetch(new Request('https://relay.test'+p,{method:'POST',headers:{'Content-Type':'application/json',Origin:o},body:JSON.stringify(b)}),env);
// echte chat/- en push/-sleutels mogen niet geraakt worden
await FIEN.put('chat/klaar/CECHT.json',JSON.stringify({id:'CECHT',vraag:'echt',antwoord:{soort:'taak'},status:'klaargezet'}));
await FIEN.put('push/abo/echt.json',JSON.stringify({sub:{endpoint:'https://push.test.local/echt',keys:sub.keys},nApp:5}));
await FIEN.put('test-chat/klaar/CTST1.json',JSON.stringify({id:'CTST1',vraag:'blog over mislukte cake',antwoord:{soort:'idee',klaar:'Idee'},status:'klaargezet'}));
await FIEN.put('test-chat/klaar/CTST2.json',JSON.stringify({id:'CTST2',vraag:'x',antwoord:{soort:'taak'},status:'uitgewerkt'}));
t(PP({})==='push/'&&PP({PUSH_PREFIX:'../'})==='push/','prefix standaard push/');
t(ochtendTekst(0)===null&&ochtendTekst(1).tekst==='Goedemorgen! Je hebt vandaag 1 ding open.'&&ochtendTekst(3).tekst==='Goedemorgen! Je hebt vandaag 3 dingen open.','tekst warm, enkelvoud/meervoud, niets bij 0');
t(!/[A-Z]{1,3}-[A-Z0-9]|GO|Gabri|team/.test(ochtendTekst(3).tekst),'geen codes of namen in de tekst');
t(amsterdam(Date.parse('2026-11-30T07:07:00Z')).uur===8&&amsterdam(Date.parse('2026-07-01T06:07:00Z')).uur===8,'08:07 Amsterdam in winter én zomer');
t(!geldigAbo({endpoint:'https://evil.example/x',keys:sub.keys})&&!geldigAbo({endpoint:'http://fcm.googleapis.com/x',keys:sub.keys})&&geldigAbo(sub),'alleen echte push-diensten (geen willekeurig adres)');
t((await post('/push/aan',{pin:'fout',sub,n:2})).status===401,'zonder pin geen aanmelding');
t((await post('/push/aan',{pin:'testpin',sub,n:2},'https://evil.example')).status===403,'andere website geweigerd');
t((await post('/push/aan',{pin:'testpin',sub,n:2})).status===200&&(await post('/push/aan',{pin:'testpin',sub:weg,n:0})).status===200,'aanmelden ok');
t((await post('/push/stand',{pin:'testpin',endpoint:sub.endpoint,n:3})).status===200,'stand bijwerken ok');
t([...store.keys()].filter(k=>k.startsWith('test-push/abo/')).length===2,'twee test-abonnementen onder test-push/');
// verkeerd uur → niets
t((await ochtend(env,Date.parse('2026-11-30T12:07:00Z'))).reden==='uur'&&ontvangen.length===0,'buiten 8 uur niets');
// droog (zoals /push/proef)
const d=await ochtend(env,Date.parse('2026-11-30T07:07:00Z'),{droog:true});
t(!d.gedaan&&ontvangen.length===0&&d.res.some(r=>r.tekst==='Goedemorgen! Je hebt vandaag 4 dingen open.'),'droog: 3 uit de app + 1 open chat-kaart = 4, niets verstuurd');
const pr=await worker.fetch(new Request('https://relay.test/push/proef',{headers:{Authorization:'Bearer '+env.FIEN_PENDING_KEY}}),env);
t(pr.status===200&&ontvangen.length===0,'/push/proef alleen droog');
t((await worker.fetch(new Request('https://relay.test/push/proef'),env)).status===401,'/push/proef zonder sleutel geweigerd');
// echt (naar nep-dienst)
const r=await ochtend(env,Date.parse('2026-11-30T07:07:00Z'));
t(r.gedaan&&r.abonnees===2&&ontvangen.length===2,'twee pogingen: telefoon 201, oude telefoon 410');
const m=ontvangen.find(x=>x.url===sub.endpoint);
t(m.url===sub.endpoint&&m.h['Content-Encoding']==='aes128gcm'&&m.h.TTL==='43200','juiste headers');
// VAPID controleren met de publieke sleutel
const [,jwt,k]=/^vapid t=([^,]+), k=(.+)$/.exec(m.h.Authorization)||[];const [h,c,s]=jwt.split('.');
const vpub=await crypto.subtle.importKey('raw',Buffer.from(k,'base64url'),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
const claims=JSON.parse(Buffer.from(c,'base64url'));
t(k===pubRaw&&await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},vpub,Buffer.from(s,'base64url'),Buffer.from(h+'.'+c))&&claims.aud==='https://push.test.local'&&claims.sub.startsWith('mailto:'),'VAPID-handtekening klopt');
if(ece){const plain=ece.decrypt(m.body,{version:'aes128gcm',privateKey:tel,authSecret:auth});const b=JSON.parse(plain.toString());
 t(b.tekst==='Goedemorgen! Je hebt vandaag 4 dingen open.'&&b.url==='./?tab=taken','ontsleuteld door telefoon');console.log('  telefoon ziet:',b.titel,'—',b.tekst)}
else console.log('  (http_ece niet gevonden: ontsleuteltest overgeslagen)');
t(!store.has('test-push/abo/'+'x')&&[...store.keys()].filter(k=>k.startsWith('test-push/abo/')).length===1,'410 → oude telefoon opgeruimd');
t((await ochtend(env,Date.parse('2026-11-30T07:37:00Z'))).reden==='al verstuurd'&&ontvangen.length===2,'om 08:37 niet nog een keer');
t(store.get('push/abo/echt.json')&&store.get('chat/klaar/CECHT.json')&&!ontvangen.some(x=>x.url.endsWith('/echt')),'echte push/ en chat/ ongemoeid');
t((await post('/push/uit',{pin:'testpin',endpoint:sub.endpoint})).status===200&&![...store.keys()].some(k=>k.startsWith('test-push/abo/')),'afmelden ok');
const zonder=await ochtend({...env,VAPID_PRIVATE_JWK:''},Date.parse('2026-12-01T07:07:00Z'));t(zonder.reden==='geen sleutels','zonder secret doet de cron niets');
console.log(`push-test: ${ok}/${n} ok`);process.exit(ok===n?0:1);
