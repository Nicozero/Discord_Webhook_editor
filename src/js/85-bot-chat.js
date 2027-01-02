/* ---------- integrated bot chat view ---------- */
(()=>{
  const feed=$('feed'),view=$('chatView'),button=$('chatbtn'),messages=$('chatMessages'),pullIndicator=$('chatPullRefresh');
  const contentIntentEnabled=true;
  if(!feed||!view||!button||!messages)return;

  const records=new Map(),rolesByGuild=new Map(),members=new Map(),users=new Map(),presenceByUser=new Map(),deletedIds=new Set(),pollRefreshTimers=new Map();
  const CHAT_CACHE_KEY='whsender_chat_cache_v1',CHAT_CACHE_LIMIT=8,CHAT_MESSAGE_LIMIT=100,CHAT_CACHE_TTL=7*86400000;
  function readChatCache(channel){
    try{const all=JSON.parse(localStorage.getItem(CHAT_CACHE_KEY)||'{}'),entry=all&&all[channel];if(!entry||!Array.isArray(entry.messages)||Date.now()-(Number(entry.updatedAt)||0)>CHAT_CACHE_TTL)return [];return entry.messages.filter(m=>m&&m.id&&m.channel_id===channel)}catch(e){return []}
  }
  function writeChatCache(){
    if(!activeChannel||!records.size)return;
    try{const all=JSON.parse(localStorage.getItem(CHAT_CACHE_KEY)||'{}');all[activeChannel]={updatedAt:Date.now(),messages:[...records.values()].sort((a,b)=>tsOf(a)-tsOf(b)).slice(-CHAT_MESSAGE_LIMIT)};Object.keys(all).sort((a,b)=>(Number(all[b].updatedAt)||0)-(Number(all[a].updatedAt)||0)).slice(CHAT_CACHE_LIMIT).forEach(key=>delete all[key]);let value=JSON.stringify(all);while(value.length>1800000&&all[activeChannel].messages.length>20){all[activeChannel].messages=all[activeChannel].messages.slice(-Math.max(20,Math.floor(all[activeChannel].messages.length*.75)));value=JSON.stringify(all)}localStorage.setItem(CHAT_CACHE_KEY,value)}catch(e){if(typeof addActivity==='function')addActivity('Chat cache could not be saved','Browser storage is unavailable or full.','pending',{operation:'Persist chat history',channelId:activeChannel,causeName:e&&e.name||'Error',causeMessage:String(e&&e.message||'').slice(0,300)})}
  }
  function restoreChatCache(channel){const cached=readChatCache(channel);records.clear();deletedIds.clear();cached.forEach(m=>{cacheAuthor(m);records.set(m.id,m)});beforeId=cached.length?cached[0].id:'';canLoadOlder=cached.length>=50;hasLoadedHistory=!!cached.length;if(cached.length)renderMessages(false);return cached.length}

  function cacheAuthor(message){
    if(!message||message.webhook_id)return;
    const author=message.author;
    if(!author||!author.id)return;
    const cached=users.get(author.id);
    const value=cached&&cached.primary_guild&&author.primary_guild===undefined?Object.assign({},author,{primary_guild:cached.primary_guild}):author;
    users.set(author.id,value);
  }
  let replyTarget=null;
  const QUICK_REPLY_KEY='whsender_quick_reply_sender_v1';
  let quickReplyDefault='bot';
  try{const saved=localStorage.getItem(QUICK_REPLY_KEY);if(saved==='webhook'||saved==='bot')quickReplyDefault=saved}catch(e){}
  const quickReplySender=()=>quickReplyDefault;
  let opened=true,activeChannel='',activeGuild='',beforeId='',loading=false,canLoadOlder=false,generation=0;
  let hasLoadedHistory=false,refreshingLatest=false,lastScrollTop=0,liveConnected=false,pullStartY=0,pullStartScrollTop=0,pullDistance=0,pullActive=false,pullRefreshing=false,mentionTimer=0,mentionRange=null,mentionItems=[],mentionIndex=0;
  const snowflake=/^\d{17,20}$/;
  const botReady=()=>!!(auth&&auth.startsWith('Bot '));
  const selected=()=>curWh&&curWh();
  const say=()=>{};
  const emit=(name,detail)=>window.dispatchEvent(new CustomEvent(name,{detail}));
  const tsOf=m=>Date.parse(m.timestamp||'')||0;
  const authorKey=m=>m.webhook_id?'w:'+m.webhook_id:'u:'+((m.author&&m.author.id)||'unknown');
  const currentNearBottom=()=>messages.scrollHeight-messages.scrollTop-messages.clientHeight<140;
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
      const guild=await api('/guilds/'+guildId+'?with_counts=true',auth);
      const roles=Array.isArray(guild.roles)?guild.roles:[];
      rolesByGuild.set(guildId,new Map(roles.map(r=>[r.id,r])));
      if(Number.isFinite(guild.approximate_presence_count)){
        const sub=$('sub');if(sub)sub.textContent=Number(guild.approximate_presence_count).toLocaleString()+' Online';
      }
    }catch(e){rolesByGuild.set(guildId,new Map())}
  }
  async function ensureMember(guildId,userId){
    const key=guildId+':'+userId;
    if(members.has(key)||!botReady())return;
    try{members.set(key,await api('/guilds/'+guildId+'/members/'+userId,auth))}
    catch(e){members.set(key,null)}
  }
  const userLookupPromises=new Map(),userLookupDone=new Set();
  async function ensureUser(userId){
    if(!userId||!botReady())return;
    const cached=users.get(userId);
    if(cached&&cached.primary_guild||userLookupDone.has(userId))return;
    if(userLookupPromises.has(userId))return userLookupPromises.get(userId);
    const task=(async()=>{
      try{
        const user=await api('/users/'+userId,auth);
        if(user&&user.id){
          users.set(userId,user);userLookupDone.add(userId);
          if(user.primary_guild){
            records.forEach(message=>{if(message.author&&message.author.id===userId)message.author=Object.assign({},message.author,{primary_guild:user.primary_guild})});
            writeChatCache();renderMessages(true);
          }
        }
      }catch(e){if(typeof addActivity==='function')addActivity('User profile lookup failed',errMsg(e),'pending',{operation:'Fetch user profile and Server Tag',userId,httpStatus:e&&e.status||null,discordCode:e&&e.discordCode!==undefined?e.discordCode:null})}
      finally{userLookupPromises.delete(userId)}
    })();
    userLookupPromises.set(userId,task);
    return task;
  }
  async function enrichMembers(list,guildId,version){
    if(!botReady())return;
    if(guildId)await ensureRoles(guildId);
    const ids=[...new Set(list.filter(m=>m.author&&m.author.id&&!m.webhook_id).map(m=>m.author.id))];
    let cursor=0;
    const worker=async()=>{
      while(cursor<ids.length){
        const id=ids[cursor++],memberKey=guildId+':'+id;
        await Promise.all([
          guildId&&!members.has(memberKey)&&!list.some(m=>m.author&&m.author.id===id&&m.member&&Array.isArray(m.member.roles))?ensureMember(guildId,id):Promise.resolve(),
          ensureUser(id)
        ]);
      }
    };
    await Promise.all([worker(),worker(),worker()]);
    if(version===generation&&(!guildId||activeGuild===guildId))renderMessages(true);
  }
  function resolveMention(type,id){
    if(type==='role'){
      const role=rolesByGuild.get(activeGuild)?.get(id);
      return role?{text:'@'+role.name,color:roleColor(role)}:{text:'@unknown-role'};
    }
    if(type==='user'){
      const member=members.get(activeGuild+':'+id),user=users.get(id)||(member&&member.user);
      const name=(member&&member.nick)||(user&&user.global_name)||(user&&user.username);
      const presence=presenceByUser.get(id),activity=(presence&&presence.activities||[]).find(a=>a&&a.name);
      const avatar=user?avatarUrl({author:user,guild_id:activeGuild},member):'';
      const title=activity?((activity.type===0?'Playing ':activity.type===2?'Listening to ':activity.type===3?'Watching ':'')+activity.name):'';
      return name?{text:'@'+name,avatar,title,color:memberColor(member)}:{text:'@unknown-user'};
    }
    if(type==='channel')return{text:'#'+(store.ccache[id]||'unknown')};
    return null;
  }
  setChatMentionResolver(resolveMention);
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
  function memberColor(member,guildId=activeGuild){
    if(!member||!Array.isArray(member.roles))return '';
    const roles=rolesByGuild.get(guildId);if(!roles)return '';
    const ranked=member.roles.map(id=>roles.get(id)).filter(Boolean).sort((a,b)=>(b.position||0)-(a.position||0));
    return roleColor(ranked.find(role=>roleColor(role))||null);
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
  function serverTagFor(m){
    const member=memberFor(m),author=m.author||{},cachedUser=users.get(author.id);
    const primary=(cachedUser&&cachedUser.primary_guild)||(author.primary_guild)||(member&&member.user&&member.user.primary_guild);
    if(!primary||primary.identity_enabled!==true||!primary.identity_guild_id||!primary.tag)return null;
    return primary;
  }
  function beginReply(message,sender=quickReplySender()){
    if(!message||!message.id||!activeChannel)return;
    sender=sender==='webhook'?'webhook':'bot';
    const author=message.author||{},member=memberFor(message);
    replyTarget={id:message.id,channelId:message.channel_id||activeChannel,guildId:message.guild_id||activeGuild,sender,author:(member&&member.nick)||author.global_name||author.username||'Unknown user',preview:String(message.content||'[Message]').replace(/\s+/g,' ').slice(0,120)};
    const bar=$('chatReplyBar'),label=$('chatReplyLabel'),status=$('chatReplyStatus');
    if(bar&&label){label.textContent='Replying as '+(sender==='webhook'?'Webhook':'Bot')+' to '+replyTarget.author+' · '+replyTarget.preview;bar.hidden=false}
    if(status)status.textContent='';
    const sendButton=$('send');if(sendButton)sendButton.onclick=sendReply;
    if(composer)composer.focus({preventScroll:true});
  }
  function clearReply(){
    replyTarget=null;
    const bar=$('chatReplyBar');if(bar)bar.hidden=true;
    const status=$('chatReplyStatus');if(status)status.textContent='';
    const sendButton=$('send');if(sendButton)sendButton.onclick=()=>send();
  }
  async function sendReply(){
    if(!replyTarget||!activeChannel)return;
    if(replyTarget.channelId!==activeChannel){clearReply();return}
    const draft=currentMsg(),content=(draft.content||'').trim(),status=$('chatReplyStatus');
    if(!content){if(status)status.textContent='Write a message before sending.';return}
    if(draft.files.length||draft.embeds.length||draft.components.length||draft.poll){
      if(status)status.textContent='Replies currently support text only. Remove attachments, embeds, buttons or polls first.';
      return;
    }
    const target={...replyTarget},sendButton=$('send'),isWebhook=target.sender==='webhook';
    const webhook=isWebhook?selected():null;
    if(isWebhook&&(!webhook||!webhook.url||webhook.channelId!==target.channelId)){
      if(status)status.textContent='Select a webhook for this channel before sending a Webhook reply.';
      return;
    }
    if(!isWebhook&&!botReady()){
      if(status)status.textContent='Connect a bot token before sending a Bot reply.';
      return;
    }
    if(sendButton)sendButton.disabled=true;
    if(status)status.textContent='Sending reply…';
    const operation=isWebhook?'Create webhook quote reply':'Create Discord message reply';
    try{
      let response;
      if(isWebhook){
        const jump='https://discord.com/channels/'+(target.guildId||'@me')+'/'+target.channelId+'/'+target.id;
        const header='↪ **'+target.author+'** · [Jump to message]('+jump+')\n';
        const room=Math.max(0,2000-header.length-content.length-5);
        const quote=(target.preview||'[Message]').slice(0,Math.min(120,room));
        const quoted=quote?'> '+quote+'\n\n':'';
        const webhookContent=header+quoted+content;
        if(webhookContent.length>2000){if(status)status.textContent='This message is too long for a quoted Webhook reply. Shorten it or use Bot reply.';return}
        const endpoint=webhook.url+(webhook.url.includes('?')?'&':'?')+'wait=true';
        response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:webhookContent,allowed_mentions:{parse:[]}})});
      }else{
        response=await fetch(BOT_REST_PROXY+'/api/v10/channels/'+encodeURIComponent(activeChannel)+'/messages',{
          method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},
          body:JSON.stringify({content,message_reference:{message_id:target.id,fail_if_not_exists:true},allowed_mentions:{parse:['users','roles']}})
        });
      }
      const raw=await response.text();let result=null;try{result=raw?JSON.parse(raw):null}catch(e){}
      if(!response.ok){
        const message=result&&result.message||('Discord returned HTTP '+response.status);
        if(status)status.textContent=message;
        if(typeof addActivity==='function')addActivity('Reply failed',message,'bad',{operation,channelId:activeChannel,messageId:target.id,httpStatus:response.status,discordCode:result&&result.code!==undefined?result.code:null});
        return;
      }
      if(result&&result.id)mergeMessage(result);
      composer.innerHTML='';clearReply();
      if(typeof updatePreview==='function')updatePreview();
      if(typeof addActivity==='function')addActivity('Reply sent',isWebhook?'Discord accepted the quoted Webhook reply.':'Discord accepted the native reply.','ok',{operation,channelId:activeChannel,messageId:target.id});
    }catch(error){
      if(status)status.textContent='Could not reach Discord. Your message is still in the composer.';
      if(typeof addActivity==='function')addActivity('Reply failed','Could not reach Discord.','bad',{operation,channelId:activeChannel,messageId:target.id,causeName:error&&error.name||'Error'});
    }finally{if(sendButton)sendButton.disabled=false}
  }
  function appendReplyReference(col,message){
    const reference=message.message_reference;
    if(!reference||!reference.message_id)return;
    const original=message.referenced_message||records.get(reference.message_id)||null;
    const author=original&&original.author||{},member=original?memberFor(original):null;
    const name=original?((member&&member.nick)||author.global_name||author.username||'Unknown user'):'Original message';
    const snippet=original?(String(original.content||'').replace(/\\s+/g,' ').slice(0,120)||'[Attachment or embed]'):'Message unavailable';
    const preview=el('button',{type:'button',class:'chat-reply-reference'});
    preview.append(el('span',{class:'chat-reply-reference-author',text:name}),el('span',{class:'chat-reply-reference-text',text:snippet}));
    preview.addEventListener('click',()=>{
      const target=messages.querySelector('.chat-message[data-message-id="'+reference.message_id+'"]');
      if(!target)return;
      target.scrollIntoView({block:'center',behavior:'smooth'});
      target.classList.add('reply-target-highlight');
      setTimeout(()=>target.classList.remove('reply-target-highlight'),1400);
    });
    col.append(preview);
  }
  function attachQuickReplyInteractions(row,m){
    row.tabIndex=0;row.setAttribute('aria-keyshortcuts','R');
    row.addEventListener('keydown',event=>{
      if(event.key.toLowerCase()!=='r'||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.isComposing||event.target!==row)return;
      event.preventDefault();beginReply(m,quickReplySender());
    });
    let tracking=false,startX=0,startY=0;
    row.addEventListener('touchstart',event=>{
      if(!event.touches||event.touches.length!==1)return;
      const target=event.target;
      if(target&&target.closest&&target.closest('button,a,input,textarea,video,audio,[contenteditable="true"]'))return;
      startX=event.touches[0].clientX;startY=event.touches[0].clientY;tracking=true;row.classList.remove('quick-reply-swiping');
    },{passive:true});
    row.addEventListener('touchmove',event=>{
      if(!tracking||!event.touches||!event.touches[0])return;
      const dx=event.touches[0].clientX-startX,dy=event.touches[0].clientY-startY;
      if(Math.abs(dy)>Math.abs(dx)*1.15&&Math.abs(dy)>12){tracking=false;row.classList.remove('quick-reply-swiping');return}
      if(dx<-18&&Math.abs(dx)>Math.abs(dy)*1.25)row.classList.add('quick-reply-swiping');
      if(dx<=-76&&Math.abs(dx)>Math.abs(dy)*1.4){tracking=false;row.classList.remove('quick-reply-swiping');row.classList.add('quick-reply-triggered');beginReply(m,quickReplySender());setTimeout(()=>row.classList.remove('quick-reply-triggered'),650)}
    },{passive:true});
    const finishSwipe=()=>{tracking=false;row.classList.remove('quick-reply-swiping')};
    ['touchend','touchcancel'].forEach(type=>row.addEventListener(type,finishSwipe,{passive:true}));
  }
  function attachReplyAction(row,m){
    if(m.deleted)return;
    const webhook=selected(),url=webhook&&webhook.url||'',match=/webhooks\/(\d+)\//.exec(url);
    const canManage=!!(m.webhook_id&&match&&match[1]===m.webhook_id&&typeof openSheet==='function');
    const actions={reply:()=>beginReply(m,quickReplySender()),replyBot:()=>beginReply(m,'bot'),replyWebhook:()=>beginReply(m,'webhook'),copy:()=>m.content||''};
    attachQuickReplyInteractions(row,m);
    if(canManage){row._replyActions=actions;return}
    row._act=actions;
    row.addEventListener('contextmenu',event=>{event.preventDefault();if(row._act)openSheet(row)});
    let holdTimer=0,holdX=0,holdY=0;
    row.addEventListener('touchstart',event=>{if(!row._act||!event.touches||!event.touches[0])return;holdX=event.touches[0].clientX;holdY=event.touches[0].clientY;holdTimer=setTimeout(()=>{holdTimer=0;if(row.isConnected&&row._act)openSheet(row)},500)},{passive:true});
    const cancelHold=()=>{if(holdTimer){clearTimeout(holdTimer);holdTimer=0}};
    row.addEventListener('touchmove',event=>{const point=event.touches&&event.touches[0];if(point&&(Math.abs(point.clientX-holdX)>12||Math.abs(point.clientY-holdY)>12))cancelHold()},{passive:true});
    ['touchend','touchcancel'].forEach(type=>row.addEventListener(type,cancelHold,{passive:true}));
  }
  function attachWebhookActions(row,m){
    const webhook=selected(),url=webhook&&webhook.url||'',match=/\/webhooks\/(\d+)\/([^/?#]+)/.exec(url);
    if(m.deleted||!m.webhook_id||!match||match[1]!==m.webhook_id||typeof openSheet!=='function')return;
    const endpoint=url.replace(/\/+$/,'');
    const cached=Array.isArray(msgDB)?msgDB.find(item=>item.id===m.id):null;
    const flash=text=>{
      const col=row.querySelector('.col');if(!col)return;
      const note=el('div',{class:'chat-action-status',text});
      col.append(note);setTimeout(()=>note.remove(),4000);
    };
    const edit=()=>{
      if(cached&&typeof loadEdit==='function'){loadEdit(cached,endpoint+'/messages/'+m.id,cached.thread||'');return}
      const col=row.querySelector('.col');if(!col)return;
      const body=col.querySelector('.body');
      const textarea=el('textarea',{class:'chat-inline-edit',rows:'3'});textarea.value=m.content||'';
      const save=el('button',{type:'button',text:'Save'}),cancel=el('button',{type:'button',class:'ghost',text:'Cancel'}),status=el('span',{class:'chat-action-status'});
      const actions=el('div',{class:'chat-inline-actions'},save,cancel,status);
      const editor=el('div',{class:'chat-inline-editor'},textarea,actions);
      if(body){body.after(editor);body.hidden=true}else col.append(editor);
      cancel.onclick=()=>{editor.remove();if(body)body.hidden=false};
      save.onclick=async()=>{
        save.disabled=true;status.textContent='Saving…';
        try{
          const response=await fetch(endpoint+'/messages/'+m.id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:textarea.value})});
          if(!response.ok){status.textContent='Could not edit ('+response.status+').';if(typeof addActivity==='function')addActivity('Chat message edit failed',status.textContent,'bad',{operation:'Edit webhook message',messageId:m.id,httpStatus:response.status});save.disabled=false;return}
          const updated=await response.json();editor.remove();if(body)body.hidden=false;mergeMessage(updated);
        }catch(e){status.textContent='Could not reach Discord.';if(typeof addActivity==='function')addActivity('Chat message edit failed',status.textContent,'bad',{operation:'Edit webhook message',messageId:m.id,causeName:e&&e.name||'Error',causeMessage:redactDiagnosticText(e&&e.message||'')});save.disabled=false}
      };
    };
    const del=async()=>{
      try{
        const response=await fetch(endpoint+'/messages/'+m.id,{method:'DELETE'});
        if(response.ok||response.status===204)applyDelete(m.id);
        else{flash('Could not delete the message ('+response.status+').');if(typeof addActivity==='function')addActivity('Chat message delete failed','Discord returned HTTP '+response.status,'bad',{operation:'Delete webhook message',messageId:m.id,httpStatus:response.status})}
      }catch(e){flash('Could not reach Discord.');if(typeof addActivity==='function')addActivity('Chat message delete failed','Could not reach Discord.','bad',{operation:'Delete webhook message',messageId:m.id,causeName:e&&e.name||'Error',causeMessage:redactDiagnosticText(e&&e.message||'')})}
    };
    const refresh=async()=>{
      try{
        const response=await fetch(endpoint+'/messages/'+m.id);
        if(!response.ok){flash('Could not refresh the message ('+response.status+').');if(typeof addActivity==='function')addActivity('Chat message refresh failed','Discord returned HTTP '+response.status,'bad',{operation:'Refresh webhook message',messageId:m.id,httpStatus:response.status});return}
        mergeMessage(await response.json());
      }catch(e){flash('Could not reach Discord.');if(typeof addActivity==='function')addActivity('Chat message refresh failed','Could not reach Discord.','bad',{operation:'Refresh webhook message',messageId:m.id,causeName:e&&e.name||'Error',causeMessage:redactDiagnosticText(e&&e.message||'')})}
    };
    row._act=Object.assign({},row._replyActions||{},{edit,del,refresh});
    row.addEventListener('contextmenu',event=>{event.preventDefault();if(row._act)openSheet(row)});
    let holdTimer=0,holdX=0,holdY=0;
    row.addEventListener('touchstart',event=>{
      if(!row._act||!event.touches||!event.touches[0])return;
      holdX=event.touches[0].clientX;holdY=event.touches[0].clientY;
      holdTimer=setTimeout(()=>{holdTimer=0;if(row.isConnected&&row._act)openSheet(row)},500);
    },{passive:true});
    const cancelHold=()=>{if(holdTimer){clearTimeout(holdTimer);holdTimer=0}};
    row.addEventListener('touchmove',event=>{
      const point=event.touches&&event.touches[0];
      if(point&&(Math.abs(point.clientX-holdX)>12||Math.abs(point.clientY-holdY)>12))cancelHold();
    },{passive:true});
    ['touchend','touchcancel'].forEach(type=>row.addEventListener(type,cancelHold,{passive:true}));
  }
  function renderOne(m,previous){
    const author=m.author||{},member=memberFor(m),role=roleFor(m);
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
      const serverTag=serverTagFor(m);
      if(serverTag){
        const tag=badge(serverTag.tag,'server-tag');tag.title='Server tag';
        if(serverTag.badge)tag.prepend(el('img',{class:'server-tag-badge',src:'https://cdn.discordapp.com/guild-tag-badges/'+serverTag.identity_guild_id+'/'+serverTag.badge+'.png?size=32',alt:''}));
        head.append(tag);
      }
      const isApp=!!(m.webhook_id||m.application_id||m.application||author.bot);
      if(isApp){
        const webhook=selected()&&selected().url||'',match=/\/api(?:\/v\d+)?\/webhooks\/(\d+)/.exec(webhook);
        const editable=!!(m.webhook_id&&match&&match[1]===m.webhook_id);
        head.append(badge('APP','app'+(editable?' editable':'')));
      }
      head.append(el('span',{class:'ts',text:fmtFull(stamp)}));
      if(m.edited_timestamp)head.append(el('span',{class:'edited',text:'(edited)'}));
      col.append(head);
    }else if(m.edited_timestamp)col.append(el('span',{class:'edited',text:'(edited)'}));
    appendReplyReference(col,m);
    if(m.deleted)col.append(el('span',{class:'chat-deleted',text:'(deleted)'}));
    if(m.content){const body=el('div',{class:'body'});renderBody(body,m.content);col.append(body)}
    else if(!m.deleted&&!((m.attachments||[]).length||(m.embeds||[]).length||(m.components||[]).length||m.poll))col.append(el('div',{class:'chat-empty-content',text:contentIntentEnabled?'[No text content]':'[Message content unavailable — enable Message Content intent]'}));
    (m.attachments||[]).forEach(a=>appendAttachment(col,a));
    (m.embeds||[]).forEach(e=>{try{col.append(buildEmbed(e))}catch(err){}});
    if(m.components&&m.components.length)appendComponents(col,m.components);
    if(m.poll){try{col.append(buildPoll(m.poll))}catch(err){}}
    (m.stickers||[]).forEach(s=>{if(s.name)col.append(el('div',{class:'chat-sticker',text:'Sticker: '+s.name}))});
    row.append(col);
    attachReplyAction(row,m);
    attachWebhookActions(row,m);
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
    cacheAuthor(m);
    const next=Object.assign({},old,m);
    if(old.deleted||deletedIds.has(m.id))next.deleted=true;
    records.set(m.id,next);
    writeChatCache();
    renderMessages(true);
  }
  function applyDelete(id){
    deletedIds.add(id);
    const old=records.get(id);if(!old)return;
    old.deleted=true;old.deletedAt=Date.now();records.set(id,old);writeChatCache();renderMessages(true);
  }
  async function refreshHistory(){
    const w=selected(),channel=w&&w.channelId,guild=w&&w.guildId;
    if(!botReady()){say('Connect a bot token to load chat history. User-token sessions are not used for bot chat.');return}
    if(!channel||!snowflake.test(channel)){say('Select a webhook with a valid channel ID first.');return}
    const version=++generation;
    const channelChanged=activeChannel!==channel;
    if(channelChanged){activeChannel=channel;activeGuild=guild||'';restoreChatCache(channel)}else if(guild)activeGuild=guild;
    beforeId=records.size?[...records.values()].sort((a,b)=>tsOf(a)-tsOf(b))[0].id:'';canLoadOlder=records.size>=50;
    if(!records.size)messages.replaceChildren();
    say('Loading the latest messages…');
    emit('whsender:chat-open',{channelId:channel,guildId:activeGuild});
    try{
      const [list,channelInfo]=await Promise.all([
        api('/channels/'+channel+'/messages?limit=50',auth),
        activeGuild?Promise.resolve(null):api('/channels/'+channel,auth).catch(()=>null)
      ]);
      if(version!==generation)return;
      if(!activeGuild&&channelInfo&&channelInfo.guild_id)activeGuild=channelInfo.guild_id;
      if(!Array.isArray(list))throw new Error('Discord returned an unexpected message list.');
      list.forEach(m=>{cacheAuthor(m);const old=records.get(m.id)||{},next=Object.assign({},old,m);if(deletedIds.has(m.id))next.deleted=true;records.set(m.id,next)});
      const oldestCached=[...records.values()].sort((a,b)=>tsOf(a)-tsOf(b))[0];
      beforeId=oldestCached?oldestCached.id:'';
      canLoadOlder=list.length===50||records.size>=50;
      hasLoadedHistory=true;
      writeChatCache();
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
      list.forEach(m=>{cacheAuthor(m);const old=records.get(m.id),next=Object.assign({},m,old||{});if(deletedIds.has(m.id))next.deleted=true;records.set(m.id,next)});
      if(list.length)beforeId=list[list.length-1].id;
      canLoadOlder=list.length===50;
      writeChatCache();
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
      list.forEach(m=>{cacheAuthor(m);const old=records.get(m.id)||{},next=Object.assign({},old,m);if(deletedIds.has(m.id))next.deleted=true;records.set(m.id,next)});
      writeChatCache();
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
  const PULL_REFRESH_THRESHOLD=72;
  const pullIndicators={top:pullIndicator,bottom:$('chatPullRefreshBottom')};
  let pullEdge='auto';
  const paintPull=()=>{
    const resisted=Math.min(PULL_REFRESH_THRESHOLD,pullDistance*.72);
    messages.classList.toggle('pull-dragging',pullActive);
    messages.style.transform=pullActive?(pullEdge==='top'?'translate3d(0,'+resisted+'px,0)':'translate3d(0,-'+resisted+'px,0)'):pullRefreshing?(pullEdge==='top'?'translate3d(0,48px,0)':'translate3d(0,-48px,0)'):'';
    Object.entries(pullIndicators).forEach(([edge,indicator])=>{
      if(!indicator)return;
      const active=pullActive&&pullEdge===edge;
      const visible=pullRefreshing&&pullEdge===edge;
      indicator.style.height=(visible?48:active?resisted:0)+'px';
      const label=indicator.querySelector('.chat-pull-refresh-label');
      if(label)label.textContent=pullRefreshing?'Loading new messages…':active&&pullDistance>=PULL_REFRESH_THRESHOLD?'Release to load new messages':edge==='bottom'?'Pull up for new messages':'Pull down for new messages';
      indicator.classList.toggle('ready',active&&pullDistance>=PULL_REFRESH_THRESHOLD);
      indicator.classList.toggle('refreshing',pullRefreshing&&pullEdge===edge);
      indicator.setAttribute('aria-busy',String(pullRefreshing&&pullEdge===edge));
    });
  };
  const atTop=()=>messages.scrollTop<=1;
  const atBottom=()=>messages.scrollHeight-messages.clientHeight-messages.scrollTop<=2;
  messages.addEventListener('touchstart',e=>{
    if(refreshingLatest||!e.touches||!e.touches[0])return;
    const top=atTop(),bottom=atBottom();
    if(!top&&!bottom)return;
    pullEdge=top&&bottom?'auto':top?'top':'bottom';
    pullStartY=e.touches[0].clientY;pullStartScrollTop=messages.scrollTop;pullDistance=0;pullActive=true;paintPull();
  },{passive:true});
  messages.addEventListener('touchmove',e=>{
    if(!pullActive||!e.touches||!e.touches[0])return;
    const delta=e.touches[0].clientY-pullStartY;
    if(pullEdge==='auto'&&delta!==0)pullEdge=delta>0?'top':'bottom';
    if((pullEdge==='top'&&messages.scrollTop>pullStartScrollTop+2)||(pullEdge==='bottom'&&messages.scrollTop<pullStartScrollTop-2)){
      pullActive=false;pullDistance=0;paintPull();return;
    }
    pullDistance=Math.max(0,pullEdge==='top'?delta:-delta);
    if(pullDistance>0)e.preventDefault();
    paintPull();
  },{passive:false});
  messages.addEventListener('touchend',async()=>{
    if(!pullActive)return;
    const shouldRefresh=pullDistance>=PULL_REFRESH_THRESHOLD&&!refreshingLatest;
    pullActive=false;pullDistance=0;
    if(shouldRefresh){pullRefreshing=true;paintPull();await refreshLatest();pullRefreshing=false;}
    paintPull();
  },{passive:true});
  messages.addEventListener('touchcancel',()=>{pullActive=false;pullDistance=0;paintPull()},{passive:true});
  messages.addEventListener('scroll',()=>{
    const top=messages.scrollTop;
    if(top<lastScrollTop&&top<100&&canLoadOlder&&!loading)loadOlder();
    lastScrollTop=top;
  },{passive:true});
  window.addEventListener('whsender:channel-selected',e=>{
    const next=e.detail&&e.detail.channelId||'';
    if(replyTarget&&next!==replyTarget.channelId)clearReply();
    if(!opened)return;
    if(next!==activeChannel){hasLoadedHistory=false;refreshHistory()}
  });
  window.addEventListener('whsender:message-create',e=>mergeMessage(e.detail));
  window.addEventListener('whsender:message-update',e=>mergeMessage(e.detail));
  window.addEventListener('whsender:poll-vote',e=>{
    const d=e.detail||{},channelId=d.channel_id,messageId=d.message_id,record=records.get(messageId);
    if(channelId!==activeChannel||!messageId||!record||!record.poll)return;
    const pending=pollRefreshTimers.get(messageId);if(pending)clearTimeout(pending);
    pollRefreshTimers.set(messageId,setTimeout(async()=>{
      pollRefreshTimers.delete(messageId);
      if(channelId!==activeChannel)return;
      try{mergeMessage(await api('/channels/'+channelId+'/messages/'+messageId,auth,{operation:'Refresh poll results'}))}catch(e){if(typeof addActivity==='function')addActivity('Poll results refresh failed',errMsg(e),'bad',{operation:'Refresh poll results',channelId,messageId,httpStatus:e&&e.status||null,discordCode:e&&e.discordCode!==undefined?e.discordCode:null})}
    },180));
  });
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
  window.addEventListener('whsender:guild-member',e=>{
    const d=e.detail||{},member=d.member,user=member&&member.user;
    if(!d.guild_id||!user||!user.id)return;
    members.set(d.guild_id+':'+user.id,member);users.set(user.id,user);renderMessages(true);
  });
  window.addEventListener('whsender:guild-member-remove',e=>{
    const d=e.detail||{},user=d.user||{};if(d.guild_id&&user.id)members.delete(d.guild_id+':'+user.id);renderMessages(true);
  });
  window.addEventListener('whsender:presence-update',e=>{
    const d=e.detail||{},user=d.user||{};if(!user.id)return;presenceByUser.set(user.id,d);renderMessages(true);
  });
  window.addEventListener('whsender:gateway-status',e=>{
    const d=e.detail||{};liveConnected=!!d.connected;const connecting=!!d.connecting&&!liveConnected;userDownIntent=false;
    button.classList.toggle('live-connected',liveConnected);
    button.classList.toggle('live-connecting',connecting);
    button.classList.toggle('live-disconnected',!liveConnected&&!connecting);
    button.title=liveConnected?'Live chat connected':connecting?'Connecting to Discord Gateway…':'Live chat disconnected';
    button.setAttribute('aria-label',button.title);
  });
  const autoLive=$('chatLiveAutoConnect');
  if(autoLive){autoLive.checked=store.chatLiveAutoConnect===true;autoLive.addEventListener('change',()=>emit('whsender:live-auto-connect',{enabled:autoLive.checked}))}
  const quickReplySetting=$('chatQuickReplyDefault');
  if(quickReplySetting){quickReplySetting.value=quickReplyDefault;quickReplySetting.addEventListener('change',()=>{quickReplyDefault=quickReplySetting.value==='webhook'?'webhook':'bot';try{localStorage.setItem(QUICK_REPLY_KEY,quickReplyDefault)}catch(e){}})}
  const channelLoadButton=$('botChannelsLoad'),channelStatus=$('botChannelsStatus'),channelList=$('botChannelsList');
  let botChannelGroups=[];
  const hiddenChannelIds=()=>new Set(Array.isArray(store.hiddenChatChannels)?store.hiddenChatChannels:[]);
  async function botPost(path,body,operation){
    const response=await fetch(BOT_REST_PROXY+'/api/v10'+path,{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const raw=await response.text();let data=null;try{data=raw?JSON.parse(raw):null}catch(e){}
    if(!response.ok){const error=Object.assign(new Error(data&&data.message||('HTTP '+response.status)),{status:response.status,discordCode:data&&data.code,discordMessage:data&&data.message,endpoint:path,operation});if(typeof addActivity==='function')addActivity(operation+' failed',errMsg(error),'bad',{operation,endpoint:safeRestEndpoint(path),method:'POST',transport:'http',httpStatus:response.status,discordCode:error.discordCode||null,discordMessage:redactDiagnosticText(error.discordMessage||''),responseBody:redactDiagnosticText(raw)});throw error}
    if(typeof addActivity==='function')addActivity(operation+' succeeded','Discord returned HTTP '+response.status,'ok',{operation,endpoint:safeRestEndpoint(path),method:'POST',httpStatus:response.status});
    return data;
  }
  function renderBotChannels(){
    if(!channelList)return;channelList.replaceChildren();const hidden=hiddenChannelIds();
    botChannelGroups.forEach(group=>{
      const section=el('section',{class:'bot-channel-group'});section.append(el('strong',{class:'bot-channel-guild',text:group.name}));
      group.channels.forEach(channel=>{
        if(hidden.has(channel.id))return;
        const row=el('div',{class:'bot-channel-row'}),info=el('div',{class:'bot-channel-info'});
        info.append(el('b',{text:'# '+channel.name}),el('small',{text:channel.type===5?'Announcement':channel.type===15?'Forum':channel.type===16?'Media':'Text'}));
        const count=group.webhooks?group.webhooks.filter(w=>w.channel_id===channel.id).length:null;
        const indicator=el('span',{class:'bot-webhook-state '+(group.webhooks?'available':'unknown'),text:group.webhooks?'Manage Webhooks available · '+count+' existing':'Could not verify · check permissions or General Log'});
        const actions=el('div',{class:'bot-channel-actions'});
        const create=el('button',{type:'button',class:'ghost',text:'Create bot webhook'});
        create.disabled=false;
        create.title=group.webhooks?'Create a webhook in this channel':'Try creating a webhook; Discord will check the bot permission';
        create.addEventListener('click',()=>createBotWebhook(group,channel,create));
        const hide=el('button',{type:'button',class:'ghost',text:'Hide'});hide.addEventListener('click',()=>setChannelHidden(channel.id,true));
        actions.append(create,hide);row.append(info,indicator,actions);section.append(row);
      });
      channelList.append(section);
    });
    const hiddenIds=[...hiddenChannelIds()];
    if(hiddenIds.length){const section=el('section',{class:'bot-channel-group'});section.append(el('strong',{class:'bot-channel-guild',text:'Hidden channels'}));hiddenIds.forEach(id=>{const channel=botChannelGroups.flatMap(g=>g.channels).find(c=>c.id===id),row=el('div',{class:'bot-channel-row'});row.append(el('span',{text:channel?'# '+channel.name:id}));const unhide=el('button',{type:'button',class:'ghost',text:'Unhide'});unhide.addEventListener('click',()=>setChannelHidden(id,false));row.append(unhide);section.append(row)});channelList.append(section)}
  }
  function setChannelHidden(id,hidden){const ids=hiddenChannelIds();hidden?ids.add(id):ids.delete(id);store.hiddenChatChannels=[...ids];save();renderBotChannels()}
  async function createBotWebhook(group,channel,buttonEl){
    if(!botReady())return;if(buttonEl)buttonEl.disabled=true;
    try{
      const webhook=await botPost('/channels/'+channel.id+'/webhooks',{name:'Webhook Editor'},'Create bot webhook');
      if(!webhook||!webhook.id||!webhook.token)throw new Error('Discord did not return a usable webhook token.');
      const url='https://discord.com/api/webhooks/'+webhook.id+'/'+webhook.token;
      store.webhooks.forEach(saved=>{if(saved.channelId===channel.id){saved.guildId=saved.guildId||group.id;saved.guildName=saved.guildName||group.name;saved.channelName=saved.channelName||channel.name}});
      store.webhooks.push({url,channelId:channel.id,guildId:group.id,whName:webhook.name||'Webhook Editor',channelName:channel.name,guildName:group.name});
      save();if(typeof renderRail==='function')renderRail();if(typeof renderChans==='function')renderChans();
      if(typeof addActivity==='function')addActivity('Bot webhook added to channel','# '+channel.name+' · '+group.name,'ok',{channelId:channel.id,guildId:group.id,webhookId:webhook.id});
      if(channelStatus)channelStatus.textContent='Created a bot webhook in #'+channel.name+'. It is now selected.';
      renderBotChannels();
    }catch(e){if(channelStatus)channelStatus.textContent='Could not create webhook in #'+channel.name+': '+errMsg(e);if(buttonEl)buttonEl.disabled=false}
  }
  async function loadBotChannels(){
    if(!botReady()){if(channelStatus)channelStatus.textContent='Connect a bot token first.';return}
    if(channelLoadButton)channelLoadButton.disabled=true;if(channelStatus)channelStatus.textContent='Loading servers and channels…';
    try{
      const guilds=await api('/users/@me/guilds',auth,{operation:'List bot servers'});
      if(!Array.isArray(guilds))throw new Error('Discord returned an unexpected server list.');
      let cursor=0;const groups=new Array(guilds.length);
      const worker=async()=>{while(cursor<guilds.length){const index=cursor++,guild=guilds[index];let channels=[],webhooks=null;
        try{const result=await api('/guilds/'+guild.id+'/channels',auth,{operation:'List channels · '+guild.name});channels=Array.isArray(result)?result:[]}
        catch(e){if(typeof addActivity==='function')addActivity('Channel list unavailable',errMsg(e),'bad',{operation:'List guild channels',guildId:guild.id,guildName:guild.name,httpStatus:e&&e.status||null})}
        try{const result=await api('/guilds/'+guild.id+'/webhooks',auth,{operation:'Check webhook availability · '+guild.name});webhooks=Array.isArray(result)?result:[]}
        catch(e){webhooks=null}
        groups[index]={id:guild.id,name:guild.name||'Server',webhooks,channels:channels.filter(c=>[0,5,15,16].includes(c.type)).sort((a,b)=>(a.position||0)-(b.position||0))};
      }};
      await Promise.all([worker(),worker(),worker()]);botChannelGroups=groups.filter(Boolean);
      const total=botChannelGroups.reduce((n,g)=>n+g.channels.length,0);
      if(channelStatus)channelStatus.textContent='Loaded '+total+' viewable text, announcement, forum and media channels across '+botChannelGroups.length+' servers. Webhook availability requires Manage Webhooks.';
      renderBotChannels();
    }catch(e){if(channelStatus)channelStatus.textContent='Could not load bot channels: '+errMsg(e)}
    finally{if(channelLoadButton)channelLoadButton.disabled=false}
  }
  if(channelLoadButton)channelLoadButton.addEventListener('click',loadBotChannels);
  const composer=$('message'),mentionPicker=$('mentionPicker');
  const replyCancel=$('chatReplyCancel');if(replyCancel)replyCancel.addEventListener('click',clearReply);
  let mentionRequestId=0;
  function closeMentionPicker(){if(mentionTimer)clearTimeout(mentionTimer);mentionTimer=0;mentionRequestId++;mentionRange=null;mentionItems=[];if(mentionPicker){mentionPicker.hidden=true;mentionPicker.replaceChildren();const box=mentionPicker.closest('.box');if(box)box.classList.remove('mention-open')}}
  function paintMentionPicker(){
    if(!mentionPicker)return;
    mentionPicker.replaceChildren();
    mentionItems.forEach((item,index)=>{
      const option=el('button',{type:'button',class:'mention-option'+(index===mentionIndex?' active':''),role:'option'});
      if(item.avatar)option.append(el('img',{class:'mention-option-avatar',src:item.avatar,alt:'',loading:'lazy'}));
      const label=el('span',{text:item.label});if(item.color)label.style.color=item.color;option.append(label);
      option.addEventListener('mousedown',e=>e.preventDefault());option.addEventListener('click',()=>insertMention(item));mentionPicker.append(option);
    });
    mentionPicker.hidden=!mentionItems.length;
    const box=mentionPicker.closest('.box');if(box)box.classList.toggle('mention-open',!mentionPicker.hidden);
  }
  function insertMention(item){
    if(!mentionRange||!composer)return;
    const range=mentionRange.cloneRange();range.deleteContents();
    const chip=el('span',{class:'mention composer-mention',text:item.display||item.label.replace(/ · (Member|Role)$/,'')});
    chip.dataset.mentionToken=item.token;chip.contentEditable='false';
    if(item.color)chip.style.color=item.color;
    if(item.avatar)chip.prepend(el('img',{class:'mention-avatar',src:item.avatar,alt:'',loading:'lazy'}));
    const trailing=document.createTextNode(' '),fragment=document.createDocumentFragment();fragment.append(chip,trailing);range.insertNode(fragment);range.setStartAfter(trailing);range.collapse(true);
    const selection=window.getSelection();composer.focus({preventScroll:true});selection.removeAllRanges();selection.addRange(range);closeMentionPicker();
    if(typeof updatePreview==='function')updatePreview();
  }
  function scheduleMentionSuggestions(){
    if(mentionTimer)clearTimeout(mentionTimer);
    mentionRequestId++;
    mentionTimer=setTimeout(refreshMentionSuggestions,70);
  }
  async function refreshMentionSuggestions(){
    const requestId=++mentionRequestId;
    if(!composer||!mentionPicker||!botReady())return closeMentionPicker();
    const selection=window.getSelection();
    if(!selection||!selection.rangeCount||!composer.contains(selection.anchorNode))return closeMentionPicker();
    const caret=selection.getRangeAt(0);
    if(!caret.collapsed)return closeMentionPicker();
    const prefix=caret.cloneRange();prefix.selectNodeContents(composer);
    try{prefix.setEnd(caret.startContainer,caret.startOffset)}catch(e){return closeMentionPicker()}
    const before=prefix.toString(),match=/@([\p{L}\p{N}_ .-]{0,32})$/u.exec(before);
    if(!match)return closeMentionPicker();
    const startOffset=before.length-match[0].length,walker=document.createTreeWalker(composer,NodeFilter.SHOW_TEXT);
    let node,remaining=startOffset,startNode=null,startNodeOffset=0;
    while((node=walker.nextNode())){
      const length=node.textContent.length;
      if(remaining<=length){startNode=node;startNodeOffset=remaining;break}
      remaining-=length;
    }
    if(!startNode)return closeMentionPicker();
    const replacement=document.createRange();
    try{replacement.setStart(startNode,startNodeOffset);replacement.setEnd(caret.startContainer,caret.startOffset)}catch(e){return closeMentionPicker()}
    mentionRange=replacement;
    const query=match[1].trim().toLocaleLowerCase();
    const peopleById=new Map();
    for(const [key,member] of members.entries()){
      if(member&&member.user&&(!activeGuild||key.startsWith(activeGuild+':'))){
        const user=member.user,name=member.nick||user.global_name||user.username||'';
        if(!query||name.toLocaleLowerCase().includes(query)||String(user.username||'').toLocaleLowerCase().includes(query))
          peopleById.set(user.id,{label:'@'+name+' · Member',display:'@'+name,token:'<@'+user.id+'>',avatar:avatarUrl({author:user,guild_id:activeGuild},member),color:memberColor(member)});
      }
    }
    for(const user of users.values()){
      if(user&&user.id){
        const member=members.get(activeGuild+':'+user.id),name=user.global_name||user.username||'';
        if(name&&!peopleById.has(user.id)&&(!query||name.toLocaleLowerCase().includes(query)||String(user.username||'').toLocaleLowerCase().includes(query)))
          peopleById.set(user.id,{label:'@'+name+' · Member',display:'@'+name,token:'<@'+user.id+'>',avatar:avatarUrl({author:user,guild_id:activeGuild},member),color:memberColor(member)});
      }
    }
    const roleList=[...(rolesByGuild.get(activeGuild)||new Map()).values()];
    const roles=roleList.filter(r=>r&&r.id!==activeGuild&&typeof r.name==='string'&&(!query||r.name.toLocaleLowerCase().includes(query)))
      .sort((a,b)=>(b.position||0)-(a.position||0)).slice(0,6)
      .map(r=>({label:'@'+r.name+' · Role',display:'@'+r.name,token:'<@&'+r.id+'>',color:roleColor(r)}));
    const local=[...peopleById.values(),...roles].slice(0,8);
    mentionItems=local;mentionIndex=0;paintMentionPicker();
    if(activeGuild){
      try{
        const found=await api('/guilds/'+activeGuild+'/members/search?query='+encodeURIComponent(query)+'&limit=8',auth);
        if(requestId!==mentionRequestId)return;
        if(Array.isArray(found)){
          found.forEach(m=>{if(m.user){members.set(activeGuild+':'+m.user.id,m);users.set(m.user.id,m.user)}});
          const remote=found.filter(m=>m.user).slice(0,8).map(m=>({label:'@'+(m.nick||m.user.global_name||m.user.username)+' · Member',display:'@'+(m.nick||m.user.global_name||m.user.username),token:'<@'+m.user.id+'>',avatar:avatarUrl({author:m.user,guild_id:activeGuild},m),color:memberColor(m)}));
          const combined=new Map([...mentionItems,...remote].map(item=>[item.token,item]));
          mentionItems=[...combined.values()].slice(0,8);mentionIndex=0;paintMentionPicker();
        }
      }catch(e){
        if(requestId!==mentionRequestId)return;
        if(!mentionItems.length)closeMentionPicker();
      }
    }
  }
  if(composer){
    composer.addEventListener('keydown',event=>{
      if(!replyTarget||event.isComposing||event.key!=='Enter'||event.shiftKey||event.defaultPrevented)return;
      if(mentionPicker&&!mentionPicker.hidden)return;
      event.preventDefault();event.stopImmediatePropagation();sendReply();
    },true);
    composer.addEventListener('input',scheduleMentionSuggestions);
    composer.addEventListener('keyup',e=>{if(e.key==='@'||e.key==='Backspace'||e.key===' '||e.key.length===1)scheduleMentionSuggestions()});
    composer.addEventListener('compositionend',scheduleMentionSuggestions);
    composer.addEventListener('focus',()=>{if(composer.textContent.endsWith('@'))scheduleMentionSuggestions()});
    composer.addEventListener('keydown',e=>{
      if(mentionPicker&&!mentionPicker.hidden&&mentionItems.length){
        if(e.key==='ArrowDown'){e.preventDefault();mentionIndex=(mentionIndex+1)%mentionItems.length;paintMentionPicker()}
        else if(e.key==='ArrowUp'){e.preventDefault();mentionIndex=(mentionIndex-1+mentionItems.length)%mentionItems.length;paintMentionPicker()}
        else if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();insertMention(mentionItems[mentionIndex])}
        else if(e.key==='Escape')closeMentionPicker();
      }
    });
    composer.addEventListener('blur',()=>setTimeout(closeMentionPicker,120));
  }
  feed.classList.add('chat-mode');view.classList.add('open');button.classList.add('on');
  button.classList.add('live-disconnected');
  if(!botReady())messages.append(el('div',{class:'chat-empty-content',text:'Connect a bot token in Settings to load this channel.'}));
  $('tokforget').addEventListener('click',()=>{records.clear();deletedIds.clear();messages.replaceChildren();hasLoadedHistory=false;liveConnected=false;button.classList.remove('live-connected');button.classList.add('live-disconnected')});
})();