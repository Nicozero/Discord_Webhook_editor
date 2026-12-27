// Scheduled sender. Chunked app publishing enabled.
// Scheduled sender. Needs: D1 binding DB, secret KEY, cron trigger "* * * * *"
const HOOK=/^https:\/\/(\w+\.)?discord(app)?\.com\/api(\/v\d+)?\/webhooks\/\d+\/[\w-]+(\?[\w=&]*)?$/;
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,DELETE,OPTIONS'};
const json=(d,status=200)=>new Response(JSON.stringify(d),{status,headers:{...cors,'content-type':'application/json'}});
const init=db=>db.prepare('CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,at INTEGER,url TEXT,body TEXT)').run();
const enc=new TextEncoder();
const sign=async(env,t)=>{const k=await crypto.subtle.importKey('raw',enc.encode(env.PASS+env.KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);return [...new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(t)))].map(b=>b.toString(16).padStart(2,'0')).join('')};
const authed=async(req,env)=>{const m=/(?:^|; )s=(\d+)\.([0-9a-f]+)/.exec(req.headers.get('cookie')||'');return !!(env.PASS&&m&&+m[1]>Date.now()&&m[2]===await sign(env,m[1]))};
const page=(body,status=200)=>new Response('<!doctype html><meta name=viewport content="width=device-width"><body style="font:16px sans-serif;background:#313338;color:#eee;max-width:320px;margin:15vh auto;padding:16px">'+body,{status,headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}});
const form=msg=>page('<h2>Webhook Sender</h2><p>'+msg+'</p><form method=post action=/login><input type=password name=p required autofocus> <button>Log in</button></form>');
const go=(to,cookie)=>new Response(null,{status:303,headers:{location:to,...(cookie&&{'set-cookie':cookie})}});
// runs in the browser before the app: pulls shared data, then pushes changes
function client(){
  const x=new XMLHttpRequest();x.open('GET','/sync',false);x.send();if(x.status!==200)return location.replace('/login');
  const r=JSON.parse(x.responseText),L=['emojiCache','gcache','ccache','ui','wh','wk_url','wk_key'];let v=r.v,busy=false;
  const rd=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
  const loc=rd('whsender2')||{},s=r.data?r.data.s:loc;
  if(r.data){L.forEach(k=>{if(k in loc)s[k]=loc[k]});localStorage.setItem('whsender_msgs',JSON.stringify(r.data.m))}
  s.wk_url=location.origin+'/jobs';s.wk_key='session';localStorage.setItem('whsender2',JSON.stringify(s));
  const snap=()=>{const s={...rd('whsender2')};L.forEach(k=>delete s[k]);return JSON.stringify({s,m:rd('whsender_msgs')||[]})};
  let last=r.data?snap():'';
  const warn=t=>{let d=document.getElementById('syncwarn');if(!d){d=document.createElement('div');d.id='syncwarn';d.style='position:fixed;top:0;left:0;right:0;background:#f23f43;color:#fff;padding:8px;z-index:99;text-align:center';d.onclick=()=>location.reload();document.body.append(d)}d.textContent=t};
  const push=async()=>{const now=snap();if(busy||now===last)return;busy=true;
    try{const res=await fetch('/sync',{method:'POST',body:JSON.stringify({v,data:JSON.parse(now)})});
      if(res.ok){v=(await res.json()).v;last=now;document.getElementById('syncwarn')?.remove()}
      else warn(res.status===409?'Changed on another device. Tap to reload (unsynced changes here are dropped).':'Not synced ('+res.status+'). Tap to reload.')}
    catch(e){}busy=false};
  setInterval(push,3000);
}
async function site(req,env,path){
  if(!env.PASS)return page('Set a secret named PASS in this Worker to turn on the login.',503);
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v INTEGER,val TEXT)').run();
  const get=k=>env.DB.prepare('SELECT v,val FROM kv WHERE k=?').bind(k).first();
  const put=(k,v,val)=>env.DB.prepare('INSERT OR REPLACE INTO kv VALUES(?,?,?)').bind(k,v,val).run();
  if(path==='/login'){
    if(req.method!=='POST')return form('');
    // count the attempt atomically, per IP, before checking the password
    const key='fails:'+(req.headers.get('cf-connecting-ip')||'unknown'),now=Date.now();
    const f=await env.DB.prepare('INSERT INTO kv VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET v=CASE WHEN ?2-val<900000 THEN v+1 ELSE 1 END,val=CASE WHEN ?2-val<900000 AND v>=10 THEN val ELSE ?2 END RETURNING v').bind(key,now).first();
    if(f.v>10)return page('Too many tries. Wait 15 minutes.',429);
    if((await req.formData()).get('p')!==env.PASS)return form('Wrong password.');
    await env.DB.prepare('DELETE FROM kv WHERE k=?').bind(key).run();
    const exp=String(Date.now()+30*864e5);
    return go('/','s='+exp+'.'+await sign(env,exp)+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000');
  }
  if(!await authed(req,env))return path==='/sync'?json({error:'Session expired'},401):go('/login');
  if(path==='/logout')return go('/login','s=; Max-Age=0; Path=/');
  if(path==='/sync'){
    const cur=await get('data'),v=cur?cur.v:0;
    if(req.method!=='POST')return json({v,data:cur?JSON.parse(cur.val):null});
    const b=await req.json();if(b.v!==v)return json({error:'stale'},409);
    await put('data',v+1,JSON.stringify(b.data));return json({v:v+1});
  }
  if(path==='/upload'&&req.method==='POST'){
    const file=(await req.formData()).get('f'),html=file&&await file.text();
    if(!html||!html.includes('<head>'))return page('That is not the app file.',400);
    await env.DB.prepare("DELETE FROM kv WHERE k LIKE 'app:%'").run();await put('app',1,html);return go('/');
  }
  const app=path!=='/upload'&&await get('app');
  if(!app)return page('<h2>Upload Webhook.html</h2><form method=post action=/upload enctype=multipart/form-data><input type=file name=f accept=.html required> <button>Upload</button></form>');
  let html=app.val;if(html.startsWith('__CHUNKED_APP__:')){const rows=await env.DB.prepare("SELECT val FROM kv WHERE k LIKE 'app:%' ORDER BY k").all();html=(rows.results||[]).map(r=>r.val).join('')}
  return new Response(html.replace('<head>',()=>'<head><script>('+client+')()</'+'script>'),{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}});
}
export default{
  async fetch(req,env){
    const path=new URL(req.url).pathname;
    if(req.method!=='OPTIONS'&&!req.headers.get('authorization')&&!path.startsWith('/jobs'))return site(req,env,path);
    if(req.method==='OPTIONS')return new Response(null,{headers:cors});
    if(!(env.KEY&&req.headers.get('authorization')==='Bearer '+env.KEY)&&!await authed(req,env))return json({error:'Wrong key'},401);
    await init(env.DB);
    if(req.method==='GET')return json((await env.DB.prepare("SELECT id,at,substr(coalesce(json_extract(body,'$.content'),''),1,60) AS text FROM jobs ORDER BY at").all()).results);
    if(req.method==='DELETE'){await env.DB.prepare('DELETE FROM jobs WHERE id=?').bind(new URL(req.url).searchParams.get('id')).run();return json({ok:true})}
    if(req.method!=='POST')return json({error:'Not found'},404);
    const j=await req.json().catch(()=>null);
    if(!j||!HOOK.test(j.url)||!Number.isFinite(j.at)||!j.payload)return json({error:'Bad request'},400);
    await env.DB.prepare('INSERT INTO jobs VALUES(?,?,?,?)').bind(crypto.randomUUID(),j.at,j.url,JSON.stringify(j.payload)).run();
    return json({ok:true});
  },
  async scheduled(_,env){
    await init(env.DB);
    // claim by deleting first, so overlapping runs never send twice
    const {results}=await env.DB.prepare('DELETE FROM jobs WHERE id IN (SELECT id FROM jobs WHERE at<=? ORDER BY at LIMIT 20) RETURNING *').bind(Date.now()).all();
    for(const r of results){
      try{
        const res=await fetch(r.url,{method:'POST',headers:{'content-type':'application/json'},body:r.body});
        if(res.status===429||res.status>=500)await env.DB.prepare('INSERT INTO jobs VALUES(?,?,?,?)').bind(r.id,r.at,r.url,r.body).run();
        else if(!res.ok)console.log('rejected',res.status,await res.text());
      }catch(e){console.log('network error, not retried',e.message)}
    }
  }
};
