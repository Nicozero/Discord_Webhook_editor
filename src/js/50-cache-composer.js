/* ---------- cache of sent messages (so they can still be edited or deleted after a reload) ---------- */
const MKEY='whsender_msgs';
let msgDB=[];try{const x=JSON.parse(localStorage.getItem(MKEY)||'[]');if(Array.isArray(x))msgDB=x}catch(e){}
const saveMsgs=()=>{try{localStorage.setItem(MKEY,JSON.stringify(msgDB))}catch(e){warnSave()}};
const ttlMs=()=>{const t=store.ttl===undefined?-1:store.ttl;return t<0?3650*864e5:t*3600e3};
function pruneMsgs(){
  const n=Date.now(),before=msgDB.length;msgDB=msgDB.filter(r=>r.exp>n);if(msgDB.length!==before)saveMsgs();
  document.querySelectorAll('#log .msg[data-exp]').forEach(r=>{if(+r.dataset.exp<=n)removeRow(r)});
}
function renderFeed(){
  const log=$('log');log.innerHTML='';lastMeta=null;
  const w=curWh();if(!w)return;
  pruneMsgs();
  msgDB.filter(r=>r.url===w.url).sort((a,b)=>a.ts-b.ts).forEach(rec=>{
    const m={name:rec.name,avatar:rec.avatar,content:rec.content,files:(rec.atts||[]).map(a=>({...a})),embeds:rec.embeds||(rec.embed?[rec.embed]:[]),components:rec.components||[],poll:rec.poll||null};
    const g=groupInfo(m,rec.ts);
    if(g.newDay)log.append(dividerEl(rec.ts));
    lastMeta={key:keyOfMsg(m),ts:rec.ts};
    const {row,body}=buildMsg(m,{ts:rec.ts,cont:g.cont});
    if(rec.edited)body.append(el('span',{class:'edited',text:'(edited)'}));
    addTools(row,body,rec.id,rec.url,rec.content,rec,rec.thread);row.dataset.exp=rec.exp;
    log.append(row);
  });
  unsent.forEach((url,row)=>{if(url===w.url){log.append(row);lastMeta={key:row._meta.key,ts:row._meta.ts}}});
  const f=$('feed');f.scrollTop=f.scrollHeight;
}
setInterval(pruneMsgs,60000);
function currentMsg(){return{name:(store.name||'').trim(),avatar:curAv(),content:getText().trim(),files:pending.slice(),embeds:getEmbeds(),components:getComponents(),poll:getPoll()}}
function updatePreview(){
  const pv=$('preview'),feed=$('feed'),m=currentMsg();
  const any=!!(m.content||m.files.length||m.embeds.length||m.poll||m.components.length);
  $('bar').classList.toggle('has',any);
  try{localStorage.setItem(DRAFT_KEY+':'+feedUrl,m.content)}catch(e){}
  const len=[...m.content].length,c=$('count');c.hidden=len<1800;c.classList.toggle('over',len>2000);
  c.textContent=len>2000?`${len-2000} characters over Discord's 2000 limit`:`${2000-len} characters left`;
  if(embedOn||btnOn||pollOn)renderChips();
  if(!any){pv.hidden=true;pv.innerHTML='';return}
  const near=feed.scrollHeight-feed.scrollTop-feed.clientHeight<160;
  const ts=Date.now(),g=groupInfo(m,ts);
  pv.hidden=false;pv.innerHTML='';
  if(g.newDay)pv.append(dividerEl(ts));
  pv.append(buildMsg(m,{ts,cont:g.cont}).row);
  if(near)feed.scrollTop=feed.scrollHeight;
}

/* ---------- compose features: embeds, buttons, poll, send options ---------- */
let btnOn=false,pollOn=false;
/* embeds (up to 10) */
const newEmbed=()=>({title:'',desc:'',url:'',color:'#5865f2',aname:'',aicon:'',thumb:'',image:'',ftext:'',ficon:'',ts:false,fields:[]});
let embedsState=[newEmbed()],embIdx=0;
const EMAP={title:'e_title',desc:'e_desc',url:'e_url',color:'e_color',aname:'e_aname',aicon:'e_aicon',thumb:'e_thumb',image:'e_image',ftext:'e_ftext',ficon:'e_ficon'};
function formToState(){
  const st=embedsState[embIdx];
  for(const k in EMAP)st[k]=$(EMAP[k]).value;
  st.ts=$('e_ts').checked;
  st.fields=[...$('fields').children].map(r=>{const i=r.querySelectorAll('input');return{name:i[0].value,value:i[1].value,inline:i[2].checked}});
}
function stateToForm(){
  const st=embedsState[embIdx];
  for(const k in EMAP)$(EMAP[k]).value=st[k];
  $('e_ts').checked=!!st.ts;
  $('fields').innerHTML='';(st.fields||[]).forEach(f=>addField(f));
}
function embedFromState(st){
  const v=k=>(st[k]||'').trim(),e={};
  if(v('title'))e.title=v('title');if(v('desc'))e.description=v('desc');if(v('url')&&e.title)e.url=v('url');
  if(v('aname'))e.author={name:v('aname'),...(v('aicon')&&{icon_url:v('aicon')})};
  if(v('thumb'))e.thumbnail={url:v('thumb')};if(v('image'))e.image={url:v('image')};
  if(v('ftext'))e.footer={text:v('ftext'),...(v('ficon')&&{icon_url:v('ficon')})};
  if(st.ts)e.timestamp=new Date().toISOString();
  const f=(st.fields||[]).map(x=>({name:(x.name||'').trim(),value:(x.value||'').trim(),inline:!!x.inline})).filter(x=>x.name&&x.value);
  if(f.length)e.fields=f;
  if(!Object.keys(e).length)return null;
  e.color=parseInt((st.color||'#5865f2').slice(1),16);return e;
}
function getEmbeds(){if(!embedOn)return [];formToState();return embedsState.map(embedFromState).filter(Boolean)}
function addField(f){
  const r=el('div',{class:'frow'},el('input',{type:'text',placeholder:'Name'}),el('input',{type:'text',placeholder:'Value'}),
    el('label',{},el('input',{type:'checkbox'}),'Inline'),el('button',{class:'ghost danger',text:'\u00d7',title:'Remove field',onclick:()=>{r.remove();updatePreview()}}));
  $('fields').append(r);
  const i=r.querySelectorAll('input');if(f){i[0].value=f.name||'';i[1].value=f.value||'';i[2].checked=!!f.inline}
}
$('addfield').onclick=()=>{addField();updatePreview()};
function renderEmbTabs(){
  const box=$('embtabs');box.innerHTML='';
  embedsState.forEach((_,i)=>box.append(el('button',{class:'etab'+(i===embIdx?' on':''),text:'Embed '+(i+1),onclick:()=>{formToState();embIdx=i;stateToForm();renderEmbTabs();updatePreview()}})));
  if(embedsState.length<10)box.append(el('button',{class:'etab',text:'+',title:'Add another embed',onclick:()=>{formToState();embedsState.push(newEmbed());embIdx=embedsState.length-1;stateToForm();addField();renderEmbTabs();updatePreview()}}));
}
$('rmembed').onclick=()=>{
  embedsState.splice(embIdx,1);
  if(!embedsState.length){embedsState=[newEmbed()];embIdx=0;stateToForm();disableFeature('emb');return}
  embIdx=Math.max(0,embIdx-1);stateToForm();renderEmbTabs();updatePreview();
};
$('embpanel').addEventListener('input',updatePreview);$('embpanel').addEventListener('change',updatePreview);

/* link buttons */
const parseEmoji=x=>{x=(x||'').trim();if(!x)return null;const m=/^<(a?):(\w+):(\d+)>$/.exec(x);return m?{id:m[3],name:m[2],animated:!!m[1]}:{name:x}};
function makeEmojiSlot(get,set){
  const wrap=el('div',{class:'eslot'}),btn=el('button',{type:'button',class:'eslotbtn',title:'Pick an emoji'}),clr=el('button',{type:'button',class:'eslotclr',title:'Remove emoji',text:'\u00d7'});
  const paint=()=>{
    const v=get();btn.innerHTML='';clr.hidden=!v;
    if(!v){btn.innerHTML=SV.mood;return}
    const e=parseEmoji(v);btn.append(e.id?emojiImg(e.name,e.id,!!e.animated,emojiCodeOf(e),false):el('span',{text:e.name}));
  };
  btn.onclick=e=>{
    e.preventDefault();e.stopPropagation();
    const slotTarget={apply:v=>{set(v);paint();updatePreview()}};
    // Register the destination before opening the picker: opening it can move focus
    // and run close/focus handlers synchronously.
    emojiTarget=slotTarget;
    pickerSlotTarget=slotTarget;
    togglePicker(true);
  };
  clr.onclick=e=>{e.stopPropagation();set('');paint();updatePreview()};
  paint();wrap.append(btn,clr);return wrap;
}
const newBtn=()=>({label:'',url:'',emoji:''});
let btnState=[newBtn()];
function renderBtnRows(){
  const box=$('btnrows');box.innerHTML='';
  btnState.forEach((b,i)=>{
    const lab=el('input',{type:'text',placeholder:'Label',maxlength:'80'}),url=el('input',{type:'text',placeholder:'https://link'});
    lab.value=b.label;url.value=b.url;
    lab.oninput=()=>{b.label=lab.value;updatePreview()};url.oninput=()=>{b.url=url.value;updatePreview()};
    box.append(el('div',{class:'brow'},lab,url,makeEmojiSlot(()=>b.emoji,v=>{b.emoji=v}),el('button',{class:'ghost danger',text:'\u00d7',title:'Remove button',onclick:()=>{btnState.splice(i,1);if(!btnState.length)btnState.push(newBtn());renderBtnRows();updatePreview()}})));
  });
}
$('addbtn').onclick=()=>{if(btnState.length<5){btnState.push(newBtn());renderBtnRows()}};
$('rmbtns').onclick=()=>disableFeature('btn');
function getComponents(){
  if(!btnOn)return [];
  const bs=btnState.filter(b=>(b.label.trim()||b.emoji.trim())&&/^https?:\/\//i.test(b.url.trim())).slice(0,5).map(b=>{
    const o={type:2,style:5,url:b.url.trim()};if(b.label.trim())o.label=b.label.trim();const e=parseEmoji(b.emoji);if(e)o.emoji=e;return o});
  return bs.length?[{type:1,components:bs}]:[];
}

/* poll */
const newPoll=()=>({q:'',answers:[{t:'',e:''},{t:'',e:''}],dur:24,multi:false});
let pollState=newPoll();
function renderPollForm(){
  $('p_q').value=pollState.q;$('p_dur').value=String(pollState.dur);$('p_multi').checked=!!pollState.multi;
  const box=$('p_ans');box.innerHTML='';
  pollState.answers.forEach((a,i)=>{
    const t=el('input',{type:'text',placeholder:'Answer '+(i+1),maxlength:'55'});t.value=a.t;t.oninput=()=>{a.t=t.value;updatePreview()};
    const field=el('div',{class:'afield'},t,makeEmojiSlot(()=>a.e,v=>{a.e=v}));
    box.append(el('div',{class:'arow'},field,el('button',{class:'ghost danger',text:'\u00d7',title:'Remove answer',onclick:()=>{if(pollState.answers.length>2){pollState.answers.splice(i,1);renderPollForm();updatePreview()}}})));
  });
}
$('p_q').oninput=e=>{pollState.q=e.target.value;updatePreview()};
$('p_dur').onchange=e=>{pollState.dur=+e.target.value;updatePreview()};
$('p_multi').onchange=e=>{pollState.multi=e.target.checked;updatePreview()};
$('addans').onclick=()=>{if(pollState.answers.length<10){pollState.answers.push({t:'',e:''});renderPollForm()}};
$('rmpoll').onclick=()=>disableFeature('poll');
function getPoll(){
  if(!pollOn)return null;
  const q=pollState.q.trim(),ans=pollState.answers.filter(a=>a.t.trim()||a.e.trim());
  if(!q||ans.length<2)return null;
  return{question:{text:q.slice(0,300)},answers:ans.slice(0,10).map(a=>{const pm={};if(a.t.trim())pm.text=a.t.trim().slice(0,55);const e=parseEmoji(a.e);if(e)pm.emoji=e;return{poll_media:pm}}),duration:pollState.dur,allow_multiselect:!!pollState.multi,layout_type:1};
}

/* send options: tts, silent, no previews, mentions, threads */
const defaultOpts=()=>({tts:false,silent:false,noemb:false,every:true,roles:true,users:true,tid:'',tname:'',tags:''});
let opts=Object.assign(defaultOpts(),store.opts||{});
const OPTMAP={o_tts:'tts',o_silent:'silent',o_noemb:'noemb',o_m_every:'every',o_m_roles:'roles',o_m_users:'users',o_tid:'tid',o_tname:'tname',o_tags:'tags'};
const threadId=x=>{const m=(x||'').match(/(\d{15,})\s*$/);return m?m[1]:(x||'').trim()};
function optsToForm(){for(const id in OPTMAP){const x=$(id),k=OPTMAP[id];if(x.type==='checkbox')x.checked=!!opts[k];else x.value=opts[k]||''}}
function formToOpts(){
  for(const id in OPTMAP){const x=$(id),k=OPTMAP[id];opts[k]=x.type==='checkbox'?x.checked:x.value.trim()}
  store.opts={every:opts.every,roles:opts.roles,users:opts.users,tid:opts.tid,tname:opts.tname,tags:opts.tags};save();renderChips();
}
function renderChips(){
  const box=$('chips');box.innerHTML='';
  // Handle feature removal at the chips container so clicks remain reliable
  // when the chips are re-rendered or the editor panels are moved on mobile.
  if(!box.dataset.removeHandler){
    box.addEventListener('click',e=>{
      const remove=e.target.closest('[data-remove-feature]');
      if(!remove||!box.contains(remove))return;
      e.preventDefault();e.stopPropagation();
      disableFeature(remove.getAttribute('data-remove-feature'));
    },true);
    box.dataset.removeHandler='1';
  }
  // Keep active-feature chips visible even while their editor is open.
  const feat=(k,label)=>{if(featOn(k)){
    const edit=el('span',{text:label,title:'Edit',onclick:()=>showPanel(k)});
    const remove=el('button',{type:'button',text:'\u00d7',title:'Remove '+label,'data-remove-feature':k});
    box.append(el('span',{class:'chip2 clk'},edit,remove));
  }};
  const ne=embedsState.map(embedFromState).filter(Boolean).length;
  feat('emb','Embed'+(ne>1?' \u00d7'+ne:''));feat('btn','Buttons');feat('poll','Poll');
  const add=(t,clear)=>box.append(el('span',{class:'chip2'},t,el('button',{text:'\u00d7',title:'Remove',onclick:()=>{clear();optsToForm();formToOpts()}})));
  if(opts.tname)add('New forum post: '+opts.tname,()=>{opts.tname='';opts.tags=''});
  else if(opts.tid)add('Thread '+threadId(opts.tid),()=>{opts.tid=''});
  if(opts.tts)add('Text-to-speech',()=>{opts.tts=false});
  if(opts.silent)add('Silent',()=>{opts.silent=false});
  if(opts.noemb)add('No link previews',()=>{opts.noemb=false});
  if(!(opts.every&&opts.roles&&opts.users))add('Limited mentions',()=>{opts.every=opts.roles=opts.users=true});
  box.hidden=!box.children.length;
}
$('optpanel').addEventListener('input',formToOpts);$('optpanel').addEventListener('change',formToOpts);
function buildPayload(m){
  const p={content:m.content};
  if(m.name)p.username=m.name;
  if(store.avatars[store.av])p.avatar_url=store.avatars[store.av];
  if(m.embeds&&m.embeds.length)p.embeds=m.embeds;
  if(m.components&&m.components.length)p.components=m.components;
  if(m.poll)p.poll=m.poll;
  if(opts.tts)p.tts=true;
  let fl=0;if(opts.silent)fl|=4096;if(opts.noemb)fl|=4;if(fl)p.flags=fl;
  if(!(opts.every&&opts.roles&&opts.users))p.allowed_mentions={parse:[opts.every?'everyone':null,opts.roles?'roles':null,opts.users?'users':null].filter(Boolean)};
  if(opts.tname){p.thread_name=opts.tname;const tags=(opts.tags||'').split(/[\s,]+/).filter(Boolean);if(tags.length)p.applied_tags=tags}
  return p;
}
function buildQuery(m){
  const q=['wait=true'];
  if(opts.tid&&!opts.tname)q.push('thread_id='+encodeURIComponent(threadId(opts.tid)));
  if(m.components&&m.components.length)q.push('with_components=true');
  return '?'+q.join('&');
}

/* panels */
const PANELS={emb:{el:'embpanel',btn:'membed',on:'Hide embed editor',off:'Add embed',edit:'Edit embeds'},btn:{el:'btnpanel',btn:'mbtns',on:'Hide buttons',off:'Add buttons',edit:'Edit buttons'},poll:{el:'pollpanel',btn:'mpoll',on:'Hide poll',off:'Create poll',edit:'Edit poll'},opt:{el:'optpanel',btn:'mopts',on:'Hide send options',off:'Send options',edit:'Send options'}};
const markBar=()=>Object.keys(PANELS).forEach(k=>{const button=document.querySelector(`#tbar [data-go="${PANELS[k].btn}"]`);if(button)button.classList.toggle('on',openPanelKey===k||featOn(k))});
let openPanelKey=null;
let editorSnapshot=null;
const featOn=k=>k==='emb'?embedOn:k==='btn'?btnOn:k==='poll'?pollOn:false;
function captureEditorSnapshot(){
  if(openPanelKey==='emb'&&embedOn)formToState();
  if(openPanelKey==='opt')formToOpts();
  return structuredClone({embedsState,embIdx,btnState,pollState,embedOn,btnOn,pollOn,opts});
}
function restoreEditorSnapshot(){
  if(!editorSnapshot)return;
  ({embedsState,embIdx,btnState,pollState,embedOn,btnOn,pollOn,opts}=structuredClone(editorSnapshot));
  stateToForm();renderEmbTabs();renderBtnRows();renderPollForm();optsToForm();formToOpts();
  editorSnapshot=null;
}
function labelPanels(){markBar();Object.keys(PANELS).forEach(k=>{const P=PANELS[k],title=$(P.btn).querySelector('b');if(title)title.textContent=openPanelKey===k?P.on:(featOn(k)?P.edit:P.off)})}
const MOBILE_EDITOR_TITLES={emb:'Create embed',btn:'Link buttons',poll:'Create poll',opt:'Message options'};
function isMobileEditor(){return window.matchMedia('(max-width:700px)').matches}
const pickerHome=$('picker').parentElement;
const pickerHomeNext=$('picker').nextSibling;
function restoreEditorPanels(){
  Object.keys(PANELS).forEach(k=>{const panel=$(PANELS[k].el);if(panel.parentElement===$('mobileEditorContent'))document.querySelector('footer').insertBefore(panel,$('chips'));});
  // The picker must leave the mobile editor's stacking context before that
  // full-screen layer closes, otherwise its visible area still cannot receive taps.
  if($('picker').parentElement===$('mobileEditor')){
    if(pickerHomeNext&&pickerHomeNext.parentElement===pickerHome)pickerHome.insertBefore($('picker'),pickerHomeNext);
    else pickerHome.append($('picker'));
  }
  $('mobileEditor').classList.remove('open');$('mobileEditor').setAttribute('aria-hidden','true');
}
function showPanel(k){
  if(isMobileEditor())editorSnapshot=captureEditorSnapshot();
  if(isMobileEditor()){
    Object.keys(PANELS).forEach(j=>{const panel=$(PANELS[j].el);panel.classList.remove('open');$('mobileEditorContent').append(panel)});
    $('mobileEditor').append($('picker'));
    $('mobileEditorTitle').textContent=MOBILE_EDITOR_TITLES[k];$('mobileEditor').classList.add('open');$('mobileEditor').setAttribute('aria-hidden','false');
  } else restoreEditorPanels();
  Object.keys(PANELS).forEach(j=>$(PANELS[j].el).classList.toggle('open',j===k));
  if(k==='emb'){embedOn=true;renderEmbTabs();if(!$('fields').children.length)addField()}
  if(k==='btn'){btnOn=true;renderBtnRows()}
  if(k==='poll'){pollOn=true;renderPollForm()}
  if(k==='opt')optsToForm();
  openPanelKey=k;labelPanels();renderChips();updatePreview();
  if(isMobileEditor())$('mobileEditorContent').scrollTop=0;
}
function hidePanels(cancel=false){
  if(cancel)restoreEditorSnapshot();else editorSnapshot=null;
  Object.keys(PANELS).forEach(j=>$(PANELS[j].el).classList.remove('open'));
  restoreEditorPanels();openPanelKey=null;labelPanels();renderChips();updatePreview();
}
$('mobileEditorBack').onclick=()=>hidePanels(true);
$('mobileEditorDone').onclick=()=>hidePanels(false);
function disableFeature(k){
  if(k==='emb'){embedsState=[newEmbed()];embIdx=0;stateToForm();embedOn=false}
  if(k==='btn'){btnState=[newBtn()];renderBtnRows();btnOn=false}
  if(k==='poll'){pollState=newPoll();renderPollForm();pollOn=false}
  if(openPanelKey===k){$(PANELS[k].el).classList.remove('open');restoreEditorPanels();openPanelKey=null}
  labelPanels();renderChips();updatePreview();
}
Object.keys(PANELS).forEach(k=>{$(PANELS[k].btn).onclick=()=>{closePops();openPanelKey===k?hidePanels(false):showPanel(k)}});
function resetCompose(){
  disableFeature('emb');disableFeature('btn');disableFeature('poll');hidePanels();
  opts.tts=opts.silent=opts.noemb=false;optsToForm();formToOpts();
}

