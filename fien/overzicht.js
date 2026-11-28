'use strict';
/* Overzicht: (1) Alles wat je al hebt (catalogus.json: site + app + Drive), (2) "Heb je al" bij een nieuwe receptvraag,
   (3) Vandaag: wat nog open staat (taken, chat, berichten). Geen codes of interne woorden in beeld. */
const OV_STOP=new Set('de het een met van en voor mijn je jouw recept recepten graag kan kun kunnen wil ik heb maak maken bak bakken iets lekker lekkere zelf nieuw nieuwe heel echt ook nog voor fien hoi hallo mag maar dan die dat er om te op in aan wat welke wel niet even bubbly bakery classic basis'.split(' '));
function ovNorm(s){return String(s||'').toLowerCase().replace(/[’'`]/g,'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim()}
function ovStam(w){return w.length>5?w.replace(/(tjes|jes|je|en|s)$/,''):w}
function ovWoorden(s){return ovNorm(s).split(' ').filter(w=>w&&!OV_STOP.has(w)).map(ovStam)}
/* Beste recept uit de catalogus waarvan alle woorden in de vraag staan (langste naam wint). */
function ovZoek(tekst,cat){const vr=new Set(ovWoorden(tekst));if(!vr.size||!cat)return null;let best=null,bs=0;
 for(const r of (cat.recepten||[])){const w=ovWoorden(r.naam);if(!w.length)continue;const n=w.filter(x=>vr.has(x)).length;const kw=ovWoorden(String(r.naam).split(/\s(met|in|op)\s/i)[0]);const kop=kw[kw.length-1]||'';
  /* alles raak; of minstens 2 woorden en de helft; of het lange hoofdwoord (bv. appeltaart, cheesecake) */
  const sc=n===w.length?10+n:(n>=2&&n/w.length>=.5)?5+n:(vr.has(kop)&&kop.length>=8)?2:0;if(sc>bs){best=r;bs=sc}}return best}
function ovWaar(r){const w=r&&r.waar||[];return w.includes('site')?'op je site':w.includes('app')?'in je app':w.includes('drive')?'in je Drive':''}
let OV_CAT=null,OV_CAT_T=0;
async function ovCatalogus(){if(OV_CAT&&Date.now()-OV_CAT_T<6e5)return OV_CAT;
 try{const r=await fetch(new URL('catalogus.json',document.baseURI).href,{cache:'no-store'});if(r.ok){OV_CAT=await r.json();OV_CAT_T=Date.now();await put('catalogus',OV_CAT)}}catch(e){}
 if(!OV_CAT)OV_CAT=(await get('catalogus'))||{recepten:[],blogs:[]};return OV_CAT}
function ovOpen(r){if(r&&r.site)return window.open(r.site,'_blank','noopener');if(r&&r.app&&typeof aiOpenBericht==='function')return aiOpenBericht(r.app)}

/* ---------- 1. Alles wat je al hebt ---------- */
const OV_PIL={site:'Op je site',app:'In je app',drive:'In je Drive'};
function ovRij(r,i,soort){const kan=r.site||r.app;return `<div class="ov-rij" data-z="${esc(ovNorm(r.naam))}"><div class="grow"><b>${esc(r.naam)}</b><div class="ov-pils">${(r.waar||[]).map(w=>`<span class="ov-pil ${w}">${OV_PIL[w]||''}</span>`).join('')}</div></div>${kan?`<button type="button" class="btn s xs" onclick="ovOpenI('${soort}',${i})">Bekijk</button>`:''}</div>`}
function ovOpenI(soort,i){const c=OV_CAT||{};ovOpen((c[soort]||[])[i])}
function ovFilter(v){const q=ovNorm(v);document.querySelectorAll('.ov-rij').forEach(el=>{el.style.display=!q||el.dataset.z.includes(q)?'':'none'});
 document.querySelectorAll('.ov-blok').forEach(b=>{const n=[...b.querySelectorAll('.ov-rij')].filter(x=>x.style.display!=='none').length;const k=b.querySelector('.ov-n');if(k)k.textContent=n})}
VIEWS.alles=async()=>{const c=await ovCatalogus();const R=c.recepten||[],B=c.blogs||[];
 return `<div class="card hero"><h2>Alles wat je al hebt</h2><p class="hand" style="margin:4px 0 0">Je recepten en blogs op één plek.</p></div>
 <input id="ov-zoek" class="ov-zoek" type="search" placeholder="Zoek, bv. boterkoek" aria-label="Zoek in je recepten en blogs" oninput="ovFilter(this.value)" autocomplete="off">
 <section class="ov-blok"><h3 class="ai-list-h">Recepten <span class="ov-n">${R.length}</span></h3><div class="card ov-lijst">${R.map((r,i)=>ovRij(r,i,'recepten')).join('')}</div></section>
 <section class="ov-blok"><h3 class="ai-list-h">Blogs <span class="ov-n">${B.length}</span></h3><div class="card ov-lijst">${B.map((r,i)=>ovRij(r,i,'blogs')).join('')}</div></section>
 <p class="row"><button class="btn s" onclick="go('rec')">‹ Terug naar Recepten</button></p>`};
if(typeof MEER!=='undefined'&&!MEER.includes('alles'))MEER.push('alles');
if(VIEWS.meer){const _meer=VIEWS.meer;VIEWS.meer=async()=>(await _meer()).replace('<a class="meer-link" href="#" onclick="go(\'bak\')',
 `<a class="meer-link" href="#" onclick="go('alles');return false"><b aria-hidden="true">📚</b><div class="grow"><strong>Alles wat je al hebt</strong><br><small>Al je recepten en blogs</small></div><span class="chev" aria-hidden="true">›</span></a>\n<a class="meer-link" href="#" onclick="go('bak')`)}
if(VIEWS.rec){const _rec=VIEWS.rec;VIEWS.rec=async()=>(await _rec()).replace('onclick="aiAsk()">Vraag Fien</button>','onclick="aiAsk()">Vraag Fien</button><button type="button" class="btn ghost xs ov-link" onclick="go(\'alles\')">📚 Bekijk wat je al hebt</button>');VIEWS.rec.after=function(){try{ovDubHerstel();setTimeout(ovDubHerstel,0);setTimeout(ovDubHerstel,400)}catch(e){}if(_rec.after)return _rec.after.apply(this,arguments)}}
/* Recepten wordt op de achtergrond soms opnieuw getekend (sitestatus/polling): dan de 'je hebt al'-melding terugzetten zolang de vraag hetzelfde is */
let ovDubOpen=null;
function ovDubHerstel(){const o=ovDubOpen;if(!o||Date.now()-o.t>6e5)return;const el=$('#ai-idee');if(el&&(el.value||'').trim()===o.idee&&!$('#ai-dubbel'))ovDubToon(o.r,o.idee)}

/* ---------- 2. "Heb je al" bij een nieuwe receptvraag ---------- */
let ovDubOk=false;
if(typeof aiAsk==='function'){const _ask=aiAsk;aiAsk=async function(){
 const el=$('#ai-idee');const idee=(el&&el.value||'').trim();
 if(!ovDubOk&&idee){const r=ovZoek(idee,await ovCatalogus());if(r){ovDubToon(r,idee);return}}
 ovDubOk=false;ovDubOpen=null;$('#ai-dubbel')?.remove();return _ask()}}
function ovDubToon(r,idee){let box=$('#ai-dubbel');if(!box){box=document.createElement('div');box.id='ai-dubbel';box.className='ai-dubbel';box.setAttribute('role','status');($('#ai-hint')||$('#ai-idee')).after(box)}
 window._ovDub=r;ovDubOpen={r,idee,t:Date.now()};const kan=r.site||r.app;
 box.innerHTML=`<p><b>Je hebt al een recept voor ${esc(r.naam)}</b> (${esc(ovWaar(r))}).<br>Zal Fien er iets anders van maken?</p>
 <div class="ai-dubbel-acts"><button type="button" class="btn xs" onclick="ovDubKies('variatie')">Ja, een variatie</button><button type="button" class="btn s xs" onclick="ovDubKies('nieuw')">Nee, toch zo</button>${kan?`<button type="button" class="btn ghost xs" onclick="ovOpen(window._ovDub)">Bekijk mijn recept</button>`:''}</div>`}
function ovDubKies(k){const el=$('#ai-idee');const r=window._ovDub;if(k==='variatie'&&el&&r&&!/variatie/i.test(el.value))el.value=el.value.trim()+` (graag een variatie: ik heb al ${r.naam})`;
 if(typeof aiReadDraft==='function')aiReadDraft();ovDubOk=true;ovDubOpen=null;$('#ai-dubbel')?.remove();aiAsk()}
/* in de chat: na een receptwens een zacht berichtje als ze het al heeft */
if(typeof chatSend==='function'){const _cs=chatSend;chatSend=async function(txt){const tekst=String(txt??$('#chat-in')?.value??'').trim();await _cs(txt);
 try{const l=await chatList();const m=l[l.length-1];if(!m||m.wie!=='fien'||m.fout||m.systeem)return;
  if(m.soort!=='recept'&&!/recept|bak|koek|taart|cake|brood|muffin/i.test(tekst))return;
  const r=ovZoek(tekst+' '+(m.klaar||''),await ovCatalogus());if(!r)return;
  l.push({id:m.id+'D',wie:'fien',tekst:`Goed om te weten: je hebt al een recept voor ${r.naam} (${ovWaar(r)}). Wil je liever een variatie? Schrijf dan bijvoorbeeld: "een variatie met chocolade".`,t:new Date().toISOString(),systeem:true});
  await chatSave(l);if(typeof chatPaint==='function')await chatPaint()}catch(e){}}}

/* ---------- 3. Vandaag + chat-kaarten in Taken ---------- */
const OV_ST={klaargezet:'Ontvangen',bezig:'Fien is ermee bezig',uitgewerkt:'Klaar'};
let OV_CHAT=null,OV_CHAT_T=0;
async function ovChatItems(){if(OV_CHAT&&Date.now()-OV_CHAT_T<3e5)return OV_CHAT;let items=null;
 try{const tok=localStorage.getItem('fienChatToken');const url=typeof CHAT_URL!=='undefined'?CHAT_URL:'';
  if(tok&&url&&!(typeof CHAT_DEMO!=='undefined'&&CHAT_DEMO)){const r=await fetch(url+'/chat/klaar',{headers:{Authorization:'Bearer '+tok},cache:'no-store'});
   if(r.ok){const j=await r.json();if(j&&Array.isArray(j.items)){items=j.items.filter(x=>x&&x.klaar);await put('chatKlaarCache',items)}}}}catch(e){}
 if(!items)items=await get('chatKlaarCache');
 if(!items)items=((await get('chatKlaar'))||[]).map(x=>({id:x.id,klaar:x.tekst,soort:x.soort,t:x.t,status:'klaargezet'}));
 OV_CHAT=items||[];OV_CHAT_T=Date.now();return OV_CHAT}
function ovKort(s){s=typeof schoonZichtbaar==='function'?schoonZichtbaar(s):String(s||'');s=s.replace(/^(Taak|Idee|Receptwens|Receptkaart|Bakvraag|Vraag|Ideeën[^:]*):\s*/i,'');s=s.replace(/\bworkflow\b/gi,'stappen').replace(/\bautomatisering\b/gi,'hulp');return s.charAt(0).toUpperCase()+s.slice(1)}
function ovDag(){return new Date().toLocaleDateString('nl-NL',{timeZone:'Europe/Amsterdam',weekday:'long',day:'numeric',month:'long'})}
function ovChatOpen(i){const x=(OV_CHAT||[])[i];if(!x||!x.link)return;const l=x.link;let m;
 if(/^https:\/\//.test(l))return window.open(l,'_blank','noopener');if((m=/^fa:(FA-[A-Z0-9]{2,24})$/.exec(l)))return typeof aiOpenBericht==='function'?aiOpenBericht(m[1]):go('rec');if((m=/^app:(\w+)$/.exec(l)))return go(m[1])}
async function ovVandaag(){const rijen=[];
 try{const ant=await takenLoad(),weg=await takenWegLoad();for(const t of TAKEN_VAST){if(takenIsWeg(weg,'taak',t.id))continue;const s=takenToon(t,ant[t.id]);if(s.open)rijen.push({t:t.titel,p:s.label,k:'vraag'})}}catch(e){}
 const chat=(await ovChatItems()).filter(x=>x.status!=='uitgewerkt');for(const x of chat)rijen.push({t:ovKort(x.klaar),p:OV_ST[x.status]||'Ontvangen',k:x.status==='bezig'?'bezig':'ontv'});
 let nieuw=0;try{const b=typeof loadBerichten==='function'?await loadBerichten():[];const seen=typeof berichtenGelezen==='function'?berichtenGelezen():[];nieuw=b.filter(x=>x&&x.id&&x.status!=='beantwoord'&&!seen.includes(x.id)).length}catch(e){}
 const max=4,meer=rijen.length-max;
 return `<div class="card vandaag"><div class="vandaag-kop"><b>Vandaag</b><span>${esc(ovDag())}</span></div>
 ${rijen.length||nieuw?`<ul class="vandaag-lijst">${rijen.slice(0,max).map(r=>`<li><span class="grow">${esc(r.t)}</span><span class="ai-pill ${r.k==='vraag'?'vraag':r.k==='bezig'?'bezig':''}">${esc(r.p)}</span></li>`).join('')}
 ${nieuw?`<li><span class="grow">${nieuw===1?'1 nieuw bericht van Fien':nieuw+' nieuwe berichten van Fien'}</span></li>`:''}</ul>${meer>0?`<small>En nog ${meer}.</small>`:''}
 <p class="row" style="margin:10px 0 0"><button class="btn s xs" onclick="go('taken')">Naar je taken</button></p>`:`<p class="vandaag-leeg">Niets open. Lekker bakken! 🧁</p>`}${typeof seintjeKaart==='function'?seintjeKaart():''}</div>`}
if(VIEWS.home){const _home=VIEWS.home;VIEWS.home=async()=>(await ovVandaag())+(await _home());if(_home.after)VIEWS.home.after=_home.after}
if(VIEWS.taken){const _tk=VIEWS.taken;VIEWS.taken=async()=>{const h=await _tk();const l=await ovChatItems();
 const nu=Date.now(),toon=l.map((x,i)=>({x,i})).filter(({x})=>x.status!=='uitgewerkt'||nu-Date.parse(x.t||0)<7*864e5);if(!toon.length)return h;
 const blok=`<h3 class="ai-list-h">Wat je in de chat vroeg</h3><div class="ai-list">${toon.map(({x,i})=>{const p=x.status==='uitgewerkt'?'klaar':x.status==='bezig'?'bezig':'vraag';
  return `<article class="ai-card ${p}"><div class="ai-top"><div class="grow"><h3 class="ai-title">${esc(ovKort(x.klaar))}</h3></div><span class="ai-pill ${p}">${esc(OV_ST[x.status]||'Ontvangen')}</span></div>${x.link?`<div class="ai-acts"><button type="button" class="btn s xs" onclick="ovChatOpen(${i})">Bekijk</button></div>`:''}</article>`}).join('')}</div>`;
 const mk=['<h3 class="ai-list-h">Berichten van Fien</h3>','<div class="card soft"><small>Fien zet zelf niets'].find(x=>h.includes(x));return mk?h.replace(mk,blok+mk):h+blok}}

/* app.js tekent Start al vóór dit bestand laadt: één keer opnieuw zodat Vandaag meteen zichtbaar is */
if(typeof render==='function'&&typeof tab!=='undefined'&&typeof document!=='undefined')render();
if(typeof module!=='undefined'&&module.exports)module.exports={ovZoek,ovNorm,ovWoorden,ovKort};
