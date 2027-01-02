/* ---------- experimental Gateway live chat ---------- */
(()=>{
  const dialog=document.querySelector('#proto-chat .proto-dialog');
  if(!dialog)return;
  const children=[...dialog.children];
  const channelIndex=children.findIndex(node=>node.tagName==='INPUT');
  const channelInput=channelIndex>=0?children[channelIndex]:null;
  const messages=channelIndex>=0?children[channelIndex+1]:null;
  if(!channelInput||!messages)return;

  const panel=document.createElement('section');
  panel.className='proto-gateway';
  panel.style.cssText='border:1px solid var(--line);border-radius:8px;padding:10px;margin-top:12px';
  const heading=document.createElement('strong');heading.textContent='Live Gateway connection';
  const help=document.createElement('p');help.className='hint';help.textContent='All Gateway intents are requested by default. Enable Server Members, Presence, and Message Content under Developer Portal → Bot → Privileged Gateway Intents. Recent history still loads through REST.';
  const intentLabel=document.createElement('label');intentLabel.className='proto-remember';
  const contentIntent=document.createElement('input');contentIntent.type='checkbox';contentIntent.id='proto-message-content-intent';contentIntent.checked=true;
  const intentText=document.createElement('span');intentText.textContent='Request Message Content intent (enable it in the Developer Portal first)';
  intentLabel.append(contentIntent,intentText);
  const status=document.createElement('div');status.className='proto-status';status.textContent='Not connected.';
  const actions=document.createElement('div');actions.className='proto-actions';
  const makeButton=(label,fn)=>{const b=document.createElement('button');b.type='button';b.className='proto-btn';b.textContent=label;b.addEventListener('click',fn);return b};
  const connectButton=makeButton('Connect live',start);
  const disconnectButton=makeButton('Disconnect',stop);disconnectButton.disabled=true;
  actions.append(disconnectButton,connectButton);
  panel.append(heading,help,intentLabel,status,actions);
  messages.insertAdjacentElement('beforebegin',panel);

  const emit=(name,detail)=>window.dispatchEvent(new CustomEvent(name,{detail}));
  const publishStatus=()=>{
    const text=status.textContent||'';
    emit('whsender:gateway-status',{text,connected:/Live and connected|Connection resumed/.test(text),connecting:/Connecting|waiting for Hello|Requesting Gateway|reconnect/i.test(text),state:/reconnecting/i.test(text)?'reconnecting':'idle'});
  };
  const statusObserver=new MutationObserver(publishStatus);
  statusObserver.observe(status,{childList:true,subtree:true,characterData:true});
  let socket=null,heartbeatTimer=0,firstHeartbeatTimer=0,reconnectTimer=0;
  let heartbeatInterval=0,heartbeatOutstanding=false,sequence=null,sessionId=null,resumeUrl=null,gatewayUrl=null;
  let stopped=true,connecting=false,resumeNext=false,reconnectAttempt=0,connectionGeneration=0;
  let gatewayStage='idle',connectionOpenedAt=0;
  const MAX_RECONNECT_ATTEMPTS=8;
  const GUILDS=1,GUILD_MEMBERS=2,GUILD_MODERATION=4,GUILD_EXPRESSIONS=8,GUILD_INTEGRATIONS=16,GUILD_WEBHOOKS=32,GUILD_INVITES=64,GUILD_VOICE_STATES=128,GUILD_PRESENCES=256,GUILD_MESSAGES=512,GUILD_MESSAGE_REACTIONS=1024,GUILD_MESSAGE_TYPING=2048,DIRECT_MESSAGES=4096,DIRECT_MESSAGE_REACTIONS=8192,DIRECT_MESSAGE_TYPING=16384,MESSAGE_CONTENT=32768,GUILD_SCHEDULED_EVENTS=65536,AUTO_MODERATION_CONFIGURATION=1048576,AUTO_MODERATION_EXECUTION=2097152,GUILD_MESSAGE_POLLS=16777216,DIRECT_MESSAGE_POLLS=33554432;
  const ALL_INTENTS=GUILDS|GUILD_MEMBERS|GUILD_MODERATION|GUILD_EXPRESSIONS|GUILD_INTEGRATIONS|GUILD_WEBHOOKS|GUILD_INVITES|GUILD_VOICE_STATES|GUILD_PRESENCES|GUILD_MESSAGES|GUILD_MESSAGE_REACTIONS|GUILD_MESSAGE_TYPING|DIRECT_MESSAGES|DIRECT_MESSAGE_REACTIONS|DIRECT_MESSAGE_TYPING|MESSAGE_CONTENT|GUILD_SCHEDULED_EVENTS|AUTO_MODERATION_CONFIGURATION|AUTO_MODERATION_EXECUTION|GUILD_MESSAGE_POLLS|DIRECT_MESSAGE_POLLS;
  const clearHeartbeat=()=>{
    if(heartbeatTimer)clearInterval(heartbeatTimer);
    if(firstHeartbeatTimer)clearTimeout(firstHeartbeatTimer);
    heartbeatTimer=firstHeartbeatTimer=0;heartbeatOutstanding=false;heartbeatInterval=0;
  };
  const send=(op,d)=>{if(socket&&socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify({op,d}))};
  const heartbeat=(requested=false)=>{
    if(!socket||socket.readyState!==WebSocket.OPEN)return;
    if(heartbeatOutstanding&&!requested){status.textContent='Gateway heartbeat acknowledgement timed out. Reconnecting…';try{socket.close(4000,'Heartbeat acknowledgement timeout')}catch(e){}return}
    heartbeatOutstanding=true;send(1,sequence);
  };
  const scheduleReconnect=(resume,delay)=>{
    if(stopped||reconnectTimer)return;
    if(reconnectAttempt>=MAX_RECONNECT_ATTEMPTS){fail('Gateway reconnect stopped after '+MAX_RECONNECT_ATTEMPTS+' consecutive attempts. Check the Activity Log, then retry manually.');return}
    resumeNext=!!resume;
    const attempt=reconnectAttempt++;
    const wait=delay===undefined?Math.min(1000*Math.pow(2,attempt),30000):delay;
    status.textContent='Disconnected. Reconnecting in '+Math.ceil(wait/1000)+'s…';
    reconnectTimer=setTimeout(()=>{reconnectTimer=0;openSocket()},wait);
  };
  const clearSession=()=>{sessionId=null;resumeUrl=null;sequence=null;resumeNext=false};
  const fail=(message,details=null)=>{stopped=true;connecting=false;clearHeartbeat();if(reconnectTimer)clearTimeout(reconnectTimer);reconnectTimer=0;disconnectButton.disabled=true;connectButton.disabled=false;status.textContent=message;if(typeof addActivity==='function')addActivity('Gateway connection failed',message,'bad',details)};
  const openSocket=()=>{
    if(stopped||connecting)return;
    connecting=true;clearHeartbeat();gatewayStage='connecting';connectionOpenedAt=Date.now();
    const generation=++connectionGeneration;
    const base=(resumeNext&&sessionId&&resumeUrl)?resumeUrl:gatewayUrl;
    if(!base){fail('Discord did not provide a Gateway URL.');return}
    let url;
    try{url=new URL(base);url.searchParams.set('v','10');url.searchParams.set('encoding','json')}catch(e){fail('Discord returned an invalid Gateway URL.');return}
    status.textContent=resumeNext&&sessionId?'Reconnecting and resuming…':'Connecting to Discord Gateway…';
    try{socket=new WebSocket(url.toString())}catch(e){connecting=false;scheduleReconnect(!!(sessionId&&resumeUrl));return}
    const current=socket;
    current.onopen=()=>{if(generation!==connectionGeneration||stopped)return;connecting=false;gatewayStage='awaiting-hello';status.textContent='Gateway connected; waiting for Hello…'};
    current.onmessage=event=>{
      if(generation!==connectionGeneration||stopped)return;
      let packet;try{packet=JSON.parse(event.data)}catch(e){status.textContent='Received an unreadable Gateway packet.';if(typeof addActivity==='function')addActivity('Gateway packet could not be parsed','Discord sent a WebSocket frame that was not valid JSON.','bad',{transport:'websocket',stage:gatewayStage,causeName:e&&e.name||'SyntaxError',causeMessage:String(e&&e.message||'').slice(0,300)});return}
      if(packet.s!==undefined&&packet.s!==null)sequence=packet.s;
      switch(packet.op){
        case 10:{
          const helloInterval=Number(packet.d&&packet.d.heartbeat_interval)||0;
          if(!helloInterval){fail('Gateway Hello did not include a heartbeat interval.');try{current.close(4002,'Missing heartbeat interval')}catch(e){}return}
          clearHeartbeat();
          heartbeatInterval=helloInterval;
          gatewayStage='hello-received';
          firstHeartbeatTimer=setTimeout(()=>{heartbeat();heartbeatTimer=setInterval(heartbeat,heartbeatInterval)},Math.random()*heartbeatInterval);
          if(resumeNext&&sessionId&&resumeUrl){
            gatewayStage='resume-sent';
            send(6,{token:rawTok,session_id:sessionId,seq:sequence});
          }else{
            const intents=ALL_INTENTS-(contentIntent.checked?0:MESSAGE_CONTENT);
            gatewayStage='identify-sent';
            send(2,{token:rawTok,intents,properties:{os:'browser',browser:'Discord Webhook Editor',device:'Discord Webhook Editor'}});
          }
          break;
        }
        case 0:{
          if(packet.t==='READY'){
            sessionId=packet.d&&packet.d.session_id||null;
            resumeUrl=packet.d&&packet.d.resume_gateway_url||null;
            resumeNext=false;reconnectAttempt=0;gatewayStage='ready';
            status.textContent='Live and connected. Listening for new messages…';if(typeof addActivity==='function')addActivity('Gateway connected','Listening for new messages.','ok',{endpoint:'/gateway/bot',gatewayVersion:10});
          }else if(packet.t==='RESUMED'){
            resumeNext=false;reconnectAttempt=0;gatewayStage='resumed';
            status.textContent='Connection resumed. Missed events restored; listening for new messages…';if(typeof addActivity==='function')addActivity('Gateway session resumed','Live message delivery restored.','ok',{event:'RESUMED'});
          }else if(packet.t==='MESSAGE_CREATE'){
            const m=packet.d||{};
            emit('whsender:message-create',m);
            if(m.channel_id===channelInput.value.trim())renderLiveMessage(m);
          }else if(packet.t==='MESSAGE_UPDATE'){
            emit('whsender:message-update',packet.d||{});
          }else if(packet.t==='MESSAGE_POLL_VOTE_ADD'||packet.t==='MESSAGE_POLL_VOTE_REMOVE'){
            emit('whsender:poll-vote',packet.d||{});
          }else if(packet.t==='MESSAGE_DELETE'){
            emit('whsender:message-delete',packet.d||{});
          }else if(packet.t==='MESSAGE_DELETE_BULK'){
            emit('whsender:message-delete-bulk',packet.d||{});
          }else if(packet.t==='GUILD_ROLE_CREATE'||packet.t==='GUILD_ROLE_UPDATE'){
            const d=packet.d||{};emit('whsender:guild-role',{guild_id:d.guild_id,role:d.role});
          }else if(packet.t==='GUILD_ROLE_DELETE'){
            emit('whsender:guild-role-delete',packet.d||{});
          }else if(packet.t==='GUILD_MEMBER_ADD'||packet.t==='GUILD_MEMBER_UPDATE'){
            const d=packet.d||{};emit('whsender:guild-member',{guild_id:d.guild_id,member:d});
          }else if(packet.t==='GUILD_MEMBER_REMOVE'){
            emit('whsender:guild-member-remove',packet.d||{});
          }else if(packet.t==='PRESENCE_UPDATE'){
            emit('whsender:presence-update',packet.d||{});
          }
          break;
        }
        case 1:
          if(firstHeartbeatTimer){clearTimeout(firstHeartbeatTimer);firstHeartbeatTimer=0;if(!heartbeatTimer)heartbeatTimer=setInterval(heartbeat,heartbeatInterval)}
          heartbeat(true);break;
        case 7:
          gatewayStage='server-requested-reconnect';
          status.textContent='Discord requested a reconnect…';
          try{current.close(4000,'Gateway requested reconnect')}catch(e){}
          scheduleReconnect(!!(sessionId&&resumeUrl),250);
          break;
        case 9:
          gatewayStage='invalid-session';
          if(packet.d===true){status.textContent='Gateway asked to retry the current session…';scheduleReconnect(!!(sessionId&&resumeUrl),1500+Math.random()*3500)}
          else{clearSession();status.textContent='Gateway session expired. Starting a fresh session…';scheduleReconnect(false,1500+Math.random()*3500)}
          try{current.close(4000,'Invalid session')}catch(e){}
          break;
        case 11:heartbeatOutstanding=false;break;
      }
    };
    current.onerror=()=>{if(generation===connectionGeneration&&!stopped){status.textContent='Gateway network error; waiting for reconnect…';if(typeof addActivity==='function')addActivity('Gateway WebSocket error','The browser reported a Gateway transport error.','bad',{transport:'websocket',stage:gatewayStage,readyState:current.readyState})}};
    current.onclose=event=>{
      if(generation!==connectionGeneration||stopped)return;
      const lastHeartbeatInterval=heartbeatInterval;
      clearHeartbeat();connecting=false;
      if(reconnectTimer)return;
      const code=event.code;
      const closeDetails={transport:'websocket',gatewayCloseCode:code,reason:event.reason||'',stage:gatewayStage,connectionDurationMs:connectionOpenedAt?Date.now()-connectionOpenedAt:null,heartbeatIntervalMs:lastHeartbeatInterval||null,wasClean:event.wasClean,reconnectAttempt};
      gatewayStage='closed';
      if(code===4004){fail('Discord rejected the bot token (Gateway 4004). Reconnect with a valid bot token.',closeDetails);return}
      if(code===4010||code===4011||code===4012||code===4013||code===4014){
        const detail=code===4014?'Enable the requested privileged intent in the Developer Portal.':code===4013?'The requested Gateway intents are invalid.':'Discord rejected this Gateway configuration (close code '+code+').';
        fail(detail,closeDetails);return;
      }
      if(code===4007||code===4009||code===1000||code===1001)clearSession();
      if(code!==1000&&code!==1001&&typeof addActivity==='function')addActivity('Gateway disconnected','Connection closed; reconnect will be attempted.','pending',closeDetails);
      scheduleReconnect(!!(sessionId&&resumeUrl));
    };
  };

  function renderLiveMessage(m){
    if(!m.id||[...messages.querySelectorAll('[data-message-id]')].some(row=>row.dataset.messageId===m.id))return;
    const row=document.createElement('article');row.className='proto-message';row.dataset.messageId=m.id;
    const avatar=document.createElement('img');avatar.alt='';avatar.loading='lazy';
    const author=m.author||{},av=author.avatar;
    avatar.src=av?'https://cdn.discordapp.com/avatars/'+author.id+'/'+av+'.png?size=64':'https://cdn.discordapp.com/embed/avatars/0.png';
    const body=document.createElement('div'),head=document.createElement('div'),name=document.createElement('strong'),time=document.createElement('time');
    name.textContent=author.global_name||author.username||'Unknown user';
    time.textContent=m.timestamp?new Date(m.timestamp).toLocaleString():'';
    head.append(name,time);body.append(head);
    const content=document.createElement('p');
    content.textContent=m.content||((m.attachments||[]).length?'[Attachment]':'[Message content unavailable — check Message Content intent]');body.append(content);
    (m.attachments||[]).forEach(a=>{const link=document.createElement('a');link.href=a.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='📎 '+(a.filename||'Attachment');link.style.display='block';link.style.fontSize='12px';body.append(link)});
    row.append(avatar,body);messages.append(row);
  }
  async function start(){
    if(stopped===false)return;
    if(!auth||!auth.startsWith('Bot ')||!rawTok){status.textContent='Connect a bot token first. User-token sessions cannot use the Gateway bot connection.';return}
    const channel=channelInput.value.trim();
    if(!/^\d{17,20}$/.test(channel)){status.textContent='Enter a valid channel ID before connecting.';return}
    stopped=false;connecting=true;reconnectAttempt=0;gatewayStage='requesting-gateway-url';connectButton.disabled=true;disconnectButton.disabled=false;status.textContent='Requesting Gateway URL…';
    try{
      const gateway=await api('/gateway/bot',auth,{operation:'Get Gateway URL'});
      if(stopped)return;
      if(!gateway||typeof gateway.url!=='string'||!gateway.url.startsWith('wss://'))throw new Error('Discord did not return a secure Gateway URL.');
      gatewayUrl=gateway.url;resumeNext=false;clearSession();connecting=false;openSocket();
    }catch(e){fail('Could not start Gateway: '+(typeof errMsg==='function'?errMsg(e):e.message),{endpoint:'/gateway/bot',method:'GET',httpStatus:e&&e.status||null,discordCode:e&&e.discordCode!==undefined?e.discordCode:null,discordMessage:e&&e.discordMessage||'',causeName:e&&e.causeName||'',causeMessage:e&&e.causeMessage||''})}
  }
  function stop(){
    stopped=true;connecting=false;connectionGeneration++;clearHeartbeat();
    if(reconnectTimer)clearTimeout(reconnectTimer);reconnectTimer=0;
    clearSession();gatewayUrl=null;reconnectAttempt=0;
    const current=socket;socket=null;
    if(current&&current.readyState<2){try{current.close(1000,'User disconnected')}catch(e){}}
    disconnectButton.disabled=true;connectButton.disabled=false;status.textContent='Disconnected.';
  }
  window.addEventListener('whsender:chat-open',e=>{
    const d=e.detail||{};if(d.channelId)channelInput.value=d.channelId;
    if(store&&store.chatLiveAutoConnect===true&&stopped)start();
  });
  window.addEventListener('whsender:live-auto-connect',e=>{
    if(store)store.chatLiveAutoConnect=!!(e.detail&&e.detail.enabled);
    if(typeof save==='function')save();
    if(store&&store.chatLiveAutoConnect===true&&stopped&&channelInput.value.trim())start();
  });
  window.addEventListener('whsender:gateway-toggle',()=>stopped?start():stop());
  contentIntent.addEventListener('change',()=>emit('whsender:gateway-config-changed',{messageContent:contentIntent.checked}));
  window.addEventListener('whsender:gateway-config-changed',e=>{
    contentIntent.checked=!!(e.detail&&e.detail.messageContent);
    if(!stopped){stop();start()}
  });
  window.addEventListener('whsender:bot-auth-invalid',stop);
  const forget=document.getElementById('tokforget');
  if(forget)forget.addEventListener('click',stop);
  const mode=document.getElementById('toktype');
  if(mode)mode.addEventListener('change',()=>{if(mode.value==='user'&&!stopped)stop()});
  window.addEventListener('pagehide',stop,{once:true});
  window.addEventListener('beforeunload',stop,{once:true});
})();