/* ---------- + menu, files ---------- */
let kbEl=null;
function closePops(keep){
  ['plusmenu','picker','plusbackdrop'].forEach(i=>$(i).classList.remove('open'));
  if(!keep)pickerSlotTarget=null;
  $('plus').setAttribute('aria-expanded','false');
  $('emojibtn').innerHTML=SV.mood;$('picker').classList.remove('full');$('picker').style.height='';$('picker').style.transition='';pkExpanded=false;
  document.querySelectorAll('.etarget').forEach(x=>x.classList.remove('etarget'));
  if(!keep&&kbEl){kbEl.setAttribute('inputmode','text');kbEl=null}
}
$('plus').onclick=e=>{
  e.stopPropagation();
  const o=$('plusmenu').classList.contains('open');
  closePops();
  if(!o){
    if(isTouch())hideKb(msg);
    $('plusmenu').classList.add('open');
    $('plusbackdrop').classList.add('open');
    $('plus').setAttribute('aria-expanded','true');
  }
};

$('plusbackdrop').onclick=closePops;
$('mfile').onclick=()=>{closePops();$('filein').click()};
document.addEventListener('click',e=>{
  if(e.target.closest('.pop'))return;
  const k=kbEl,same=!!k&&(k===e.target||k.contains(e.target));
  closePops();
  if(k){if(same)keepFocusEl(k);else k.blur()}
});
$('filein').onchange=e=>{addFiles(e.target.files);e.target.value=''};
function addFiles(list){for(const f of list)pending.push(f);renderFiles()}
function renderFiles(){
  const box=$('files');box.innerHTML='';
  pending.forEach((f,i)=>{
    const c=el('div',{class:'chip'});if(f.type.startsWith('image/'))c.append(el('img',{src:URL.createObjectURL(f),alt:''}));
    c.append(el('div',{text:f.name}),el('button',{type:'button',class:'x','data-remove-index':String(i),text:'\u00d7',title:'Remove attachment'}));box.append(c);
  });
  updatePreview();
}
$('files').addEventListener('click',e=>{
  const b=e.target instanceof Element?e.target.closest('button[data-remove-index]'):null;
  if(!b||!$('files').contains(b))return;
  e.preventDefault();e.stopImmediatePropagation();
  const i=Number(b.dataset.removeIndex);
  if(!Number.isInteger(i)||i<0||i>=pending.length)return;
  pending.splice(i,1);
  renderFiles();
},true);
const dz=$('mainpane');
['dragover','dragenter'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('drop')}));
['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('drop')}));
dz.addEventListener('drop',e=>addFiles(e.dataTransfer.files));
const convertShortcodes=t=>t.replace(/<a?:\w+:\d+>|:(\w{2,}):/g,(m,n)=>{if(!n)return m;const e=allCustom().find(x=>x.name===n);return e?emojiCode(e):m});
$('message').addEventListener('paste',e=>{e.preventDefault();if(e.clipboardData.files.length)addFiles(e.clipboardData.files);else insertText(convertShortcodes(e.clipboardData.getData('text/plain')))});
function serializeNode(root){
  let out='';
  const walk=n=>n.childNodes.forEach(c=>{
    if(c.nodeType===3)out+=c.nodeValue;
    else if(c.nodeType===1&&c.hasAttribute('data-mention-token'))out+=c.dataset.mentionToken;
    else if(c.nodeName==='IMG')out+=c.dataset.code||c.alt||'';
    else if(c.nodeName==='BR')out+='\n';
    else{if(/^(DIV|P|BLOCKQUOTE|PRE)$/.test(c.nodeName)&&out&&!out.endsWith('\n'))out+='\n';walk(c)}
  });
  walk(root);return out;
}
function copyOut(e,cut){
  const sel=getSelection();if(!sel.rangeCount||sel.isCollapsed)return;
  const r=sel.getRangeAt(0),c=r.commonAncestorContainer,host=c.nodeType===1?c:c.parentNode;
  if(!host||!host.closest||!host.closest('#feed,#message'))return;
  const holder=document.createElement('div');holder.append(r.cloneContents());
  e.clipboardData.setData('text/plain',serializeNode(holder));e.preventDefault();
  if(cut&&host.closest('#message')){sel.deleteFromDocument();updatePreview()}
}
document.addEventListener('copy',e=>copyOut(e,false));
document.addEventListener('cut',e=>copyOut(e,true));


/* ---------- emoji picker ---------- */
const msg=$('message');
function grow(){}
function fragFromText(t){
  const f=document.createDocumentFragment(),re=/<(a?):(\w+):(\d+)>|<@!?([0-9]+)>|<@&([0-9]+)>|<#([0-9]+)>/g;let last=0,m;
  while((m=re.exec(t))){if(m.index>last)f.append(t.slice(last,m.index));
    if(m[3]){
      const id=m[3],name=m[2],animated=!!m[1],code=m[0];
      const img=el('img',{class:'emoji',src:emojiSrc(id,animated,32),alt:':'+name+':',title:':'+name+':','data-code':code,draggable:'false'});
      img.dataset.emojiId=id;img.dataset.animated=animated?'1':'0';img.dataset.emojiSize='32';
      img.onerror=()=>{if(animated&&store.anim&&img.dataset.fb!=='1'){img.dataset.fb='1';img.src=emojiStaticSrc(id,32)}else img.replaceWith(document.createTextNode(':'+name+':'))};
      f.append(img);
    }else{
      const type=m[4]?'user':m[5]?'role':'channel',id=m[4]||m[5]||m[6];
      const resolved=typeof getChatMentionDisplay==='function'?getChatMentionDisplay(type,id):null;
      if(!resolved){f.append(m[0]);last=re.lastIndex;continue}
      const span=el('span',{class:'mention composer-mention',text:resolved.text||m[0]});
      span.dataset.mentionToken=m[0];span.contentEditable='false';
      if(resolved.color)span.style.color=resolved.color;
      if(resolved.avatar)span.prepend(el('img',{class:'mention-avatar',src:resolved.avatar,alt:'',loading:'lazy'}));
      if(resolved.title)span.title=resolved.title;
      f.append(span);
    }
    last=re.lastIndex}
  if(last<t.length)f.append(t.slice(last));return f;
}
function getText(){
  let out='';
  const walk=n=>n.childNodes.forEach(c=>{
    if(c.nodeType===3)out+=c.nodeValue;
    else if(c.nodeType===1&&c.hasAttribute('data-mention-token'))out+=c.dataset.mentionToken;
    else if(c.nodeName==='IMG')out+=c.dataset.code||'';
    else if(c.nodeName==='BR')out+='\n';
    else{if((c.nodeName==='DIV'||c.nodeName==='P')&&out&&!out.endsWith('\n'))out+='\n';
      if(c.childNodes.length===1&&c.firstChild.nodeName==='BR')out+='\n';else walk(c)}
  });
  walk(msg);return out;
}
let lastRange=null;
document.addEventListener('selectionchange',()=>{const s=getSelection();if(s.rangeCount&&msg.contains(s.anchorNode)){lastRange=s.getRangeAt(0).cloneRange();acUpdate()}else acClose()});
const allCustom=()=>groups.flatMap(g=>g.emojis.map(e=>({k:'c',...e,guild:g.name})));
let acItems=[],acIdx=0,acRange=null,acQ='';
const acClose=()=>{$('ac').classList.remove('open');acItems=[]};
function acRender(){
  const box=$('ac');box.innerHTML='';box.append(el('div',{class:'ach',text:'EMOJI MATCHING :'+acQ}));
  acItems.forEach((it,i)=>{
    const row=el('div',{class:'aci'+(i===acIdx?' on':'')},el('img',{src:thumbUrl(it),alt:''}),el('span',{text:':'+it.name+':'}),el('small',{text:it.guild}));
    row.onmousedown=e=>{e.preventDefault();acPick(it)};
    row.onmouseenter=()=>{acIdx=i;box.querySelectorAll('.aci').forEach((r,j)=>r.classList.toggle('on',j===i))};
    box.append(row);
  });
  box.classList.add('open');
}
function acUpdate(){
  const sel=getSelection();
  if(!sel.rangeCount||!sel.isCollapsed||sel.anchorNode.nodeType!==3||!msg.contains(sel.anchorNode)){acClose();return}
  const node=sel.anchorNode,off=sel.anchorOffset,m=/(?:^|\s):(\w{2,})$/.exec(node.nodeValue.slice(0,off));
  if(!m){acClose();return}
  const q=m[1].toLowerCase(),all=allCustom();
  const items=[...all.filter(e=>e.name.toLowerCase().startsWith(q)),...all.filter(e=>!e.name.toLowerCase().startsWith(q)&&e.name.toLowerCase().includes(q))].slice(0,10);
  if(!items.length){acClose();return}
  if(acQ!==m[1])acIdx=0;
  acQ=m[1];acItems=items;acIdx=Math.min(acIdx,items.length-1);acRange={node,start:off-m[1].length-1,end:off};acRender();
}
function acPick(it){
  if(!it||!acRange)return;
  const r=document.createRange();r.setStart(acRange.node,acRange.start);r.setEnd(acRange.node,acRange.end);r.deleteContents();
  const sel=getSelection();sel.removeAllRanges();sel.addRange(r);acClose();
  insertText(emojiCode(it)+' ');
}
$('picker').addEventListener('mousedown',e=>{if(e.target.id!=='search')e.preventDefault()});
msg.addEventListener('input',()=>{grow();updatePreview()});
let emojiTarget=null,activeField=null,pickerSlotTarget=null;
function insertIntoField(f,t){
  const s=f.selectionStart??f.value.length,e=f.selectionEnd??s;
  f.value=f.value.slice(0,s)+t+f.value.slice(e);
  const pos=s+t.length;try{f.setSelectionRange(pos,pos)}catch(_){}
  f.dispatchEvent(new Event('input',{bubbles:true}));
  if(!isTouch()){try{f.focus({preventScroll:true});f.setSelectionRange(pos,pos)}catch(_){}}
}
function insertText(t){
  const target=pickerSlotTarget||(emojiTarget&&emojiTarget.apply?emojiTarget:null);
  if(target&&target.apply){
    emojiTarget=null;pickerSlotTarget=null;
    target.apply(t.trim());closePops();return;
  }
  if(emojiTarget&&emojiTarget.isConnected){insertIntoField(emojiTarget,t);return}
  const frag=fragFromText(t),last=frag.lastChild;if(!last)return;
  const sel=getSelection(),touch=isTouch();let r,fromSel=false;
  if(sel.rangeCount&&msg.contains(sel.anchorNode)){r=sel.getRangeAt(0).cloneRange();fromSel=true}
  else if(lastRange&&msg.contains(lastRange.startContainer))r=lastRange.cloneRange();
  else{r=document.createRange();r.selectNodeContents(msg);r.collapse(false)}
  const useSel=!touch||(fromSel&&document.activeElement===msg);
  if(useSel){msg.focus();sel.removeAllRanges();sel.addRange(r)}
  r.deleteContents();r.insertNode(frag);r.setStartAfter(last);r.collapse(true);
  if(useSel){sel.removeAllRanges();sel.addRange(r)}
  lastRange=r.cloneRange();
  if(r.startContainer===msg&&r.startOffset>=msg.childNodes.length)msg.scrollTop=msg.scrollHeight;
  updatePreview();
}
let pf='all',ptab='emoji';
const stickerUrl=(st,size)=>`https://cdn.discordapp.com/stickers/${st.id}.${st.fmt===4?'gif':'png'}?size=${size}`;
async function addSticker(st){
  const tries=st.fmt===4?[['cdn.discordapp.com','gif']]:st.fmt===2?[['media.discordapp.net','gif'],['cdn.discordapp.com','png']]:[['cdn.discordapp.com','png']];
  for(const [host,ext] of tries){
    try{
      const r=await fetch(`https://${host}/stickers/${st.id}.${ext}?size=160`);if(!r.ok)continue;
      const buf=await r.arrayBuffer(),h=new Uint8Array(buf.slice(0,4));
      const isGif=h[0]===0x47&&h[1]===0x49&&h[2]===0x46,real=isGif?'gif':'png';
      if(ext==='gif'&&!isGif)continue;
      pending.push(new File([buf],(st.name||'sticker').replace(/[^\w-]+/g,'_')+'.'+real,{type:'image/'+real}));
      renderFiles();return;
    }catch(e){}
  }
  insertText(stickerUrl(st,160)+' ');setPreview({k:'t',text:'Could not download the sticker, so its link was added instead.'});
}
function renderStickers(){
  const q=$('search').value.trim().toLowerCase(),grid=$('grid'),rail=$('prail'),keep=grid.scrollTop;
  grid.innerHTML='';rail.innerHTML='';
  pio=new IntersectionObserver(es=>es.forEach(en=>{if(en.isIntersecting){const i=en.target;i.src=i.dataset.src;pio.unobserve(i)}}),{root:grid,rootMargin:'120px'});
  const els=[],btns=[];let lottie=0;
  groups.forEach(g=>{
    const all=g.stickers||[];lottie+=all.filter(x=>x.fmt===3).length;
    const items=all.filter(x=>x.fmt!==3&&(!q||x.name.toLowerCase().includes(q)));
    if(!items.length)return;
    const sec=el('div',{}),h=el('div',{class:'gh'});if(g.icon)h.append(el('img',{src:g.icon,alt:''}));h.append(g.name);sec.append(h);
    const box=el('div',{class:'sg'});
    items.forEach(st=>{const im=el('img',{'data-src':stickerUrl(st,96),alt:'',decoding:'async'});pio.observe(im);
      im.onclick=e=>{addSticker(st);if(!e.shiftKey&&!isTouch())closePops()};
      im.onmouseenter=()=>setPreview({k:'s',id:st.id,fmt:st.fmt,name:st.name,guild:g.name});box.append(im)});
    sec.append(box);grid.append(sec);els.push(sec);
    const b=el('button',{title:g.name,class:g.icon?'':'letter'});if(g.icon)b.append(el('img',{src:g.icon,alt:''}));else b.textContent=g.name.trim().charAt(0).toUpperCase();
    b.onclick=()=>{grid.scrollTop=sec.offsetTop};rail.append(b);btns.push(b);
  });
  if(!els.length)grid.append(el('p',{class:'hint',style:'padding:14px 4px',text:q?'No stickers found.':'No stickers loaded yet. Open Settings and press "Load server emoji and stickers".'}));
  if(lottie)grid.append(el('p',{class:'hint',style:'padding:8px 4px',text:lottie+' animated (Lottie) sticker'+(lottie>1?'s are':' is')+' hidden because webhooks cannot send them.'}));
  if(els.length)grid.append(el('p',{class:'hint',style:'padding:8px 4px',text:'Discord does not let webhooks send real stickers, so a sticker is attached to your message as an image.'}));
  grid.scrollTop=keep;
  grid.onscroll=()=>{let a=0;els.forEach((x,i)=>{if(x.offsetTop<=grid.scrollTop+12)a=i});btns.forEach((b,i)=>b.classList.toggle('on',i===a))};
  grid.onscroll();
}
document.querySelectorAll('#seg button').forEach(b=>b.onclick=()=>{
  ptab=b.dataset.t;document.querySelectorAll('#seg button').forEach(x=>x.classList.toggle('on',x===b));
  $('search').placeholder=ptab==='stickers'?'Find the perfect sticker':'Find the perfect emoji';$('search').value='';renderPicker();
});
function setPreview(it){
  const p=$('pprev');p.innerHTML='';
  if(!it){p.append(el('span',{class:'big',text:'\u{1F642}'}),el('span',{text:'Pick an emoji (hold Shift to keep this open)'}));return}
  if(it.k==='t'){p.textContent=it.text;return}
  if(it.k==='s'){p.append(el('img',{src:stickerUrl(it,64),alt:''}),el('b',{text:it.name}),it.guild?el('span',{text:it.guild}):'');return}
  if(it.k==='c')p.append(el('img',{src:store.anim&&it.animated?emojiUrl(it,64):staticEmojiUrl(it,64),alt:''}),el('b',{text:':'+it.name+':'}),it.guild?el('span',{text:it.guild}):'');
  else p.append(el('span',{class:'big',text:it.c}),it.n?el('b',{text:':'+it.n.replace(/ /g,'_')+':'}):'');
}
function pick(it,e){
  insertText(it.k==='u'?it.c:emojiCode(it)+' ');
  const key=x=>x.k==='u'?'u'+x.c:'c'+x.id;
  const mini=it.k==='u'?{k:'u',c:it.c}:{k:'c',id:it.id,name:it.name,animated:it.animated,guild:it.guild};
  const rec=[mini,...store.recent.filter(x=>key(x)!==key(mini))].slice(0,24);store.recent=rec;save();
  if(!e.shiftKey&&!isTouch())closePops();
}
function renderTones(){
  const t=$('tones'),cur=store.tone||0;t.innerHTML='';
  $('tonebtn').textContent='\u{1F44F}'+tones[cur];
  tones.forEach((tn,i)=>{const b=el('button',{class:cur===i?'on':'',title:i?'Skin tone '+i:'Default'});b.textContent='\u{1F44F}'+tn;b.onclick=e=>{e.stopPropagation();store.tone=i;save();t.classList.remove('open');renderTones();renderPicker()};t.append(b)});
}
$('tonebtn').onclick=e=>{e.stopPropagation();$('tones').classList.toggle('open')};
let pio=null;
let pkSig='',groupsVer=0,pkScrolling=false,pkScrollT=null,sio=null,toneMenuFor=null;
const imgCache=(()=>{
  let dbp=null;const mem=new Map();
  const open=()=>dbp||(dbp=new Promise(res=>{try{const r=indexedDB.open('wh_img',1);r.onupgradeneeded=()=>r.result.createObjectStore('i');r.onsuccess=()=>res(r.result);r.onerror=()=>res(null)}catch(e){res(null)}}));
  const idb=(mode,fn)=>open().then(db=>db?new Promise(res=>{try{const rq=fn(db.transaction('i',mode).objectStore('i'));rq.onsuccess=()=>res(rq.result);rq.onerror=()=>res(null)}catch(e){res(null)}}):null);
  async function url(u){
    if(mem.has(u))return mem.get(u);
    const blob=await idb('readonly',s=>s.get(u));
    if(blob){const o=URL.createObjectURL(blob);mem.set(u,o);return o}
    try{const r=await fetch(u);if(!r.ok)throw 0;const b=await r.blob();idb('readwrite',s=>s.put(b,u));const o=URL.createObjectURL(b);mem.set(u,o);return o}
    catch(e){return u}
  }
  return{url,clear:()=>idb('readwrite',s=>s.clear()).then(()=>mem.clear())};
})();
function loadImg(i){const u=i.dataset.src;if(!u)return;if(i.dataset.raw){i.src=u;return}imgCache.url(u).then(x=>{i.src=x})}
function refreshEmojiPlayback(){
  document.querySelectorAll('img.emoji[data-code]').forEach(img=>{
    const m=/^<(a?):(\w+):(\d+)>$/.exec(img.dataset.code||'');if(!m)return;
    const size=img.classList.contains('jumbo')?64:32;
    img.dataset.fb='';img.src=emojiSrc(m[3],!!m[1],size);
  });
  renderPicker();
}
function hideToneMenu(){const m=$('tonemenu');m.classList.remove('open');toneMenuFor=null}
function showToneMenu(cell,it){
  if(toneMenuFor===cell)return;toneMenuFor=cell;
  const m=$('tonemenu');m.innerHTML='';
  tones.forEach((t,i)=>{const v=withTone(it.b,t),b=el('button',{class:(store.tone||0)===i?'on':''});b.textContent=v;b.onclick=e=>{e.stopPropagation();hideToneMenu();pick({k:'u',c:v,b:it.b,n:it.n},e)};m.append(b)});
  m.classList.add('open');
  const pr=$('picker').getBoundingClientRect(),cr=cell.getBoundingClientRect(),w=m.offsetWidth;
  let left=cr.left-pr.left+cr.width/2-w/2;left=Math.max(6,Math.min(pr.width-w-6,left));
  let top=cr.top-pr.top-m.offsetHeight-6;if(top<6)top=cr.bottom-pr.top+6;
  m.style.left=left+'px';m.style.top=top+'px';
}
function bindToneMenu(n,it){
  let t=null;
  n.addEventListener('touchstart',()=>{t=setTimeout(()=>{t=null;n._lp=true;showToneMenu(n,it)},420)},{passive:true});
  ['touchend','touchmove','touchcancel'].forEach(ev=>n.addEventListener(ev,()=>{if(t){clearTimeout(t);t=null}},{passive:true}));
  n.addEventListener('contextmenu',e=>{e.preventDefault();n._lp=false;showToneMenu(n,it)});
}
function staticEmojiUrl(it,size=32){return `https://cdn.discordapp.com/emojis/${it.id}.webp?size=${size}&animated=false`}
function makeCell(it){
  let n;
  if(it.k==='u'){n=el('span',{text:it.c});if(it.b&&toneBase(it.b))bindToneMenu(n,it)}
  else{
    n=el('img',{alt:'',decoding:'async',class:it.animated?'anim':''});
    const live=!!(store.anim&&it.animated),fallback=staticEmojiUrl(it,32);
    n.dataset.src=live?emojiUrl(it,32):fallback;
    n.dataset.fb=fallback;
    if(live)n.dataset.raw='1';
    n.onload=()=>n.classList.add('ld');
    n.onerror=()=>{
      if(n.dataset.fallbackTried)return;
      n.dataset.fallbackTried='1';
      if(live&&n.src!==fallback){n.dataset.raw='1';n.src=fallback}
    };
    pio.observe(n);
  }
  n.onclick=e=>{if(n._lp){n._lp=false;return}hideToneMenu();$('tones').classList.remove('open');pick(it,e)};
  n.onmouseenter=()=>{if(!pkScrolling)setPreview(it)};
  return n;
}
function fillBox(box){
  const frag=document.createDocumentFragment();box._sc.items.forEach(it=>frag.append(makeCell(it)));
  box.style.minHeight='';box.append(frag);
}
function renderPicker(){
  if(!$('picker').classList.contains('open'))return;
  if(ptab==='stickers'){pkSig='';if(pio)pio.disconnect();renderStickers();return}
  const q=$('search').value.trim().toLowerCase(),grid=$('grid'),rail=$('prail');
  const sig=[ptab,q,store.tone||0,store.anim?1:0,groupsVer,store.recent.map(r=>r.k==='u'?r.c:r.id).join(',')].join('|');
  if(sig===pkSig&&grid.children.length)return;
  pkSig=sig;const keep=grid.scrollTop;
  if(pio)pio.disconnect();if(sio)sio.disconnect();
  grid.innerHTML='';rail.innerHTML='';hideToneMenu();
  pio=new IntersectionObserver(es=>es.forEach(en=>{if(en.isIntersecting){pio.unobserve(en.target);loadImg(en.target)}}),{root:grid,rootMargin:'160px'});
  sio=new IntersectionObserver(es=>es.forEach(en=>{if(en.isIntersecting){sio.unobserve(en.target);fillBox(en.target)}}),{root:grid,rootMargin:'700px'});
  const tone=tones[store.tone||0],secs=[];
  if(!q&&store.recent.length)secs.push({name:'Frequently Used',svg:'clock',items:store.recent.slice()});
  groups.forEach(g=>{
    let items=g.emojis.filter(e=>!q||e.name.toLowerCase().includes(q)).map(e=>({k:'c',...e,guild:g.name}));
    items=[...items.filter(e=>!e.animated),...items.filter(e=>e.animated)];
    if(items.length||q)secs.push({name:g.name,icon:g.icon,letter:g.name.trim().charAt(0).toUpperCase(),items,srv:true});
  });
  loadUni().forEach(c=>{
    const whole=q&&c.name.toLowerCase().includes(q),list=(!q||whole)?c.list:c.list.filter(x=>x.n.includes(q));
    if(list.length)secs.push({name:c.name,ic:c.ic,svg:c.name==='People'?'mood':null,kind:'u',items:list.map(x=>({k:'u',c:withTone(x.c,tone),b:x.c,n:x.n}))});
  });
  const els=[],btns=[];let sepDone=false;
  const phone=innerWidth<=700,gw=Math.max(0,grid.clientWidth-(phone?24:8)),cw=phone?44:40,cols=Math.max(1,Math.floor(gw/cw)),chh=phone?gw/cols:40;
  secs.forEach(sc=>{
    if(!sepDone&&sc.kind==='u'&&btns.length){rail.append(el('hr'));sepDone=true}
    const sec=el('div',{}),h=el('div',{class:'gh'}),arrow=icon('down');h.append(arrow);if(sc.icon)h.append(el('img',{src:sc.icon,alt:''}));h.append(sc.name);sec.append(h);
    const box=el('div',{class:'eg'});box._sc=sc;box.style.minHeight=Math.ceil(sc.items.length/cols)*chh+'px';if(!sc.items.length)box.append(el('p',{class:'hint',style:'padding:8px 4px',text:'No matching emoji in this server.'}));
    h.onclick=()=>{box.hidden=!box.hidden;arrow.innerHTML=box.hidden?SV.right:SV.down};
    sec.append(box);grid.append(sec);els.push(sec);sio.observe(box);
    const b=el('button',{title:sc.name,class:sc.srv?(sc.icon?'':'letter'):'cat'});
    if(sc.icon)b.append(el('img',{src:sc.icon,alt:''}));else if(sc.svg)b.innerHTML=SV[sc.svg];else b.textContent=sc.ic||sc.letter||'?';
    b.onclick=()=>{if(isTouch()||innerWidth<=700)$('search').blur();grid.scrollTo({top:sec.offsetTop,behavior:'smooth'})};
    rail.append(b);btns.push(b);
  });
  if(!secs.length)grid.append(el('p',{class:'hint',style:'padding:14px 4px',text:q?'No emoji found.':'Nothing here yet. Load server emoji from Settings.'}));
  grid.scrollTop=keep;
  grid.onscroll=()=>{let a=0;els.forEach((s,i)=>{if(s.offsetTop<=grid.scrollTop+12)a=i});btns.forEach((b,i)=>b.classList.toggle('on',i===a))};
  grid.onscroll();
}
$('grid').addEventListener('scroll',()=>{pkScrolling=true;hideToneMenu();clearTimeout(pkScrollT);pkScrollT=setTimeout(()=>{pkScrolling=false},160)},{passive:true});
$('picker').addEventListener('click',e=>{if(!e.target.closest('#tonemenu')&&!e.target._lp)hideToneMenu()},true);
$('picker').addEventListener('touchstart',e=>{if(innerWidth<=700&&!e.target.closest('.sbox'))$('search').blur()},{passive:true});
let sTimer;$('search').oninput=()=>{clearTimeout(sTimer);sTimer=setTimeout(renderPicker,150)};
function caretRange(){
  const sel=getSelection();
  if(sel.rangeCount&&msg.contains(sel.anchorNode))return sel.getRangeAt(0).cloneRange();
  if(lastRange&&msg.contains(lastRange.startContainer))return lastRange.cloneRange();
  const r=document.createRange();r.selectNodeContents(msg);r.collapse(false);return r;
}
function keepFocus(){
  const r=caretRange();msg.blur();msg.focus({preventScroll:true});
  const sel=getSelection();sel.removeAllRanges();sel.addRange(r);lastRange=r.cloneRange();
}
function keepFocusEl(x){
  if(x===msg){keepFocus();return}
  const a=x.selectionStart,b=x.selectionEnd;x.blur();x.focus({preventScroll:true});try{x.setSelectionRange(a,b)}catch(_){}
}
let kbSelection=null;
function hideKb(x){
  if(!isTouch()||!x)return;
  kbEl=x;
  if(x===msg){lastRange=caretRange().cloneRange()}
  else if(typeof x.selectionStart==='number')kbSelection={start:x.selectionStart,end:x.selectionEnd};
  x.setAttribute('inputmode','none');
  x.blur();
}
function showKb(){
  if(!kbEl)return;
  const x=kbEl;kbEl=null;x.setAttribute('inputmode','text');
  x.focus({preventScroll:true});
  if(x===msg&&lastRange&&msg.contains(lastRange.startContainer)){
    const sel=getSelection();sel.removeAllRanges();sel.addRange(lastRange);
  }else if(kbSelection&&typeof x.setSelectionRange==='function'){
    try{x.setSelectionRange(kbSelection.start,kbSelection.end)}catch(_){}
  }
  kbSelection=null;
}
const FIELD_SEL='#embpanel input[type=text],#embpanel textarea,.xpanel input[type=text],.xpanel textarea';
document.addEventListener('focusin',e=>{
  const t=e.target;
  if(t.matches&&t.matches(FIELD_SEL))activeField=t;
  else if(t===msg||(t.closest&&t.closest('#message')))activeField=null;
});
function togglePicker(force){
  const o=$('picker').classList.contains('open'),phone=innerWidth<=700,slot=!!(emojiTarget&&emojiTarget.apply);closePops(true);
  if(!o||force){
    $('picker').classList.add('open');
    if(phone){pkExpanded=false;pkApply(pkMin(),false)}
    if(phone&&!slot)$('emojibtn').innerHTML=SV.keyboard;
    if(emojiTarget&&!slot&&emojiTarget.classList)emojiTarget.classList.add('etarget');
    if(isTouch()){
      if(!emojiTarget)hideKb(msg);
      else if(slot){if(kbEl){kbEl.setAttribute('inputmode','text');kbEl=null}const a=document.activeElement;if(a&&a.blur)a.blur()}
      else hideKb(emojiTarget);
    }
    setPreview(null);renderPicker();
    if(!isTouch())$('search').focus();
  }else if(isTouch()){
    if(kbEl)showKb();else if(!slot)(emojiTarget||msg).focus();
  }
}
$('emojibtn').onclick=e=>{e.stopPropagation();emojiTarget=(activeField&&activeField.isConnected&&activeField.offsetParent)?activeField:null;togglePicker(false)};
msg.addEventListener('focus',()=>{emojiTarget=null});
let pkExpanded=false;
const pkVh=()=>document.documentElement.clientHeight||window.innerHeight;
const pkMin=()=>Math.round(pkVh()*.52),pkMax=()=>Math.round(pkVh()*.86);
function pkApply(h,smooth){
  const pk=$('picker');document.documentElement.style.setProperty('--picker-height',h+'px');pk.style.transition=smooth?'height .26s cubic-bezier(.2,.8,.2,1)':'none';pk.style.height=h+'px';
  if(smooth)setTimeout(()=>{pk.style.transition=''},300);
}
(function(){
  const pk=$('picker'),grid=$('grid');
  let y0=0,h0=0,mode=null,from=null,lastDy=0,vy=0,ly=0,lt=0;
  const clampH=h=>Math.max(pkMin(),Math.min(pkMax(),h));
  const snap=()=>{
    const h=pk.offsetHeight,mid=(pkMin()+pkMax())/2;
    pkExpanded=Math.abs(vy)>.45?vy>0:h>mid;
    pkApply(pkExpanded?pkMax():pkMin(),true);
  };
  pk.addEventListener('touchstart',e=>{
    if(innerWidth>700)return;const t=e.touches[0];y0=t.clientY;ly=t.clientY;lt=Date.now();vy=0;h0=pk.offsetHeight;mode=null;lastDy=0;
    from=e.target.closest('#grid')?'grid':(e.target.closest('.pgrab,.ptabs')?'head':null);
  },{passive:true});
  pk.addEventListener('touchmove',e=>{
    if(innerWidth>700||!from)return;const t=e.touches[0],dy=y0-t.clientY;
    if(!mode){
      if(Math.abs(dy)<6)return;
      mode=from==='head'?'sheet':(((!pkExpanded&&dy>0)||(pkExpanded&&dy<0&&grid.scrollTop<=0))?'sheet':'scroll');
      if(mode==='sheet'){h0=pk.offsetHeight;y0=t.clientY;ly=t.clientY;lt=Date.now();return}
    }
    if(mode!=='sheet')return;
    e.preventDefault();
    const now=Date.now(),dt=Math.max(1,now-lt);vy=.6*vy+.4*((ly-t.clientY)/dt);ly=t.clientY;lt=now;
    lastDy=y0-t.clientY;pkApply(clampH(h0+lastDy),false);
  },{passive:false});
  pk.addEventListener('touchend',()=>{if(mode==='sheet')snap();mode=null;from=null});
  const resizePicker=()=>{if(innerWidth<=700&&pk.classList.contains('open'))pkApply(pkExpanded?pkMax():pkMin(),false)};
  window.addEventListener('resize',resizePicker,{passive:true});
  if(window.visualViewport)visualViewport.addEventListener('resize',resizePicker,{passive:true});
})();
const prevNode=n=>{while(n&&n!==msg){if(n.previousSibling)return n.previousSibling;n=n.parentNode}return null};
const lastGraphemeLen=x=>{if(window.Intl&&Intl.Segmenter){const g=[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(x)];return g.length?g[g.length-1].segment.length:0}const a=Array.from(x);return a.length?a[a.length-1].length:0};
function pickerBackspace(){
  if(emojiTarget&&emojiTarget.apply){emojiTarget.apply('');return}
  if(emojiTarget&&emojiTarget.isConnected){
    const f=emojiTarget,s=f.selectionStart??f.value.length,e=f.selectionEnd??s;
    if(e>s){f.value=f.value.slice(0,s)+f.value.slice(e);f.setSelectionRange(s,s)}
    else if(s>0){const cut=lastGraphemeLen(f.value.slice(0,s));f.value=f.value.slice(0,s-cut)+f.value.slice(s);f.setSelectionRange(s-cut,s-cut)}
    f.dispatchEvent(new Event('input',{bubbles:true}));return;
  }
  const sel=getSelection();let r;
  if(sel.rangeCount&&msg.contains(sel.anchorNode)&&sel.isCollapsed)r=sel.getRangeAt(0).cloneRange();
  else if(lastRange&&msg.contains(lastRange.startContainer))r=lastRange.cloneRange();
  else{r=document.createRange();r.selectNodeContents(msg);r.collapse(false)}
  let node=r.startContainer,off=r.startOffset;
  const finish=()=>{r.collapse(true);lastRange=r.cloneRange();updatePreview()};
  const lastLeaf=n=>{while(n&&n.nodeType===1&&n.nodeName!=='IMG'&&n.nodeName!=='BR'&&n.lastChild)n=n.lastChild;return n};
  const removeEl=n=>{const par=n.parentNode,idx=[...par.childNodes].indexOf(n);n.remove();r.setStart(par,idx);finish()};
  for(let guard=0;guard<50;guard++){
    if(node.nodeType===1){
      const prev=lastLeaf(off>0?node.childNodes[off-1]:prevNode(node));
      if(!prev)return;
      if(prev.nodeType===3){node=prev;off=prev.nodeValue.length;continue}
      removeEl(prev);return;
    }
    if(off===0){
      const prev=lastLeaf(prevNode(node));if(!prev)return;
      if(prev.nodeType===3){node=prev;off=prev.nodeValue.length;continue}
      removeEl(prev);return;
    }
    break;
  }
  if(node.nodeType!==3)return;
  const t=node.nodeValue,cut=lastGraphemeLen(t.slice(0,off)),removed=t.slice(off-cut,off),before=t.slice(0,off-cut);
  node.nodeValue=before+t.slice(off);
  const par=node.parentNode;let idx=[...par.childNodes].indexOf(node);const img=node.previousSibling;
  if(/^\s$/.test(removed)&&before===''&&img&&img.nodeName==='IMG'){img.remove();idx--}
  if(node.nodeValue===''){node.remove();r.setStart(par,idx)}else r.setStart(node,before.length);
  finish();
}
$('pback').onclick=e=>{e.stopPropagation();pickerBackspace()};
renderTones();

