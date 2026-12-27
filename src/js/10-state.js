/* ---------- state ---------- */
let store={webhooks:[],avatars:['https://cdn.discordapp.com/attachments/641521299805437972/696635031250010153/avatar_Yoshino_Koharu_mk2.png'],wh:0,av:0,name:'Yoshino_Koharu',recent:[],tone:0};
try{const s=JSON.parse(localStorage.getItem('whsender2')||'null');if(s)store=Object.assign(store,s)}catch(e){}
delete store.wk_url; delete store.wk_key;
const save=()=>{try{localStorage.setItem('whsender2',JSON.stringify(store))}catch(e){warnSave()}};
let auth=null;const guildCache={};
store.ccache=store.ccache||{};Object.assign(guildCache,store.gcache||{});
let restBlocked=false;
if(Array.isArray(store.emojiCache))groups.push(...store.emojiCache);
let pending=[],tab='uni',embedOn=false;
const curWh=()=>store.webhooks[store.wh];
const curAv=()=>store.avatars[store.av]||(curWh()&&curWh().whAvatar)||DEFAULT_AV;
const WH_RE=/^https:\/\/(\w+\.)?discord(app)?\.com\/api(\/v\d+)?\/webhooks\/\d+\/[\w-]+/;

async function api(path,a){
  const maxRateLimitRetries=3;
  for(let attempt=0;attempt<=maxRateLimitRetries;attempt++){
    let r;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    try{
      r=await fetch('https://discord.com/api/v10'+path,{headers:{Authorization:a},signal:controller.signal});
    }catch(e){
      if(e.name==='AbortError')throw Object.assign(new Error('request timed out'),{timeout:true});
      throw Object.assign(new Error('network'),{net:true});
    }finally{clearTimeout(timer)}
    if(r.status===429){
      const j=await r.json().catch(()=>({}));
      const retry=Number(j.retry_after);
      if(attempt===maxRateLimitRetries)throw Object.assign(new Error('Discord rate limit persisted after 3 retries. Try again shortly.'),{status:429});
      const delay=Number.isFinite(retry)&&retry>0?Math.min(retry*1000,30000):1000;
      await new Promise(resolve=>setTimeout(resolve,delay+100));
      continue;
    }
    if(!r.ok)throw Object.assign(new Error('HTTP '+r.status),{status:r.status});
    return r.json();
  }
  throw Object.assign(new Error('Discord rate limit persisted. Try again shortly.'),{status:429});
}
const errMsg=e=>e.net?'Could not reach discord.com. Open this file directly in Chrome, Firefox or Edge (not inside a preview pane) and pause any ad blocker for it.':e.timeout?'The Discord request timed out. Check your connection and try again.':e.status===401?'Discord rejected the token (401). Copy the whole token again.':e.status===403?'The token has no access to that (403).':e.message;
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

