/* ---------- rail + header ---------- */
const chanLabel=w=>w.chanCustom||w.channelName||w.whName||'webhook';
const guildLabel=w=>w.guildCustom||w.guildName||w.whName||'Webhooks';
const keyOf=(w,i)=>w.guildId?'g'+w.guildId:'u'+i;
function whGroups(){const m=new Map();store.webhooks.forEach((w,i)=>{const k=keyOf(w,i);if(!m.has(k))m.set(k,[]);m.get(k).push(i)});return m}
function toggleNav(o){$('nav').classList.toggle('open',o);$('navbg').classList.toggle('open',o)}
$('navbtn').onclick=()=>toggleNav(true);$('navbg').onclick=()=>toggleNav(false);
function selectWh(i,close){store.wh=i;save();if(close)toggleNav(false);renderAll();if(auth)resolveWebhook(store.webhooks[i]).then(renderAll)}
function renderRail(){
  const rail=$('rail');rail.innerHTML='';
  whGroups().forEach(idxs=>{
    const sel=idxs.includes(store.wh),w=store.webhooks[sel?store.wh:idxs[0]];
    const b=el('button',{class:'srv'+(sel?' on':''),title:guildLabel(w)+(idxs.length>1?' ('+idxs.length+' channels)':'')});
    const icon=w.guildIcon||w.whAvatar;
    if(icon)b.append(el('img',{src:icon,alt:''}));else b.textContent=guildLabel(w).trim().charAt(0).toUpperCase();
    b.onclick=()=>{if(!sel)selectWh(idxs[0],idxs.length===1)};
    rail.append(el('div',{class:'pill'+(sel?' on':'')},b));
  });
  const add=el('button',{class:'srv add',title:'Add webhook',text:'+'});add.onclick=()=>{toggleNav(false);$('whurl').value='';$('whstat').textContent='';openM('mWebhook');$('whurl').focus()};
  rail.append(el('div',{class:'pill'},add));
}
function openAddWebhook(){toggleNav(false);$('whurl').value='';$('whstat').textContent='';openM('mWebhook');$('whurl').focus()}
let catOpen=true,dragIdx=null;
function clearDropMarks(){document.querySelectorAll('.ch.dropbefore,.ch.dropafter').forEach(x=>x.classList.remove('dropbefore','dropafter'))}
function moveChannel(from,to,after){
  if(from===to)return;const cur=curWh(),tgt=store.webhooks[to];
  const [w]=store.webhooks.splice(from,1);
  const ti=store.webhooks.indexOf(tgt);store.webhooks.splice(after?ti+1:ti,0,w);
  store.wh=Math.max(0,store.webhooks.indexOf(cur));save();renderAll();
}
function moveChannelBy(i,d){
  const w=store.webhooks[i],idxs=whGroups().get(keyOf(w,i))||[i],pos=idxs.indexOf(i),tgt=idxs[pos+d];
  if(tgt!==undefined)moveChannel(i,tgt,d>0);
}
function removeWebhook(i){const cur=curWh();store.webhooks.splice(i,1);store.wh=Math.max(0,store.webhooks.indexOf(cur));save();purge();renderAll()}
let renameIdx=0;
function openRename(i){const w=store.webhooks[i];renameIdx=i;$('rn_ch').value=w.chanCustom||'';$('rn_ch').placeholder=w.channelName||w.whName||'Channel name';$('rn_sv').value=w.guildCustom||'';$('rn_sv').placeholder=w.guildName||'Server name';toggleNav(false);openM('mRename')}
$('rn_save').onclick=()=>{
  const w=store.webhooks[renameIdx];if(!w)return;
  w.chanCustom=$('rn_ch').value.trim()||undefined;const g=$('rn_sv').value.trim()||undefined;
  store.webhooks.forEach(x=>{if(x===w||(w.guildId&&x.guildId===w.guildId))x.guildCustom=g});
  save();closeM('mRename');renderAll();
};
$('rn_reset').onclick=()=>{$('rn_ch').value='';$('rn_sv').value=''};
function openChanSheet(i){
  const l=$('sheetlist');l.innerHTML='';
  const item=(txt,fn,cls)=>l.append(el('button',{class:'sitem'+(cls?' '+cls:''),text:txt,onclick:fn}));
  item('\u270E  Rename channel',()=>{closeM('mSheet');openRename(i)});
  item('\u2191  Move up',()=>{closeM('mSheet');moveChannelBy(i,-1)});
  item('\u2193  Move down',()=>{closeM('mSheet');moveChannelBy(i,1)});
  item('\u2699  Webhook tools',()=>{closeM('mSheet');store.wh=i;save();renderAll();openTools()});
  const d=el('button',{class:'sitem red',text:'\u{1F5D1}  Remove from list'});let armed=false;
  d.onclick=()=>{if(!armed){armed=true;d.textContent='Tap again to remove';return}closeM('mSheet');removeWebhook(i)};
  l.append(d);item('Cancel',()=>closeM('mSheet'));
  openM('mSheet');
}
function bindChannelDrag(b,grip,i){
  b.ondragstart=e=>{dragIdx=i;e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',String(i))}catch(_){}b.classList.add('dragging')};
  b.ondragend=()=>{b.classList.remove('dragging');clearDropMarks();dragIdx=null};
  b.ondragover=e=>{if(dragIdx===null||dragIdx===i)return;e.preventDefault();const r=b.getBoundingClientRect();clearDropMarks();b.classList.add(e.clientY>r.top+r.height/2?'dropafter':'dropbefore')};
  b.ondrop=e=>{e.preventDefault();if(dragIdx===null)return;const r=b.getBoundingClientRect();moveChannel(dragIdx,i,e.clientY>r.top+r.height/2);dragIdx=null;clearDropMarks()};
  let lp=null;
  b.addEventListener('touchstart',e=>{if(e.target.closest('.grip'))return;lp=setTimeout(()=>{lp=null;b._lp=true;openChanSheet(i)},450)},{passive:true});
  ['touchend','touchmove','touchcancel'].forEach(ev=>b.addEventListener(ev,()=>{if(lp){clearTimeout(lp);lp=null}},{passive:true}));
  b.addEventListener('contextmenu',e=>{e.preventDefault();openChanSheet(i)});
  let drag=false,over=null,after=false;
  grip.addEventListener('touchstart',e=>{e.stopPropagation();e.preventDefault();drag=true;b.classList.add('dragging')},{passive:false});
  grip.addEventListener('touchmove',e=>{
    if(!drag)return;e.preventDefault();const t=e.touches[0],tg=document.elementFromPoint(t.clientX,t.clientY),row=tg&&tg.closest&&tg.closest('.ch');
    clearDropMarks();
    if(row&&row._i!==undefined&&row._i!==i){over=row;const r=row.getBoundingClientRect();after=t.clientY>r.top+r.height/2;row.classList.add(after?'dropafter':'dropbefore')}else over=null;
  },{passive:false});
  const end=()=>{if(!drag)return;drag=false;b.classList.remove('dragging');clearDropMarks();if(over)moveChannel(i,over._i,after);over=null};
  grip.addEventListener('touchend',end);grip.addEventListener('touchcancel',end);
}
function renderChans(){
  const w=curWh(),head=$('chead'),list=$('chanlist');
  head.innerHTML='';list.innerHTML='';
  head.append(el('span',{class:'sname',text:w?guildLabel(w):'Webhook Sender'}),icon('down'));
  head.onclick=()=>openSettings();
  const idxs=w?(whGroups().get(keyOf(w,store.wh))||[store.wh]):[];
  const addBtn=el('button',{class:'ibtn add',title:'Add webhook'});addBtn.innerHTML=SV.plus;addBtn.onclick=e=>{e.stopPropagation();openAddWebhook()};
  list.append(el('div',{class:'cat',onclick:()=>{catOpen=!catOpen;renderChans()}},icon(catOpen?'down':'right'),el('span',{class:'lbl',text:'Text Channels'}),addBtn));
  if(!idxs.length)list.append(el('div',{class:'hint',style:'padding:8px 16px',text:'No channels yet. Press + to add a webhook.'}));
  idxs.forEach(i=>{
    if(!catOpen&&i!==store.wh)return;
    const x=store.webhooks[i];
    const b=el('button',{class:'ch'+(i===store.wh?' on':''),draggable:'true'});
    b._i=i;
    b.onclick=()=>{if(b._lp){b._lp=false;return}if(i!==store.wh)selectWh(i,true);else toggleNav(false)};
    b.append(icon('hash','hash'),el('span',{class:'n',text:chanLabel(x)}));
    const grip=icon('grip','grip');grip.title='Drag to reorder';b.append(grip);
    bindChannelDrag(b,grip,i);
    list.append(b);
  });
}
function renderWelcome(){
  const w=curWh(),box=$('empty');box.innerHTML='';
  if(!w){box.append(el('h1',{text:'Welcome to Webhook Sender'}),el('p',{text:'Press + in the server list to add a webhook, then type below.'}));return}
  const big=el('div',{class:'big'});big.innerHTML=SV.hash;
  box.append(big,el('h1',{text:'Welcome to #'+chanLabel(w)+'!'}),el('p',{text:'This is the start of the #'+chanLabel(w)+' channel.'}));
}
function renderHeader(){
  const w=curWh();
  $('message').dataset.placeholder=w?'Message #'+chanLabel(w):'Add a webhook to start chatting';
  $('chan').textContent=w?chanLabel(w):'No webhook';
  $('sub').textContent=w?(w.guildCustom||w.guildName||(w.guildId?'Server '+w.guildId:'')):'Press + in the server list to add a webhook';
  renderWelcome();
}
function renderIdentity(){$('curav').src=curAv();$('name').value=store.name||'Discord';$('curav').title='Switch sender profile';const w=curWh();$('upsub').textContent=w&&w.whName?'via '+w.whName:'Sending via webhook';const p=activeProfile();$('profilebtn').textContent=p?p.label:'Default'}
function renderProfiles(){const list=$('profilelist');list.innerHTML='';store.profiles.forEach(p=>{const row=el('div',{class:'profile-row'+(p.id===store.activeProfileId?' active':'')});const info=el('div',{class:'profile-info'},el('b',{text:p.label}),el('small',{text:(p.webhooks||[]).length+' saved webhooks'}));const actions=el('div',{class:'profile-actions'});if(p.id===store.activeProfileId)actions.append(el('span',{class:'profile-current',text:'Current'}));else actions.append(el('button',{class:'ghost',text:'Switch',onclick:()=>switchProfile(p.id)}));row.append(info,actions);list.append(row)});$('profiledelete').disabled=store.profiles.length<=1}
function openProfiles(){renderProfiles();openM('mProfiles')}
function switchProfile(id){if(id===store.activeProfileId)return;if(getText().trim()||pending.length||embedOn||btnOn||pollOn){const c=$('count');c.hidden=false;c.textContent='Send or clear your current message before switching profiles.';return}save();const p=store.profiles.find(x=>x.id===id);if(!p)return;store.activeProfileId=id;applyProfile(p);feedUrl=null;fileStash.clear();save();closeM('mProfiles');renderAll();if(auth)store.webhooks.forEach(w=>resolveWebhook(w).then(renderAll))}
$('profilebtn').onclick=openProfiles;
$('profilecreate').onclick=()=>{const n=(prompt('Name this profile','New profile')||'').trim().slice(0,40);if(!n)return;const p={id:profileId(),label:n,webhooks:[],avatars:structuredClone(store.avatars||[]),wh:0,av:store.av||0,name:store.name||'Webhook Sender'};store.profiles.push(p);store.activeProfileId=p.id;applyProfile(p);feedUrl=null;save();closeM('mProfiles');renderAll()};
$('profilerename').onclick=()=>{const p=activeProfile();if(!p)return;const n=(prompt('Rename profile',p.label)||'').trim().slice(0,40);if(!n)return;p.label=n;save();renderProfiles();renderIdentity()};
$('profiledelete').onclick=()=>{if(store.profiles.length<=1)return;const p=activeProfile();if(!p||!confirm('Delete profile '+p.label+'? Its saved webhook list and identity will be removed.'))return;store.profiles=store.profiles.filter(x=>x.id!==p.id);store.activeProfileId=store.profiles[0].id;applyProfile(activeProfile());feedUrl=null;save();closeM('mProfiles');renderAll()};
let feedUrl,editing=null;
function stopEdit(){editing=null;$('editbar').hidden=true;msg.innerHTML='';pending=[];renderFiles();resetCompose()}
function loadEdit(rec,target,thread){
  const busy=$('count');
  if(!editing&&(getText().trim()||pending.length||embedOn||btnOn||pollOn)){busy.hidden=false;busy.textContent='Send or clear your current message before editing a sent one.';return}
  stopEdit();
  embedsState=(rec.embeds||[]).map(e=>({...newEmbed(),title:e.title||'',desc:e.description||'',url:e.url||'',color:e.color!=null?'#'+e.color.toString(16).padStart(6,'0'):'#5865f2',aname:e.author?.name||'',aicon:e.author?.icon_url||'',thumb:e.thumbnail?.url||'',image:e.image?.url||'',ftext:e.footer?.text||'',ficon:e.footer?.icon_url||'',ts:!!e.timestamp,fields:structuredClone(e.fields||[])}));
  embedOn=!!embedsState.length;if(!embedOn)embedsState=[newEmbed()];embIdx=0;
  const bs=(rec.components||[]).flatMap(r=>r.components||[]).map(b=>({label:b.label||'',url:b.url||'',emoji:b.emoji?(b.emoji.id?emojiCodeOf(b.emoji):b.emoji.name):''}));
  btnOn=!!bs.length;btnState=btnOn?bs:[newBtn()];
  msg.append(fragFromText(rec.content||''));stateToForm();renderEmbTabs();renderBtnRows();
  editing={rec,target,thread};$('editbar').hidden=false;
  if(embedOn)showPanel('emb');else if(btnOn)showPanel('btn');else hidePanels();
}
async function saveEdit(m){
  const {rec,target,thread}=editing,c=$('count'),say=t=>{c.hidden=false;c.textContent=t};
  const body={content:m.content,embeds:m.embeds,components:m.components};
  try{const r=await fetch(target+'?with_components=true'+(thread?'&thread_id='+thread:''),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if(!r.ok){say('Edit failed ('+r.status+'). Your changes are still here.');return}
    Object.assign(rec,body,{edited:true});delete rec.embed;saveMsgs();stopEdit();renderFeed();updatePreview();
  }catch(e){say('Could not reach Discord. Your changes are still here.')}
}
function renderAll(){store.webhooks.forEach(applyCache);renderRail();renderChans();renderHeader();renderIdentity();const w=curWh();window.dispatchEvent(new CustomEvent('whsender:channel-selected',{detail:{channelId:w&&w.channelId||'',guildId:w&&w.guildId||''}}));if((w&&w.url)!==feedUrl){
    if(editing)stopEdit();
    const had=feedUrl,typed=msg.childNodes.length;if(had)fileStash.set(had,pending);feedUrl=w&&w.url;
    if(had||!typed){let d='';try{d=localStorage.getItem(DRAFT_KEY+':'+feedUrl)||(had?'':DRAFT)}catch(e){}
      msg.innerHTML='';msg.append(fragFromText(d));lastRange=null;pending=fileStash.get(feedUrl)||[];renderFiles()}
    renderFeed()}updatePreview()}

