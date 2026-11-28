/* Ochtendseintje: elke ochtend om 8 uur een melding "Goedemorgen! Je hebt vandaag N dingen open."
   Werkt via de relay (web push). Op iPhone alleen als Fien op het beginscherm staat (iOS 16.4 of nieuwer).
   localStorage: fienSeintje = 'aan' | 'nee' | 'later', fienSeintjeEp = endpoint, fienSeintjeN = laatst doorgegeven aantal. */
const SJ_PUB=document.querySelector('meta[name="fien-vapid"]')?.content||'';
const sjIOS=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const sjLos=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function seintjeStaat(){const k=localStorage.getItem('fienSeintje')||'';
 if(sjIOS()&&!sjLos())return k==='nee'||k==='later'?'stil':'ios';
 if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)||!SJ_PUB||typeof RELAY==='undefined'||!RELAY)return 'kan-niet';
 if(Notification.permission==='denied')return 'geblokkeerd';
 if(k==='aan'&&Notification.permission==='granted')return 'aan';
 return k==='nee'||k==='later'?'stil':'vraag'}
let sjMelding='';
function seintjeKaart(){if(sjMelding){const m=sjMelding;sjMelding='';return `<p class="seintje-ok">${esc(m)}</p>`}const s=seintjeStaat();
 if(s==='vraag')return `<div class="seintje"><p><b>🔔 Elke ochtend een seintje?</b><br>Om 8 uur laat Fien je weten hoeveel dingen er openstaan.</p><p class="row"><button class="btn xs" onclick="seintjeAan()">Ja, graag</button><button class="btn ghost xs" onclick="seintjeNee()">Nee, dank je</button></p></div>`;
 if(s==='ios')return `<div class="seintje"><p><b>🔔 Elke ochtend een seintje?</b><br>Zet Fien eerst op je beginscherm: tik onderin op <b>Deel</b> en kies <b>Zet op beginscherm</b>. Open Fien daarna via het nieuwe icoon.</p><p class="row"><button class="btn ghost xs" onclick="seintjeLater()">Oké</button></p></div>`;
 return ''}
async function seintjeTel(){let n=0;try{const ant=await takenLoad(),weg=await takenWegLoad();for(const t of TAKEN_VAST){if(takenIsWeg(weg,'taak',t.id))continue;if(takenToon(t,ant[t.id]).open)n++}}catch(e){}
 try{const b=typeof loadBerichten==='function'?await loadBerichten():[];const seen=typeof berichtenGelezen==='function'?berichtenGelezen():[];n+=b.filter(x=>x&&x.id&&x.status!=='beantwoord'&&!seen.includes(x.id)).length}catch(e){}
 return n} /* chat-kaarten telt de relay zelf mee */
const sjKey=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return Uint8Array.from(atob(s),c=>c.charCodeAt(0))};
async function sjPost(pad,body){const r=await fetch(RELAY+pad,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:PIN,...body})});return r.ok}
async function seintjeAan(){try{const p=await Notification.requestPermission();
  if(p!=='granted'){localStorage.setItem('fienSeintje','nee');sjMelding='Oké, geen seintje. Je kunt het later aanzetten bij Meer.';return render()}
  const reg=await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:sjKey(SJ_PUB)});
  const n=await seintjeTel();if(!await sjPost('/push/aan',{sub:sub.toJSON(),n}))throw 0;
  localStorage.setItem('fienSeintje','aan');localStorage.setItem('fienSeintjeEp',sub.endpoint);localStorage.setItem('fienSeintjeN',String(n));
  sjMelding='Fijn! Je krijgt elke ochtend om 8 uur een seintje.'}
 catch(e){sjMelding='Dat lukte nu even niet. Probeer het later nog eens bij Meer.'}render()}
function seintjeNee(){localStorage.setItem('fienSeintje','nee');render()}
function seintjeLater(){localStorage.setItem('fienSeintje','later');render()}
async function seintjeUit(){const ep=localStorage.getItem('fienSeintjeEp')||'';try{const reg=await navigator.serviceWorker.ready;const s=await reg.pushManager.getSubscription();if(s)await s.unsubscribe()}catch(e){}
 try{if(ep)await sjPost('/push/uit',{endpoint:ep})}catch(e){}localStorage.setItem('fienSeintje','nee');localStorage.removeItem('fienSeintjeEp');sjMelding='Het ochtendseintje staat uit.';render()}
/* aantal open dingen bijhouden (alleen als het verandert), zodat het seintje klopt */
async function seintjeStand(){if(seintjeStaat()!=='aan')return;const ep=localStorage.getItem('fienSeintjeEp');if(!ep)return;const n=await seintjeTel();
 if(String(n)===localStorage.getItem('fienSeintjeN'))return;try{if(await sjPost('/push/stand',{endpoint:ep,n}))localStorage.setItem('fienSeintjeN',String(n))}catch(e){}}
VIEWS.seintje=async()=>{const s=seintjeStaat();const m=sjMelding;sjMelding='';
 const uitleg={aan:'<p>🔔 Het seintje staat <b>aan</b>. Elke ochtend om 8 uur zie je hoeveel dingen er openstaan.</p><p><button class="btn ghost xs" onclick="seintjeUit()">Zet uit</button></p>',
  vraag:'<p>Wil je elke ochtend om 8 uur een seintje van Fien met hoeveel dingen er openstaan?</p><p><button class="btn xs" onclick="seintjeAan()">Ja, graag</button></p>',
  stil:sjIOS()&&!sjLos()?'<p>Zet Fien eerst op je beginscherm: tik onderin op <b>Deel</b> en kies <b>Zet op beginscherm</b>. Open Fien daarna via het nieuwe icoon en kom hier terug.</p>':'<p>Wil je elke ochtend om 8 uur een seintje van Fien met hoeveel dingen er openstaan?</p><p><button class="btn xs" onclick="seintjeAan()">Ja, graag</button></p>',
  ios:'<p>Zet Fien eerst op je beginscherm: tik onderin op <b>Deel</b> en kies <b>Zet op beginscherm</b>. Open Fien daarna via het nieuwe icoon en kom hier terug.</p>',
  geblokkeerd:'<p>Meldingen staan uit voor Fien. Je kunt ze aanzetten in de instellingen van je telefoon, bij Meldingen → Fien.</p>',
  'kan-niet':'<p>Op dit apparaat kan Fien helaas geen seintje sturen.</p>'}[s];
 return `<p><button class="btn ghost xs" onclick="go('meer')">‹ Meer</button></p><h2>Ochtendseintje</h2>${m?`<p class="seintje-ok">${esc(m)}</p>`:''}<div class="card">${uitleg}</div>`};
MEER.push('seintje');
if(VIEWS.meer){const _m=VIEWS.meer;VIEWS.meer=async()=>(await _m()).replace('<a class="meer-link" href="#" onclick="go(\'bak\')',
 `<a class="meer-link" href="#" onclick="go('seintje');return false"><b aria-hidden="true">🔔</b><div class="grow"><strong>Ochtendseintje</strong><br><small>${seintjeStaat()==='aan'?'Staat aan, elke ochtend om 8 uur':'Elke ochtend een seintje'}</small></div><span class="chev" aria-hidden="true">›</span></a>\n<a class="meer-link" href="#" onclick="go('bak')`)}
if(VIEWS.home){const _h=VIEWS.home;VIEWS.home=async()=>{const h=await _h();setTimeout(seintjeStand,1500);return h};if(_h.after)VIEWS.home.after=_h.after}
/* tik op de melding opent Fien op Taken */
if(new URLSearchParams(location.search).get('tab')==='taken'&&typeof go==='function'){history.replaceState(null,'',location.pathname);go('taken')}
