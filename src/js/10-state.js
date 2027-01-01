/* ---------- state ---------- */
let store={webhooks:[],avatars:[],wh:0,av:0,name:'Discord',recent:[],tone:0};
try{const s=JSON.parse(localStorage.getItem('whsender2')||'null');if(s)store=Object.assign(store,s)}catch(e){}
if(store.name==='Yoshino_Koharu')store.name='Discord';
if(Array.isArray(store.avatars))store.avatars=store.avatars.filter(u=>!String(u).includes('avatar_Yoshino_Koharu_mk2.png'));
delete store.wk_url; delete store.wk_key;
const profileFields=['webhooks','avatars','wh','av','name'];
const profileId=()=>('profile-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8));
const profileSnapshot=()=>Object.fromEntries(profileFields.map(k=>[k,structuredClone(store[k])]));
const activeProfile=()=>store.profiles?.find(p=>p.id===store.activeProfileId);
function applyProfile(p){profileFields.forEach(k=>{if(p[k]!==undefined)store[k]=structuredClone(p[k])});store.webhooks=Array.isArray(store.webhooks)?store.webhooks:[];store.avatars=Array.isArray(store.avatars)?store.avatars:[];store.wh=Math.max(0,Math.min(Number(store.wh)||0,Math.max(0,store.webhooks.length-1)));store.av=Math.max(0,Number(store.av)||0)}
if(!Array.isArray(store.profiles)||!store.profiles.length){const first={id:profileId(),label:'Default',...profileSnapshot()};store.profiles=[first];store.activeProfileId=first.id}else{store.profiles=store.profiles.filter(p=>p&&typeof p.id==='string');if(!store.profiles.length){const first={id:profileId(),label:'Default',...profileSnapshot()};store.profiles=[first];store.activeProfileId=first.id}if(!store.profiles.some(p=>p.id===store.activeProfileId))store.activeProfileId=store.profiles[0].id;applyProfile(activeProfile())}
store.profiles.forEach(p=>{if(p.name==='Yoshino_Koharu')p.name='Discord';if(Array.isArray(p.avatars))p.avatars=p.avatars.filter(u=>!String(u).includes('avatar_Yoshino_Koharu_mk2.png'))});
const save=()=>{try{const p=activeProfile();if(p)Object.assign(p,profileSnapshot());localStorage.setItem('whsender2',JSON.stringify(store))}catch(e){warnSave()}};
const BOT_REST_PROXY='https://discord-webhook-editor-rest-proxy.nicozeronico.workers.dev';
let auth=null;const guildCache={};
store.ccache=store.ccache||{};Object.assign(guildCache,store.gcache||{});
let restBlocked=false;
if(Array.isArray(store.emojiCache))groups.push(...store.emojiCache);
let pending=[],tab='uni',embedOn=false;
const curWh=()=>store.webhooks[store.wh];
const curAv=()=>store.avatars[store.av]||DEFAULT_AV;
function validWebhookUrl(value){
  if(typeof value!=='string'||value.length>300)return false;
  try{
    const u=new URL(value);
    return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/^(?:[a-z0-9-]+\.)?discord(?:app)?\.com$/i.test(u.hostname)&&/^\/api(?:\/v\d+)?\/webhooks\/\d+\/[\w-]+\/?$/.test(u.pathname)&&!u.search&&!u.hash;
  }catch(e){return false}
}

const REST_DIAGNOSTIC_HEADERS=[
  'content-type','cf-ray','cf-cache-status','server','via','date',
  'x-discord-request-id','x-request-id','x-upstream-cf-ray','retry-after',
  'x-ratelimit-limit','x-ratelimit-remaining','x-ratelimit-reset',
  'x-ratelimit-reset-after','x-ratelimit-bucket','x-ratelimit-scope',
  'x-ratelimit-global'
];
function redactDiagnosticText(value){
  return String(value||'')
    .replace(/(authorization\s*[:=]\s*)(?:Bot|Bearer)\s+[^\s"'<>]+/gi,'$1[redacted]')
    .replace(/\b(?:Bot|Bearer)\s+[A-Za-z0-9._-]{10,}/g,'[redacted authorization]')
    .replace(/\b[\w-]{20,}\.[\w-]{6,}\.[\w-]{20,}\b/g,'[redacted token]')
    .slice(0,2400);
}
function safeRestEndpoint(target){
  try{const url=new URL(String(target),'https://discord.com');return url.pathname.replace(/(\/webhooks\/\d+\/)[^/]+/i,'$1[redacted]')+(url.search||'')}catch(e){return String(target||'').replace(/(\/webhooks\/\d+\/)[^/?]+/ig,'$1[redacted]')}}
function restResponseDiagnostics(response,rawBody,body){
  const headers={};
  REST_DIAGNOSTIC_HEADERS.forEach(name=>{const value=response.headers.get(name);if(value)headers[name]=value.slice(0,300)});
  const contentType=headers['content-type']||'';
  const responseKind=/json/i.test(contentType)?'json':/html/i.test(contentType)?'html':rawBody?'text':'empty';
  return {
    httpStatus:response.status,statusText:response.statusText||'',
    responseKind,contentType:contentType||null,
    discordCode:body&&body.code!==undefined?body.code:null,
    discordMessage:body&&typeof body.message==='string'?redactDiagnosticText(body.message):'',
    requestId:headers['x-discord-request-id']||headers['x-request-id']||null,
    cfRay:headers['cf-ray']||headers['x-upstream-cf-ray']||null,
    responseHeaders:headers,
    responseBody:rawBody?redactDiagnosticText(rawBody):''
  };
}
async function api(path,a,options={}){
  const operation=options.operation||'Discord REST request';
  const maxRateLimitRetries=3;
  let retryAttempts=0;
  for(let attempt=0;attempt<=maxRateLimitRetries;attempt++){
    let r;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    try{
      const target=a&&a.startsWith('Bot ')?BOT_REST_PROXY+'/api/v10'+path:'https://discord.com/api/v10'+path;
      r=await fetch(target,{headers:{Authorization:a},signal:controller.signal});
    }catch(e){
      const errorName=e&&e.name||'Error';
      const errorMessage=redactDiagnosticText(e&&e.message||'Unknown browser/network error');
      const timeout=errorName==='AbortError';
      const error=Object.assign(new Error(timeout?'Discord request timed out':'Discord request failed before an HTTP response was received.'),{
        timeout,net:!timeout,causeName:errorName,causeMessage:errorMessage,endpoint:path,operation
      });
      console.warn('[Discord API] Request failed before a response was received.',{endpoint:safeRestEndpoint(path),operation,failureType:timeout?'timeout':'network',causeName:errorName,causeMessage:errorMessage});
      if(typeof addActivity==='function')addActivity(operation+' failed',errMsg(error),'bad',{
        operation,endpoint:safeRestEndpoint(path),method:'GET',transport:'fetch',
        responseReceived:false,failureType:timeout?'timeout':'network',
        causeName:errorName,causeMessage:errorMessage
      });
      throw error;
    }finally{clearTimeout(timer)}
    const rawBody=await r.text().catch(()=> '');
    let body=null;
    if(rawBody){try{body=JSON.parse(rawBody)}catch(e){}}
    const diagnostics=restResponseDiagnostics(r,rawBody,body);
    if(r.status===429){
      const headerRetry=Number(r.headers.get('retry-after'));
      const bodyRetry=Number(body&&body.retry_after);
      const retrySeconds=Number.isFinite(bodyRetry)&&bodyRetry>0?bodyRetry:
        Number.isFinite(headerRetry)&&headerRetry>0?headerRetry:null;
      const error=Object.assign(new Error('Discord rate limited this request.'),{
        status:429,endpoint:path,operation,retryAfterSeconds:retrySeconds,
        rateLimitScope:r.headers.get('x-ratelimit-scope')||null,
        rateLimitGlobal:(body&&body.global===true)||r.headers.get('x-ratelimit-global')==='true'
      });
      if(attempt===maxRateLimitRetries||retrySeconds===null||retrySeconds>30){
        const detail={...diagnostics,operation,endpoint:safeRestEndpoint(path),method:'GET',
          retryAttempts,retryAfterSeconds:retrySeconds,
          rateLimitScope:error.rateLimitScope,rateLimitGlobal:error.rateLimitGlobal,
          retryStoppedReason:attempt===maxRateLimitRetries?'retry limit reached':
            retrySeconds===null?'Discord did not provide a usable retry delay':
            'retry delay exceeds the 30-second automatic wait limit'};
        if(typeof addActivity==='function')addActivity(operation+' rate limited',errMsg(error),'bad',detail);
        throw error;
      }
      retryAttempts++;
      if(typeof addActivity==='function')addActivity(operation+' rate limited; retrying','Discord returned HTTP 429. Retrying after '+retrySeconds+' seconds.','pending',{...diagnostics,operation,endpoint:safeRestEndpoint(path),method:'GET',retryAttempt:retryAttempts,retryAfterSeconds:retrySeconds,rateLimitScope:error.rateLimitScope,rateLimitGlobal:error.rateLimitGlobal});
      await new Promise(resolve=>setTimeout(resolve,Math.ceil(retrySeconds*1000)+100));
      continue;
    }
    if(!r.ok){
      const error=Object.assign(new Error(diagnostics.discordMessage||('HTTP '+r.status)),{
        status:r.status,discordCode:diagnostics.discordCode,
        discordMessage:diagnostics.discordMessage,endpoint:path,requestId:diagnostics.requestId,
        operation,responseKind:diagnostics.responseKind,cfRay:diagnostics.cfRay
      });
      if(typeof addActivity==='function')addActivity(operation+' failed',errMsg(error),'bad',{
        ...diagnostics,operation,endpoint:safeRestEndpoint(path),method:'GET',transport:'http',
        responseReceived:true
      });
      if(r.status===401&&a===auth&&typeof auth==='string'&&auth.startsWith('Bot ')){
        auth=null;
        if(typeof window!=='undefined')window.dispatchEvent(new Event('whsender:bot-auth-invalid'));
      }
      throw error;
    }
    if(retryAttempts&&typeof addActivity==='function')addActivity(operation+' succeeded after rate-limit retry','Discord returned HTTP '+r.status+' after '+retryAttempts+' retry attempt(s).','ok',{operation,endpoint:safeRestEndpoint(path),method:'GET',httpStatus:r.status,retryAttempts});
    if(!rawBody)return null;
    if(body!==null)return body;
    const error=Object.assign(new Error('Discord returned a successful HTTP status but the response was not valid JSON.'),{
      status:r.status,endpoint:path,operation
    });
    if(typeof addActivity==='function')addActivity(operation+' response could not be parsed',errMsg(error),'bad',{
      ...diagnostics,operation,endpoint:safeRestEndpoint(path),method:'GET',transport:'http',
      responseReceived:true,parseError:'Response body was not valid JSON'
    });
    throw error;
  }
  throw Object.assign(new Error('Discord rate limited this request.'),{status:429,endpoint:path,operation});
}
const errMsg=e=>{
  if(e&&e.net)return 'The browser could not complete the request to Discord. Open the GitHub Pages URL in a normal browser tab (not an embedded preview), then check your network, VPN/proxy/firewall, and browser extensions or ad blockers. For technical details, open Developer Tools and check Console and Network.';
  if(e&&e.timeout)return 'The request timed out before Discord returned an HTTP response. Check your connection and try again.';
  if(e&&e.status===429)return 'Discord rate limited this request (HTTP 429). '+(e.retryAfterSeconds?'Wait '+e.retryAfterSeconds+' seconds before retrying. ':'')+(e.rateLimitGlobal?'This is a global rate limit.':'Check the rate-limit scope in General Log.');
  if(e&&e.status===401)return 'Discord rejected the token or authorization (HTTP 401). Reconnect with a valid token.';
  if(e&&e.status===403&&e.responseKind==='html')return 'Received HTTP 403 with an HTML response instead of Discord’s usual JSON error. This may be an edge or intermediary response. Inspect the response body and any Cloudflare Ray ID in General Log; the header alone does not prove Cloudflare blocked the request.';
  if(e&&e.status===403)return 'Discord denied this request (HTTP 403). '+(e.discordMessage||'Check permissions and channel access. See response details in General Log.');
  return e&&e.message?e.message:'An unexpected error occurred while contacting Discord. Check Developer Tools → Console for details.';
};
function applyCache(w){
  const g=guildCache[w.guildId];if(g){w.guildName=g.name;w.guildIcon=g.icon}
  const c=store.ccache[w.channelId];if(c)w.channelName=c;
}
async function resolveWebhook(w){
  try{const r=await fetch(w.url);if(r.ok){const j=await r.json();w.whName=j.name||w.whName;w.guildId=j.guild_id;w.channelId=j.channel_id;w.whAvatar=j.avatar?`https://cdn.discordapp.com/avatars/${j.id}/${j.avatar}.png?size=32`:null}}catch(e){}
  applyCache(w);
  if(auth&&w.channelId&&!restBlocked){
    try{const c=await api('/channels/'+w.channelId,auth);w.channelName=c.name;store.ccache[w.channelId]=c.name}catch(e){if(e.net)restBlocked=true}
  }
  save();
}

