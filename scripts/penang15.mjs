import {DatabaseSync} from 'node:sqlite'
import {createInterface} from 'node:readline/promises'
import {initial} from '../src/agents.mjs'
import {discover,finishSearch,reserveSearch} from '../src/discovery.mjs'
import {cap,calls} from '../src/openai.mjs'
import {salesReady} from '../src/sales.mjs'

const now=()=>new Date().toISOString()
const norm=name=>name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const canonical=url=>{try{const u=new URL(url);return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'')}catch{return url}}
const count=s=>(s.leads||[]).filter(l=>l.batch==='penang15').length
const sectors=[
  ['George Town Penang','餐饮','a short food Reel that shows the route to your entrance and a signature dish'],
  ['Penang','美容','a short video explaining what to expect at a first appointment'],
  ['Butterworth Penang','零售','a quick product demo ending with directions to your shop'],
  ['Bukit Mertajam Penang','餐饮','a behind-the-scenes clip of a signature dish'],
  ['Penang','专业服务','a short FAQ video for first-time clients'],
  ['Bayan Lepas Penang','零售','a short in-store guide for new visitors']
]
function save(s,id,result,idea){
  const known=s.leads||[]
  const names=new Set(known.map(l=>norm(l.name)))
  const urls=new Set(known.map(l=>canonical(l.source)))
  const rows=[]
  for(const r of result.rows||[]){
    const name=norm(r.name),url=canonical(r.source)
    if(!name||names.has(name)||urls.has(url))continue
    names.add(name)
    urls.add(url)
    rows.push({...r,pitch:r.pitch||('Hi '+r.name+' team! I’m with Booonana Media. Would you like a three-shot outline for '+idea+'?')})
    if(rows.length>=15-count(s))break
  }
  finishSearch(s,id,rows.length?{...result,rows}:{...result,error:result.error||'没有新的独立商家来源'},now())
  const q=s.searches.find(x=>x.id===id)
  for(const l of (s.leads||[]).slice(0,q.added||0)){
    l.batch='penang15'
    l.sequence={first:l.draft,followups:[
      'Hi '+l.name+' team, just following up on my note. Would a sample storyboard for '+idea+' be useful?',
      'Hi '+l.name+' team, I’ll leave the idea here. If you’d like to revisit it later, feel free to reach out. No further follow-ups from me.'
    ],onReply:'暂停开发跟进，核实需求、目标和预算，获同意后安排咨询。'}
  }
  return q
}
async function main(){
  const key=process.env.OPENAI_API_KEY
  if(!key||process.env.ENABLE_OPENAI==='0')throw Error('请先在 Codespaces Secrets 配置并启用 OPENAI_API_KEY')
  process.umask(0o077)
  const db=new DatabaseSync('.private/office.sqlite',{open:true})
  db.exec('PRAGMA busy_timeout=5000')
  const load=()=>{
    const row=db.prepare('SELECT data FROM office WHERE id=1').get()
    const s=row?JSON.parse(row.data):initial()
    s.jobs=db.prepare('SELECT data FROM jobs').all().map(j=>JSON.parse(j.data))
    return s
  }
  function write(fn){
    db.exec('BEGIN IMMEDIATE')
    try{
      const s=load(),out=fn(s)
      delete s.jobs
      db.prepare('INSERT OR REPLACE INTO office VALUES(1,?)').run(JSON.stringify(s))
      db.exec('COMMIT')
      return out
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  const rl=createInterface({input:process.stdin,output:process.stdout})
  try{
    for(let i=0;i<3;i++){
      const s=load(),remaining=15-count(s),credits=cap-calls(s,now())
      if(!remaining)break
      if(credits<=0){console.log('今日额度已用完，明天重新运行可续找。');break}
      salesReady(s)
      if(s.searches?.some(q=>q.batch==='penang15'&&q.status==='calling'))throw Error('本批已有搜索正在执行，请勿重复运行。')
      if((s.leads||[]).length+remaining>1000)throw Error('CRM 空间不足')
      const index=s.penangCursor||0
      const [area,industry,idea]=sectors[index%sectors.length]
      const limit=Math.min(18,Math.ceil(remaining/credits)+3)
      console.log('本批已保存 '+count(s)+'/15 · '+area+' · '+industry+' · 本次 1 次 OpenAI 付费联网搜索，最多 '+(300+175*limit)+' 输出 token，绝不发信。')
      if((await rl.question('输入 YES 搜索，回车停止并保留进度 > ')).trim()!=='YES')break
      const q=write(current=>{
        if(current.rev!==s.rev)throw Error('工作区已更新，请重新运行')
        const item=reserveSearch(current,{area,industry,confirm:true,requestId:crypto.randomUUID()},now(),true)
        item.batch='penang15'
        current.penangCursor=index+1
        return item
      })
      const result=await discover(q,key,fetch,limit)
      const done=write(current=>save(current,q.id,result,idea))
      console.log(done.error||('新增 '+done.added+' 家'))
      if(result.error)break
    }
  }finally{
    rl.close()
    const s=load()
    console.log('本批 CRM 待核实名单 · 累计收录 '+count(s)+'/15 · 本脚本未发送消息')
    for(const l of s.leads||[])if(l.batch==='penang15')console.log(l.name,l.industry,l.source)
    db.close()
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
