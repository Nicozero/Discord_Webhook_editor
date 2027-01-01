/* ---------- experimental bot chat + Components V2 prototype ---------- */
(()=>{
  const style=document.createElement('style');
  style.textContent='.proto-btn{border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:7px;padding:7px 10px;font:inherit;font-size:12px;cursor:pointer}.proto-btn:hover{background:var(--hover)}.proto-overlay{position:fixed;inset:0;z-index:1000;background:#0009;display:none;align-items:center;justify-content:center;padding:16px}.proto-overlay.open{display:flex}.proto-dialog{width:min(760px,100%);max-height:min(86vh,900px);overflow:auto;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:12px;padding:18px;box-shadow:0 16px 50px #0005}.proto-dialog h2{font-size:18px;margin:0 0 8px}.proto-dialog label{display:block;font-size:11px;font-weight:700;color:var(--muted);margin:12px 0 5px}.proto-dialog input,.proto-dialog textarea{box-sizing:border-box;width:100%;background:var(--input,var(--bg));color:var(--text);border:1px solid var(--line);border-radius:7px;padding:9px;font:inherit}.proto-dialog textarea{min-height:105px;resize:vertical}.proto-actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px}.proto-status{font-size:12px;color:var(--muted);margin-top:8px;white-space:pre-wrap}.proto-message{padding:10px 0;border-bottom:1px solid var(--line);display:grid;grid-template-columns:34px minmax(0,1fr);gap:9px}.proto-message img{width:32px;height:32px;border-radius:50%}.proto-message strong{font-size:13px}.proto-message time{font-size:10px;color:var(--muted);margin-left:7px}.proto-message p{font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0 0}.proto-preview{border:1px solid var(--line);border-radius:8px;padding:12px;margin-top:10px;white-space:pre-wrap;overflow-wrap:anywhere}.proto-block{display:flex;gap:8px;align-items:center;margin:7px 0}.proto-block textarea{min-height:64px}.proto-remove{flex:0 0 auto}.proto-remember{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--muted);margin-top:8px}.proto-remember input{width:auto}@media(max-width:600px){.proto-overlay{padding:8px}.proto-dialog{padding:14px;max-height:92vh}}';
  document.head.append(style);
  const button=(label,fn,cls='proto-btn')=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.addEventListener('click',fn);return b};
  const overlay=(id,title,description)=>{
    const wrap=document.createElement('div');wrap.className='proto-overlay';wrap.id=id;
    const dlg=document.createElement('section');dlg.className='proto-dialog';dlg.setAttribute('role','dialog');dlg.setAttribute('aria-modal','true');dlg.setAttribute('aria-label',title);
    const h=document.createElement('h2');h.textContent=title;dlg.append(h);
    if(description){const p=document.createElement('p');p.className='hint';p.textContent=description;dlg.append(p)}
    wrap.append(dlg);wrap.addEventListener('mousedown',e=>{if(e.target===wrap)wrap.classList.remove('open')});
    document.body.append(wrap);return {wrap,dlg};
  };
  const addStatus=dlg=>{const s=document.createElement('div');s.className='proto-status';dlg.append(s);return s};
  const channelInput=(dlg,labelText,initial)=>{
    const label=document.createElement('label');label.textContent=labelText;dlg.append(label);
    const input=document.createElement('input');input.type='text';input.inputMode='numeric';input.autocomplete='off';input.placeholder='Discord channel ID';input.value=initial||'';dlg.append(input);return input;
  };
  const botReady=()=>!!(auth&&auth.startsWith('Bot '));
  const selectedChannel=()=>{const w=curWh&&curWh();return w&&w.channelId||''};
  const validChannel=id=>/^\d{17,20}$/.test(id);
  const closeAll=()=>document.querySelectorAll('.proto-overlay.open').forEach(x=>x.classList.remove('open'));

  const SESSION_KEY='whsender_bot_token_session',REMEMBER_KEY='whsender_bot_token_remembered';
  const readStoredBotToken=()=>{try{return localStorage.getItem(REMEMBER_KEY)||sessionStorage.getItem(SESSION_KEY)||''}catch(e){return ''}};
  const clearStoredBotToken=()=>{try{sessionStorage.removeItem(SESSION_KEY);localStorage.removeItem(REMEMBER_KEY)}catch(e){}};
  window.addEventListener('whsender:bot-auth-invalid',()=>{
    clearStoredBotToken();
    rawTok=null;serverList.length=0;sel.clear();
    $('tokstat').style.color='var(--red)';
    $('tokstat').textContent='Discord rejected the active bot token (HTTP 401). The remembered token was cleared. Enter a valid bot token to reconnect.';
    $('upsub').textContent='Webhook mode · reconnect a bot for chat history and Components V2';
    renderServers();
  });
  const persistBotToken=remember=>{
    if(!botReady()||!rawTok)return;
    try{if(remember){localStorage.setItem(REMEMBER_KEY,rawTok);sessionStorage.removeItem(SESSION_KEY)}else{sessionStorage.setItem(SESSION_KEY,rawTok);localStorage.removeItem(REMEMBER_KEY)}}catch(e){console.warn('Could not persist the bot token in browser storage.')}
  };
  const savedBotToken=readStoredBotToken();
  const oldTokGo=$('tokgo').onclick;
  const rememberWrap=document.createElement('label');rememberWrap.className='proto-remember';
  const rememberBox=document.createElement('input');rememberBox.type='checkbox';rememberBox.id='tokremember';
  try{rememberBox.checked=!!localStorage.getItem(REMEMBER_KEY)}catch(e){}
  const rememberText=document.createElement('span');rememberText.textContent='Remember bot token on this device';
  rememberWrap.append(rememberBox,rememberText);$('tok').insertAdjacentElement('afterend',rememberWrap);
  const syncRemember=()=>{rememberWrap.hidden=$('toktype').value==='user'};$('toktype').addEventListener('change',syncRemember);syncRemember();
  $('tokgo').onclick=async()=>{
    const submittedToken=$('tok').value.trim().replace(/^[\"']+|[\"']+$/g,'').replace(/^Bot\s+/i,'');
    const result=typeof oldTokGo==='function'?await oldTokGo():{ok:false};
    if(result&&result.ok&&result.bot&&rawTok===submittedToken){
      persistBotToken(rememberBox.checked);
      $('upsub').textContent='Bot connected · chat history and Components V2 available';
    }else if(result&&result.ok&&!result.bot){
      clearStoredBotToken();
      $('upsub').textContent='User token connected · bot chat prototype unavailable';
    }
    return result;
  };
  const oldForget=$('tokforget').onclick;
  $('tokforget').onclick=()=>{clearStoredBotToken();if(typeof oldForget==='function')oldForget()};
  if(savedBotToken){
    const wasRemembered=(()=>{try{return !!localStorage.getItem(REMEMBER_KEY)}catch(e){return false}})();
    $('toktype').value='bot';rememberBox.checked=wasRemembered;$('tok').value=savedBotToken;
    $('tokstat').textContent='Validating saved bot token…';
    Promise.resolve().then(()=>$('tokgo').onclick()).then(result=>{
      if(result&&!result.ok&&result.status===401){
        clearStoredBotToken();
        $('tokstat').textContent+=' Saved token was rejected and has been removed.';
      }
    });
  }

  const chat=overlay('proto-chat','Channel chat history','Fetch recent Discord messages using the connected bot. The bot needs View Channel and Read Message History permissions.');
  const chatChannel=channelInput(chat.dlg,'CHANNEL ID',selectedChannel());
  const chatMessages=document.createElement('div');chatMessages.style.marginTop='12px';chat.dlg.append(chatMessages);
  const chatStatus=addStatus(chat.dlg);
  const chatActions=document.createElement('div');chatActions.className='proto-actions';chat.dlg.append(chatActions);
  let beforeId='',activeChannel='',loading=false;
  const renderChatMessages=(items,prepend=false)=>{const fragment=document.createDocumentFragment();items.slice().reverse().forEach(m=>{
    const row=document.createElement('article');row.className='proto-message';row.dataset.messageId=m.id;
    const avatar=document.createElement('img');avatar.alt='';avatar.loading='lazy';
    const av=m.author&&m.author.avatar;
    avatar.src=av?'https://cdn.discordapp.com/avatars/'+m.author.id+'/'+av+'.png?size=64':'https://cdn.discordapp.com/embed/avatars/0.png';
    const body=document.createElement('div'),head=document.createElement('div'),name=document.createElement('strong'),time=document.createElement('time');
    name.textContent=m.author&&(m.author.global_name||m.author.username)||'Unknown user';time.textContent=m.timestamp?new Date(m.timestamp).toLocaleString():'';
    head.append(name,time);body.append(head);
    const content=document.createElement('p');content.textContent=m.content||((m.attachments||[]).length?'[Attachment]':'[No readable message content]');body.append(content);
    (m.attachments||[]).forEach(a=>{const link=document.createElement('a');link.href=a.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='📎 '+(a.filename||'Attachment');link.style.display='block';link.style.fontSize='12px';body.append(link)});
    row.append(avatar,body);fragment.append(row);
  });if(prepend)chatMessages.insertBefore(fragment,chatMessages.firstChild);else chatMessages.append(fragment)};
  const olderButton=button('Load older messages',()=>fetchHistory(true));olderButton.hidden=true;
  const fetchHistory=async older=>{
    if(loading)return;
    if(!botReady()){chatStatus.textContent='Connect a bot token first. User-token sessions are not used by this prototype.';return}
    const id=chatChannel.value.trim();if(!validChannel(id)){chatStatus.textContent='Enter a valid channel ID.';return}
    if(older&&id!==activeChannel){chatStatus.textContent='Load the selected channel first.';return}
    loading=true;chatStatus.textContent='Loading messages…';
    try{
      const query='/channels/'+id+'/messages?limit=50'+(older&&beforeId?'&before='+encodeURIComponent(beforeId):'');
      const messages=await api(query,auth,{operation:older?'Load older channel history':'Load recent channel history'});
      if(!Array.isArray(messages))throw new Error('Discord returned an unexpected message list.');
      if(!older){chatMessages.replaceChildren();activeChannel=id;beforeId=''}
      if(messages.length){beforeId=messages[messages.length-1].id;renderChatMessages(messages,older);chatStatus.textContent='Loaded '+messages.length+' messages. If content, embeds, attachments, components or poll fields are empty, check the app’s Message Content privileged intent; it also applies to HTTP API responses.'}
      else chatStatus.textContent=older?'No older messages found.':'Discord returned an empty message list. Check the bot’s effective View Channel and Read Message History permissions; missing Read Message History can produce an empty list. Message Content intent affects content, embeds, attachments, components and poll fields across REST and Gateway responses, but does not make this message list empty.';
      olderButton.hidden=messages.length<50;
    }catch(e){chatStatus.textContent=errMsg(e)}
    finally{loading=false}
  };
  const loadButton=button('Load recent messages',()=>fetchHistory(false));
  chatActions.append(button('Close',()=>chat.wrap.classList.remove('open')),olderButton,loadButton);
  const chatOpen=()=>{chatChannel.value=selectedChannel()||chatChannel.value;chat.wrap.classList.add('open');if(!botReady())chatStatus.textContent='Connect a bot token to retrieve channel history.'};

  const v2=overlay('proto-v2','Components V2 message','Prototype builder. Sends a Components V2 message to the selected channel using the bot REST API.');
  const v2Channel=channelInput(v2.dlg,'CHANNEL ID',selectedChannel());
  const blocks=document.createElement('div');v2.dlg.append(blocks);
  let blockRows=[];
  const addTextBlock=(value='')=>{
    const row=document.createElement('div');row.className='proto-block';
    const area=document.createElement('textarea');area.maxLength=4000;area.placeholder='Text Display content';area.value=value;
    const remove=button('×',()=>{blockRows=blockRows.filter(x=>x!==row);row.remove()},'proto-btn proto-remove');remove.title='Remove Text Display';
    row.append(area,remove);blocks.append(row);blockRows.push(row);
  };
  addTextBlock('');
  const v2Controls=document.createElement('div');v2Controls.className='proto-actions';
  v2Controls.append(button('+ Text Display',()=>addTextBlock()),button('+ Separator',()=>{
    const row=document.createElement('div');row.className='proto-block';row.dataset.separator='true';
    const label=document.createElement('span');label.textContent='Separator';label.style.flex='1';
    const remove=button('×',()=>{blockRows=blockRows.filter(x=>x!==row);row.remove()},'proto-btn proto-remove');row.append(label,remove);blocks.append(row);blockRows.push(row);
  }));
  v2.dlg.append(v2Controls);
  const linkLabel=document.createElement('label');linkLabel.textContent='OPTIONAL LINK BUTTON LABEL';v2.dlg.append(linkLabel);
  const linkText=document.createElement('input');linkText.maxLength=80;linkText.placeholder='Open documentation';v2.dlg.append(linkText);
  const linkUrl=document.createElement('input');linkUrl.type='url';linkUrl.placeholder='https://example.com';v2.dlg.append(linkUrl);
  const preview=document.createElement('div');preview.className='proto-preview';preview.textContent='Components V2 preview';v2.dlg.append(preview);
  const v2Status=addStatus(v2.dlg);
  const updatePreview=()=>{
    preview.replaceChildren();const label=document.createElement('strong');label.textContent='Components V2';preview.append(label);
    blockRows.forEach(row=>{if(row.dataset.separator){preview.append(document.createElement('hr'))}else{const p=document.createElement('p');p.textContent=row.querySelector('textarea').value;preview.append(p)}});
    if(linkText.value&&linkUrl.value){const p=document.createElement('p');p.textContent='🔗 '+linkText.value+' — '+linkUrl.value;preview.append(p)}
  };
  blocks.addEventListener('input',updatePreview);linkText.addEventListener('input',updatePreview);linkUrl.addEventListener('input',updatePreview);
  const v2Actions=document.createElement('div');v2Actions.className='proto-actions';
  const sendV2=button('Send Components V2',async()=>{
    if(!botReady()){v2Status.textContent='Connect a bot token first.';return}
    const channel=v2Channel.value.trim();if(!validChannel(channel)){v2Status.textContent='Enter a valid channel ID.';return}
    const components=[];
    blockRows.forEach(row=>{if(row.dataset.separator)components.push({type:14,divider:true,spacing:1});else{const content=row.querySelector('textarea').value.trim();if(content)components.push({type:10,content})}});
    if(!components.some(c=>c.type===10)){v2Status.textContent='Add at least one non-empty Text Display.';return}
    const url=linkUrl.value.trim(),label=linkText.value.trim();
    if(url||label){if(!url||!label||!/^https:\/\/\S+$/i.test(url)){v2Status.textContent='For a link button, provide both a label and an HTTPS URL.';return}components.push({type:1,components:[{type:2,style:5,label,url}]})}
    const textTotal=blockRows.reduce((n,row)=>n+(row.dataset.separator?0:row.querySelector('textarea').value.length),0);if(textTotal>4000){v2Status.textContent='Text Display content is limited to 4,000 combined characters.';return}if(components.length>10){v2Status.textContent='This prototype uses one Container, which supports up to 10 child components.';return}
    const payload={flags:32768,components:[{type:17,components}]};
    sendV2.disabled=true;v2Status.textContent='Sending…';
    try{await restJson('POST','/channels/'+channel+'/messages',payload,auth,false);v2Status.textContent='Components V2 message sent.';addActivity('Components V2 message sent','Channel '+channel,'ok',{endpoint:'/channels/'+channel+'/messages',method:'POST'})}
    catch(e){v2Status.textContent=errMsg(e);addActivity('Components V2 send failed',errMsg(e),'bad',{endpoint:'/channels/'+channel+'/messages',method:'POST',httpStatus:e&&e.status||null,discordCode:e&&e.discordCode!==undefined?e.discordCode:null,discordMessage:e&&e.discordMessage||e&&e.message||''})}
    finally{sendV2.disabled=false}
  });
  v2Actions.append(button('Close',()=>v2.wrap.classList.remove('open')),sendV2);v2.dlg.append(v2Actions);
  const v2Open=()=>{v2Channel.value=selectedChannel()||v2Channel.value;v2.wrap.classList.add('open');updatePreview();if(!botReady())v2Status.textContent='Connect a bot token to send Components V2 messages.'};
  const toolsRow=document.createElement('div');toolsRow.className='proto-actions';
  toolsRow.append(button('Open chat history',()=>{$('mToken').classList.remove('open');chatOpen()}),button('Open Components V2',()=>{$('mToken').classList.remove('open');v2Open()}));
  $('tokstat').insertAdjacentElement('afterend',toolsRow);

  if(!botReady())$('upsub').textContent='Webhook mode · connect a bot for chat history and Components V2';
  else $('upsub').textContent='Bot connected · chat history and Components V2 available';
  $('tokbtn').addEventListener('click',()=>{setTimeout(()=>{if(botReady())$('tokstat').textContent='Bot token connected. Choose servers for emoji loading, or use Chat history / Components V2.'},0)});
  $('tokforget').addEventListener('click',()=>{$('upsub').textContent='Webhook mode · connect a bot for chat history and Components V2'});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAll()});
})();
