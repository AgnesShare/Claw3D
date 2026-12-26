import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {mkdirSync,mkdtempSync,statSync} from 'node:fs'
import {createSite} from '../src/server.mjs'
import {codespaceOrigin,ownerCode} from '../src/owner.mjs'

test('no credentials in source, random fallback is private and persists',()=>{
  mkdirSync('.private',{recursive:true})
  const dir=mkdtempSync('.private/owner-')
  const owner=ownerCode(dir,{})
  assert.ok(owner.generated)
  assert.equal(statSync(dir+'/owner-code.txt').mode&0o777,0o600)
  assert.equal(ownerCode(dir,{}).code,owner.code)
  assert.equal(ownerCode(dir,{BOOONANA_PASSWORD:'short'}).code,owner.code)
  const code=randomUUID()
  assert.equal(ownerCode(dir,{BOOONANA_PASSWORD:code}).code,code)
  assert.equal(ownerCode(dir,{BOOONANA_PASSWORD:code,OPENAI_API_KEY:code}).code,owner.code)
})
test('private codespace origin and cookie protect HTML, API, state and clips',async t=>{
  const origin=codespaceOrigin({CODESPACES:'true',CODESPACE_NAME:'office-demo'},3000)
  assert.equal(origin,'https://office-demo-3000.app.github.dev')
  assert.throws(()=>codespaceOrigin({CODESPACES:'true'},3000))
  const owner={code:randomUUID()},key=randomUUID()
  let probes=0
  const app=createSite({html:'<!--OWNER-->private-data',origin,owner,key,enabled:true,send:async(url,options)=>{
    assert.equal(url,'https://api.openai.com/v1/models/gpt-4.1-mini')
    assert.equal(options.headers.Authorization,'Bearer '+key)
    assert.equal(options.method,'GET')
    assert.equal(options.redirect,'error')
    probes++
    return Response.json({id:'gpt-4.1-mini'})
  }})
  app.listen(0,'127.0.0.1')
  await once(app,'listening')
  t.after(()=>app.close())
  const request=(path,cookie='',opts={})=>fetch('http://127.0.0.1:'+app.address().port+path,{redirect:'manual',...opts,headers:{origin,cookie,...opts.headers}})
  const login=(password=owner.code,from=origin)=>request('/login','',{method:'POST',headers:{origin:from},body:new URLSearchParams({password})})
  const page=await (await request('/?source=github')).text()
  assert.ok(page.includes('登录 Booonana Office'))
  for(const secret of [key,owner.code,'private-data'])assert.ok(!page.includes(secret))
  for(const route of ['/state','/event','/edit','/check-model','/clips/'+randomUUID()+'.mp4']){
    assert.equal((await request(route)).status,401)
  }
  assert.equal((await login('wrong')).status,401)
  assert.equal((await login(owner.code,'https://example.org')).status,403)
  const r=await login()
  assert.equal(r.status,303)
  const cookie=r.headers.get('set-cookie')
  assert.match(cookie,/HttpOnly; Secure; SameSite=Lax/)
  const session=cookie.split(';')[0]
  assert.match(await (await request('/',session)).text(),/name="owner".*private-data/)
  const state=await (await request('/state',session)).json()
  assert.ok(state.api.configured)
  assert.ok(!JSON.stringify(state).includes(key))
  const headers={'content-type':'application/json','x-office':'1'}
  const body=JSON.stringify({type:'division',name:'这只是测试',rev:0})
  const event={method:'POST',headers,body}
  assert.equal((await request('/event',session,{...event,headers:{...headers,origin:'https://example.org'}})).status,403)
  assert.equal((await request('/event',session,event)).status,200)
  assert.equal((await request('/check-model',session,event)).status,200)
  assert.equal(probes,1)
  const second=(await login()).headers.get('set-cookie').split(';')[0]
  assert.equal((await request('/state',session)).status,401)
  assert.equal((await request('/logout',second,{method:'POST'})).status,303)
  assert.equal((await request('/state',second)).status,401)
  for(let i=0;i<8;i++)await login('incorrect')
  assert.equal((await login('incorrect')).status,429)
})
