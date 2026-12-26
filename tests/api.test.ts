import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import app from '../src/index.ts'
const read=p=>readFileSync(p,'utf8')
const fx=JSON.parse(read('docs/dictionary/fixtures.json'))
const db=new DatabaseSync(':memory:')
db.exec(read('migrations/0001_dictionary.sql'))
db.exec(read('tests/seed.sql'))
const origin='http://localhost:3000'
const env={ENVIRONMENT:'local',SESSION_KEY:'s'.repeat(40),LIMIT_KEY:'l'.repeat(40),ALLOWED_ORIGINS:origin,READS_ENABLED:'true',SUGGEST_ENABLED:'true',
 DB:{prepare(query){return {bind(...args){return {all:async()=>({results:db.prepare(query).all(...args)})}}}}}}
for(const {name} of JSON.parse(read('wrangler.jsonc')).ratelimits)env[name]={limit:async()=>({success:true})}
let cookie=''
const call=(path,body={},o=origin)=>app.request('http://localhost/v1/dictionary/'+path,{headers:{origin:o,cookie,'content-type':'application/json'},...(path.startsWith('entries/')?{method:'GET'}:{method:'POST',body:JSON.stringify(body)})},env)
test('session and indexed lookups',async()=>{
 assert.equal((await call('session',{},'https://invalid.example')).status,403)
 assert.equal((await call('search',fx.query)).status,401)
 const res=await call('session')
 cookie=res.headers.get('set-cookie').split(';')[0]
 assert.deepEqual(await res.json(),fx.session)
 for(const action of ['search','suggest'])assert.deepEqual(await (await call(action,fx.query)).json(),fx[action])
 assert.deepEqual(await (await call('entries/'+fx.detail.entry.id)).json(),fx.detail)
 for(const q of ['অতিগরিব','very poor','অতি গ'])assert.equal((await (await call('search',{q,direction:'auto'})).json()).items[0].id,fx.detail.entry.id)
 assert.equal((await call('search',{q:'%',direction:'auto'})).status,400)
 for(const direction of ['auto','en','kam']){
   const q=direction==='kam'?'গরিব':'poor'
   const {items}=await (await call('search',{q,direction})).json()
   assert.deepEqual(items.map(i=>i.headword),['গরীব','অতি গরিব'])
   assert.equal(items[1].component===true,direction==='kam')
   assert.equal((await (await call('suggest',{q,direction})).json()).items[0].headword,'গরীব')
 }
 db.exec(`INSERT INTO entry VALUES ('a','পাখি',NULL,NULL,'[]','[{"english":"bird"}]',NULL),('b','লাল পাখি',NULL,NULL,'[]','[{"english":"red bird"}]',NULL);
 INSERT INTO term VALUES ('en','equivalent','bird','a',0),('en','equivalent','red bird','b',0),('en','token','bird','b',0),('kam','exact','পাখি','a',0),('kam','component','পাখি','b',0);`)
 for(const q of ['bird','পাখি']){
   const result=await (await call('search',{q,direction:'auto'})).json()
   assert.deepEqual(result.items.map(i=>i.id),['a','b'])
 }
 assert.equal((await (await call('search',{q:'red bird',direction:'en'})).json()).items[0].id,'b')
 db.exec("UPDATE release_info SET release='private-test'")
 const {lookup}=await import('../src/search.ts')
 await assert.rejects(lookup(env.DB,'search','bird','auto'),/Private release/)
 await assert.rejects(lookup(env.DB,'detail','a','auto'),/Private release/)
 assert.equal((await lookup(env.DB,'search','bird','auto',true)).items[0].id,'a')
 env.DATA.limit=async()=>({success:false})
 assert.equal((await (await call('search',fx.query)).json()).error.code,'VERIFY_REQUIRED')
 env.IP.limit=env.DATA.limit
 assert.equal((await call('session')).status,429)
})
test('remote lookups require the pinned public release and retain native and RDC search',async()=>{
 const {lookup}=await import('../src/search.ts')
 const release='public-'+'1'.repeat(64)
 const search=(q,expected)=>lookup(env.DB,'search',q,'auto',false,expected)
 db.exec("UPDATE release_info SET release='v1-demo'")
 await assert.rejects(search('bird','v1-demo'),/mismatched/)
 db.prepare('UPDATE release_info SET release=?').run(release)
 await assert.rejects(search('bird',undefined),/mismatched/)
 await assert.rejects(search('bird','public-'+'2'.repeat(64)),/mismatched/)
 db.exec(`INSERT OR IGNORE INTO entry VALUES ('a','পাখি',NULL,NULL,'[]','[{"english":"bird"}]',NULL)`)
 db.exec("INSERT INTO term VALUES('kam','native','নমুনা','a',0),('en','conversation','hello','a',0)")
 assert.equal((await search('নমুনা',release)).items[0].match,'native')
 assert.equal((await search('hello!',release)).items[0].match,'conversation')
})
