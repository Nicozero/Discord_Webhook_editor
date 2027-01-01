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

async function api(path,a){
  const maxRateLimitRetries=3;
  for(let attempt=0;attempt<=maxRateLimitRetries;attempt++){
    let r;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    try{
      r=await fetch('https://discord.com/api/v10'+path,{headers:{Authorization:a},signal:controller.signal});
    }catch(e){
      const errorName=e&&e.name||'Error';
      const errorMessage=e&&e.message||'Unknown browser/network error';
      console.warn('[Discord API] Request failed before a response was received.',{endpoint:path,errorName,errorMessage});
      if(errorName==='AbortError')throw Object.assign(new Error('request timed out'),{timeout:true,causeName:errorName,causeMessage:errorMessage});
      const error=Object.assign(new Error('network'),{net:true,causeName:errorName,causeMessage:errorMessage,endpoint:path});
      if(typeof addActivity==='function')addActivity('Discord API request failed',errMsg(error),'bad',{endpoint:path,method:'GET',transport:'fetch',causeName:errorName,causeMessage:errorMessage});
      throw error;
    }finally{clearTimeout(timer)}
    if(r.status===429){
      const j=await r.json().catch(()=>({}));
      const retry=Number(j.retry_after);
      if(attempt===maxRateLimitRetries)throw Object.assign(new Error('Discord rate limit persisted after 3 retries. Try again shortly.'),{status:429});
      const delay=Number.isFinite(retry)&&retry>0?Math.min(retry*1000,30000):1000;
      await new Promise(resolve=>setTimeout(resolve,delay+100));
      continue;
    }
    if(!r.ok){
      const body=await r.json().catch(()=>null);
      const discordMessage=body&&typeof body.message==='string'?body.message:'';
      const discordCode=body&&body.code!==undefined?body.code:null;
      const requestId=r.headers.get('x-discord-request-id')||r.headers.get('x-request-id')||'';
      const error=Object.assign(new Error(discordMessage||('HTTP '+r.status)),{status:r.status,discordCode,discordMessage,endpoint:path,requestId});
      if(typeof addActivity==='function')addActivity('Discord API request failed',errMsg(error),'bad',{endpoint:path,method:'GET',httpStatus:r.status,statusText:r.statusText||'',discordCode,discordMessage,requestId});
      if(r.status===401&&a===auth&&typeof auth==='string'&&auth.startsWith('Bot ')){
        auth=null;
        if(typeof window!=='undefined')window.dispatchEvent(new Event('whsender:bot-auth-invalid'));
      }
      throw error;
    }
    return r.json();
  }
  throw Object.assign(new Error('Discord rate limit persisted. Try again shortly.'),{status:429});
}
const errMsg=e=>{
  if(e&&e.net)return 'The browser could not complete the request to Discord. Open the GitHub Pages URL in a normal browser tab (not an embedded preview), then check your network, VPN/proxy/firewall, and browser extensions or ad blockers. For technical details, open Developer Tools and check Console and Network.';
  if(e&&e.timeout)return 'The Discord request timed out. Check your connection and try again.';
  if(e&&e.status===401)return 'Discord rejected the token (HTTP 401). Copy the whole token again.';
  if(e&&e.status===403)return 'Discord denied this request (HTTP 403). '+(e.discordMessage||'Check the bot permissions and channel access.');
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

