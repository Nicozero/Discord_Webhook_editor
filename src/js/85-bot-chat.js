/* ---------- integrated bot chat view ---------- */
(()=>{
  const feed=$('feed'),view=$('chatView'),button=$('chatbtn'),messages=$('chatMessages');
  const contentIntentEnabled=true;
  if(!feed||!view||!button||!messages)return;

  const records=new Map(),rolesByGuild=new Map(),members=new Map(),deletedIds=new Set();
  let opened=true,activeChannel='',activeGuild='',beforeId='',loading=false,canLoadOlder=false,generation=0;
  let hasLoadedHistory=false,refreshingLatest=false,userDownIntent=false,lastScrollTop=0,lastBottomRefreshAt=0,touchStartY=0,liveConnected=false;
  const snowflake=/^\d{17,20}$/;
  const botReady=()=>!!(auth&&auth.startsWith('Bot '));
  const selected=()=>curWh&&curWh();
  const say=()=>{};
  const emit=(name,detail)=>window.dispatchEvent(new CustomEvent(name,{detail}));
  const tsOf=m=>Date.parse(m.timestamp||'')||0;
  const authorKey=m=>m.webhook_id?'w:'+m.webhook_id:'u:'+((m.author&&m.author.id)||'unknown');
  const currentNearBottom=()=>messages.scrollHeight-messages.scrollTop-messages.clientHeight<140;
  const REFRESH_BUFFER_PX=180;
  const inRefreshBuffer=()=>messages.scrollHeight-messages.scrollTop-messages.clientHeight<=REFRESH_BUFFER_PX;
  const scrollBottom=()=>{messages.scrollTop=messages.scrollHeight};
  const imageExt=/\.(?:png|jpe?g|gif|webp|avif|bmp)(?:$|\?)/i;
  const videoExt=/\.(?:mp4|webm|mov)(?:$|\?)/i;

  function badge(label,kind){
    const n=el('span',{class:'tag chat-badge '+kind,text:label});
    return n;
  }
  function avatarUrl(m,member){
    const a=m.author||{},id=a.id;
    const guildId=m.guild_id||activeGuild;
    if(id&&member&&member.avatar&&guildId)return 'https://cdn.discordapp.com/guilds/'+guildId+'/users/'+id+'/avatars/'+member.avatar+'.png?size=64';
    if(id&&a.avatar)return 'https://cdn.discordapp.com/avatars/'+id+'/'+a.avatar+'.png?size=64';
    const discriminator=Number(a.discriminator)||0;
    return 'https://cdn.discordapp.com/embed/avatars/'+(discriminator%6)+'.png';
  }
  async function ensureRoles(guildId){
    if(!guildId||rolesByGuild.has(guildId)||!botReady())return;
    try{
      const guild=await api('/guilds/'+guildId,auth);
      const roles=Array.isArray(guild.roles)?guild.roles:[];
      rolesByGuild.set(guildId,new Map(roles.map(r=>[r.id,r])));
    }catch(e){rolesByGuild.set(guildId,new Map())}
  }
  async function ensureMember(guildId,userId){
    const key=guildId+':'+userId;
    if(members.has(key)||!botReady())return;
    try{members.set(key,await api('/guilds/'+guildId+'/members/'+userId,auth))}
    catch(e){members.set(key,null)}
  }
  async function enrichMembers(list,guildId,version){
    if(!guildId||!botReady())return;
    await ensureRoles(guildId);
    const ids=[...new Set(list.filter(m=>m.author&&m.author.id&&!m.webhook_id&&!(m.member&&Array.isArray(m.member.roles))).map(m=>m.author.id))].filter(id=>!members.has(guildId+':'+id)).slice(0,20);
    let cursor=0;
    const worker=async()=>{while(cursor<ids.length){const id=ids[cursor++];await ensureMember(guildId,id)}};
    await Promise.all([worker(),worker(),worker()]);
    if(version===generation&&activeGuild===guildId)renderMessages(true);
  }
  function memberFor(m){
    if(m.member&&Array.isArray(m.member.roles))return m.member;
    const id=m.author&&m.author.id;
    return id&&members.get((m.guild_id||activeGuild)+':'+id)||null;
  }
  function roleFor(m){
    const gid=m.guild_id||activeGuild,member=memberFor(m),roles=rolesByGuild.get(gid);
    if(!member||!Array.isArray(member.roles)||!roles)return null;
    return member.roles.map(id=>roles.get(id)).filter(Boolean).sort((a,b)=>(b.position||0)-(a.position||0)).find(r=>Number((r.colors&&r.colors.primary_color)||r.color||0)>0)||member.roles.map(id=>roles.get(id)).filter(Boolean).sort((a,b)=>(b.position||0)-(a.position||0))[0]||null;
  }
  function roleColor(role){
    if(!role)return '';
    const c=Number((role.colors&&role.colors.primary_color)||role.color||0);
    return c>0?'#'+c.toString(16).padStart(6,'0'):'';
  }
  function appendAttachment(col,a){
    const url=a.url||a.proxy_url||'',name=a.filename||'Attachment';
    if(!url)return;
    const type=a.content_type||'';
    if(type.startsWith('image/')||imageExt.test(url)){col.append(el('a',{href:url,target:'_blank',rel:'noopener noreferrer'},el('img',{class:'attach-img',src:url,alt:name,loading:'lazy'})));return}
    if(type.startsWith('video/')||videoExt.test(url)){col.append(el('video',{class:'attach-img',src:url,controls:'',preload:'metadata'}));return}
    const link=el('a',{href:url,target:'_blank',rel:'noopener noreferrer',text:name});
    const file=el('div',{class:'attach-file'},el('span',{text:'📎'}),el('div',{},link,el('small',{text:a.size?Math.round(a.size/1024)+' KB':''})));
    col.append(file);
  }
  function appendComponents(col,components){
    (components||[]).forEach(c=>{
      if(c.type===10){const n=el('div',{class:'body'});renderText(n,c.content||'');col.append(n)}
      else if(c.type===14)col.append(el('hr',{class:'chat-separator'}));
      else if(c.type===17){const box=el('div',{class:'emb chat-container'});if(c.accent_color)box.style.borderLeftColor='#'+Number(c.accent_color).toString(16).padStart(6,'0');appendComponents(box,c.components);col.append(box)}
      else if(c.type===1)col.append(buildButtons([c]));
      else if(c.type===12)(c.items||[]).forEach(item=>{if(item.media&&item.media.url)col.append(el('img',{class:'attach-img',src:item.media.url,alt:'',loading:'lazy'}))});
      else if(c.type===13&&c.file&&c.file.url)appendAttachment(col,{url:c.file.url,filename:c.file.filename||'File'});
    });
  }
  function renderOne(m,previous){
    const author=m.author||{},member=memberFor(m),role=roleFor(m),roleName=role&&role.name&&role.id!==activeGuild?role.name:'';
    const name=(member&&member.nick)||author.global_name||author.username||author.name||'Unknown user';
    const stamp=tsOf(m),key=authorKey(m),cont=!!(previous&&previous.key===key&&stamp-previous.ts<7*60000&&sameDay(previous.ts,stamp));
    const row=el('article',{class:'msg chat-message'+(cont?' cont':'')+(m.deleted?' deleted':'')});
    row.dataset.messageId=m.id;
    if(cont)row.append(el('span',{class:'gut',text:clock(stamp)}));
    else row.append(el('img',{class:'av',src:avatarUrl(m,member),alt:'',loading:'lazy'}));
    const col=el('div',{class:'col'});
    if(!cont){
      const head=el('div',{class:'hd'}),nm=el('span',{class:'nm',text:name});
      const color=roleColor(role);if(color)nm.style.color=color;
      head.append(nm);
      if(roleName){const rb=badge(roleName,'role');if(color){rb.style.backgroundColor=color+'22';rb.style.color=color}head.append(rb)}
      if(m.webhook_id)head.append(badge('WEBHOOK','webhook'));
      else if(m.application_id||m.application)head.append(badge('APP','app'));
      else if(author.bot)head.append(badge('BOT','bot'));
      head.append(el('span',{class:'ts',text:fmtFull(stamp)}));
      if(m.edited_timestamp)head.append(el('span',{class:'edited',text:'(edited)'}));
      col.append(head);
    }else if(m.edited_timestamp)col.append(el('span',{class:'edited',text:'(edited)'}));
    if(m.deleted){
      col.append(el('div',{class:'chat-deleted'},el('span',{text:'This message was deleted.'}),el('span',{class:'chat-deleted-time',text:m.deletedAt?' '+new Date(m.deletedAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}):''})));
    }else{
      if(m.content){const body=el('div',{class:'body'});renderBody(body,m.content);col.append(body)}
      else if(!((m.attachments||[]).length||(m.embeds||[]).length||(m.components||[]).length||m.poll))col.append(el('div',{class:'chat-empty-content',text:contentIntentEnabled?'[No text content]':'[Message content unavailable — enable Message Content intent]'}));
      (m.attachments||[]).forEach(a=>appendAttachment(col,a));
      (m.embeds||[]).forEach(e=>{try{col.append(buildEmbed(e))}catch(err){}});
      if(m.components&&m.components.length)appendComponents(col,m.components);
      if(m.poll){try{col.append(buildPoll(m.poll))}catch(err){}}
      (m.stickers||[]).forEach(s=>{if(s.name)col.append(el('div',{class:'chat-sticker',text:'Sticker: '+s.name}))});
    }
    row.append(col);
    return{row,key,ts:stamp};
  }
  function renderMessages(keepPosition){
    const oldTop=messages.scrollTop,oldHeight=messages.scrollHeight,near=currentNearBottom();
    messages.replaceChildren();
    const sorted=[...records.values()].sort((a,b)=>tsOf(a)-tsOf(b));
    let previous=null,lastDay=null;
    sorted.forEach(m=>{
      const stamp=tsOf(m);
      if(stamp&&(!lastDay||!sameDay(lastDay,stamp))){messages.append(dividerEl(stamp));lastDay=stamp}
      const built=renderOne(m,previous);messages.append(built.row);previous=built;
    });
    if(!keepPosition||near)scrollBottom();
    else messages.scrollTop=oldTop+(messages.scrollHeight-oldHeight);
    lastScrollTop=messages.scrollTop;
  }
  function mergeMessage(m){
    if(!m||!m.id||m.channel_id!==activeChannel)return;
    const old=records.get(m.id)||{};
    const next=Object.assign({},old,m);
    if(old.deleted||deletedIds.has(m.id))next.deleted=true;
    records.set(m.id,next);
    renderMessages(true);
  }
  function applyDelete(id){
    deletedIds.add(id);
    const old=records.get(id);if(!old)return;
    old.deleted=true;old.deletedAt=Date.now();records.set(id,old);renderMessages(true);
  }
  async function refreshHistory(){
    const w=selected(),channel=w&&w.channelId,guild=w&&w.guildId;
    if(!botReady()){say('Connect a bot token to load chat history. User-token sessions are not used for bot chat.');return}
    if(!channel||!snowflake.test(channel)){say('Select a webhook with a valid channel ID first.');return}
    const version=++generation;
    if(activeChannel&&activeChannel!==channel){deletedIds.clear();hasLoadedHistory=false;}
    if(activeChannel!==channel)hasLoadedHistory=false;
    activeChannel=channel;activeGuild=guild||'';beforeId='';canLoadOlder=false;records.clear();messages.replaceChildren();
    say('Loading the latest messages…');
    emit('whsender:chat-open',{channelId:channel,guildId:activeGuild});
    try{
      const list=await api('/channels/'+channel+'/messages?limit=50',auth);
      if(version!==generation)return;
      if(!Array.isArray(list))throw new Error('Discord returned an unexpected message list.');
      list.forEach(m=>{const old=records.get(m.id),next=Object.assign({},m,old||{});if(deletedIds.has(m.id))next.deleted=true;records.set(m.id,next)});
      beforeId=list.length?list[list.length-1].id:'';
      canLoadOlder=list.length===50;
      hasLoadedHistory=true;
      renderMessages(false);
      say(list.length?'Loaded '+list.length+' recent messages. Live updates are enabled when Gateway is connected.':'No messages returned. Check the bot has View Channel and Read Message History permissions.');
      if(activeGuild)enrichMembers(list,activeGuild,version);
    }catch(e){if(version===generation)say(errMsg(e))}
  }
  async function loadOlder(){
    if(loading||!beforeId||!activeChannel||!botReady())return;
    loading=true;
    const version=generation,oldest=beforeId;
    try{
      const list=await api('/channels/'+activeChannel+'/messages?limit=50&before='+encodeURIComponent(oldest),auth);
      if(version!==generation)return;
      if(!Array.isArray(list))throw new Error('Discord returned an unexpected message list.');
      list.forEach(m=>{const old=records.get(m.id),next=Object.assign({},m,old||{});if(deletedIds.has(m.id))next.deleted=true;records.set(m.id,next)});
      if(list.length)beforeId=list[list.length-1].id;
      canLoadOlder=list.length===50;
      renderMessages(true);
      if(activeGuild)enrichMembers(list,activeGuild,version);
      say(list.length?'Loaded '+list.length+' older messages.':'No older messages found.');
    }catch(e){say(errMsg(e))}
    finally{loading=false}
  }
  async function refreshLatest(){
    if(refreshingLatest||!activeChannel||!botReady())return;
    refreshingLatest=true;
    const version=generation;
    try{
      const list=await api('/channels/'+activeChannel+'/messages?limit=50',auth);
      if(version!==generation)return;
      if(!Array.isArray(list))throw new Error('Discord returned an unexpected message list.');
      list.forEach(m=>{const old=records.get(m.id)||{},next=Object.assign({},old,m);if(deletedIds.has(m.id))next.deleted=true;records.set(m.id,next)});
      renderMessages(true);
      if(activeGuild)enrichMembers(list,activeGuild,version);
    }catch(e){if(version===generation)say(errMsg(e))}
    finally{refreshingLatest=false}
  }
  function openChat(){
    opened=true;feed.classList.add('chat-mode');view.classList.add('open');button.classList.add('on');
    if(!botReady()){say('Connect a bot token first. The existing token dialog supports bot and user modes; bot mode is required for chat.');openM('mToken');return}
    const w=selected(),channel=w&&w.channelId;
    if(!hasLoadedHistory||channel!==activeChannel)refreshHistory();
  }
  button.addEventListener('click',()=>{
    if(!opened||!botReady()||!hasLoadedHistory){openChat();return;}
    emit('whsender:gateway-toggle');
  });
  const refreshFromUserScroll=()=>{
    if(liveConnected||!inRefreshBuffer()||Date.now()-lastBottomRefreshAt<=5000)return;
    userDownIntent=false;lastBottomRefreshAt=Date.now();refreshLatest();
  };
  messages.addEventListener('wheel',e=>{if(e.deltaY>0){userDownIntent=true;refreshFromUserScroll()}},{passive:true});
  messages.addEventListener('touchstart',e=>{touchStartY=e.touches&&e.touches[0]?e.touches[0].clientY:0},{passive:true});
  messages.addEventListener('touchmove',e=>{const y=e.touches&&e.touches[0]?e.touches[0].clientY:touchStartY;if(touchStartY&&y<touchStartY)userDownIntent=true},{passive:true});
  messages.addEventListener('touchend',e=>{const y=e.changedTouches&&e.changedTouches[0]?e.changedTouches[0].clientY:touchStartY;if(touchStartY&&y<touchStartY){userDownIntent=true;refreshFromUserScroll()}touchStartY=0},{passive:true});
  messages.addEventListener('keydown',e=>{if(['ArrowDown','PageDown','End'].includes(e.key)){userDownIntent=true;refreshFromUserScroll()}});
  messages.addEventListener('scroll',()=>{
    const top=messages.scrollTop;
    if(top<lastScrollTop&&top<100&&canLoadOlder&&!loading)loadOlder();
    if(userDownIntent)refreshFromUserScroll();
    lastScrollTop=top;
  },{passive:true});
  window.addEventListener('whsender:channel-selected',e=>{
    if(!opened)return;
    const next=e.detail&&e.detail.channelId||'';
    if(next!==activeChannel){hasLoadedHistory=false;refreshHistory()}
  });
  window.addEventListener('whsender:message-create',e=>mergeMessage(e.detail));
  window.addEventListener('whsender:message-update',e=>mergeMessage(e.detail));
  window.addEventListener('whsender:message-delete',e=>{const d=e.detail||{};if(d.channel_id===activeChannel)applyDelete(d.id)});
  window.addEventListener('whsender:message-delete-bulk',e=>{const d=e.detail||{};if(d.channel_id===activeChannel)(d.ids||[]).forEach(applyDelete)});
  window.addEventListener('whsender:guild-data',e=>{
    const g=e.detail||{};if(!g.id||!Array.isArray(g.roles))return;
    rolesByGuild.set(g.id,new Map(g.roles.map(r=>[r.id,r])));
    renderMessages(true);
  });
  window.addEventListener('whsender:guild-role',e=>{
    const d=e.detail||{},g=rolesByGuild.get(d.guild_id)||new Map(),r=d.role;
    if(!r)return;g.set(r.id,r);rolesByGuild.set(d.guild_id,g);renderMessages(true);
  });
  window.addEventListener('whsender:guild-role-delete',e=>{
    const d=e.detail||{},g=rolesByGuild.get(d.guild_id);if(g)g.delete(d.role_id);renderMessages(true);
  });
  window.addEventListener('whsender:gateway-status',e=>{
    const d=e.detail||{};liveConnected=!!d.connected;const connecting=!!d.connecting&&!liveConnected;userDownIntent=false;
    button.classList.toggle('live-connected',liveConnected);
    button.classList.toggle('live-connecting',connecting);
    button.classList.toggle('live-disconnected',!liveConnected&&!connecting);
    button.title=liveConnected?'Live chat connected':connecting?'Connecting to Discord Gateway…':'Live chat disconnected';
    button.setAttribute('aria-label',button.title);
  });
  feed.classList.add('chat-mode');view.classList.add('open');button.classList.add('on');
  button.classList.add('live-disconnected');
  if(!botReady())messages.append(el('div',{class:'chat-empty-content',text:'Connect a bot token in Settings to load this channel.'}));
  $('tokforget').addEventListener('click',()=>{records.clear();deletedIds.clear();messages.replaceChildren();hasLoadedHistory=false;liveConnected=false;button.classList.remove('live-connected');button.classList.add('live-disconnected')});
})();