const enc=new TextEncoder();
const hmac=async(key,data)=>{const k=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(data)));};
const hex=a=>[...a].map(b=>b.toString(16).padStart(2,'0')).join('');
export const tu=u=>({id:u.id,name:[u.first_name,u.last_name].filter(Boolean).join(' ').slice(0,16)||'Mehmon',username:u.username,lang:u.language_code});
export async function check(init,token,maxAge=86400){
  try{
    if(typeof init!=='string'||init.length>16384)return null;
    const p=new URLSearchParams(init),hash=p.get('hash');if(!hash)return null;p.delete('hash');
    const authDate=Number(p.get('auth_date'));if(!Number.isFinite(authDate)||authDate>Date.now()/1000+60||Date.now()/1000-authDate>maxAge)return null;
    const data=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${v}`).join('\n');
    const key=await hmac(enc.encode('WebAppData'),token),signature=hex(await hmac(key,data));
    if(signature.length!==hash.length)return null;
    let diff=0;for(let i=0;i<signature.length;i++)diff|=signature.charCodeAt(i)^hash.charCodeAt(i);if(diff!==0)return null;
    const user=JSON.parse(p.get('user')||'null');if(!user||!Number.isSafeInteger(Number(user.id)))return null;
    return {u:user,sp:p.get('start_param')||''};
  }catch{return null;}
}
