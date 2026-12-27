const $=s=>document.querySelector(s)
const h=escapeHtml
const storageKey='booonana.office.1'
const offline=$('meta[name=edition]').content==='standalone'
const labels={pending:'等待审核',awaiting_input:'等待导入',rejected:'已退回',accepted:'已通过',error:'执行异常',calling:'调用中',queued:'待处理',working:'工作中',completed:'已完成'}
const modes={template:'本地模板',manual:'手动导入',api:'OpenAI API'}
const sections={new:'总管家',sales:'商务与 CRM',video:'视频剪辑',history:'任务与成果',reviews:'审核中心',team:'员工',kb:'知识库',tools:'连接与用量'}
const badge=s=>`<span class="badge ${s}">${labels[s]}</span>`
const when=iso=>new Date(iso).toLocaleString('zh-CN',{timeZone:'Asia/Kuala_Lumpur',hour12:false,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})
const roleName=id=>directory(state).find(r=>r.id===id)?.name||'创办人'
let state=initial(),api={configured:false},page='new',selected=null,brief=example,base=null,busy=false,timeout,enabled=true
function toast(message){
  clearTimeout(timeout)
  $('#toast').textContent=message
  $('#toast').hidden=false
  timeout=setTimeout(()=>$('#toast').hidden=true,4700)
}
function download(name,data,mime){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([data],{type:mime}))
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1500)
}
async function sync(event){
  if(!enabled)throw Error('存储不可用，请重新打开页面')
  if(offline){
    const current=JSON.parse(localStorage.getItem(storageKey)||'null')||initial()
    if(event){
      requireThat(current.rev===state.rev,'另一页面已修改数据，请刷新')
      apply(current,event)
      localStorage.setItem(storageKey,JSON.stringify(current))
    }
    state=current
  }else{
    const response=await fetch(event?.type==='editPlan'?'/edit-plan':event?'/event':'/state',event?{method:'POST',headers:{'content-type':'application/json','x-office':'1'},body:JSON.stringify({...event,rev:state.rev})}:{cache:'no-store'})
    if(response.status===401){location.reload();throw Error('登录已过期')}
    const result=await response.json()
    if(!response.ok)throw Error(result.error)
    state=result.state
    api=result.api
  }
}
async function act(event){
  if(busy)return
  busy=true
  const before=page
  const rememberInput=$('#raw')?.value
  try{
    if(event.mode==='api')toast('正在请求 OpenAI，请勿重复提交')
    if(event.type==='search')toast('正在查询公开商家资料，请勿重复提交')
    await sync(event)
    if(event.type==='leads'||event.type==='search'){
      const item=event.type==='search'?state.searches.find(r=>r.id===event.requestId):state.lastImport
      if(item.error)toast(item.error)
      else toast('新增 '+item.added+' 家商家，已跳过 '+state.lastImport.skipped+' 条重复记录')
      leadFocus='';leadFilter='all';salesMode='list'
    }
    if(event.type==='reviewPenang')toast('已保存 '+event.rows.length+' 家内部审核意见，未发送')
    if(event.type==='crm')toast('CRM 已更新，系统未对外发送信息')
    if(event.type==='hire'||event.type==='division'){
      activeDepartment=event.type==='hire'?event.department:event.name.trim()
      document.querySelector('#personDialog')?.close()
      toast(event.type==='hire'?'员工已加入，可发消息或进入办公室':'部门已创建，可以添加员工')
    }
    if(['hire','toggle'].includes(event.type)) refreshRooms()
    if(event.type==='create'){
      const job=state.jobs.find(j=>j.at && j.command===event.command.trim() && j.mode===event.mode)
      selected=job.id;page='job';brief=example;base=null
    }
    if(page===before || page==='job') render()
    if(rememberInput && $('#raw'))$('#raw').value=rememberInput
    if(event.type==='review')toast('审核记录已保存，未对外发送')
    else if(event.type==='document')toast('资料已保存，下次制作时生效')
    else if(event.mode==='api')toast(state.jobs.find(j=>j.id===selected)?.status==='pending'?'草稿已保存':'请查看任务记录')
  }catch(e){const msg=$('#personDialog[open] .formError');if(msg)msg.textContent=e.message;else toast(e.message||'操作失败')}
  finally{busy=false}
}
function title(en,cn,sub=''){return `<div class="cap">${en}</div><h1>${cn}</h1><div class="sub">${sub}</div>`}
function list(jobs){
  return jobs.map(j=>`<button class="job" data-action="job" data-id="${j.id}"><span>${h(j.command)}<small>${when(j.at)} MYT　·　${modes[j.mode]}　·　v${j.version}</small></span>${badge(j.status)}</button>`).join('')||'<p class="box">这里还没有任务。</p>'
}
function home(){
  const parent=state.jobs.find(j=>j.id===base)
  return title('COMMAND CENTRE　/　01','@总管家，安排下周内容','一次制作 1 至 5 组社媒帖，包含文案、三页轮播和建议排期。')+
    `    <div class="row block"><button data-action="sales">商务与 CRM　·　今日待办 ${salesDue(state).length} ↗</button><button data-action="video">剪辑短视频 ↗</button></div>
    <form class="box" id="create">
      <div class="row spread"><label for="brief" class="cap">任务简报 ${parent?' · v'+(parent.version+1):''}</label><button type="button" data-action="example" class="link">填入示例 ↗</button></div>
      ${parent?.review?.note?'<p>修改意见　'+h(parent.review.note)+'</p>':''}
      <textarea id="brief" maxlength="220" required rows="2">${h(brief)}</textarea>
      <div class="row spread line"><select id="mode" aria-label="制作方式">
       <option value="manual">ChatGPT 手动接力 · 无 API</option>
       <option value="template">槟城 SME 模板 · 本地</option>
       <option value="api" ${api.configured && api.used<api.cap?'':'disabled'}>OpenAI API · ${!api.configured?'未启用':api.used>=api.cap?'今日已限额':'单次计费'}</option>
      </select><button class="yellow" type="submit">分配任务 →</button></div>
      <p id="explain" class="sub">生成精简提示词，复制到 ChatGPT，再粘贴一次回复。不会自动向外发送资料。</p>
    </form>
    <div class="block row spread"><h2>最近任务</h2><button data-action="history" class="link">全部任务 →</button></div>
    ${list(state.jobs.slice(0,4))}
    <details class="box"><summary>任务怎样交接？</summary><p>总管家拆解 → 热点研究员查阅本地资料 → 内容策划选题 → 文案师收稿 → 设计师输出 SVG → 品质审核 → 社媒管理员排期 → 你审核。</p><p>向任一员工发送「进度」查看任务。给总管家发送社媒需求，或用 /coo 加上任务，就会带到这里。所有角色都没有外发权限。</p></details>`
}
function jobView(j){
  const ready=['pending','accepted','rejected'].includes(j.status)
  const importing=j.status==='awaiting_input'
  return `<button class="link" data-action="history">← 全部任务</button>
    <div class="block row spread"><span class="cap">${modes[j.mode]}　/　v${j.version}　/　${when(j.at)} MYT</span>${badge(j.status)}</div>
    <h2 class="block">${h(j.command)}</h2>
    ${j.parent?'<button class="link" data-action="job" data-id="'+j.parent+'">查看原稿</button>':''}
    ${j.error?`<p class="warn">${h(j.error)}</p><div class="row block">${j.mode==='api' && j.tasks[3].status!=='completed'?'':'<button data-action="resume">重试未完成步骤</button>'}<button data-action="revise">新建版本</button></div>`:''}
    ${importing?`<section class="box"><h2>交给 ChatGPT</h2>
      <p>先检查提示词里的资料，移除敏感信息。复制到 ChatGPT 发送一次，再把完整回复粘贴到下面。</p>
      <textarea id="prompt" aria-label="提示词" rows="5">${h(promptFor(j))}</textarea>
      <div class="row block"><button data-action="copy" class="primary">复制提示词</button><a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">打开 ChatGPT ↗</a></div>
      <form id="import" class="line"><label for="raw">ChatGPT 的 JSON 回复</label><textarea rows="5" id="raw" required maxlength="6000" placeholder="在此粘贴完整回复…">${j.posts?h(JSON.stringify({posts:j.posts})):''}</textarea>
      <button class="yellow block">导入并制作轮播 →</button></form></section>`:''}
    ${ready?`<div class="box">
      <div class="row spread"><h2>${j.count} 组内容　·　${j.cards.length} 页轮播</h2><button data-action="csv">下载排期 CSV</button></div>
      <p>点任意一页下载 SVG。排期为马来西亚时间，未发布。请核对事实和品牌。</p>
      ${j.review?'<p>审核于 '+when(j.review.at)+' MYT　'+h(j.review.note)+'</p>':''}
      ${j.status==='rejected'?'<button class="block primary" data-action="revise">按意见新建版本</button>':''}
      </div>
      ${j.posts.map((p,i)=>`<article class="box"><div class="row spread"><div class="cap">0${i+1}　/　${j.dates[i]}</div><span class="badge">${h(p.topic)}</span></div>
      <div class="strip">${[0,1,2].map(page=>`<button data-action="card" data-id="${i*3+page}" aria-label="下载第 ${i*3+page+1} 页">${svgCard(p,i,page)}</button>`).join('')}</div>
      <h3>${h(p.hook)}</h3><p>${h(p.body)}</p><p>${h(p.cta)}</p></article>`).join('')}
      ${j.status==='pending'?`<div class="box"><h2>创办人审核</h2><p>通过后内部归档。需要修改时，填写意见后退回。</p>
      <input id="note" aria-label="修改意见" maxlength="140" placeholder="修改意见"><div class="row block"><button class="primary" data-action="accept">通过并归档</button><button data-action="reject">退回修改</button></div></div>`:''}`:''}
    <section class="box"><h2>工作交接</h2>
      ${j.tasks.map(t=>`<div class="task">${badge(t.status)}<strong>${roleName(t.role)}</strong><small>${h(t.status==='completed'?t.result:t.name)}</small></div>`).join('')}
      <details><summary>执行记录 · ${j.log.length}</summary>${j.log.map(l=>`<p class="sub">${when(l.at)}　${roleName(l.role)} · ${h(l.message)}</p>`).join('')}</details>
      <details><summary>本次引用的资料</summary>${(j.docs||[]).map(d=>'<p>'+h(d.title)+' · '+h(d.text)+'</p>').join('')}</details>
      <button data-action="export" class="block">导出任务与成果 JSON</button>
    </section>`
}
