import { Hono } from 'hono'
import { getSignedCookie, setSignedCookie } from 'hono/cookie'
import { bodyLimit } from 'hono/body-limit'
import {normalizeKey} from './normalize.ts'
import { lookup, segments } from './search.ts'

type Bucket='IP'|'NEW'|'SEARCH'|'DETAIL'|'SUGGEST'|'VERIFY'|'VERIFYIP'|'OPEN'|'DATA'
type Env=Record<Bucket,RateLimit>&{DB:D1Database,EXPECTED_RELEASE?:string,ENVIRONMENT:string,SESSION_KEY:string,LIMIT_KEY:string,
 TURNSTILE_SECRET:string,TURNSTILE_HOSTNAMES:string,ALLOWED_ORIGINS:string,READS_ENABLED:string,SUGGEST_ENABLED:string}
const app=new Hono<{Bindings:Env,Variables:{rid:string}}>().basePath('/v1/dictionary')
const failure=(code:string,requestId:string)=>({error:{code,requestId}})
app.onError((_,c)=>c.json(failure('UNAVAILABLE',c.get('rid')),503))
app.use('*',async(c,next)=>{
 const origin=c.req.header('Origin'),id=crypto.randomUUID()
 c.set('rid',id)
 c.header('X-Request-ID',id)
 c.header('Cache-Control','private, no-store')
 c.header('Vary','Origin')
 if(!origin||!c.env.ALLOWED_ORIGINS.split(',').includes(origin))return c.json(failure('FORBIDDEN',id),403)
 c.header('Access-Control-Allow-Origin',origin)
 c.header('Access-Control-Allow-Credentials','true')
 c.header('Access-Control-Expose-Headers','X-Request-ID, Retry-After')
 if(c.req.method==='OPTIONS'){
  c.header('Access-Control-Allow-Methods','GET, POST')
  c.header('Access-Control-Allow-Headers','Content-Type')
  c.header('Access-Control-Max-Age','600')
  return c.body(null,204)
 }
 await next()
})
app.use('*',bodyLimit({maxSize:4096,onError:c=>c.json(failure('BODY_TOO_LARGE',c.get('rid')),413)}))
app.all('*',async c=>{
 const env=c.env,req=c.req,now=Math.floor(Date.now()/1000)
 const err=(code:string)=>failure(code,c.get('rid'))
 const local=env.ENVIRONMENT==='local'&&new URL(req.url).hostname==='localhost'
 if(env.READS_ENABLED!=='true'||(!local&&!['production','staging'].includes(env.ENVIRONMENT))||
    !(env.SESSION_KEY?.length>=32&&env.LIMIT_KEY?.length>=32)||(!local&&!env.TURNSTILE_SECRET))return c.json(err('UNAVAILABLE'),503)
 const ip=req.header('CF-Connecting-IP')||(local?'local':'')
 if(!ip)return c.json(err('FORBIDDEN'),403)
 const bytes=new TextEncoder()
 const key=await crypto.subtle.importKey('raw',bytes.encode(env.LIMIT_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const digest=await crypto.subtle.sign('HMAC',key,bytes.encode(Math.floor(now/86400)+'/'+ip))
 const address=btoa(String.fromCharCode(...new Uint8Array(digest)))
 const allow=async(bucket:Bucket,key:string)=>(await env[bucket].limit({key})).success
 const denied=()=>{c.header('Retry-After','60');return c.json(err('RATE_LIMITED'),429)}
 if(!await allow('IP',address))return denied()
 const path=req.path.slice('/v1/dictionary/'.length)
 const detail=/^entries\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(path)
 if(!detail&&!['search','suggest','session','verify'].includes(path))return c.json(err('NOT_FOUND'),404)
 if(req.method!==(detail?'GET':'POST'))return c.json(err('METHOD_NOT_ALLOWED'),405)
 if(!detail&&!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.header('Content-Type')||''))return c.json(err('UNSUPPORTED_MEDIA'),415)
 const invalid=()=>c.json(err('INVALID_INPUT'),400)
 const body=detail?{}:await req.json().catch(()=>null)
 const fields=detail||path==='session'?'':path==='verify'?'token':'direction,q'
 if(new URL(req.url).search||!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!==fields||Object.keys(body).length!==(fields?fields.split(',').length:0))return invalid()
 const cookie=local?'rdc':'__Host-rdc'
 const signed=await getSignedCookie(c,env.SESSION_KEY,cookie)
 let session=signed?JSON.parse(signed):null
 if(session?.expiry<=now||session?.environment!==env.ENVIRONMENT)session=null
 const write=()=>setSignedCookie(c,cookie,JSON.stringify(session),env.SESSION_KEY,{httpOnly:true,sameSite:'Lax',secure:!local,path:'/',maxAge:session.expiry-now})
 if(path==='session'){
  if(!session){
   if(!await allow('NEW',address))return denied()
   session={id:crypto.randomUUID(),expiry:now+1800,verified:0,environment:env.ENVIRONMENT}
   await write()
  }
  return c.json({expiresIn:session.expiry-now})
 }
 if(!session)return c.json(err('SESSION_REQUIRED'),401)
 const id=session.id
 if(path==='verify'){
  if(!await allow('VERIFYIP',address)||!await allow('VERIFY',id))return denied()
  if(typeof body.token!=='string'||!body.token||body.token.length>2048)return invalid()
  const res=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',
   body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:body.token}),signal:AbortSignal.timeout(4000)})
  if(!res.ok)return c.json(err('UNAVAILABLE'),503)
  const v=await res.json<{success:boolean,hostname:string,action:string,challenge_ts:string}>()
  const age=now-Date.parse(v.challenge_ts)/1000
  if(!v.success||!env.TURNSTILE_HOSTNAMES.split(',').includes(v.hostname)||v.action!=='dictionary'||!(age>=-5&&age<=300))return c.json(err('VERIFY_FAILED'),403)
  session.verified=Math.min(now+600,session.expiry)
  await write()
  return c.json({verifiedFor:session.verified-now})
 }
 if(!await allow(detail?'DETAIL':path==='search'?'SEARCH':'SUGGEST',id))return denied()
 if(session.verified<=now&&(!await allow('DATA',id)||detail&&!await allow('OPEN',id)))return c.json(err('VERIFY_REQUIRED'),403)
 let q=path.slice(8)
 if(!detail){
  if(typeof body.q!=='string'||!['auto','kam','en'].includes(body.direction)||/[\p{Cc}\p{Cs}*%_?]/u.test(body.q))return invalid()
  q=normalizeKey(body.q)
  if((!/[\p{L}\p{N}]/u.test(q)&&!(local&&/^◌[\u0981-\u0983]$/u.test(q)))||Array.from(q).length>64||path==='suggest'&&Array.from(segments.segment(q)).length<2)return invalid()
 }
 const result=await lookup(env.DB,detail?'detail':path,q,body.direction,local,env.EXPECTED_RELEASE)
 if(!result)return c.json(err('NOT_FOUND'),404)
 if(path==='suggest'&&env.SUGGEST_ENABLED!=='true')return c.json({release:result.release,items:[]})
 return c.json(result)
})
export default app