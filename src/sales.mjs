import {requireThat} from './profiles.mjs'
import {directory} from './directory.mjs'

export const salesRoles=['sales-hunter','sales-qualifier','sales-exec','sales-crm','sales-proposal']
export const sectors={
  '餐饮':['菜单与到店路线','门店引流短视频与菜单轮播'],
  '美容':['服务流程与预约方式','服务体验短片与预约问答'],
  '零售':['产品展示与顾客选购流程','产品短视频与选购指南'],
  '专业服务':['专业信任与咨询流程','专业知识专栏与咨询入口'],
  '传统商家':['店铺特色与到店方式','门店故事与本地曝光'],
  '其他':['核心服务与客户咨询方式','品牌梳理与内容规划']
}
export const salesStages={new:'待核实',ready:'待联系',contacted:'已联系',replied:'已回复',meeting:'已预约',won:'已成交',closed:'已关闭',blocked:'禁止联系'}
export const localDay=(at=Date.now(),offset=0)=>new Date(new Date(at).getTime()+28800000+offset*86400000).toISOString().slice(0,10)
export const openLead=l=>!['won','closed','blocked'].includes(l.stage)
export function salesDue(s,day=localDay()){
  return (s.leads||[]).filter(l=>openLead(l)&&l.next<=day).sort((a,b)=>a.next.localeCompare(b.next)||b.score-a.score)
}
export function salesReady(s,roles=salesRoles){
  const roster=directory(s)
  for(const id of roles){
    const employee=roster.find(r=>r.id===id)
    requireThat(employee&&!s.disabled.includes(id),(employee?.name||'员工')+' 未启用，请先在员工团队启用')
  }
}
function saleText(v,max,required=false){
  requireThat(typeof v==='string'&&v.trim().length<=max&&!/[\u0000-\u001f]/.test(v)&&(!required||v.trim()),'商家资料不完整或过长，请检查输入')
  return v.trim()
}
function saleKey(name,area){
  return (name+'|'+area).normalize('NFKC').toLowerCase().replace(/\s+/g,'')
}
export function safeSource(source){
  try{
    const url=new URL(source)
    return url.protocol==='https:'&&!url.username&&!url.password&&url.href.length<=500?url.href:''
  }catch{return ''}
}
function traceLead(l,at,role,text){
  l.history.unshift({at,role,text})
}
function makeDraft(l){
  const topic=sectors[l.industry][0]
  if(l.stage==='replied'||l.stage==='meeting')return '您好，'+l.name+' 团队，谢谢回复！我们可以围绕'+topic+'整理一份内容大纲，请问您目前最想解决哪方面的需求？'
  if(!l.engaged&&l.round&&l.sequence?.followups[l.round-1])return l.sequence.followups[l.round-1]
  if(l.round)return '您好，'+l.name+' 团队，想跟进上次关于'+topic+'的建议。需要我整理一个简短的内容方向给您参考吗？如不方便，我就不再打扰。'
  return '您好，'+l.name+' 团队！我是 Booonana 的团队成员。想和贵店聊聊如何让'+l.area+'的顾客更容易了解'+topic+'。我们可以先提供「'+l.offer+'」的内容思路，有兴趣了解吗？如不需要，请告诉我。'
}
export function addLeads(s,rows,at,origin='import'){
  salesReady(s)
  requireThat(Array.isArray(rows)&&rows.length>0&&rows.length<=30,'每次请提交 1 至 30 家商户')
  const leads=s.leads||[]
  const seen=new Set(leads.map(l=>saleKey(l.name,l.area)))
  const sources=new Set(leads.filter(l=>l.origin==='search').map(l=>l.source))
  const added=[]
  for(const r of rows){
    const name=saleText(r.name,80,true),area=saleText(r.area,48,true)
    const industry=saleText(r.industry,12,true),source=saleText(r.source,500,true)
    const note=saleText(r.note??'',180)
    requireThat(Object.hasOwn(sectors,industry),'请使用列表中的行业名称')
    if(origin==='search')requireThat(safeSource(source),'缺少可核对的商家链接')
    const key=saleKey(name,area)
    if(seen.has(key)||(origin==='search'&&sources.has(source)))continue
    seen.add(key)
    sources.add(source)
    const local=/槟城|槟岛|威省|北海|大山脚|乔治市|峇六拜|penang|pinang|butterworth|george\s*town|bayan\s*lepas|bukit mertajam|seberang/i.test(area)
    const factors=[['槟城及周边',local?40:0],['目标行业',industry==='其他'?0:30],['来源网址',safeSource(source)?15:0],['已提供业务备注',note?15:0]]
    const score=factors.reduce((n,f)=>n+f[1],0)
    const [check,offer]=sectors[industry]
    const lead={id:crypto.randomUUID(),name,area,industry,source,note,origin,score,factors,check,offer,
      tier:score>=80?'A':score>=50?'B':'C',round:0,stage:'new',next:localDay(at),history:[]}
    lead.draft=makeDraft(lead)
    if(origin==='search'&&r.pitch){
      lead.draft=saleText(r.pitch,550,true)
    }
    if(origin==='import'&&r.sequence){
      const x=r.sequence
      requireThat(Array.isArray(x.followups)&&x.followups.length===2,'需要两条跟进草稿')
      lead.check=saleText(x.check,150,true)
      lead.offer=saleText(x.offer,240,true)
      lead.sequence={first:saleText(x.first,550,true),onReply:saleText(x.onReply,240,true),
        followups:x.followups.map(t=>saleText(t,550,true))}
      lead.draft=lead.sequence.first
    }
    for(const [i,text] of ['收录商家及来源','初筛 '+score+' 分','起草首次开发话术','建立记录，等待核实','建议方案 · '+lead.offer].entries())
      traceLead(lead,at,salesRoles[i],text)
    added.push(lead)
  }
  requireThat(leads.length+added.length<=1000,'商机数量已达工作区上限')
  s.leads=[...added,...leads]
  s.lastImport={at,added:added.length,skipped:rows.length-added.length}
  return added.length
}
export function updateLead(s,event,at){
  const l=s.leads?.find(item=>item.id===event.id)
  requireThat(l&&openLead(l),'这条记录已关闭或不存在')
  const op=event.op,today=localDay(at)
  if(['won','blocked','closed'].includes(op)){
    l.stage=op;l.next='';delete l.approval
    traceLead(l,at,'owner',salesStages[op])
    return
  }
  salesReady(s,['sales-crm'])
  if(op==='approve'){
    salesReady(s,['sales-exec'])
    requireThat(event.authorized===true,'请核对来源、联系许可和本次稿件')
    const draft=saleText(event.draft,550,true),channel=saleText(event.channel,72,true)
    l.draft=draft
    const approval={at,channel,draft}
    if(event.route!==undefined){
      const {route,address}=outreach(event.route,event.address,draft)
      approval.route=route
      approval.address=address
      l.destination={route,address}
    }
    l.approval=approval
    if(l.stage==='new')l.stage='ready'
    traceLead(l,at,'owner','已核实并批准单次手动联系 · '+channel+' · '+draft)
  }else if(op==='revoke'){
    delete l.approval
    traceLead(l,at,'owner','撤回本次话术，等待重新审核')
  }else if(op==='contact'){
    salesReady(s,['sales-exec'])
    requireThat(l.approval&&event.sent===true,'需要先审核并确认你已手动联系')
    traceLead(l,at,'owner','登记已手动联系 · '+l.approval.channel)
    const conversation=l.engaged||['replied','meeting'].includes(l.stage)
    if(conversation)l.engaged=true
    l.stage='contacted';l.round++
    if(l.round>2&&!conversation){
      delete l.approval
      l.stage='closed';l.next=''
      traceLead(l,at,'sales-crm','两次跟进登记完成，停止提醒')
      return
    }
    l.next=localDay(at,l.round===1?3:7)
    delete l.approval
    l.draft=makeDraft(l)
    traceLead(l,at,'sales-crm','下次跟进 '+l.next+'，新稿须重新审核')
  }else if(op==='reply'){
    const message=saleText(event.message,300,true)
    l.stage='replied';l.next=today;delete l.approval
    traceLead(l,at,'owner','回复记录 · '+message)
    l.draft=makeDraft(l)
  }else if(op==='schedule'||op==='meeting'){
    const day=event.next
    requireThat(typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&localDay(day)===day&&day>=today,'请输入今天或之后的日期')
    if(op==='meeting'){
      requireThat(typeof event.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(event.time)&&Date.parse(day+'T'+event.time+':00+08:00')>Date.parse(at),'请选择未来的咨询时间')
      l.stage='meeting';l.meeting=day+' '+event.time;delete l.approval
      l.draft=makeDraft(l)
    }
    l.next=day
    traceLead(l,at,'sales-crm',op==='meeting'?'登记已约咨询 · '+l.meeting+' MYT':'安排跟进 · '+day)
  }else throw Error('不支持该商务操作')
}
export function leadCsv(s){
  const quote=v=>{const str=String(v);return '"'+(/^[\s]*[=+@-]/.test(str)?"'":'')+str.replaceAll('"','""')+'"'}
  const rows=(s.leads||[]).map(l=>[l.name,l.area,l.industry,l.source,l.note,l.score,salesStages[l.stage],l.next,l.meeting||'',l.offer])
  return '\ufeff'+[['商家','地区','行业','来源','备注','评分','状态','下次跟进 MYT','预约 MYT','建议方案'],...rows].map(row=>row.map(quote).join(',')).join('\r\n')
}

export const routes={wa:'WhatsApp',ig:'Instagram',fb:'Messenger',mail:'Email'}
export function outreach(route,value,draft){
  requireThat(typeof route==='string'&&Object.hasOwn(routes,route),'请选择渠道')
  let address=saleText(value,128,true)
  const text=encodeURIComponent(draft)
  let url
  if(route==='wa'){
    address=address.replace(/[ ()-]/g,'').replace(/^\+/,'').replace(/^0(?=1)/,'60')
    requireThat(/^[1-9]\d{7,14}$/.test(address),'请填写含国家码的 WhatsApp 商务号码')
    url='https://wa.me/'+address+'?text='+text
  }else if(route==='mail'){
    requireThat(/^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(address),'请填写商家邮箱')
    url='mailto:'+address+'?subject=Booonana%20Media&body='+text
  }else{
    address=address.replace(/^@/,'')
    requireThat(/^[a-z0-9_][a-z0-9_.]{0,49}$/i.test(address),'请填写商家账号名称，不含网址')
    url=(route==='ig'?'https://www.instagram.com/':'https://m.me/')+address
  }
  return {route,address,url}
}

export const reviewLabels={pending:'待审核',keep:'值得跟进',revise:'需补资料',hold:'暂缓'}
export function rankedPenang(s){
  return (s.leads||[]).filter(l=>l.batch==='penang15').map(l=>{
    const contacts=l.publicContacts||{}
    const fit=Math.round((l.score||0)*0.35)
    const channels=Math.min(25,(contacts.wa?.address?10:0)+['mail','ig','fb'].filter(k=>contacts[k]?.address).length*5)
    const interest=({meeting:40,replied:25})[l.stage]||0
    return {l,fit,channels,interest,total:openLead(l)?fit+channels+interest:0}
  }).sort((a,b)=>b.total-a.total||a.l.name.localeCompare(b.l.name))
}
export function reviewPenang(s,rows,at){
  requireThat(Array.isArray(rows)&&rows.length>0&&rows.length<=15,'请选择本批商家')
  const edits=rows.map(r=>{
    const l=s.leads?.find(x=>x.id===r.id&&x.batch==='penang15'&&openLead(x))
    requireThat(l&&typeof r.decision==='string'&&Object.hasOwn(reviewLabels,r.decision),'审核对象或标记无效')
    return {l,decision:r.decision,note:saleText(r.note,200)}
  })
  for(const {l,decision,note} of edits){
    l.internalReview={decision,note,at}
    traceLead(l,at,'owner','内部审核 · '+reviewLabels[decision]+(note?' · '+note:''))
  }
}
