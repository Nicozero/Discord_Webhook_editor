/* ---------- send ---------- */
msg.addEventListener('beforeinput',e=>{if(isTouch()&&e.inputType==='insertParagraph'){e.preventDefault();document.execCommand('insertLineBreak')}});
msg.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if($('ac').classList.contains('open')&&acItems.length){
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();acIdx=(acIdx+(e.key==='ArrowDown'?1:-1)+acItems.length)%acItems.length;acRender();return}
    if(e.key==='Tab'||e.key==='Enter'){e.preventDefault();acPick(acItems[acIdx]);return}
    if(e.key==='Escape'){e.preventDefault();acClose();return}
  }
  if(e.key==='ArrowUp'&&!e.shiftKey&&getText().trim()===''){
    const rows=[...document.querySelectorAll('#log .msg')].filter(r=>r._act),lr=rows[rows.length-1];
    if(lr){e.preventDefault();lr._act.edit();lr.scrollIntoView({block:'nearest'})}
    return;
  }
  if(e.key!=='Enter')return;
  e.preventDefault();if(e.shiftKey||isTouch())document.execCommand('insertLineBreak');else send();
});
$('send').onclick=send;
function problem(){
  const t=x=>(x||'').trim();
  if(pollOn&&!getPoll()&&(t(pollState.q)||pollState.answers.some(a=>t(a.t)||a.e)))return 'Finish the poll: it needs a question and at least 2 answers.';
  if(btnOn&&btnState.some(b=>(t(b.label)||b.emoji||t(b.url))&&!((t(b.label)||b.emoji)&&/^https?:\/\//i.test(t(b.url)))))return 'Each button needs a label or emoji and a link starting with https://';
  if(embedOn&&embedsState.some(e=>e.fields.some(x=>!t(x.name)!==!t(x.value))))return 'Each embed field needs both a name and a value.';
  if(pending.length>10)return 'Discord allows 10 files per message.';
  if(embedOn){const es=getEmbeds();let total=0;
    for(const e of es){const fs=e.fields||[],a=(e.author||{}).name||'',ft=(e.footer||{}).text||'';
      const over=[[e.title,256,'title'],[e.description,4096,'description'],[a,256,'author name'],[ft,2048,'footer'],...fs.flatMap(x=>[[x.name,256,'field name'],[x.value,1024,'field value']])].find(([v,n])=>(v||'').length>n);
      if(over)return `An embed ${over[2]} is over ${over[1]} characters.`;
      if(fs.length>25)return 'An embed can have 25 fields at most.';
      total+=[e.title,e.description,a,ft,...fs.flatMap(x=>[x.name,x.value])].join('').length}
    if(total>6000)return `Embeds total ${total} characters. The limit is 6000.`}
  return '';
}
async function send(){
  const w=curWh(),m=currentMsg();
  const bad=problem();
  if(bad){const c=$('count');c.hidden=false;c.classList.add('over');c.textContent=bad;return}
  if(!m.content&&!m.files.length&&!m.embeds.length&&!m.poll&&!m.components.length)return;
  if([...m.content].length>2000){updatePreview();return}
  if(editing){saveEdit(m);return}
  acClose();
  const snap=structuredClone({embedsState,embIdx,btnState,pollState,embedOn,btnOn,pollOn,opts});
  const payload=buildPayload(m),query=buildQuery(m),usedName=!!opts.tname,tid=(opts.tid&&!opts.tname)?threadId(opts.tid):'';
  const ts=Date.now(),g=groupInfo(m,ts);
  if(g.newDay)$('log').append(dividerEl(ts));
  lastMeta={key:keyOfMsg(m),ts};
  const {row,col,body}=buildMsg(m,{ts,cont:g.cont});
  if(!w){col.append(el('div',{class:'st err',text:'Not sent: add a webhook first with the + on the left.'}));$('log').append(row);$('feed').scrollTop=$('feed').scrollHeight;return}
  const st=el('div',{class:'st',text:''});row.classList.add('sending');$('log').append(row);unsent.set(row,w.url);
  msg.innerHTML='';lastRange=null;pending=[];renderFiles();resetCompose();grow();updatePreview();$('feed').scrollTop=$('feed').scrollHeight;
  const fd=new FormData();fd.append('payload_json',JSON.stringify(payload));m.files.forEach((f,i)=>fd.append('files['+i+']',f,f.name));
  const fail=text=>{
    st.className='st err';st.textContent=text;
    const retry=el('button',{text:'Retry',onclick:()=>{acts.remove();st.remove();row.classList.add('sending');post()}});
    const edit=el('button',{class:'ghost',text:'Edit',onclick:()=>{
      if(getText().trim()||pending.length||embedOn||btnOn||pollOn){st.textContent='Send or clear what you are typing first, then edit this one.';return}
      msg.innerHTML='';msg.append(fragFromText(m.content));pending=m.files.slice();
      ({embedsState,embIdx,btnState,pollState,embedOn,btnOn,pollOn,opts}=structuredClone(snap));
      stateToForm();renderEmbTabs();renderBtnRows();renderPollForm();optsToForm();formToOpts();labelPanels();renderFiles();unsent.delete(row);removeRow(row);msg.focus()}});
    const acts=el('div',{class:'failacts'},retry);
    acts.append(edit);
    col.append(st,acts);
  };
  async function post(){
  try{
    const res=await fetchDiscord(w.url+query,{method:'POST',body:fd});
    row.classList.remove('sending');
    if(res.ok){unsent.delete(row);let j=null;try{j=await res.json()}catch(e){}if(j&&j.id){
      const thread=(j.channel_id&&w.channelId&&j.channel_id!==w.channelId)?j.channel_id:tid;
      const keep=ttlMs()>0,rec={id:j.id,url:w.url,name:m.name,avatar:m.avatar,content:m.content,ts,embeds:m.embeds,components:m.components,poll:m.poll,thread,atts:(j.attachments||[]).map(a=>({url:a.url,name:a.filename,type:a.content_type||'',size:a.size})),exp:Date.now()+ttlMs()};
      if(keep){msgDB.push(rec);if(msgDB.length>300)msgDB.splice(0,msgDB.length-300);saveMsgs();row.dataset.exp=rec.exp}
      addTools(row,body,j.id,w.url,m.content,keep?rec:null,thread);
      if(usedName&&thread){opts.tid=thread;opts.tname='';opts.tags='';optsToForm();formToOpts()}
    }}
    else{let t='';try{t=(await res.json()).message}catch(e){}fail('Failed ('+res.status+') '+(t||''))}
  }catch(e){row.classList.remove('sending');fail(e.timeout?'Request timed out. Check the channel before retrying in case the message already arrived.':'Could not reach Discord. Check your connection. If you retry, check the channel first in case it already arrived.')}
  }
  await post();
}

/* ---------- webhook tools and raw payload ---------- */
const whIdOf=u=>{const m=/webhooks\/(\d+)\//.exec(u||'');return m?m[1]:''};
async function fetchDiscord(url,options={},maxRetries=3){
  for(let attempt=0;attempt<=maxRetries;attempt++){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
    let response;
    try{response=await fetch(url,{...options,signal:controller.signal})}
    catch(e){
      if(e.name==='AbortError')throw Object.assign(new Error('request timed out'),{timeout:true});
      throw Object.assign(new Error('network'),{net:true});
    }finally{clearTimeout(timer)}
    if(response.status===429&&attempt<maxRetries){
      const j=await response.clone().json().catch(()=>({}));
      const retry=Number(j.retry_after),delay=Number.isFinite(retry)&&retry>0?Math.min(retry*1000,30000):1000;
      await new Promise(resolve=>setTimeout(resolve,delay+100));
      continue;
    }
    return response;
  }
}
async function restJson(method,target,body,authHeader,absolute){
  const headers={};if(body)headers['Content-Type']='application/json';if(authHeader)headers.Authorization=authHeader;
  const r=await fetchDiscord(absolute?target:'https://discord.com/api/v10'+target,{method,headers,body:body?JSON.stringify(body):undefined});
  const t=await r.text();let j=null;try{j=JSON.parse(t)}catch(e){}
  if(!r.ok)throw Object.assign(new Error((j&&j.message)||('HTTP '+r.status)),{status:r.status});
  return j;
}
const tStat=(m,bad)=>{const n=$('t_stat');n.style.color=bad?'var(--red)':'var(--green)';n.textContent=m};
let avData=null,delArm=null;
function openTools(){
  const w=curWh();$('t_stat').textContent='';avData=null;$('t_del').textContent='Delete this webhook from Discord';
  $('t_info').textContent=w?('Webhook '+(w.whName||'')+' \u2022 id '+whIdOf(w.url)+(w.channelId?' \u2022 channel '+w.channelId:'')):'No webhook selected.';
  $('t_name').value=w&&w.whName||'';
  openM('mTools');
}
$('toolsbtn').onclick=()=>{closeM('mSettings');openTools()};
$('t_rename').onclick=async()=>{
  const w=curWh();if(!w)return;const name=$('t_name').value.trim();if(!name){tStat('Enter a name.',true);return}
  try{const j=await restJson('PATCH',w.url,{name},null,true);w.whName=j.name;save();renderAll();tStat('Name saved.')}catch(e){tStat(e.status?e.message:'Could not reach Discord.',true)}
};
$('t_avfile').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{avData=r.result};r.readAsDataURL(f)};
$('t_setav').onclick=async()=>{
  const w=curWh();if(!w)return;if(!avData){tStat('Choose an image first.',true);return}
  try{const j=await restJson('PATCH',w.url,{avatar:avData},null,true);w.whAvatar=j.avatar?`https://cdn.discordapp.com/avatars/${j.id}/${j.avatar}.png?size=32`:null;save();renderAll();tStat('Default avatar changed.')}catch(e){tStat(e.status?e.message:'Could not reach Discord.',true)}
};
$('t_del').onclick=async()=>{
  const w=curWh();if(!w)return;const b=$('t_del');
  if(b.dataset.arm!=='1'){b.dataset.arm='1';b.textContent='Press again to delete it for good';clearTimeout(delArm);delArm=setTimeout(()=>{b.dataset.arm='';b.textContent='Delete this webhook from Discord'},3500);return}
  b.dataset.arm='';b.textContent='Delete this webhook from Discord';
  try{await restJson('DELETE',w.url,null,null,true);store.webhooks.splice(store.wh,1);store.wh=0;save();purge();renderAll();closeM('mTools')}catch(e){tStat(e.status?e.message:'Could not reach Discord.',true)}
};
$('rawbtn').onclick=()=>{closeM('mSettings');$('r_out').textContent='';openM('mRaw')};
$('r_ep').onchange=e=>{$('r_body').value=e.target.value==='slack'?'{"text":"Hello from a Slack-style payload"}':e.target.value==='github'?'{"zen":"Keep it logically awesome.","hook_id":1}':'{"content":"Hello from a raw payload"}'};
$('r_send').onclick=async()=>{
  const w=curWh(),out=$('r_out');if(!w){out.textContent='Add a webhook first.';return}
  const ep=$('r_ep').value,url=w.url+(ep==='std'?'':'/'+ep)+($('r_wait').checked?'?wait=true':'');
  const headers={'Content-Type':'application/json'};if(ep==='github')headers['X-GitHub-Event']=$('r_gh').value.trim()||'ping';
  out.textContent='Sending\u2026';
  try{const r=await fetch(url,{method:'POST',headers,body:$('r_body').value});const t=await r.text();out.textContent=r.status+' '+(r.statusText||'')+'\n'+t}
  catch(e){out.textContent='Could not send. The browser blocked the request or you are offline.'}
};

/* swipe to open and close the server drawer (phones) */
let tx=0,ty=0,tEl=null;
document.addEventListener('touchstart',e=>{const t=e.touches[0];tx=t.clientX;ty=t.clientY;tEl=e.target},{passive:true});
document.addEventListener('touchend',e=>{
  if(innerWidth>700||!tEl)return;
  const t=e.changedTouches[0],dx=t.clientX-tx,dy=t.clientY-ty;
  if(Math.abs(dy)>60||Math.abs(dx)<70)return;
  const open=$('nav').classList.contains('open');
  if(!open&&dx>0&&!tEl.closest('pre,#picker,#embpanel,#files,.ov,.emb'))toggleNav(true);
  else if(open&&dx<0)toggleNav(false);
  tEl=null;
},{passive:true});

optsToForm();renderChips();renderBtnRows();renderPollForm();renderEmbTabs();
applyUi();
const setVh=()=>document.documentElement.style.setProperty('--vh',(window.visualViewport?visualViewport.height:innerHeight)+'px');
setVh();window.addEventListener('resize',setVh);if(window.visualViewport)visualViewport.addEventListener('resize',()=>{setVh();window.scrollTo(0,0)});
renderAll();renderPicker();grow();updatePreview();
const wide=matchMedia('(min-width:1100px)');
const dock=()=>['embpanel','btnpanel','pollpanel','optpanel'].forEach(id=>wide.matches?$('side').append($(id)):document.querySelector('footer').insertBefore($(id),$('chips')));
wide.addEventListener('change',dock);dock();
document.querySelectorAll('#tbar [data-md]').forEach(b=>{b.onmousedown=e=>e.preventDefault();b.onclick=e=>{e.stopPropagation();
  const sel=getSelection(),t=sel.rangeCount&&msg.contains(sel.anchorNode)?serializeNode(sel.getRangeAt(0).cloneContents()):'';
  emojiTarget=null;insertText(b.dataset.md+(t||'text')+b.dataset.md)}});
function loadTpl(t){
  ({embedsState,btnState,pollState,embedOn,btnOn,pollOn}=structuredClone(t.data));embIdx=0;
  msg.innerHTML='';msg.append(fragFromText(t.text));lastRange=null;
  stateToForm();renderEmbTabs();renderBtnRows();renderPollForm();labelPanels();renderChips();updatePreview();
}
function openTpl(){
  const l=$('sheetlist');l.innerHTML='';store.templates=store.templates||[];
  store.templates.forEach((t,i)=>l.append(el('div',{class:'row'},el('button',{class:'sitem',text:t.name,onclick:()=>{closeM('mSheet');loadTpl(t)}}),el('button',{class:'ghost',text:'\u00d7',title:'Delete template',onclick:()=>{store.templates.splice(i,1);save();openTpl()}}))));
  l.append(el('button',{class:'sitem',text:'+ Save current message as template',onclick:()=>{
    if(embedOn)formToState();const name=(prompt('Template name')||'').trim();if(!name)return;
    store.templates.push({name,text:getText(),data:structuredClone({embedsState,btnState,pollState,embedOn,btnOn,pollOn})});save();openTpl()}}),
    el('button',{class:'sitem',text:'Cancel',onclick:()=>closeM('mSheet')}));
  openM('mSheet');
}
$('tplbtn').onclick=e=>{e.stopPropagation();openTpl()};
$('editcancel').onclick=stopEdit;
$('aabtn').onclick=e=>{e.stopPropagation();$('tbar').classList.toggle('fm');$('tbar').style.flexWrap=$('tbar').classList.contains('fm')?'wrap':''};
const purge=()=>{msgDB=msgDB.filter(r=>store.webhooks.some(w=>w.url===r.url));saveMsgs()};
document.querySelectorAll('#tbar [data-go]').forEach(b=>b.onclick=e=>{e.stopPropagation();$(b.dataset.go).click()});
$('expbtn').onclick=()=>{const a=el('a',{href:URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:1,webhooks:store.webhooks,avatars:store.avatars,templates:store.templates||[]})],{type:'application/json'})),download:'webhook-backup.json'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('impbtn').onclick=()=>$('impfile').click();
function validWebhookUrl(value){
  if(typeof value!=='string'||value.length>300)return false;
  try{
    const u=new URL(value);
    return u.protocol==='https:'&&/^(?:[a-z0-9-]+\.)?discord(?:app)?\.com$/i.test(u.hostname)&&/^\/api(?:\/v\d+)?\/webhooks\/\d+\/[\w-]+\/?$/.test(u.pathname)&&!u.search&&!u.hash;
  }catch(e){return false}
}
function safeBackupTemplate(t){
  return !!t&&typeof t==='object'&&!Array.isArray(t)&&typeof t.name==='string'&&t.name.trim().length>0&&t.name.length<=80&&typeof t.text==='string'&&t.text.length<=2000&&!!t.data&&typeof t.data==='object'&&!Array.isArray(t.data);
}
$('impfile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  if(file.size>5*1024*1024){$('impstat').textContent='Backup is too large (maximum 5 MB).';return}
  try{
    const d=JSON.parse(await file.text());
    if(!d||typeof d!=='object'||Array.isArray(d)||!Array.isArray(d.webhooks))throw new Error('invalid backup');
    let n=0,skipped=0;
    const incoming=d.webhooks.slice(0,500);
    for(const w of incoming){
      if(!w||typeof w!=='object'||!validWebhookUrl(w.url)){skipped++;continue}
      if(store.webhooks.some(x=>x.url===w.url)){continue}
      const clean={url:w.url};
      ['whName','whAvatar','guildId','guildName','guildIcon','channelId','channelName','chanCustom','guildCustom'].forEach(k=>{
        if(typeof w[k]==='string'&&w[k].length<=2048)clean[k]=w[k];
      });
      store.webhooks.push(clean);n++;
    }
    (Array.isArray(d.avatars)?d.avatars.slice(0,100):[]).forEach(u=>{
      if(typeof u!=='string'||u.length>2048)return;
      try{const parsed=new URL(u);if((parsed.protocol==='https:'||parsed.protocol==='http:')&&!store.avatars.includes(u))store.avatars.push(u)}catch(e){}
    });
    store.templates=Array.isArray(store.templates)?store.templates:[];
    (Array.isArray(d.templates)?d.templates.slice(0,500):[]).forEach(t=>{
      if(safeBackupTemplate(t)&&!store.templates.some(x=>x.name===t.name))store.templates.push(t);
      else if(t&&!safeBackupTemplate(t))skipped++;
    });
    save();renderAll();renderWhList();
    $('impstat').textContent='Added '+n+' webhooks.'+(skipped?' Skipped '+skipped+' invalid entries.':'');
  }catch(err){$('impstat').textContent='That file is not a valid webhook backup.'}
};
