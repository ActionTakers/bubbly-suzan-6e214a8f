// node test/chat-pending-test.mjs — GET /pending met chat-kaarten, alleen tegen een test-prefix (test-chat/). Nep-R2, geen netwerk, geen sleutels.
import worker from '../index.js';
import {chatOpen,voorOwner,CP} from '../chat.js';
const store=new Map();
const FIEN={async put(k,v,o){store.set(k,{v:String(v),m:o&&o.customMetadata||{}})},
 async get(k){const x=store.get(k);return x?{text:async()=>x.v,json:async()=>JSON.parse(x.v)}:null},async head(k){return store.has(k)?{}:null},
 async list({prefix}){return{objects:[...store.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key,customMetadata:store.get(key).m})),truncated:false}}};
const KEY='lokaal-test-sleutel-0123456789abcdef';
const env={FIEN,CHAT_PREFIX:'test-chat/',FIEN_PENDING_KEY:KEY};
let ok=0,n=0;const t=(c,m)=>{n++;if(c)ok++;else console.log('FOUT',m)};
const kaart=(id,vraag,soort,klaar,status='klaargezet',extra={})=>FIEN.put('test-chat/klaar/'+id+'.json',JSON.stringify({id,t:'2026-11-27T10:00:00Z',vraag,antwoord:{tekst:'Zal ik dit klaarzetten?',soort,klaar},status,klaargezet:'2026-11-27T10:0'+n+':00Z',...extra}));
// een echte chat/-sleutel mag nooit gelezen of veranderd worden
await FIEN.put('chat/klaar/CECHT1.json',JSON.stringify({id:'CECHT1',vraag:'echt',antwoord:{soort:'taak',klaar:'echt'},status:'klaargezet'}));
await kaart('CTEST1','Kan je een blog maken over mijn mislukte cake?','idee','Idee: blog over mislukte cake');
await kaart('CTEST2','Een klant wil weten wat de taart kost','beslissing','Vraag over een prijs');
await kaart('CTEST3','Kan de workshop achter een betaalmuur?','idee','Idee: workshop online');
await kaart('CTEST4','Zet de receptkaart online','taak','Taak: receptkaart online','uitgewerkt',{link:'https://bubblybakery.nl/recepten/x/'});
await kaart('CTEST5','Mag dit notenvrij genoemd worden?','vraag','Bakvraag: notenvrij');
await kaart('CTEST6','Recept voor kruidnoten graag','recept','Receptwens: kruidnoten');
await FIEN.put('req/FA-TEST1.json',JSON.stringify({id:'FA-TEST1',payload:{id:'FA-TEST1',idee:'taart'},status:'mislukt',ontvangen:'2026-11-27T09:00:00Z',pogingen:[{t:'',code:503}],volgende:0}),{customMetadata:{s:'mislukt',v:'0',n:'1'}});
t(CP({})==='chat/'&&CP({CHAT_PREFIX:'test-chat/'})==='test-chat/'&&CP({CHAT_PREFIX:'../x'})==='chat/','prefix standaard chat/, ongeldig valt terug');
t(voorOwner({vraag:'Recept voor kruidnoten',antwoord:{soort:'recept'}})==='','kruidnoten/pepernoten is niet gevoelig (geen los woord noten)');
t(voorOwner({vraag:'mag het notenvrij',antwoord:{soort:'vraag'}}).startsWith('gevoelig'),'notenvrij → eigenaar');
t(voorOwner({vraag:'x',antwoord:{soort:'beslissing'}})==='beslissing','beslissing → eigenaar');
const open=await chatOpen(env,false);
t(open.length===5&&!open.some(x=>x.id==='CTEST4'),'open = klaargezet/bezig, uitgewerkt niet');
t(!open.some(x=>x.id==='CECHT1'),'echte chat/-kaarten worden met test-prefix niet gelezen');
t(open.find(x=>x.id==='CTEST2').voorOwner&&open.find(x=>x.id==='CTEST3').voorOwner&&open.find(x=>x.id==='CTEST5').voorOwner,'prijs, betaalmuur, notenvrij → voorOwner');
t(!open.find(x=>x.id==='CTEST1').voorOwner&&!open.find(x=>x.id==='CTEST6').voorOwner,'gewone wens → routine mag');
t((await chatOpen(env,true)).length===6,'alle=1 → ook uitgewerkt');
const req=(path,h={},method='GET',body)=>new Request('https://relay.test'+path,{method,headers:h,...(body?{body:JSON.stringify(body)}:{})});
const A={Authorization:'Bearer '+KEY};
t((await worker.fetch(req('/pending'),env)).status===401,'/pending zonder sleutel 401');
const r=await (await worker.fetch(req('/pending',A),env)).json();
t(r.ok&&r.aantal===1&&r.verzoeken[0].id==='FA-TEST1','verzoeken blijven zoals ze waren (aantal = alleen verzoeken)');
t(r.aantalChat===5&&r.chat.length===5&&r.voorOwner===3&&r.totaal===6,'chat-kaarten + voorOwner-teller + totaal');
t(r.chat.every(x=>x.bron==='chat'&&/^C/.test(x.id)&&x.vraag&&x.klaar),'chat-items hebben C-id, vraag, samenvatting');
t((await (await worker.fetch(req('/pending?chat=0',A),env)).json()).chat.length===0,'?chat=0 = oude vorm');
const st=(b)=>worker.fetch(req('/chat/klaar/status',{...A,'Content-Type':'application/json'},'POST',b),env);
t((await st({id:'CTEST1',status:'bezig'})).status===200&&JSON.parse(store.get('test-chat/klaar/CTEST1.json').v).status==='bezig','status bezig zetten (gewone kaart)');
const h=await st({id:'CTEST3',status:'bezig'});t(h.status===409&&(await h.json()).e==='owner','voorOwner-kaart: zonder ownerOk geweigerd (409)');
t((await st({id:'CTEST3',status:'bezig',ownerOk:true})).status===200&&JSON.parse(store.get('test-chat/klaar/CTEST3.json').v).ownerOk,'met ownerOk:true wel, en vastgelegd');
t((await st({id:'CTEST1',status:'uitgewerkt',link:'https://bubblybakery.nl/blog/x/'})).status===200,'uitgewerkt met site-link');
t((await st({id:'CTEST1',status:'uitgewerkt',link:'https://evil.example/'})).status===400,'vreemde link geweigerd');
t((await (await worker.fetch(req('/pending',A),env)).json()).aantalChat===4,'uitgewerkt valt uit de open lijst');
t(JSON.parse(store.get('chat/klaar/CECHT1.json').v).status==='klaargezet'&&[...store.keys()].filter(k=>k.startsWith('chat/')).length===1,'echte chat/ onaangeroerd');
console.log(`${ok}/${n}`);process.exit(ok===n?0:1);
