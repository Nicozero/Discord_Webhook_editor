/* ---------- modals ---------- */
const openM=id=>$(id).classList.add('open'),closeM=id=>$(id).classList.remove('open');
document.querySelectorAll('.ov').forEach(o=>{o.addEventListener('mousedown',e=>{if(e.target===o)o.classList.remove('open')});o.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>o.classList.remove('open'))});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){document.querySelectorAll('.ov.open').forEach(o=>o.classList.remove('open'));closePops()}});

/* webhooks */
$('whgo').onclick=async()=>{
  const url=$('whurl').value.trim().split('?')[0],st=$('whstat');st.style.color='';
  if(!validWebhookUrl(url)){st.style.color='var(--red)';st.textContent='That does not look like a Discord webhook URL.';return}
  if(store.webhooks.some(w=>w.url===url)){st.style.color='var(--red)';st.textContent='This webhook is already saved.';return}
  $('whgo').disabled=true;st.textContent='Reading webhook\u2026';
  const w={url};await resolveWebhook(w);
  store.webhooks.push(w);store.wh=store.webhooks.length-1;save();
  $('whgo').disabled=false;closeM('mWebhook');renderAll();
};
$('whurl').addEventListener('keydown',e=>{if(e.key==='Enter')$('whgo').click()});

/* avatars */
function renderAvGrid(){
  const g=$('avgrid');g.innerHTML='';
  store.avatars.forEach((u,i)=>{
    const im=el('img',{src:u,alt:''});im.onclick=()=>{store.av=i;save();closeM('mAvatar');renderAll()};
    const x=el('button',{class:'x',text:'\u00d7',title:'Remove'});x.onclick=e=>{e.stopPropagation();store.avatars.splice(i,1);store.av=0;save();renderAvGrid();renderIdentity();updatePreview()};
    g.append(el('div',{class:'avc'+(i===store.av?' on':'')},im,x));
  });
  if(!store.avatars.length)g.append(el('div',{class:'hint',text:'No saved avatars yet. Add one below.'}));
}
function renderSenderProfiles(){
  const list=$('senderprofilelist');list.innerHTML='';
  store.senderProfiles=Array.isArray(store.senderProfiles)?store.senderProfiles:[];
  store.senderProfiles.forEach((p,i)=>{
    const active=p.name===store.name&&p.avatar===curAv();
    const row=el('div',{class:'profile-row'+(active?' active':'')});
    const img=el('img',{class:'sender-profile-avatar',src:p.avatar||DEFAULT_AV,alt:''});
    const info=el('div',{class:'profile-info'},el('b',{text:p.name||'Discord'}));
    const actions=el('div',{class:'profile-actions'});
    if(active)actions.append(el('span',{class:'profile-current',text:'Current'}));
    else actions.append(el('button',{class:'ghost',text:'Use',onclick:()=>{store.name=p.name||'Discord';store.avatars=p.avatar?[p.avatar]:[];store.av=0;save();closeM('mSenderProfiles');renderAll();updatePreview()}}));
    actions.append(el('button',{class:'ghost',text:'Rename',onclick:()=>{const n=(prompt('Rename sender profile',p.name)||'').trim().slice(0,80);if(!n)return;p.name=n;save();renderSenderProfiles()}}));
    actions.append(el('button',{class:'ghost danger',text:'×',title:'Delete sender profile',onclick:()=>{if(!confirm('Delete saved sender profile?'))return;store.senderProfiles.splice(i,1);save();renderSenderProfiles()}}));
    row.append(img,info,actions);list.append(row);
  });
  $('senderprofilesave').disabled=store.senderProfiles.some(p=>p.name===(store.name||'Discord')&&p.avatar===curAv());
}
function openSenderProfiles(){renderSenderProfiles();openM('mSenderProfiles')}
$('curav').onclick=openSenderProfiles;
$('senderprofilesave').onclick=()=>{const name=(store.name||'Discord').trim()||'Discord',avatar=curAv();store.senderProfiles=Array.isArray(store.senderProfiles)?store.senderProfiles:[];store.senderProfiles.push({id:profileId(),name,avatar});save();renderSenderProfiles()};
$('senderprofileavatar').onclick=()=>{closeM('mSenderProfiles');$('avstat').textContent='';renderAvGrid();openM('mAvatar')};

function addAvatar(){
  const u=$('avurl').value.trim(),st=$('avstat');
  if(!/^https?:\/\//i.test(u)){st.style.color='var(--red)';st.textContent='Enter an image URL starting with https://';return}
  store.avatars.push(u);store.av=store.avatars.length-1;save();$('avurl').value='';st.textContent='';renderAvGrid();renderAll();
}
$('avadd').onclick=addAvatar;$('avurl').addEventListener('keydown',e=>{if(e.key==='Enter')addAvatar()});
$('name').oninput=e=>{store.name=e.target.value;save();updatePreview()};

function gatewayGuilds(token,bot){
  return new Promise((resolve,reject)=>{
    let ws;try{ws=new WebSocket('wss://gateway.discord.gg/?v=10&encoding=json')}catch(e){return reject(new Error('gateway unavailable'))}
    const got={};let need=0,ready=false,done=false,timer;
    const finish=err=>{if(done)return;done=true;clearTimeout(timer);try{ws.close()}catch(e){}err?reject(err):resolve(Object.values(got))};
    const norm=g=>{const p=g.properties||g;return{id:g.id,name:p.name,icon:p.icon,emojis:g.emojis||p.emojis||[],channels:g.channels||p.channels||[],stickers:g.stickers||p.stickers||[]}};
    timer=setTimeout(()=>finish(Object.keys(got).length?null:new Error('gateway timed out')),12000);
    ws.onmessage=ev=>{
      const m=JSON.parse(ev.data);
      if(m.op===10)ws.send(JSON.stringify({op:2,d:bot?{token,intents:1,properties:{os:'linux',browser:'webhook-sender',device:'webhook-sender'}}:{token,properties:{os:'Windows',browser:'Chrome',device:''},compress:false,presence:{status:'unknown',since:0,activities:[],afk:false}}}));
      else if(m.t==='READY'){ready=true;const gs=m.d.guilds||[];need=gs.length;gs.forEach(g=>{if(g.emojis||g.properties)got[g.id]=norm(g)});if(Object.keys(got).length>=need)finish()}
      else if(m.t==='GUILD_CREATE'){got[m.d.id]=norm(m.d);if(ready&&Object.keys(got).length>=need)finish()}
      else if(m.op===9)finish(new Error('gateway rejected the token'));
    };
    ws.onclose=e=>{if(!done)finish(Object.keys(got).length?null:new Error(e.code===4004?'gateway rejected the token':'gateway closed ('+e.code+')'))};
    ws.onerror=()=>{};
  });
}
/* token */
let rawTok=null,serverList=[];const sel=new Set();
const countSel=()=>{$('srvcount').textContent=`(${sel.size} of ${serverList.length} selected)`};
function renderServers(){
  const list=$('srvlist'),q=$('srvsearch').value.trim().toLowerCase();
  $('srvbox').hidden=!serverList.length;$('tokload').hidden=!serverList.length;list.innerHTML='';
  serverList.filter(g=>!q||g.name.toLowerCase().includes(q)).forEach(g=>{
    const cb=el('input',{type:'checkbox'});cb.checked=sel.has(g.id);
    cb.onchange=()=>{cb.checked?sel.add(g.id):sel.delete(g.id);countSel()};
    list.append(el('label',{class:'srow'},cb,g.icon?el('img',{src:g.icon,alt:'',loading:'lazy'}):el('span',{class:'ph',text:g.name.trim().charAt(0).toUpperCase()}),el('span',{text:g.name})));
  });
  countSel();
}
const shown=()=>{const q=$('srvsearch').value.trim().toLowerCase();return serverList.filter(g=>!q||g.name.toLowerCase().includes(q))};
$('srvsearch').oninput=renderServers;
$('srvall').onclick=()=>{shown().forEach(g=>sel.add(g.id));renderServers()};
$('srvnone').onclick=()=>{shown().forEach(g=>sel.delete(g.id));renderServers()};
$('tokbtn').onclick=()=>{$('tokstat').style.color='';$('tokstat').textContent=auth?'Connected. Choose servers and press Load selected.':'';renderServers();openM('mToken')};
$('tokclear').onclick=()=>{groups.length=0;groupsVer++;delete store.emojiCache;save();imgCache.clear();renderPicker();renderSrvManage();$('tokstat').style.color='';$('tokstat').textContent='Saved emoji list cleared.'};
$('tokforget').onclick=()=>{auth=null;rawTok=null;serverList=[];sel.clear();$('tok').value='';renderServers();$('tokstat').style.color='';$('tokstat').textContent='Token forgotten.'};

$('tokgo').onclick=async()=>{
  const st=$('tokstat'),btn=$('tokgo');
  const token=$('tok').value.trim().replace(/^["']+|["']+$/g,'').replace(/^Bot\s+/i,'');
  if(!token){st.style.color='var(--red)';st.textContent='Paste a token first.';return {ok:false}}
  const mode=$('toktype').value,cands=mode==='bot'?['Bot ']:mode==='user'?['']:['Bot ',''];
  btn.disabled=true;st.style.color='';st.textContent='Checking token\u2026';
  try{
    let a=null,me=null,lastErr=null;
    for(const p of cands){try{me=await api('/users/@me',p+token);a=p+token;break}catch(e){lastErr=e;if(e.net)break}}
    if(!a)throw lastErr;
    // Keep an existing session intact unless identity and server-list checks both succeed.
    const guilds=await api('/users/@me/guilds',a);
    auth=a;rawTok=token;
    serverList=guilds.map(g=>({id:g.id,name:g.name,icon:g.icon?`https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=32`:null}));
    serverList.forEach(g=>{guildCache[g.id]={name:g.name,icon:g.icon}});
    store.gcache=guildCache;save();
    sel.clear();(store.selGuilds||[]).forEach(id=>{if(serverList.some(g=>g.id===id))sel.add(id)});
    $('tok').value='';st.style.color='var(--green)';
    st.textContent=serverList.length?`Signed in as ${me.username}. ${serverList.length} servers found. Tick the ones to load.`:`Signed in as ${me.username}, but this account is in no servers.`;
    renderServers();renderAll();
    return {ok:true,bot:a.startsWith('Bot ')};
  }catch(e){st.style.color='var(--red)';st.textContent=errMsg(e);return {ok:false,status:e&&e.status||null,network:!!(e&&e.net)}}
  finally{btn.disabled=false}
};

$('tokload').onclick=async()=>{
  const st=$('tokstat'),btn=$('tokload');
  if(!auth){st.style.color='var(--red)';st.textContent='Connect first.';return}
  const picked=serverList.filter(g=>sel.has(g.id));
  if(!picked.length){st.style.color='var(--red)';st.textContent='Tick at least one server.';return}
  store.selGuilds=[...sel];save();
  btn.disabled=true;$('tokgo').disabled=true;st.style.color='';
  const fresh=[];let total=0,failed=0,chFailed=0,done=0;const codes={};
  const order={};serverList.forEach((g,i)=>order[g.id]=i);
  const selectedIds=new Set(picked.map(g=>g.id));
  const webhookGuilds=new Set(store.webhooks.map(w=>w.guildId));
  let gatewayById=new Map();
  try{
    st.textContent='Loading guild data from Discord Gateway…';
    const guilds=await gatewayGuilds(rawTok,auth.startsWith('Bot '));
    gatewayById=new Map(guilds.map(g=>[g.id,g]));
    guilds.forEach(g=>{
      if(selectedIds.has(g.id)||webhookGuilds.has(g.id))(g.channels||[]).forEach(c=>{store.ccache[c.id]=c.name});
      if(!selectedIds.has(g.id))return;
      const icon=g.icon?'https://cdn.discordapp.com/icons/'+g.id+'/'+g.icon+'.png?size=32':null;
      const emojis=(g.emojis||[]).filter(e=>e.available!==false).map(e=>({id:e.id,name:e.name,animated:!!e.animated}));
      const stickers=(g.stickers||[]).map(x=>({id:x.id,name:x.name,fmt:x.format_type}));
      const selected=picked.find(s=>s.id===g.id);
      fresh.push({gid:g.id,name:g.name||(selected&&selected.name)||'Unknown server',icon:icon||(selected&&selected.icon)||null,emojis,stickers});
      total+=emojis.length;
    });
  }catch(e){
    codes['gateway: '+(e&&e.message||'unavailable')]=1;
  }
  const missing=picked.filter(g=>!gatewayById.has(g.id));
  const queue=missing.slice();
  const worker=async()=>{
    while(queue.length){
      const g=queue.shift();
      try{
        const channels=await api('/guilds/'+g.id+'/channels',auth);
        channels.forEach(c=>store.ccache[c.id]=c.name);
      }catch(e){chFailed++}
      try{
        let emojis,stickers=null;
        try{emojis=await api('/guilds/'+g.id+'/emojis',auth)}
        catch(e1){if(e1.net)throw e1;const full=await api('/guilds/'+g.id,auth);emojis=full.emojis||[];stickers=full.stickers||[]}
        if(stickers===null){try{stickers=await api('/guilds/'+g.id+'/stickers',auth)}catch(e2){stickers=[]}}
        const normalizedEmojis=emojis.filter(e=>e.available!==false).map(e=>({id:e.id,name:e.name,animated:!!e.animated}));
        const normalizedStickers=stickers.map(x=>({id:x.id,name:x.name,fmt:x.format_type}));
        fresh.push({gid:g.id,name:g.name,icon:g.icon,emojis:normalizedEmojis,stickers:normalizedStickers});
        total+=normalizedEmojis.length;
      }catch(e){
        failed++;const key=e.net?'network':(e.status||e.message);codes[key]=(codes[key]||0)+1;
      }
      done++;st.textContent='Gateway supplied '+gatewayById.size+' guilds; REST fallback loaded '+done+' of '+missing.length+' remaining…';
    }
  };
  try{
    await Promise.all(Array.from({length:Math.min(4,queue.length)},worker));
    const merged=new Map(groups.map(g=>[g.gid,g]));
    fresh.sort((a,b)=>(order[a.gid]??0)-(order[b.gid]??0)).forEach(g=>merged.set(g.gid,g));
    groups.length=0;groups.push(...merged.values());groupsVer++;
    st.textContent='Updating saved webhooks…';
    for(const webhook of store.webhooks)await resolveWebhook(webhook);
    store.emojiCache=groups.slice();
    restBlocked=missing.length>0&&chFailed===missing.length;
    save();
    const stickerCount=fresh.reduce((sum,g)=>sum+(g.stickers||[]).filter(x=>x.fmt!==3).length,0);
    st.style.color=fresh.length?'var(--green)':'var(--red)';
    st.textContent='Loaded '+total+' emoji and '+stickerCount+' stickers from '+fresh.length+' of '+picked.length+' selected servers ('+groups.length+' servers in the picker).'+
      (missing.length?' REST fallback was needed for '+missing.length+' server(s).':'')+
      (failed?' '+failed+' could not be read ('+Object.entries(codes).map(([k,v])=>k+(v>1?' x'+v:'')).join(', ')+').':'');
    renderAll();renderPicker();
  }catch(e){st.style.color='var(--red)';st.textContent=errMsg(e)}
  finally{btn.disabled=false;$('tokgo').disabled=false}
};


/* ---------- settings ---------- */
const whSel=new Set();let editUrl=null,rmArm=null;
const applyUi=()=>{const z=(store.ui||100)/100;document.body.style.zoom=z;document.documentElement.style.setProperty('--z',z)};
$('uisize').oninput=e=>{store.ui=+e.target.value;$('uival').textContent=store.ui+'%';applyUi();save()};
$('uireset').onclick=()=>{store.ui=100;$('uisize').value=100;$('uival').textContent='100%';applyUi();save()};
$('ttlsel').onchange=e=>{store.ttl=+e.target.value;save();if(!store.ttl){msgDB=[];saveMsgs()}};
const rmSrv=new Set();
const updSrvRm=()=>{const b=$('srvrm');b.disabled=!rmSrv.size;b.textContent='Remove selected from picker'+(rmSrv.size?' ('+rmSrv.size+')':'')};
function renderSrvManage(){
  const box=$('srvmanage');box.innerHTML='';
  if(!groups.length){box.append(el('div',{class:'hint',style:'padding:8px 10px',text:'No servers loaded yet.'}));updSrvRm();return}
  groups.forEach(g=>{
    const cb=el('input',{type:'checkbox'});cb.checked=rmSrv.has(g.gid);cb.onchange=()=>{cb.checked?rmSrv.add(g.gid):rmSrv.delete(g.gid);updSrvRm()};
    const ns=(g.stickers||[]).filter(x=>x.fmt!==3).length;
    box.append(el('label',{class:'srow'},cb,g.icon?el('img',{src:g.icon,alt:''}):el('span',{class:'ph',text:g.name.trim().charAt(0).toUpperCase()}),el('span',{text:g.name+' ('+g.emojis.length+' emoji'+(ns?', '+ns+' stickers':'')+')'})));
  });
  updSrvRm();
}
$('srvrm').onclick=()=>{
  for(let i=groups.length-1;i>=0;i--)if(rmSrv.has(groups[i].gid))groups.splice(i,1);
  rmSrv.clear();store.emojiCache=groups.slice();groupsVer++;save();renderSrvManage();renderPicker();
};
const openSettings=()=>{renderSrvManage();$('uisize').value=store.ui||100;$('uival').textContent=(store.ui||100)+'%';$('ttlsel').value=String(store.ttl===undefined?-1:store.ttl);toggleNav(false);$('animtoggle').checked=!!store.anim;editUrl=null;whSel.clear();renderWhList();openM('mSettings')};
$('setbtn').onclick=openSettings;
const ACTIVITY_KEY='whsender_activity_log',LEGACY_ACTIVITY_KEY='whsender_send_diagnostics';
const activityEntries=[];
try{const saved=JSON.parse(localStorage.getItem(ACTIVITY_KEY)||localStorage.getItem(LEGACY_ACTIVITY_KEY)||'[]');if(Array.isArray(saved))activityEntries.push(...saved.slice(0,60))}catch(e){}
function addActivity(title,detail='',kind='',details=null){
  let safeDetails='';
  if(details&&typeof details==='object'){
    try{safeDetails=JSON.stringify(details,(key,value)=>/token|authorization|secret|password/i.test(key)?'[redacted]':typeof value==='string'?value.slice(0,1200):value).slice(0,5000)}catch(e){safeDetails='Detailed error information could not be formatted.'}
  }
  activityEntries.unshift({title,detail:String(detail||'').slice(0,1800),kind,details:safeDetails,time:Date.now()});
  activityEntries.splice(60);
  try{localStorage.setItem(ACTIVITY_KEY,JSON.stringify(activityEntries))}catch(e){}
  renderActivity();
}
window.addEventListener('error',event=>{
  if(typeof addActivity!=='function')return;
  const detail={source:redactDiagnosticText(event.filename||''),line:event.lineno||null,column:event.colno||null,errorName:event.error&&event.error.name||'Error',errorMessage:redactDiagnosticText(event.message||'Unhandled application error')};
  addActivity('Unhandled application error',detail.errorMessage,'bad',detail);
});
window.addEventListener('unhandledrejection',event=>{
  if(typeof addActivity!=='function')return;
  const reason=event.reason,detail={causeName:reason&&reason.name||typeof reason,causeMessage:redactDiagnosticText(reason&&reason.message||reason||'Unhandled promise rejection'),stack:redactDiagnosticText(reason&&reason.stack||'')};
  addActivity('Unhandled promise rejection',detail.causeMessage,'bad',detail);
});
function renderActivity(){
  const box=$('activityItems');if(!box)return;box.replaceChildren();
  activityEntries.forEach(a=>{
    const copy=el('div',{class:'activity-copy'},el('b',{text:a.title}),el('small',{text:a.detail}));
    if(a.details)copy.append(el('details',{class:'activity-details'},el('summary',{text:'View details'}),el('pre',{text:a.details})));
    const row=el('div',{class:'activity-item '+(a.kind||'')},
      el('span',{class:'activity-dot'}),copy,
      el('span',{class:'activity-time',text:new Date(a.time||Date.now()).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})}));
    box.append(row);
  });
}
const activityStyle=document.createElement('style');
activityStyle.textContent='.activity-details{margin-top:7px;color:var(--muted);font-size:11px}.activity-details summary{cursor:pointer;color:var(--link,var(--head));user-select:none}.activity-details pre{margin:6px 0 0;padding:8px;background:var(--input,var(--bg));border:1px solid var(--line);border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto;font:11px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace}.activity-item{align-items:flex-start}.activity-copy{overflow:hidden}';
document.head.append(activityStyle);
$('activityOpen').onclick=e=>{e.stopPropagation();closeM('mSettings');$('activityPanel').classList.add('open');renderActivity()};
$('activityClear').onclick=()=>{activityEntries.length=0;try{localStorage.removeItem(ACTIVITY_KEY);localStorage.removeItem(LEGACY_ACTIVITY_KEY)}catch(e){}renderActivity()};
document.addEventListener('pointerdown',e=>{const panel=$('activityPanel');if(panel.classList.contains('open')&&!panel.contains(e.target)&&!e.target.closest('#activityOpen'))panel.classList.remove('open')});

$('animtoggle').onchange=e=>{store.anim=e.target.checked;save();refreshEmojiPlayback()};
$('tokbtn').addEventListener('click',()=>closeM('mSettings'));
function moveWh(i,d){
  const j=i+d;if(j<0||j>=store.webhooks.length)return;
  const cur=curWh();[store.webhooks[i],store.webhooks[j]]=[store.webhooks[j],store.webhooks[i]];
  store.wh=store.webhooks.indexOf(cur);save();renderAll();renderWhList();
}
function renderWhList(){
  const box=$('whlist');box.innerHTML='';
  if(!store.webhooks.length){box.append(el('div',{class:'hint',style:'padding:12px',text:'No webhooks saved yet.'}))}
  const q=$('whsearch').value.trim().toLowerCase();
  let shown=0;
  store.webhooks.forEach((w,i)=>{
    if(q&&!([chanLabel(w),guildLabel(w),w.whName||'',w.url].join(' ').toLowerCase().includes(q)))return;
    shown++;
    if(editUrl===w.url){
      const ch=el('input',{type:'text',placeholder:w.channelName||w.whName||'Channel name'}),gd=el('input',{type:'text',placeholder:w.guildName||'Server name'});
      ch.value=w.chanCustom||'';gd.value=w.guildCustom||'';
      const save1=el('button',{text:'Save',onclick:()=>{
        w.chanCustom=ch.value.trim()||undefined;const g=gd.value.trim()||undefined;
        store.webhooks.forEach(x=>{if(x===w||(w.guildId&&x.guildId===w.guildId))x.guildCustom=g});
        editUrl=null;save();renderAll();renderWhList();}});
      const reset=el('button',{class:'ghost',text:'Reset names',onclick:()=>{ch.value='';gd.value=''}});
      const cancel=el('button',{class:'ghost',text:'Cancel',onclick:()=>{editUrl=null;renderWhList()}});
      box.append(el('div',{class:'wedit'},el('label',{text:'CHANNEL NAME'}),ch,el('label',{text:'SERVER NAME (applies to the whole server)'}),gd,el('div',{class:'acts'},reset,cancel,save1)));
      return;
    }
    const icon=w.guildIcon||w.whAvatar;
    const cb=el('input',{type:'checkbox'});cb.checked=whSel.has(w.url);
    cb.onchange=()=>{cb.checked?whSel.add(w.url):whSel.delete(w.url);updRm()};
    box.append(el('div',{class:'wrow'},cb,
      icon?el('img',{src:icon,alt:''}):el('span',{class:'ph',text:guildLabel(w).trim().charAt(0).toUpperCase()}),
      el('div',{class:'tx'},el('b',{text:'# '+chanLabel(w)}),el('small',{text:guildLabel(w)})),
      el('button',{class:'ghost',text:'\u2191',title:'Move up',onclick:()=>moveWh(i,-1)}),
      el('button',{class:'ghost',text:'\u2193',title:'Move down',onclick:()=>moveWh(i,1)}),
      el('button',{class:'ghost',text:'\u270E',title:'Rename',onclick:()=>{editUrl=w.url;renderWhList()}})));
  });
  if(store.webhooks.length&&!shown)box.append(el('div',{class:'hint',style:'padding:12px',text:'No webhooks match this search.'}));
  updRm();
}
$('whsearch').oninput=renderWhList;
function updRm(){const b=$('whrm');clearTimeout(rmArm);b.dataset.arm='';b.textContent='Remove selected'+(whSel.size?' ('+whSel.size+')':'');b.disabled=!whSel.size}
$('whrm').onclick=()=>{
  const b=$('whrm');
  if(b.dataset.arm!=='1'){b.dataset.arm='1';b.textContent='Tap again to remove '+whSel.size;rmArm=setTimeout(()=>{b.dataset.arm='';updRm()},3000);return}
  b.dataset.arm='';const cur=curWh();
  store.webhooks=store.webhooks.filter(w=>!whSel.has(w.url));whSel.clear();
  store.wh=Math.max(0,store.webhooks.indexOf(cur));save();purge();renderAll();renderWhList();
};

