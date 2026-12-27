import {createInterface} from 'node:readline/promises'
import {DatabaseSync} from 'node:sqlite'
import {existsSync} from 'node:fs'
import {eligible,lookup} from '../src/contacts.mjs'
import {cap,calls} from '../src/openai.mjs'
import {reserveSearch} from '../src/discovery.mjs'
const now=()=>new Date().toISOString()
const key=process.env.OPENAI_API_KEY
if(!key||process.env.ENABLE_OPENAI==='0')throw Error('请先启用 OPENAI_API_KEY')
if(!existsSync('.private/office.sqlite'))throw Error('请在原来保存名单的 Codespace 运行')
const db=new DatabaseSync('.private/office.sqlite')
db.exec('PRAGMA busy_timeout=5000')
function read(){
  const s=JSON.parse(db.prepare('SELECT data FROM office WHERE id=1').get()?.data||'{}')
  s.jobs=db.prepare('SELECT data FROM jobs').all().map(j=>JSON.parse(j.data))
  return s
}
function write(fn){
  db.exec('BEGIN IMMEDIATE')
  try{
    const s=read()
    fn(s)
    delete s.jobs
    db.prepare('UPDATE office SET data=? WHERE id=1').run(JSON.stringify(s))
    db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
}
const rl=createInterface({input:process.stdin,output:process.stdout})
try{
  const s=read()
  const pool=(s.leads||[]).filter(eligible).slice(0,15)
  const missing=pool.filter(l=>Object.keys(l.publicContacts||{}).length<4)
    .sort((a,b)=>(a.checkedContacts||'').localeCompare(b.checkedContacts||''))
  console.log('槟城批次可查询 '+pool.length+' 家，缺少联系方式 '+missing.length+' 家。已关闭和禁止联系的记录跳过。')
  while(missing.length){
    const state=read()
    if(calls(state,now())>=cap){console.log('今日 API 额度用完，请明天续查。');break}
    const group=missing.splice(0,5).filter(l=>state.leads.some(r=>r.id===l.id&&eligible(r)))
    if(!group.length)continue
    console.log(group.map(l=>l.name).join(' / '))
    if((await rl.question('本组只提交公开商家名、地区、来源给 OpenAI。1 次付费请求，最多 5 次联网工具调用，最多输出 3000 token。输入 YES 查询，回车停止 > ')).trim()!=='YES')break
    const id=crypto.randomUUID()
    write(s=>{
      if(state.rev!==s.rev||s.searches?.some(q=>q.contacts&&q.status==='calling'))throw Error('工作区有更新或查询正在运行，请稍后重试')
      const q=reserveSearch(s,{requestId:id,area:'Penang',industry:'其他',confirm:true},now(),true)
      q.contacts=true
    })
    let result,error
    try{result=await lookup(group,key)}catch(e){error=e.message}
    write(s=>{
      const q=s.searches.find(r=>r.id===id)
      if(q?.status!=='calling')throw Error('查询已中断，请检查记录')
      q.status=error?'error':'completed'
      q.error=error
      q.usage=result?.usage
      q.added=0
      s.rev++
      if(error)return
      group.forEach(({id},i)=>{
        const l=s.leads.find(r=>r.id===id&&eligible(r))
        if(!l)return
        l.checkedContacts=now()
        l.publicContacts??={}
        for(const [k,v] of Object.entries(result.found[i])){
          if(l.publicContacts[k])continue
          l.publicContacts[k]={...v,at:l.checkedContacts}
          q.added++
        }
        console.log(l.name+' · 已收录 '+Object.keys(l.publicContacts).length+'/4 个渠道，待核实')
      })
    })
    if(error){console.log(error+'，没有自动重试。');break}
  }
}finally{rl.close();db.close()}
