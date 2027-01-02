/* ---------- rendering messages ---------- */
const TS_UNITS=[['year',31536000],['month',2592000],['day',86400],['hour',3600],['minute',60],['second',1]];
function fmtTs(sec,style){
  const d=new Date(sec*1000),L=o=>d.toLocaleString([],o);
  if(style==='R'){const diff=sec-Date.now()/1000,a=Math.abs(diff),u=TS_UNITS.find(x=>a>=x[1])||TS_UNITS[5];return new Intl.RelativeTimeFormat([],{numeric:'auto'}).format(Math.round(diff/u[1]),u[0])}
  return style==='t'?L({hour:'numeric',minute:'2-digit'}):style==='T'?L({timeStyle:'medium'}):style==='d'?L({dateStyle:'short'}):style==='D'?L({dateStyle:'long'}):style==='F'?L({dateStyle:'full',timeStyle:'short'}):L({dateStyle:'long',timeStyle:'short'});
}
const mdWrap=(tag,m,p)=>{const n=el(tag);mdInline(m[1],n);p.append(n)};
let chatMentionResolver=()=>null;
function setChatMentionResolver(fn){chatMentionResolver=typeof fn==='function'?fn:()=>null}
function getChatMentionDisplay(type,id){return chatMentionResolver(type,id)||null}
function appendResolvedMention(parent,type,id,fallback){
  const resolved=getChatMentionDisplay(type,id)||{};
  const node=el('span',{class:'mention',text:resolved.text||fallback});
  if(resolved.color)node.style.color=resolved.color;
  if(resolved.avatar)node.prepend(el('img',{class:'mention-avatar',src:resolved.avatar,alt:'',loading:'lazy'}));
  if(resolved.title)node.title=resolved.title;
  parent.append(node);
}
function emojiImg(name,id,an,code,big){
  const sz=big?64:32,img=el('img',{class:'emoji'+(big?' jumbo':''),src:emojiSrc(id,an,sz),alt:':'+name+':',title:':'+name+':','data-code':code});
  img.dataset.emojiId=id;img.dataset.animated=an?'1':'0';img.dataset.emojiSize=String(sz);
  img.onerror=()=>{
    if(an&&store.anim&&img.dataset.fb!=='1'){img.dataset.fb='1';img.src=emojiStaticSrc(id,sz);return}
    img.replaceWith(el('span',{class:'ef',text:':'+name+':'}));
  };
  return img;
}
const MD_RULES=[
 {re:/(`{1,2})([\s\S]*?[^`])\1(?!`)/,fn:(m,p)=>p.append(el('code',{text:m[2]}))},
 {re:/\\([\\`*_~|>#\-\[\]()<:@])/,fn:(m,p)=>p.append(m[1])},
 {re:/<(a?):(\w+):(\d+)>/,fn:(m,p)=>p.append(emojiImg(m[2],m[3],!!m[1],m[0],false))},
 {re:/<@&?(\d+)>|<@!(\d+)>/,fn:(m,p)=>appendResolvedMention(p,m[0].startsWith('<@&')?'role':'user',m[1]||m[2],m[0].startsWith('<@&')?'@unknown-role':'@unknown-user')},
 {re:/<#(\d+)>/,fn:(m,p)=>appendResolvedMention(p,'channel',m[1],'#'+(store.ccache[m[1]]||'unknown'))},
 {re:/<t:(-?\d+)(?::([tTdDfFR]))?>/,fn:(m,p)=>p.append(el('span',{class:'mention',text:fmtTs(+m[1],m[2])}))},
 {re:/@(everyone|here)\b/,fn:(m,p)=>p.append(el('span',{class:'mention',text:m[0]}))},
 {re:/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/,fn:(m,p)=>{const a=el('a',{href:m[2],target:'_blank',rel:'noopener noreferrer'});mdInline(m[1],a);p.append(a)}},
 {re:/https?:\/\/[^\s<>]*[^\s<>.,;:!?)\]'"*_~|]/,fn:(m,p)=>p.append(el('a',{href:m[0],target:'_blank',rel:'noopener noreferrer',text:m[0]}))},
 {re:/\|\|([\s\S]+?)\|\|/,fn:(m,p)=>{const s=el('span',{class:'spoiler'});s.onclick=()=>s.classList.add('on');mdInline(m[1],s);p.append(s)}},
 {re:/\*\*\*([\s\S]+?)\*\*\*/,fn:(m,p)=>{const b=el('b'),i=el('i');mdInline(m[1],i);b.append(i);p.append(b)}},
 {re:/\*\*([\s\S]+?)\*\*/,fn:(m,p)=>mdWrap('b',m,p)},
 {re:/__([\s\S]+?)__/,fn:(m,p)=>mdWrap('u',m,p)},
 {re:/\*([^\s*](?:[\s\S]*?[^\s*])?)\*(?!\*)/,fn:(m,p)=>mdWrap('i',m,p)},
 {re:/(^|\W)_([^\s_](?:[\s\S]*?[^\s_])?)_(?!\w)/,fn:(m,p)=>{p.append(m[1]);const n=el('i');mdInline(m[2],n);p.append(n)}},
 {re:/~~([\s\S]+?)~~/,fn:(m,p)=>mdWrap('s',m,p)}
];
function mdInline(str,parent){
  while(str){
    let best=null,bi=Infinity;
    for(const r of MD_RULES){const m=r.re.exec(str);if(m&&m.index<bi){best={m,r};bi=m.index}}
    if(!best){parent.append(str);return}
    if(bi>0)parent.append(str.slice(0,bi));
    best.r.fn(best.m,parent);
    str=str.slice(bi+best.m[0].length);
  }
}
function mdBlocks(text,node){
  const lines=text.split('\n');let buf=[],i=0,m;
  const flush=()=>{if(buf.length){mdInline(buf.join('\n'),node);buf=[]}};
  while(i<lines.length){
    const ln=lines[i];
    if(ln.startsWith('>>> ')){flush();const q=el('blockquote');mdBlocks([ln.slice(4),...lines.slice(i+1)].join('\n'),q);node.append(q);return}
    if(ln.startsWith('> ')){flush();const qs=[];while(i<lines.length&&lines[i].startsWith('> '))qs.push(lines[i++].slice(2));const q=el('blockquote');mdInline(qs.join('\n'),q);node.append(q);continue}
    if((m=/^(#{1,3}) (.+)$/.exec(ln))){flush();const h=el('div',{class:'h'+m[1].length});mdInline(m[2],h);node.append(h);i++;continue}
    if((m=/^-# (.+)$/.exec(ln))){flush();const h=el('div',{class:'stext'});mdInline(m[1],h);node.append(h);i++;continue}
    if((m=/^\s*([-*]|\d+\.) (.+)$/.exec(ln))){flush();const c=el('span');mdInline(m[2],c);node.append(el('div',{class:'li'},el('span',{text:/\d/.test(m[1])?m[1]:'\u2022'}),c));i++;continue}
    buf.push(ln);i++;
  }
  flush();
}
function renderMd(node,text){
  node.textContent='';
  const parts=text.split(/```(?:([\w+-]+)\n)?([\s\S]*?)```/g);
  for(let i=0;i<parts.length;i+=3){
    let t=parts[i]||'';
    if(i>0)t=t.replace(/^\n/,'');
    if(i+2<parts.length)t=t.replace(/\n$/,'');
    mdBlocks(t,node);
    if(i+2<parts.length)node.append(el('pre',{},el('code',{text:parts[i+2].replace(/^\n|\n$/g,'')})));
  }
}
function renderText(node,text){renderMd(node,text)}
function buildEmbed(e){
  const box=el('div',{class:'emb'});box.style.borderLeftColor=e.color!=null?'#'+e.color.toString(16).padStart(6,'0'):'#1e1f22';
  const main=el('div',{class:'embmain'}),inner=el('div',{class:'embin'},main);
  if(e.author&&e.author.name){const a=el('div',{class:'ea'});if(e.author.icon_url)a.append(el('img',{src:e.author.icon_url,alt:''}));a.append(e.author.name);main.append(a)}
  if(e.title){const t=el(e.url?'a':'span',e.url?{href:e.url,target:'_blank',rel:'noopener'}:{});renderText(t,e.title);main.append(el('div',{class:'et'},t))}
  if(e.description){const d=el('div',{class:'ed'});renderText(d,e.description);main.append(d)}
  if(e.fields&&e.fields.length){const f=el('div',{class:'efs'});e.fields.forEach(x=>{const n=el('b'),v=el('span');renderText(n,x.name);renderText(v,x.value);f.append(el('div',{class:x.inline?'in':''},n,v))});main.append(f)}
  if(e.image)main.append(el('img',{class:'eimg',src:e.image.url,alt:''}));
  if(e.thumbnail)inner.append(el('img',{class:'eth',src:e.thumbnail.url,alt:''}));
  box.append(inner);
  if(e.footer||e.timestamp){const ft=el('div',{class:'eft'});if(e.footer&&e.footer.icon_url)ft.append(el('img',{src:e.footer.icon_url,alt:''}));
    const parts=[];if(e.footer&&e.footer.text)parts.push(e.footer.text);if(e.timestamp)parts.push(new Date(e.timestamp).toLocaleString());ft.append(parts.join(' \u2022 '));box.append(ft)}
  return box;
}
let lastMeta=null;
const keyOfMsg=m=>(m.name||'')+'|'+m.avatar;
const sameDay=(a,b)=>new Date(a).toDateString()===new Date(b).toDateString();
const clock=ts=>new Date(ts).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const dayLabel=ts=>new Date(ts).toLocaleDateString([],{year:'numeric',month:'long',day:'numeric'});
function fmtFull(ts){
  const d=new Date(ts),n=new Date();
  if(d.toDateString()===n.toDateString())return 'Today at '+clock(ts);
  if(d.toDateString()===new Date(n-864e5).toDateString())return 'Yesterday at '+clock(ts);
  return d.toLocaleDateString([],{year:'numeric',month:'2-digit',day:'2-digit'})+' '+clock(ts);
}
const dividerEl=ts=>el('div',{class:'divider'},el('span',{text:dayLabel(ts)}));
function groupInfo(m,ts){
  const newDay=!lastMeta||!sameDay(lastMeta.ts,ts);
  return{newDay,cont:!newDay&&lastMeta.key===keyOfMsg(m)&&ts-lastMeta.ts<7*60000};
}
function jumboCount(text){
  const t=text.replace(/<a?:\w+:\d+>/g,'\u0001');
  if(!/^[\s\u0001\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f\u{1F1E6}-\u{1F1FF}]+$/u.test(t))return -1;
  const chars=t.replace(/\s/g,'');
  if(window.Intl&&Intl.Segmenter)return [...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(chars)].length;
  return (chars.match(/\u0001|\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]{2}/gu)||[]).length;
}
const JUMBO_MAX=30;
function renderEmojiOnly(node,text){
  node.textContent='';let n=0;
  const gr=x=>window.Intl&&Intl.Segmenter?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(x)].map(y=>y.segment):Array.from(x);
  text.split(/(<a?:\w+:\d+>)/).forEach(sg=>{
    const m=/^<(a?):(\w+):(\d+)>$/.exec(sg);
    if(m){node.append(emojiImg(m[2],m[3],!!m[1],m[0],n<JUMBO_MAX));n++;return}
    gr(sg).forEach(ch=>{if(/^\s+$/.test(ch)){node.append(ch);return}node.append(el('span',{class:'uemoji'+(n<JUMBO_MAX?' jumbo':''),text:ch}));n++});
  });
}
function renderBody(body,t){if(jumboCount(t)>=1)renderEmojiOnly(body,t);else renderMd(body,t)}
const JUMBO=/^[\s\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f\u{1F1E6}-\u{1F1FF}]+$/u;
const fsize=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
const urlCache=new WeakMap();
const fileUrl=f=>{let u=urlCache.get(f);if(!u){u=URL.createObjectURL(f);urlCache.set(f,u)}return u};
const durLabel=h=>h<24?h+(h===1?' hour':' hours'):(h/24)+(h===24?' day':' days');
const emojiCodeOf=em=>'<'+(em.animated?'a':'')+':'+em.name+':'+em.id+'>';
function buildPoll(p){
  const box=el('div',{class:'poll'}),q=el('div',{class:'pq'});renderText(q,p.question&&p.question.text||'Poll');box.append(q);
  const counts=Array.isArray(p.results&&p.results.answer_counts)?p.results.answer_counts:[],byId=new Map(counts.map(x=>[Number(x.id),Number(x.count)||0]));
  const total=counts.reduce((sum,x)=>sum+(Number(x.count)||0),0),finalized=!!(p.results&&p.results.is_finalized);
  box.append(el('div',{class:'psub',text:p.allow_multiselect?'Multiple answers allowed':'Single answer poll'}));
  (p.answers||[]).forEach(a=>{
    const pm=a.poll_media||{},count=byId.get(Number(a.answer_id))||0,percent=total?Math.round(count/total*100):0;
    const row=el('div',{class:'pans'+(counts.some(x=>Number(x.id)===Number(a.answer_id)&&x.me_voted)?' voted':'')}),top=el('div',{class:'poll-answer-line'});
    const dot=el('span',{class:'pdot'+(p.allow_multiselect?' sq':'')});
    if(pm.emoji)top.append(pm.emoji.id?emojiImg(pm.emoji.name,pm.emoji.id,!!pm.emoji.animated,emojiCodeOf(pm.emoji),false):el('span',{text:pm.emoji.name}));
    top.append(dot,el('span',{class:'poll-answer-text',text:pm.text||''}),el('span',{class:'poll-answer-count',text:count+' · '+percent+'%'}));
    const track=el('span',{class:'poll-answer-track'}),fill=el('span',{class:'poll-answer-fill'});fill.style.width=percent+'%';track.append(fill);row.append(top,track);box.append(row);
  });
  const expiry=p.expiry?new Date(p.expiry):null,expired=expiry&&expiry.getTime()<=Date.now();
  const status=finalized?'Final results':expired?'Poll ended':expiry?'Ends '+expiry.toLocaleString():durLabel(p.duration||24)+' poll';
  box.append(el('div',{class:'pfoot2',text:total+' '+(total===1?'vote':'votes')+' · '+status}));
  return box;
}
function buildButtons(rows){
  const wrap=el('div',{});
  rows.forEach(r=>{
    const row=el('div',{class:'btnrow'});
    (r.components||[]).forEach(b=>{
      const a=el('a',{class:'dbtn',href:b.url||'#',target:'_blank',rel:'noopener noreferrer'});
      if(b.emoji)a.append(b.emoji.id?emojiImg(b.emoji.name,b.emoji.id,!!b.emoji.animated,emojiCodeOf(b.emoji),false):el('span',{text:b.emoji.name}));
      if(b.label)a.append(el('span',{text:b.label}));
      const ex=el('span',{class:'ex'});ex.innerHTML=SV.ext;a.append(ex);row.append(a);
    });
    wrap.append(row);
  });
  return wrap;
}
function headerEl(name,ts){return el('div',{class:'hd'},el('span',{class:'nm',text:name}),el('span',{class:'tag',text:'APP'}),el('span',{class:'ts',text:fmtFull(ts)}))}
function uncont(row){
  const m=row._meta;if(!m)return;row.classList.remove('cont');
  const gut=row.querySelector('.gut'),av=el('img',{class:'av',src:m.avatar,alt:''});
  if(gut)gut.replaceWith(av);else row.prepend(av);
  row.querySelector('.col').prepend(headerEl(m.name,m.ts));
}
function removeRow(row){
  const next=row.nextElementSibling;row.remove();
  if(next&&next.classList.contains('msg')&&next.classList.contains('cont')){
    const p=next.previousElementSibling,nm=next._meta,pm=p&&p._meta;
    const keep=!!(p&&p.classList.contains('msg')&&pm&&nm&&pm.key===nm.key&&nm.ts-pm.ts<7*60000&&sameDay(pm.ts,nm.ts));
    if(!keep)uncont(next);
  }
  document.querySelectorAll('#log .divider').forEach(d=>{const n=d.nextElementSibling;if(!n||n.classList.contains('divider'))d.remove()});
  const rows=[...document.querySelectorAll('#log .msg')],last=rows[rows.length-1];
  lastMeta=last&&last._meta?{key:last._meta.key,ts:last._meta.ts}:null;
}
function buildMsg({name,avatar,content,files,embeds,components,poll},{ts=Date.now(),cont=false}={}){
  const body=el('div',{class:'body'});renderBody(body,content||'');
  const col=el('div',{class:'col'});
  const shownName=name||(curWh()&&curWh().whName)||'Webhook';
  if(!cont)col.append(headerEl(shownName,ts));
  col.append(body);
  (files||[]).forEach(f=>{
    const src=f.url||fileUrl(f),nm=f.name||'file',isImg=(f.type||'').startsWith('image/')||/\.(png|jpe?g|gif|webp|avif)$/i.test(nm),isVid=(f.type||'').startsWith('video/');
    if(isImg)col.append(el('img',{class:'attach-img',src,alt:nm}));
    else if(isVid)col.append(el('video',{class:'attach-img',src,controls:''}));
    else{const c=el('div',{class:'attach-file'});c.innerHTML=SV.file;c.append(el('div',{},el('a',f.url?{text:nm,href:f.url,target:'_blank',rel:'noopener'}:{text:nm}),el('small',{text:fsize(f.size||0)})));col.append(c)}
  });
  (embeds||[]).forEach(e=>col.append(buildEmbed(e)));
  if(components&&components.length)col.append(buildButtons(components));
  if(poll)col.append(buildPoll(poll));
  const row=el('div',{class:'msg'+(cont?' cont':'')},cont?el('span',{class:'gut',text:clock(ts)}):el('img',{class:'av',src:avatar||DEFAULT_AV,alt:''}),col);
  row._meta={key:(name||'')+'|'+avatar,name:shownName,avatar:avatar||DEFAULT_AV,ts};
  let lp=null;
  row.addEventListener('touchstart',()=>{if(row._act)lp=setTimeout(()=>{lp=null;openSheet(row)},450)},{passive:true});
  ['touchend','touchmove','touchcancel'].forEach(ev=>row.addEventListener(ev,()=>{if(lp){clearTimeout(lp);lp=null}},{passive:true}));
  row.addEventListener('contextmenu',e=>{if(isTouch()&&row._act)e.preventDefault()});
  return{row,col,body};
}
function askDelete(row,go){
  const c=row.cloneNode(true),t=c.querySelector('.tools');if(t)t.remove();
  c.classList.remove('sending');c.removeAttribute('data-exp');
  const box=$('delprev');box.innerHTML='';box.append(c);
  $('delgo').onclick=()=>{closeM('mDelete');go()};
  openM('mDelete');
}
function openSheet(row){
  const a=row._act||{},l=$('sheetlist');l.innerHTML='';
  const item=(label,action,cls='sitem')=>l.append(el('button',{class:cls,text:label,onclick:()=>{closeM('mSheet');action()}}));
  if(a.replyBot||a.replyWebhook){
    const choices=el('div',{class:'chat-reply-sender-row'});
    const bot=el('button',{class:'sitem chat-reply-sender-option',text:'↩  Reply as Bot',onclick:()=>{closeM('mSheet');a.replyBot()}});
    const webhook=el('button',{class:'sitem chat-reply-sender-option',text:'↩  Reply as Webhook',onclick:()=>{closeM('mSheet');a.replyWebhook()}});
    choices.append(bot,webhook);l.append(choices);
  }else if(a.reply)item('↩  Reply',a.reply);
  if(a.edit)item('✎  Edit Message',a.edit);
  if(a.copy)item('📋  Copy Text',()=>{try{navigator.clipboard.writeText(a.copy())}catch(e){}});
  if(a.refresh)item('↻  Refresh from Discord',a.refresh);
  if(a.del)item('🗑  Delete Message',()=>askDelete(row,a.del),'sitem red');
  item('Cancel',()=>{});
  openM('mSheet');
}
function addTools(row,body,id,url,content,rec,thread){
  const ed=el('button',{title:'Edit',text:'\u270E'}),del=el('button',{title:'Delete (hold Shift to skip the confirmation)',text:'\u{1F5D1}'});
  row.append(el('div',{class:'tools'},ed,del));
  let cur=content;const qs=thread?'?thread_id='+thread:'';
  const flash=m=>{const er=el('div',{class:'st err',text:m}),col=row.querySelector('.col');if(col){col.append(er);setTimeout(()=>er.remove(),4000)}};
  const dropRec=()=>{msgDB=msgDB.filter(x=>x.id!==id);saveMsgs()};
  const expire=()=>{const t=row.querySelector('.tools');if(t)t.remove();row._act=null;row.removeAttribute('data-exp');dropRec();flash('Discord no longer allows this message to be edited or deleted.')};
  const onFail=st=>{if(st===404){removeRow(row);dropRec();return true}if(st===401||st===403){expire();return true}return false};
  const doDelete=async()=>{
    try{const r=await fetch(url+'/messages/'+id+qs,{method:'DELETE'});
      if(r.ok||r.status===204){removeRow(row);dropRec()}
      else if(!onFail(r.status))flash('Could not delete the message ('+r.status+').')}
    catch(err){flash('Could not reach Discord.')}
  };
  const startEdit=()=>{
    if(row.querySelector('.editbox'))return;
    const ta=el('textarea',{rows:'1'});ta.value=cur;
    const a1=el('a',{text:'cancel'}),a2=el('a',{text:'save'});
    const hint=el('div',{class:'edhint'},'escape to ',a1,' \u2022 enter to ',a2),box=el('div',{class:'editbox'},ta,hint);
    body.style.display='none';body.after(box);ta.focus();
    const close=()=>{box.remove();body.style.display=''};
    const saveIt=async()=>{
      const t=ta.value.trim();if(t===cur){close();return}
      try{const r=await fetch(url+'/messages/'+id+qs,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:t})});
        if(r.ok){cur=t;if(rec){rec.content=t;rec.edited=true;saveMsgs()}renderBody(body,t);body.append(el('span',{class:'edited',text:'(edited)'}));close()}else{if(onFail(r.status))close();else hint.textContent='Failed ('+r.status+')'}}
      catch(err){hint.textContent='Could not reach Discord.'}
    };
    a1.onclick=close;a2.onclick=saveIt;
    ta.addEventListener('keydown',ev=>{if(ev.key==='Escape')close();else if(ev.key==='Enter'&&!ev.shiftKey){ev.preventDefault();saveIt()}});
  };
  const refresh=async()=>{
    try{const r=await fetch(url+'/messages/'+id+qs);if(!r.ok){if(!onFail(r.status))flash('Could not refresh the message ('+r.status+').');return}
      const j=await r.json();cur=j.content||'';renderBody(body,cur);if(j.edited_timestamp)body.append(el('span',{class:'edited',text:'(edited)'}));if(rec){rec.content=cur;saveMsgs()}}
    catch(err){flash('Could not reach Discord.')}
  };
  const rf=el('button',{title:'Refresh from Discord',text:'\u21BB'});rf.onclick=e=>{e.stopPropagation();refresh()};
  const tb=row.querySelector('.tools');if(tb)tb.prepend(rf);
  del.onclick=e=>{e.stopPropagation();if(e.shiftKey)doDelete();else askDelete(row,doDelete)};
  const editAll=()=>rec&&((rec.embeds||[]).length||(rec.components||[]).length)?loadEdit(rec,url+'/messages/'+id,thread):startEdit();
  ed.onclick=e=>{e.stopPropagation();editAll()};
  row._act={edit:editAll,del:doDelete,copy:()=>cur,refresh};
}
