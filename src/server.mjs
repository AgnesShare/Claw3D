import {codespaceOrigin,ownerCode,ownerGate} from './owner.mjs'
import {reservePlan,draftPlan} from './editor.mjs'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,readFileSync} from 'node:fs'
import http,{createServer} from 'node:http'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {initial,apply,requireThat,fail,finishApi} from './agents.mjs'
import {compose,model,calls,cap,reserveConsult,finishConsult,requestOpenAI} from './openai.mjs'
import {reserveDaily,reserveSearch,finishSearch,discover} from './discovery.mjs'
import {cutClip,canEdit,serveClip} from './video.mjs'

export function createSite({file=':memory:',key='',enabled=false,send=fetch,html='',origin='',mediaDir='',owner=null}={}){
  const gate=owner?ownerGate(origin,owner):null
  const ffmpeg=!!mediaDir&&canEdit()
  let editing=false
  const page=html.toString().replace('<meta name="edition" content="standalone">','<meta name="edition" content="server">').replace('<!--OWNER-->',gate?'<meta name="owner" content="private">':'')
  const db=new DatabaseSync(file)
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS office (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, data TEXT NOT NULL)')
  const load=()=>{
    const row=db.prepare('SELECT data FROM office WHERE id=1').get()
    const state=row?JSON.parse(row.data):initial()
    state.jobs=db.prepare('SELECT data FROM jobs ORDER BY rowid DESC').all().map(r=>JSON.parse(r.data))
    return state
  }
  function transaction(run){
    db.exec('BEGIN IMMEDIATE')
    try {
      const state=load()
      const job=run(state)
      const {jobs,...rest}=state
      db.prepare('INSERT OR REPLACE INTO office VALUES(1,?)').run(JSON.stringify(rest))
      if(job) db.prepare('INSERT INTO jobs VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(job.id,JSON.stringify(job))
      db.exec('COMMIT')
      return job
    } catch(error){db.exec('ROLLBACK'); throw error}
  }
  for(const j of load().jobs.filter(j=>j.status==='calling')){
    transaction(state=>{
      const job=state.jobs.find(x=>x.id===j.id)
      fail(job,'服务上次中断，OpenAI 费用未知，未自动重试',new Date().toISOString())
      state.rev++
      return job
    })
  }
  for(const c of load().consults||[]){
    if(c.status==='calling')transaction(state=>finishConsult(state,c.id,{error:'服务中断，费用未知，未自动重试'}))
  }
  for(const q of load().searches||[]){
    if(q.status==='calling')transaction(state=>finishSearch(state,q.id,{error:'搜索中断，费用未知，未自动重试'}))
  }
  const configured=!!(key && enabled)
  const server=createServer(async (req,res)=>{
    const json=(code,body)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body))}
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Content-Security-Policy',"frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
    const hosts=['localhost:'+server.address().port,'127.0.0.1:'+server.address().port,origin&&new URL(origin).host].filter(Boolean)
    const path=req.url.split('?')[0]
    if(!hosts.includes(req.headers.host) || req.headers['sec-fetch-site']==='cross-site' && path!=='/')return json(403,{error:'请从专用网址打开'})
    if(gate){
      try{if(!await gate(req,res,path))return}
      catch{return json(400,{error:'登录请求中断'})}
    }
    if(path==='/' && (req.method==='GET'||req.method==='HEAD')){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(page);return
    }
    const data=()=>{
      const state=load()
      return {state,api:{configured,model,cap,ffmpeg,used:calls(state,new Date().toISOString())}}
    }
    if(req.url==='/state' && req.method==='GET') return json(200,data())
    const clip=req.url.match(/^\/clips\/([0-9a-f-]{36})\.mp4$/)
    if(mediaDir&&clip&&req.method==='GET'&&load().clips?.some(c=>c.id===clip[1]))return serveClip(mediaDir,clip[1],req,res)
    if(!['/event','/edit','/check-model','/edit-plan'].includes(req.url)||req.method!=='POST') return json(404,{error:'无此页面'})
    const origins=gate?[origin]:['http://localhost:'+server.address().port,'http://127.0.0.1:'+server.address().port,origin].filter(Boolean)
    if(!origins.includes(req.headers.origin)
      || req.headers['content-type']!==(req.url==='/edit'?'application/octet-stream':'application/json') || req.headers['x-office']!=='1')return json(403,{error:'来源不允许'})
    try {
      if(req.url==='/check-model'){
        if(!configured)return json(400,{error:'没有启用 OpenAI API'})
        try{
          const result=await send('https://api.openai.com/v1/models/'+model,{
            method:'GET',headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(12000)})
          if(!result.ok)return json(400,{error:'模型读取失败，OpenAI 返回 HTTP '+result.status})
          if((await result.json()).id!==model)return json(400,{error:'模型信息不匹配'})
          return json(200,{model})
        }catch{return json(502,{error:'未能读取 OpenAI 模型信息'})}
      }
      if(req.url==='/edit'){
        requireThat(ffmpeg&&!editing,'剪辑服务未启用或已有任务在执行')
        const settings=JSON.parse(decodeURIComponent(req.headers['x-clip']||'{}'))
        const s=load()
        requireThat(settings.rev===s.rev,'请刷新工作区后重试')
        requireThat(!s.disabled.includes('video-editor'),'视频剪辑师已停用')
        editing=true
        try{
          const result=await cutClip(mediaDir,req,settings)
          transaction(state=>{
            ;(state.clips??=[]).unshift(result)
            state.rev++
          })
          return json(200,data())
        }finally{editing=false}
      }
      let body=''
      const maxChars=req.url==='/edit-plan'?350000:24000
      req.setEncoding('utf8')
      for await(const chunk of req){body+=chunk;requireThat(body.length<=maxChars,'输入过长')}
      const event=JSON.parse(body)
      const at=new Date().toISOString()
      if(req.url==='/edit-plan'){
        let payload
        transaction(state=>{
          requireThat(state.rev===event.rev,'请刷新工作区后重试')
          payload=reservePlan(state,event,at,configured)
        })
        const result=await draftPlan(payload,key,send)
        transaction(state=>finishConsult(state,event.requestId,result))
        return json(200,data())
      }
      if(event.type==='search'){
        let request
        transaction(state=>{
          requireThat(state.rev===event.rev,'请刷新工作区后重试')
          request=reserveSearch(state,event,at,configured)
        })
        const result=await discover(request,key,send)
        transaction(state=>finishSearch(state,request.id,result,new Date().toISOString()))
        return json(200,data())
      }
      if(event.type==='consult'){
        let payload
        transaction(state=>{
          requireThat(state.rev===event.rev,'数据已更新，请刷新页面再操作')
          payload=reserveConsult(state,event,at,configured)
        })
        const reply=await requestOpenAI(payload,key,send)
        transaction(state=>finishConsult(state,event.requestId,reply))
        return json(200,data())
      }
      const job=transaction(state=>{
        requireThat(state.rev===event.rev,'数据已更新，请刷新页面再操作')
        if(event.mode==='api')requireThat(calls(state,at)<cap,'今日 API 限额已用完')
        const job=apply(state,event,at,configured)
        if(job?.status==='calling')job.reserved=at
        return job
      })
      if(job?.status==='calling'){
        const reply=await compose(job,key,send)
        transaction(state=>{
          finishApi(state,job.id,reply,new Date().toISOString())
          return state.jobs.find(j=>j.id===job.id)
        })
      }
      return json(200,data())
    }catch(e){
      return json(400,{error:e instanceof SyntaxError?'请求格式错误':e.code?'存储失败，请检查数据库':e.message})
    }
  })
  let timer,closed=false
  async function tick(){
    try{
      if(!configured||!load().prospectUntil)return
      let item
      transaction(s=>{item=reserveDaily(s,new Date().toISOString(),configured)})
      if(!item)return
      const result=await discover(item,key,send)
      if(!closed)transaction(s=>finishSearch(s,item.id,result,new Date().toISOString()))
    }catch(e){console.warn('Daily search paused:',e.message)}
  }
  server.on('listening',()=>{
    timer=setInterval(tick,60000)
    timer.unref()
    tick()
  })
  server.on('close',()=>{closed=true;clearInterval(timer);db.close()})
  return server
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  process.umask(0o077)
  const env=process.env
  if(env.HTTPS_PROXY||env.https_proxy)http.setGlobalProxyFromEnv?.()
  const port=Number(env.PORT||3000)
  const codespace=codespaceOrigin(env,port)
  const origin=codespace||(env.CODEX_PREVIEW_HOST?'https://'+env.CODEX_PREVIEW_HOST:'')
  const host=origin?'0.0.0.0':'127.0.0.1'
  const dir=resolve('.private')
  mkdirSync(dir,{recursive:true,mode:0o700})
  const owner=codespace?ownerCode(dir,env):null
  const site=createSite({owner,file:dir+'/office.sqlite',origin,mediaDir:dir+'/clips',
    key:env.OPENAI_API_KEY,enabled:env.ENABLE_OPENAI==='1'||(!!codespace&&env.ENABLE_OPENAI!=='0'),
    html:readFileSync('dist/Claw3D-Live.html')})
  site.listen(port,host,()=>console.log('Claw3D / Booonana running on '+host+' port '+port))
}
