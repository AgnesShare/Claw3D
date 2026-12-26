let focusEmployee='',officeReady=false
function goToEmployee(){
  if(!officeReady||!focusEmployee)return
  $('#office').contentWindow.postMessage({kind:'booonana.open',id:focusEmployee},'*')
  focusEmployee=''
}
function activity(r){
  const tasks=state.jobs.flatMap(j=>j.tasks.filter(t=>r.id===t.role).map(t=>({...t,job:j})))
  const waiting=tasks.filter(t=>t.status!=='completed')
  const active=waiting.find(t=>t.status!=='queued')
  const off=state.disabled.includes(r.id)
  const review=r.id==='coo'?state.jobs.filter(j=>j.status==='pending').length:0
  const status=off?'未启用':active?labels[active.status]:review?'等待审核':'待命'
  return {waiting,active,off,review,status,done:tasks.length-waiting.length}
}
async function reply(r,message){
  const {waiting,active,off,status,done,review}=activity(r)
  if(off)return r.name+' 当前已停用，请在员工页启用。'
  const command=message.trim()
  const routing=(r.id==='coo'||/^\/coo\s/i.test(command))&&!/^\/ai\s/i.test(command)
  if(/^(商务|获客|客户|跟进|crm|lead|leads|follow up|\/crm)$/i.test(command)||routing&&/获客|开发新客户|找客户|跟进客户|客户跟进|搜商家|潜在客户|\bleads?\b|\bcrm\b/i.test(command)){
    leadFocus='';leadFilter=/跟进|follow/i.test(command)?'due':'all'
    salesMode=leadFilter!=='due'&&/获客|开发新客户|找客户|搜商家|潜在客户/.test(command)?'add':'list'
    page='sales';showOffice(false);return '已打开商务与 CRM，搜索需要另外确认。'
  }
  if(/^(剪辑|剪片|视频剪辑|\/video)$/i.test(command)||routing&&/剪辑|剪片|剪视频/.test(command)){
    page='video';showOffice(false);return '已进入视频剪辑台。'
  }
  if(/^\/coo\s+/i.test(command)||(r.id==='coo'&&/社媒|社交媒体|文案|营销内容|轮播|帖文/.test(command)&&!/^\/ai\s/i.test(command))){
    const task=command.replace(/^\/coo\s+/i,'').trim()
    if(task.length>220)return '简报最多 220 字，请精简后再提交。'
    brief=task;page='new';base=null;showOffice(false)
    return '已把需求带到总管家工作台。请选择制作方式并确认分配，尚未调用 API。'
  }
  if(/^(任务|进度|状态|工作|工作进度|\/status)[？?！!。 ]*$/i.test(command)){
    const work=employeeWork(r)
    if(work.page)return r.name+' · '+work.title+'。'+(work.page==='sales'?'输入「商务」查看记录。':'输入「剪辑」处理素材。')
    return r.name+' · '+status+'。待处理 '+waiting.length+' 项，已完成 '+done+' 项。'+(active?'当前任务为「'+active.job.command+'」。':'')+(review?'有 '+review+' 份成果等你审核。':'')
  }
  if(/^(你好|嗨|在吗|职责|你是谁|介绍|hello|hi|\/help)[？?！!。 ]*$/i.test(command)){
    return '我是'+r.department+'的'+r.name+'。'+(r.title&&r.title!==r.name?r.title+'。':'')+r.systemPrompt+' 发送「进度」查看我的任务，发送「/coo 你的需求」交给总管家。'
  }
  const question=command.replace(/^\/ai\s+/i,'').trim()
  if(!api.configured)return r.name+' · OpenAI API 未连接，尚未生成回答。输入「进度」查工作，或用「/coo 下周 5 组槟城 SME 社媒内容」进入工作台，选择 ChatGPT 手动接力。'
  if(busy)return '工作台正在提交，请稍后再试。'
  if(api.used>=api.cap)return '已达到今天的 API 限额，未发送。'
  if(!question||[...question].length>500)return '单条问题限 500 字，未发送。'
  if(!confirm('将这条问题、最多两条知识摘要和一条本岗位工作记录发送给 OpenAI？本次最多输出 280 token，API 另行计费。'))return '已取消，未调用 API。'
  busy=true
  try{
    const requestId=crypto.randomUUID()
    await sync({type:'consult',employee:r.id,question,requestId,confirm:true})
    const receipt=state.consults.find(c=>c.id===requestId)
    return receipt.answer||receipt.error||'未取得回复，请核对用量。'
  }catch(e){return '请求未完成 · '+e.message+'。请先检查用量，系统不会自动重试。'}
  finally{busy=false}
}
window.addEventListener('message',async e=>{
  if(e.source!==$('#office').contentWindow)return
  if(e.data?.kind==='booonana.hire'){page='team';showOffice(false);openEditor('hire');return}
  if(e.data?.kind==='booonana.ready'){
    if(e.data.room!==roomsFor(state)[roomIndex]?.members[0]?.id)return
    officeReady=true
    goToEmployee()
    return
  }
  if(e.data?.kind!=='booonana.ask'||typeof e.data.message!=='string'||!e.ports[0])return
  const role=directory(state).find(r=>r.id===e.data.employee)
  const port=e.ports[0]
  try{port.postMessage(role?await reply(role,e.data.message):'此岗位尚未纳入 Booonana 工作流。')}
  catch{port.postMessage('未完成操作，请查看工作台。')}
  finally{port.close()}
})
$('#peopleTab').onclick=()=>{page='team';showOffice(false)}

