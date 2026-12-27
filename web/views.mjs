function kb(){
  return title('KNOWLEDGE BASE','企业知识库','每次最多引用 3 条相关资料，并在任务内留存快照。请勿填写密码、密钥或私人客户资料。')+
    `<form id="document" class="box"><label for="docTitle"><b>添加参考资料</b></label><input id="docTitle" required maxlength="36" placeholder="资料名称"><textarea aria-label="资料" id="doc" rows="3" maxlength="240" required placeholder="产品介绍、品牌语气、禁用词等，最多 240 字"></textarea><button class="primary block">存入知识库</button></form>
    ${state.docs.map(d=>`<section class="box"><div class="row spread"><h3>${h(d.title)}</h3><button class="link" data-action="remove" data-id="${d.id}">移除</button></div><p>${h(d.text)}</p></section>`).join('')}`
}
function tools(){
  const paid=[...state.jobs.filter(j=>j.reserved),...(state.consults||[]),...(state.searches||[])]
  const total=key=>paid.reduce((sum,j)=>sum+(j.usage?.[key]||0),0)
  return title('INTEGRATIONS　/　COST','连接与用量','本工作台仅支持 OpenAI。ChatGPT 网页的订阅和 API 账单分开。')+
    `<section class="box"><div class="row spread"><h2>OpenAI API</h2><span class="badge">${api.configured?'已配置 · 按次确认':'未连接'}</span></div>
    <p>${api.configured?'今日已预留 '+api.used+' / '+api.cap+' 次，按马来西亚日期重置。':'当前没有可用的自动调用。可使用 ChatGPT 手动接力或本地模板。'}</p>
    ${api.configured?'<button class="block" data-action="checkModel">检查 OpenAI 连接</button><p role="status" id="probe" class="sub">只读取模型信息，不生成内容。</p>':''}
    <p class="sub">gpt-4.1-mini · 整批最多一次请求 · 员工单次问答最多 280 个输出 token · 不附历史对话 · 内容批次最多 1,420 个输出 token · 获客搜索最多 700 个输出 token，另有搜索工具费用 · 不自动重试</p>
    <div class="line row spread"><h3>已记录 ${total('input')} 输入 / ${total('output')} 输出</h3><strong>估算 US$ ${total('estimatedUSD').toFixed(5)}</strong></div>
    <p class="sub">按每百万输入 / 输出 US$0.40 / 1.60 估算，未扣缓存折扣。${paid.filter(j=>!j.usage).length} 次缺少回执，不计入估算。公开获客搜索的工具和模型费用不计入此估算。实际费用以 OpenAI 账单为准。手动模式不记录 ChatGPT 网页用量。</p></section>
    <section class="box"><h2>本地剪辑与外部连接</h2><p>FFmpeg · ${api.ffmpeg?'已启用':'未连接'}。OpenAI 搜索需单次授权，权限以实际回执为准。</p><p>未连接的工具包括 Claude、OpenAI 图像生成、Canva、Remotion、Meta、WhatsApp Business、Google Places、Sheets、Calendar、Supabase</p><p class="sub">支持本地 CRM、跟进提醒与导出。无自动发布、外联或外部预约权限。</p></section>
    <section class="box"><h2>当前工作区</h2><p>${offline?'单文件版，任务保存在本浏览器，移动文件、清理数据或使用无痕窗口可能丢失记录。':'服务器版，任务与员工设置由服务器保管。'}　问候、职责和进度由本地处理。其他问答需启用 API 并逐次确认。原版看板单独保存在浏览器。</p><p class="sub">Claw3D © 2026 Luke The Dev · MIT。原版许可证与第三方声明随办公室内嵌。</p>
    ${$('meta[name=owner]')?'<button class="block" data-action="logout">退出私人办公室</button>':''}</section>`
}
function render(){
  remindSales()
  clearClipUrl()
  $('#peopleTab').classList.toggle('active',!$('#desk').hidden&&page==='team')
  $('#deskTab').classList.toggle('active',!$('#desk').hidden&&!['team','sales','video'].includes(page))
  for(const k of ['sales','video'])$('#'+k+'Tab').classList.toggle('active',!$('#desk').hidden&&page===k)
  $('#apiTab').textContent=api.configured?'API 已配置':'API 未连接'
  $('#apiTab').classList.toggle('on',api.configured)
  $('#storage').textContent=offline?'单文件版 · 浏览器保存':'私人工作区 · SQLite'
  $('#side').innerHTML=Object.entries(sections).map(([k,name])=>`<button class="${page===k||page==='job'&&k==='history'?'active':''}" data-action="${k}">${name} ${k==='reviews'?'<span>'+state.jobs.filter(j=>j.status==='pending').length+'</span>':''}</button>`).join('')
  const panel=$('#panel')
  switch(page){
    case 'new':panel.innerHTML=home();break
    case 'sales':panel.innerHTML=salesPage();break
    case 'video':panel.innerHTML=videoPage();break
    case 'team':panel.innerHTML=team();break
    case 'kb':panel.innerHTML=kb();break
    case 'history':panel.innerHTML=title('TASK CENTRE','任务与成果','按创建时间倒序排列，包含历史版本。')+list(state.jobs);break
    case 'reviews':panel.innerHTML=title('APPROVAL CENTRE','待你审核','只有你可以签核，审核不会触发发布。')+list(state.jobs.filter(j=>j.status==='pending'));break
    case 'job':panel.innerHTML=jobView(state.jobs.find(j=>j.id===selected));break
    case 'tools':panel.innerHTML=tools();break
  }
  window.scrollTo(0,0)
}
let dismissed=false
function showOffice(on){
  $('#roomPicker').hidden=!on
  $('#office').hidden=!on
  $('#tip').hidden=!on||dismissed
  $('#desk').hidden=on
  $('#deskTab').classList.toggle('active',!on&&!['team','sales','video'].includes(page))
  $('#peopleTab').classList.toggle('active',!on&&page==='team')
  for(const k of ['sales','video'])$('#'+k+'Tab').classList.toggle('active',!on&&page===k)
  $('#officeTab').classList.toggle('active',on)
  if(!on)render()
  else window.dispatchEvent(new Event('resize'))
}
$('#officeTab').onclick=()=>showOffice(true)
$('#deskTab').onclick=()=>{page='new';showOffice(false)}
$('#apiTab').onclick=()=>{page='tools';showOffice(false)}
$('#dismiss').onclick=()=>{$('#tip').hidden=true;dismissed=true}
$('#desk').addEventListener('input',e=>{if(e.target.id==='brief')brief=e.target.value})
$('#desk').addEventListener('change',e=>{
  if(e.target.id==='mode')$('#explain').textContent=({
    template:'固定行业范例，按行业关键词优先选题。不作定制改写，不调用模型。',
    manual:'复制精简提示词至 ChatGPT，再把 JSON 回复粘贴回来。',
    api:'提交后需确认。任务、资料摘要和修改提示将发送至 OpenAI，可能产生费用。'
  })[e.target.value]
})
$('#desk').addEventListener('submit',e=>{
  e.preventDefault()
  if(e.target.id==='create'){
    const mode=$('#mode').value
    if(mode==='api'&&!confirm('确认发送任务及选取的知识摘要到 OpenAI？本次请求会单独计费。'))return
    act({type:'create',command:$('#brief').value,mode,id:base,confirm:mode==='api'})
  }
  if(e.target.id==='import')act({type:'import',id:selected,raw:$('#raw').value})
  if(e.target.id==='document')act({type:'document',title:$('#docTitle').value,text:$('#doc').value})
})
$('#desk').addEventListener('click',async e=>{
  const b=e.target.closest('button[data-action]')
  if(!b)return
  const {action,id}=b.dataset
  const j=state.jobs.find(j=>j.id===selected)
  if(action in sections){
    page=action
    if(page==='new'){brief=example;base=null}
    if(page==='sales'){leadFocus='';salesMode='list';leadFilter='all'}
    render();return
  }
  switch(action){
    case 'logout':
      await fetch('/logout',{method:'POST',redirect:'manual'})
      location.replace('/')
      break
    case 'checkModel':{
      const out=$('#probe')
      b.disabled=true
      out.textContent='正在读取模型信息…'
      try{
        const r=await fetch('/check-model',{method:'POST',headers:{'x-office':'1','content-type':'application/json'},body:'{}'})
        if(r.status===401){location.reload();return}
        const result=await r.json()
        out.textContent=r.ok?result.model+' 可读取，生成权限与余额需另行确认。':result.error
      }catch{out.textContent='无法连接服务器。'}
      finally{b.disabled=false}
      break
    }
    case 'example':$('#brief').value=brief=example;break
    case 'job':selected=id;page='job';render();break
    case 'talk':talkTo(id);break
    case 'toggle':act({type:'toggle',id});break
    case 'remove':if(confirm('从今后的检索范围移除？历史任务仍保留资料快照。'))act({type:'remove',id});break
    case 'resume':act({type:'resume',id:selected});break
    case 'copy':
      $('#prompt').select()
      try{await navigator.clipboard.writeText($('#prompt').value);toast('已复制，可到 ChatGPT 粘贴')}
      catch{toast('已选中提示词，请按 Ctrl+C 或 ⌘C 复制')}
      break
    case 'csv':download('Booonana-'+j.monday+'.csv',csv(j),'text/csv;charset=utf-8');break
    case 'card':download('Booonana-'+j.monday+'-'+(Number(id)+1)+'.svg',j.cards[Number(id)],'image/svg+xml');break
    case 'export':download('Booonana-'+j.id+'.json',JSON.stringify(j,null,2),'application/json');break
    case 'accept':act({type:'review',id:selected,decision:'accepted'});break
    case 'reject':act({type:'review',id:selected,decision:'rejected',note:$('#note').value});break
    case 'revise':base=selected;brief=j.command;page='new';render();break
  }
})
const bytes=Uint8Array.from(atob($('#bundle').textContent),c=>c.charCodeAt(0))
const officeMarkup=new TextDecoder().decode(bytes)
$('#bundle').remove()
showOffice(true)
try{await sync();refreshRooms();render()}catch(e){enabled=false;toast('不能读取工作台数据，请检查浏览器的本地存储或服务器连接。')}
