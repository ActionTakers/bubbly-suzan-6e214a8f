/* Fien ochtendseintje (web push). Alleen WebCrypto, geen extra pakketten.
   R2 (PUSH_PREFIX, standaard 'push/'): abo/<sha256(endpoint)>.json {sub,nApp,t}, dag/<YYYY-MM-DD>.json (zodat er maar één seintje per dag gaat).
   Secrets: VAPID_PRIVATE_JWK (JSON, nooit printen). Vars: VAPID_PUBLIC, VAPID_SUBJECT, PUSH_UUR (standaard 8, Europe/Amsterdam). */
import {chatOpen} from './chat.js';
const enc=new TextEncoder();
/* Publieke sleutel (mag openbaar, staat ook in de app). Privé-deel alleen als secret VAPID_PRIVATE_JWK. */
export const VAPID_PUB='BETXrnNHbjJdsxn_CKyuKRHjHaScxS9iiM8RRajkLWcqLy3kcMKEO1bx96khO6HgpzQX5Ar8pm038caSQkUqxf4';
const pubKey=env=>env.VAPID_PUBLIC||VAPID_PUB;
export const PP=env=>{const p=String(env&&env.PUSH_PREFIX||'push/');return /^[a-z0-9-]{1,30}\/$/.test(p)?p:'push/'};
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64u=s=>{s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return Uint8Array.from(atob(s),c=>c.charCodeAt(0))};
const cat=(...a)=>{const o=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let i=0;for(const x of a){o.set(x,i);i+=x.length}return o};
const sha=async s=>b64u(await crypto.subtle.digest('SHA-256',enc.encode(s))).slice(0,32);
/* Alleen echte push-diensten (geen willekeurige adressen laten aanroepen). */
export const PUSH_HOST=/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com|push\.test\.local)$/;
export function geldigAbo(s){try{const u=new URL(s&&s.endpoint);return u.protocol==='https:'&&PUSH_HOST.test(u.hostname)&&unb64u(s.keys.p256dh).length===65&&unb64u(s.keys.auth).length===16}catch{return false}}
async function hkdf(salt,ikm,info,len){const k=await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},k,len*8))}
/* RFC 8291 + RFC 8188 (aes128gcm), één record */
export async function versleutel(sub,tekst){const ua=unb64u(sub.keys.p256dh),auth=unb64u(sub.keys.auth);
 const as=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);const asPub=new Uint8Array(await crypto.subtle.exportKey('raw',as.publicKey));
 const uaKey=await crypto.subtle.importKey('raw',ua,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const ecdh=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:uaKey},as.privateKey,256));
 const ikm=await hkdf(auth,ecdh,cat(enc.encode('WebPush: info\0'),ua,asPub),32);const salt=crypto.getRandomValues(new Uint8Array(16));
 const cek=await hkdf(salt,ikm,enc.encode('Content-Encoding: aes128gcm\0'),16),nonce=await hkdf(salt,ikm,enc.encode('Content-Encoding: nonce\0'),12);
 const k=await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']);
 const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},k,cat(enc.encode(tekst),new Uint8Array([2]))));
 const rs=new Uint8Array([0,0,16,0]);return cat(salt,rs,new Uint8Array([asPub.length]),asPub,ct)}
export async function vapid(env,endpoint){const jwk=JSON.parse(env.VAPID_PRIVATE_JWK);const key=await crypto.subtle.importKey('jwk',{...jwk,key_ops:['sign']},{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const h=b64u(enc.encode(JSON.stringify({typ:'JWT',alg:'ES256'}))),c=b64u(enc.encode(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+12*3600,sub:env.VAPID_SUBJECT||'mailto:fien@bubblybakery.nl'})));
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(h+'.'+c));return `vapid t=${h}.${c}.${b64u(sig)}, k=${pubKey(env)}`}
export async function stuur(env,sub,bericht){const body=await versleutel(sub,JSON.stringify(bericht));
 const r=await fetch(sub.endpoint,{method:'POST',headers:{Authorization:await vapid(env,sub.endpoint),TTL:'43200',Urgency:'normal','Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream'},body});return r.status}
/* Warme, korte tekst zonder codes */
export function ochtendTekst(n){if(!(n>0))return null;return {titel:'Fien',tekst:n===1?'Goedemorgen! Je hebt vandaag 1 ding open.':`Goedemorgen! Je hebt vandaag ${n} dingen open.`,url:'./?tab=taken'}}
export function amsterdam(t=Date.now()){const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hour12:false}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));return {dag:`${p.year}-${p.month}-${p.day}`,uur:Number(p.hour)%24}}
async function abos(env){const uit=[];let cursor;do{const l=await env.FIEN.list({prefix:PP(env)+'abo/',cursor});cursor=l.truncated?l.cursor:undefined;
 for(const o of l.objects||[]){const ob=await env.FIEN.get(o.key);if(!ob)continue;try{uit.push({key:o.key,...JSON.parse(await ob.text())})}catch{}}}while(cursor);return uit}
/* Cron (:07 en :37): om PUSH_UUR (Amsterdam) één keer per dag. droog = alleen uitrekenen, niets versturen. */
export async function ochtend(env,nu=Date.now(),{droog=false,forceer=false}={}){const {dag,uur}=amsterdam(nu);const doel=Number(env.PUSH_UUR||8);
 if(!forceer&&uur!==doel)return {gedaan:false,reden:'uur'};if(!env.VAPID_PRIVATE_JWK)return {gedaan:false,reden:'geen sleutels'};
 const mk=PP(env)+'dag/'+dag+'.json';if(!forceer&&!droog&&await env.FIEN.head(mk))return {gedaan:false,reden:'al verstuurd'};
 const chatN=(await chatOpen(env,false)).length;const l=await abos(env);const res=[];
 for(const a of l){const n=Math.max(0,Number(a.nApp)||0)+chatN;const b=ochtendTekst(n);if(!b){res.push({n,status:'niets open'});continue}
  if(droog){res.push({n,tekst:b.tekst});continue}
  let st=0;try{st=await stuur(env,a.sub,b)}catch{st=0}res.push({n,status:st});if(st===404||st===410)await env.FIEN.delete(a.key)}
 if(!droog)await env.FIEN.put(mk,JSON.stringify({t:new Date(nu).toISOString(),res}));return {gedaan:!droog,dag,abonnees:l.length,chatOpen:chatN,res}}
/* App-kant: aanmelden, stand bijwerken, afmelden (zelfde pin als /verzoek, Origin-check in index.js) */
export async function pushRoute(path,req,env,J){let b;try{b=await req.json()}catch{return J(400,{ok:false,e:'json'})}
 if(!env.PIN||b.pin!==env.PIN)return J(401,{ok:false,e:'pin'});
 if(path==='/push/aan'){if(!geldigAbo(b.sub))return J(400,{ok:false,e:'abo'});const k=PP(env)+'abo/'+await sha(b.sub.endpoint)+'.json';
  await env.FIEN.put(k,JSON.stringify({sub:{endpoint:b.sub.endpoint,keys:{p256dh:b.sub.keys.p256dh,auth:b.sub.keys.auth}},nApp:Math.min(99,Math.max(0,Number(b.n)||0)),t:new Date().toISOString()}));return J(200,{ok:true})}
 const endpoint=String(b.endpoint||'');if(!endpoint)return J(400,{ok:false,e:'abo'});const k=PP(env)+'abo/'+await sha(endpoint)+'.json';
 if(path==='/push/uit'){await env.FIEN.delete(k);return J(200,{ok:true})}
 if(path==='/push/stand'){const ob=await env.FIEN.get(k);if(!ob)return J(404,{ok:false,e:'onbekend'});const v=JSON.parse(await ob.text());v.nApp=Math.min(99,Math.max(0,Number(b.n)||0));v.t=new Date().toISOString();await env.FIEN.put(k,JSON.stringify(v));return J(200,{ok:true})}
 return J(404,{ok:false})}
