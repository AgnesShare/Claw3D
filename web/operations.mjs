let leadFocus='',leadFilter='all',salesMode='list'
const openDesk=k=>{page=k;showOffice(false)}
$('#salesTab').onclick=()=>{leadFocus='';salesMode='list';openDesk('sales')}
$('#videoTab').onclick=()=>openDesk('video')
const sectorOptions=()=>Object.keys(sectors).map(n=>'<option>'+n+'</option>').join('')
function employeeWork(r){
  if(salesRoles.includes(r.id)){
    const leads=state.leads||[]
    const recent=leads.flatMap(l=>l.history.filter(x=>x.role===r.id).map(x=>({...x,name:l.name}))).sort((a,b)=>b.at.localeCompare(a.at))
    return {page:'sales',title:'CRM · '+leads.length+' 条线索 · 今日待办 '+salesDue(state).length,count:recent.length,
      recent:recent.slice(0,6).map(x=>`<p class="sub">${when(x.at)}　${h(x.name)} · ${h(x.text)}</p>`).join('')}
  }
  if(r.id==='video-editor'){
    const clips=state.clips||[]
    return {page:'video',title:'剪辑台 · '+clips.length+' 条成片',count:clips.length,
      recent:clips.slice(0,6).map(c=>`<p class="sub">${when(c.at)}　${c.duration} 秒 · ${c.width} × ${c.height}</p>`).join('')}
  }
  return {count:0,recent:''}
}
function leadForm(){
  const locked=!api.configured||api.used>=api.cap
  return `<button class="link" data-sales="back">← 返回客户列表</button>
    ${title('LEAD HUNTER','添加潜在客户','建议先用已授权的商家资料。只录入公开业务信息，请勿粘贴个人隐私或密钥。')}
    <form class="box opform" id="singleLead">
      <h2>录入商家</h2>
      <div class="opgrid"><label>商家名称<input required maxlength="80" name="name" placeholder="输入商家全名"></label>
      <label>来源或公开网址<input required maxlength="500" name="source" placeholder="商家官网或授权来源"></label>
      <label>所在地区<input required maxlength="48" name="area" value="槟城"></label>
      <label>行业<select name="industry">${sectorOptions()}</select></label></div>
      <label>业务备注<input maxlength="180" name="note" placeholder="已核实的服务特色或营销需求"></label>
      <button class="yellow">录入并分配任务</button>
    </form>
    <form class="box opform" id="batchLead"><h2>批量导入 · 免费</h2>
      <p class="sub">从表格复制，每行一家，按商家、地区、行业、来源、备注五列粘贴。支持制表符或竖线，备注可留空，每次最多 30 家。同名同地区自动去重。</p>
      <p class="sub">行业可填 ${Object.keys(sectors).join('、')}</p>
      <textarea required name="rows" rows="4" maxlength="15000" placeholder="商家 | 槟城 | 餐饮 | 来源网址 | 备注"></textarea>
      <button class="primary">导入名单并初筛</button>
    </form>
    <form class="box opform" id="searchLead">
      <div class="row spread"><h2>搜索公开商家</h2><span class="badge pending">OpenAI · 另行计费</span></div>
      <p class="sub">只发送地区和行业，最多一次搜索，返回至多 5 条带链接的候选。搜索结果可能不准，请逐一核对地区、商家与出处。无有效来源则不导入。</p>
      <div class="opgrid"><label>地区<input name="area" value="Penang" required maxlength="40"></label><label>目标行业<select name="industry">${sectorOptions()}</select></label></div>
      <button class="primary" ${locked?'disabled':''}>${!api.configured?'OpenAI 未连接':locked?'今日限额已用完':'确认搜索费用…'}</button>
    </form>`
}
function leadDetail(l){
  const url=safeSource(l.source)
  const target=l.destination||{route:'wa',address:''}
  const approved=l.approval?.route?outreach(l.approval.route,l.approval.address,l.approval.draft):null
  const review=`<form class="box opform" id="approveLead"><div class="row spread"><h2>${l.round?'跟进话术':'开发话术'}</h2><span class="badge pending">待你审核</span></div>
      <p class="sub">草稿仅供参考。核实意愿与许可，按实际需求改写。若客户拒绝联系，请直接标记「禁止联系」。</p>
      <textarea name="draft" required maxlength="550" rows="4">${h(l.draft)}</textarea>
      <div class="opgrid"><label>联系渠道<select name="route" id="pickRoute">${Object.entries(routes).map(([key,name])=>`<option value="${key}" ${target.route===key?'selected':''}>${name}</option>`).join('')}</select></label>
      <label>商家收件地址<input name="address" required maxlength="128" value="${h(target.address)}" placeholder="国际号码、账号名或邮箱"></label></div>
      <small>WhatsApp 用 +60 开头的商务号码。社媒用商家账号名。公开资料不代表同意营销。</small>
      <label>获授权的渠道和依据<input name="channel" required maxlength="72" placeholder="记录授权来源，勿填写私人号码"></label>
      <label class="checked"><input name="authorized" type="checkbox" required>已核对商家、联系许可及这一次的内容</label>
      <button class="yellow">批准本次话术</button><small>仅保存审批，不会对外发送。</small></form>`
  return `<button class="link" data-sales="back">← 返回客户列表</button>
    <div class="row spread"><div>${title('CRM　/　'+l.tier+'　·　'+l.score+' 分',h(l.name),h(l.area)+'　·　'+h(l.industry))}</div>
    <span class="badge pending">${salesStages[l.stage]}${l.next?' · '+l.next:''}</span></div>
    ${l.checkedContacts?`<section class="box"><h2>公开联系方式 · 待核实</h2>
    <p class="sub">查询于 ${when(l.checkedContacts)} · 逐项核对出处、门店与联系许可。公开信息不代表同意营销。</p>
    ${Object.entries(routes).map(([route,label])=>{
      const c=l.publicContacts?.[route]
      return `<div class="row line"><strong>${label}</strong>${c?`<span>${h(c.address)}</span><a href="${h(safeSource(c.source))}" target="_blank" rel="noopener noreferrer">核对来源 ↗</a>
      ${openLead(l)&&!l.approval?`<button data-sales="pickContact" data-id="${route}">填入审核表</button>`:''}`:'<small>未找到可引用资料</small>'}</div>`
    }).join('')}</section>`:''}
    <section class="box"><h2>商家档案</h2>
    <p>${l.origin==='search'?'来自 OpenAI 公开搜索，请核实':'自行录入'}　${url?`<a target="_blank" rel="noreferrer noopener" href="${h(url)}">${h(l.source)} ↗</a>`:h(l.source)}</p>
    <p>${h(l.note)||'暂无业务备注'}</p>
    <p class="sub">${l.factors.map(([k,n])=>k+' +'+n).join('　')}。分数代表资料匹配度，不能预测成交。</p>
    <div class="line"><strong>待核实的营销方向</strong><p>${h(l.check)}是否容易被新顾客找到？</p>
    <p><strong>服务建议</strong>　${h(l.offer)}。先确认目标与预算，再拟定范围与报价。</p></div>
    ${l.meeting?'<p>登记咨询时间　'+h(l.meeting)+' MYT</p>':''}</section>
    ${l.sequence?'<section class="box"><h2>跟进计划</h2><p class="sub">首发后第 3 和第 10 天跟进，各次均需人工审批。若收到回复即暂停，对方拒绝时停止联系。</p>'+l.sequence.followups.map((t,i)=>'<div class="line"><strong>第 '+(i?10:3)+' 天</strong><p>'+h(t)+'</p></div>').join('')+'<p class="line">如有兴趣　'+h(l.sequence.onReply)+'</p></section>':''}
    ${openLead(l)?`${l.approval?`<section class="box opform"><h2>单次已审核 · 未自动发送</h2><p>${h(l.approval.channel)}</p>
      <textarea id="approvedText" readonly rows="4">${h(l.approval.draft)}</textarea>
      ${approved?`<p>${routes[approved.route]} · ${h(approved.address)}</p><p class="sub">${['ig','fb'].includes(approved.route)?'先复制话术，再到商家页面粘贴。':'打开后会预填话术。'}请再次核对收件人，亲自发送后才登记。</p><button data-sales="launch" class="yellow">打开 ${routes[approved.route]} ↗</button>`:''}
      <div class="row"><button data-sales="revoke">撤回重审</button><button data-sales="copyApproved">复制话术</button><button class="primary" data-sales="contact">登记已手动联系</button></div></section>`:review}
      <section class="box opform"><h2>回复与跟进</h2>
      <form id="replyLead" class="row"><input required name="message" maxlength="300" placeholder="填写已收到的客户回复摘要"><button>记录回复</button></form>
      <form id="agendaLead" class="opgrid">
      <label>跟进日期 · MYT<input name="next" required type="date" min="${localDay()}" value="${l.next<localDay()?localDay():l.next}"></label>
      <label>已约咨询时间 · 选填<input name="time" type="time"></label>
      <button>保存跟进安排</button></form>
      <p class="sub">填写时间即登记双方已确认的咨询。只在站内提醒，不会向客户发通知。首次联系后 3 天跟进，往后每次 7 天。</p>
      <div class="row line"><button data-sales="won">标记成交</button><button data-sales="closed">关闭商机</button><button data-sales="blocked" class="warn">禁止联系</button></div></section>`:''}
    <section class="box"><h2>执行与审批记录</h2>${l.history.map(x=>`<div class="line"><small>${when(x.at)}　${h(roleName(x.role))}</small><p>${h(x.text)}</p></div>`).join('')}</section>`
}
function salesPage(){
  const all=state.leads||[],due=salesDue(state),lead=all.find(l=>l.id===leadFocus)
  if(lead)return leadDetail(lead)
  if(salesMode==='penang')return penangBoard()
  if(salesMode==='add')return leadForm()
  const sets={follow:['到期跟进',due.filter(l=>l.round>0)],all:['全部',all],due:['今日及逾期',due],new:['待核实',all.filter(l=>l.stage==='new')],active:['洽谈中',all.filter(l=>openLead(l)&&l.stage!=='new')],done:['已结束',all.filter(l=>!openLead(l))]}
  const running=state.prospectUntil>=localDay()
  const q=state.searches?.[0]
  const shown=[...sets[leadFilter][1]]
  if(leadFilter!=='due')shown.sort((a,b)=>b.score-a.score)
  return `<div class="row spread"><div>${title('BUSINESS DEVELOPMENT','商务与 CRM','商家初筛、开发话术与跟进 · 马来西亚时间')}</div>
    <div class="row"><input type="file" id="privateLeads" accept=".json" hidden><button class="primary" data-sales="penang">槟城 15 家 · 集中审核</button><button data-sales="restore">导入审核稿</button><button data-sales="csv" ${all.length?'':'disabled'}>导出 CSV</button><button data-sales="add" class="yellow">＋ 获取线索</button></div></div>
    <section class="box"><div class="row spread"><h2>每日获客 · WhatsApp 优先</h2>
      <button class="yellow" data-sales="${running?'stopDaily':'startDaily'}" ${!running&&!api.configured?'disabled':''}>${running?'暂停自动获客':api.configured?'启用 7 天自动获客':'请先连接 OpenAI'}</button></div>
      <p>槟城、北海、大山脚轮换 · 餐饮、美容、零售、专业服务 · 每天最多 5 家</p>
      <p class="sub">${running?'已排程至 '+h(state.prospectUntil):'未启用'} · 马来西亚时间 09:00 后服务器运行时每天搜索一次，OpenAI 另计费。休眠期间不运行。自动生成待审核草稿，不自动发送。</p>
      <div class="row"><button data-sales="filter" data-filter="new">待核实 ${sets.new[1].length}</button><button data-sales="filter" data-filter="follow">到期跟进 ${sets.follow[1].length}</button></div></section>
    <div class="salesCrew">${salesRoles.map(id=>{
      const r=directory(state).find(a=>a.id===id)
      return `<button data-action="talk" data-id="${id}" ${state.disabled.includes(id)?'disabled':''}><img alt="" src="${picture(r)}"><span>${h(r.name)}${state.disabled.includes(id)?' · 已停用':''}</span></button>`
    }).join('')}</div>
    <p class="sub">录入名单后自动去重、评分、生成开发草稿和服务建议。打开商家卡片审批或记录回复。所有对外操作由你手动完成。</p>
    ${q?`<p class="sub">最近一次搜索 · ${when(q.reserved)}　${h(q.area)} / ${h(q.industry)}　${q.status==='calling'?'执行中':q.error?h(q.error):q.contacts?'新增 '+q.added+' 个待核实联系方式':'新增 '+q.added+' 家'}</p>`:''}
    <div class="categories">${Object.entries(sets).map(([k,[v,ls]])=>`<button data-sales="filter" data-filter="${k}" aria-pressed="${k===leadFilter}">${v}　${ls.length}</button>`).join('')}</div>
    ${shown.length?shown.map(l=>`<button class="job" data-sales="detail" data-id="${l.id}"><span><span class="badge ${l.tier==='A'?'accepted':''}">${l.tier} · ${l.score}</span>　${h(l.name)}<small>${h(l.area)}　·　${h(l.industry)}　·　${salesStages[l.stage]}</small></span><span class="badge ${openLead(l)&&l.next<=localDay()?'pending':''}">${l.next||'查看'} ↗</span></button>`).join(''):
      `<section class="box"><h2>${all.length?'这组暂时没有待办':'从第一条商机开始'}</h2><p>可导入已有商家资料，也可以确认费用后用 OpenAI 搜索公开商家。</p><button class="primary block" data-sales="add">添加商家或批量导入</button></section>`}`
}
function videoPage(){
  const available=api.ffmpeg&&!state.disabled.includes('video-editor')
  return `${title('CONTENT STUDIO　/　VIDEO','视频剪辑台','上传有权使用的原片，按秒截取并居中裁切。手动剪辑使用 FFmpeg。只有确认后才会请 AI 提供剪辑方案。')}
    <form class="box opform" id="cutForm">
    <div class="row spread"><h2>制作短片</h2><button type="button" class="link" data-action="talk" data-id="video-editor">咨询剪辑师 ↗</button></div>
    <label>MP4、MOV 或 WebM · 最大 64 MB<input type="file" name="video" accept=".mp4,.mov,.webm" required></label>
    <video class="clip" id="rawClip" controls hidden playsinline></video>
    <div class="opgrid"><label>开始秒数<input type="number" name="start" value="0" min="0" step="0.1" required></label>
    <label>结束秒数<input type="number" name="end" value="15" min="1" step="0.1" required></label>
    <label>目标画幅<select name="shape"><option value="portrait">9∶16　竖屏短片</option><option value="square">1∶1　方形</option><option value="wide">16∶9　横屏</option></select></label>
    <label>全程字幕 · 选填<input name="caption" maxlength="24" placeholder="最多 24 字"></label></div>
    <label class="checked"><input type="checkbox" name="mute">去掉原声</label>
    <label class="checked"><input type="checkbox" name="rights" required>我有权使用和剪辑这段素材</label>
    ${planPanel()}
    <p class="sub">截取 1 至 60 秒，画面自动淡入淡出。处理后移除临时原片，保留 MP4 成片。请自行核对画面和使用授权。</p>
    <button class="yellow" ${available?'':'disabled'}>${available?'生成 MP4':api.ffmpeg?'请先启用视频剪辑师':'FFmpeg 未连接'}</button>
    <p id="editResult" role="status"></p></form>
    <h2 class="block">已保存的成片</h2>
    <div class="grid">${(state.clips||[]).map(c=>`<section class="box"><h3>${h(c.caption)||'短片'} · ${c.duration.toFixed(1)} 秒</h3>
    <small>${when(c.at)}　${c.width} × ${c.height}</small>
    <video class="clip" preload="none" controls playsinline src="/clips/${c.id}.mp4"></video>
    <a download="Booonana-${c.id}.mp4" href="/clips/${c.id}.mp4">下载 MP4 ↓</a></section>`).join('')||'<p class="sub">暂无成片。</p>'}</div>`
}

$('#desk').addEventListener('click',async e=>{
  const b=e.target.closest('[data-sales]')
  if(!b)return
  const {sales:op,filter,id}=b.dataset
  if(op==='pickContact'){
    const form=$('#approveLead')
    const c=state.leads.find(l=>l.id===leadFocus)?.publicContacts?.[id]
    if(form&&c){
      form.elements.route.value=id
      form.elements.address.value=c.address
      form.elements.channel.value=''
      form.elements.authorized.checked=false
      form.elements.address.focus()
    }
    return
  }
  if(op==='startDaily'||op==='stopDaily'){
    const enable=op==='startDaily'
    if(!enable||confirm('授权从今天起连续 7 个日历日，每天最多 1 次 OpenAI 付费联网搜索？仅发送地区和行业，共享每日 3 次额度，最多 700 输出 token / 次。不会联系商家。'))
      await act({type:'prospecting',enable,confirm:enable})
    return
  }
  if(op==='revoke')return act({type:'crm',id:leadFocus,op})
  if(op==='launch'){
    const a=state.leads.find(l=>l.id===leadFocus)?.approval
    if(!a?.route)return
    const {url}=outreach(a.route,a.address,a.draft)
    if(a.route==='mail')location.href=url
    else window.open(url,'_blank','noopener,noreferrer')
    return
  }
  if(op==='penang')salesMode='penang'
  if(op==='restore'){ $('#privateLeads').click(); return }
  if(op==='csv')return download('Booonana-CRM-'+localDay()+'.csv',leadCsv(state),'text/csv;charset=utf-8')
  if(op==='copyApproved'){
    const box=$('#approvedText')
    box.select()
    try{await navigator.clipboard.writeText(box.value);toast('已复制，尚未发送')}
    catch{toast('请手动复制选中的话术')}
    return
  }
  if(op==='contact'){
    if(confirm('你已通过授权渠道亲自发出这份话术？确认后将记录联系并安排下次跟进。'))act({type:'crm',id:leadFocus,op,sent:true})
    return
  }
  if(['won','closed','blocked'].includes(op)){
    if(confirm('确认标记为「'+salesStages[op]+'」并停止后续提醒？'))act({type:'crm',id:leadFocus,op})
    return
  }
  if(op==='detail')leadFocus=id
  if(op==='back'){salesMode='list';leadFocus=''}
  if(op==='filter')leadFilter=filter
  if(op==='add')salesMode='add'
  render()
})
let originalClipUrl=''
function clearClipUrl(){
  if(originalClipUrl)URL.revokeObjectURL(originalClipUrl)
  originalClipUrl=''
}
$('#desk').addEventListener('change',e=>{
  if(e.target.name!=='video')return
  clearClipUrl()
  $('#proposal').hidden=true;$('#planStatus').textContent=''
  const movie=e.target.files[0],player=$('#rawClip')
  player.hidden=true
  if(!movie)return
  if(movie.size>64*1024*1024){toast('文件超过 64 MB');e.target.value='';return}
  originalClipUrl=URL.createObjectURL(movie)
  player.hidden=false
  player.onloadedmetadata=()=>{
    if(Number.isFinite(player.duration)&&e.target.form)e.target.form.elements.end.value=Math.min(15,Math.floor(player.duration*10)/10)
  }
  player.src=originalClipUrl
})
async function submitClip(form,data){
  if(busy)return
  const opts={rev:state.rev,rights:!!data.rights,caption:data.caption.trim(),shape:data.shape,start:Number(data.start),end:Number(data.end),mute:!!data.mute}
  if(opts.end-opts.start>60||opts.end-opts.start<1){toast('截取时长须为 1 至 60 秒');return}
  const info=form.querySelector('#editResult'),btn=form.querySelector('button.yellow')
  busy=true;btn.disabled=true
  info.textContent='正在上传和剪辑，请保留此页…'
  try{
    const response=await fetch('/edit',{method:'POST',headers:{'x-office':'1','x-clip':encodeURIComponent(JSON.stringify(opts)),'content-type':'application/octet-stream'},body:data.video})
    const result=await response.json()
    if(!response.ok)throw Error(result.error)
    state=result.state;api=result.api
    if(page==='video')render()
    toast('剪辑完成，可在剪辑台预览或下载 MP4')
  }catch(e){info.textContent=e.message;toast('剪辑未完成，请检查文件及时间范围')}
  finally{busy=false;btn.disabled=false}
}
$('#desk').addEventListener('submit',e=>{
  const form=e.target
  if(!['singleLead','batchLead','searchLead','approveLead','replyLead','agendaLead','cutForm'].includes(form.id))return
  e.preventDefault()
  const data=Object.fromEntries(new FormData(form))
  const record={type:'crm',id:leadFocus}
  switch(form.id){
    case 'singleLead':return act({type:'leads',rows:[data]})
    case 'batchLead':{
      const lines=data.rows.trim().split(/\r?\n/).filter(l=>l.trim()).map(l=>l.split(/\t|\||｜/).map(cell=>cell.trim()))
      if(lines.some(r=>r.length<4||r.length>5)){toast('每行请填写 4 或 5 列');return}
      const rows=lines.map(([name,area,industry,source,note])=>({name,area,industry,source,note}))
      return act({type:'leads',rows})
    }
    case 'searchLead':
      if(confirm('确认把地区及行业发往 OpenAI 搜索公开商家？占用今天一次额度，最多输出 700 token，另收搜索工具费用。不会联系商家。'))
        act({type:'search',...data,requestId:crypto.randomUUID(),confirm:true})
      break
    case 'approveLead':return act({...record,...data,authorized:!!data.authorized,op:'approve'})
    case 'replyLead':return act({...record,...data,op:'reply'})
    case 'agendaLead':return act({...record,...data,op:data.time?'meeting':'schedule'})
    case 'cutForm':return submitClip(form,data)
  }
})

$('#desk').addEventListener('change',async e=>{
  if(e.target.id!=='privateLeads')return
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  try{
    if(file.size>70000)throw Error()
    const data=JSON.parse(await file.text())
    if(data.format!=='booonana-leads-v1'||!Array.isArray(data.rows)||!data.rows.length||data.rows.length>30)throw Error()
    if(confirm('导入 '+data.rows.length+' 份待审核线索？同名同地区会跳过，不会批准或外发。'))await act({type:'leads',rows:data.rows})
  }catch{toast('请使用 Booonana 的审核稿 JSON 文件。')}
})

$('#desk').addEventListener('change',e=>{
  if(e.target.id==='pickRoute'){
    const fields=e.target.form.elements
    fields.address.value=''
    fields.authorized.checked=false
    fields.channel.value=''
  }
})
function remindSales(){
  const due=salesDue(state).filter(l=>l.round>0)
  $('#salesTab').textContent=due.length?'商务 · 跟进 '+due.length:'商务'
  const key='crm-reminder-'+localDay()
  if(due.length&&!sessionStorage.getItem(key)){
    toast('有 '+due.length+' 家商户需要跟进，请打开商务 → 到期跟进')
    sessionStorage.setItem(key,'1')
  }
}
setInterval(async()=>{
  if(busy||document.hidden)return
  remindSales()
  if(offline||!state.prospectUntil||(!$('#desk').hidden&&(page!=='sales'||leadFocus||salesMode!=='list')))return
  const rev=state.rev
  try{
    const r=await fetch('/state',{cache:'no-store'})
    if(!r.ok)return
    const next=await r.json()
    if(busy||state.rev!==rev||next.state.rev===rev||leadFocus||page!=='sales'||salesMode!=='list')return
    state=next.state
    api=next.api
    render()
  }catch{}
},60000)

function penangBoard(){
  const list=rankedPenang(state)
  const questions={
    '餐饮':'新客能否从菜单或短视频快速找到入口、价格和订位方式？',
    '美容':'首次顾客是否能了解护理流程、价格范围及预约方式？',
    '零售':'热卖产品是否有使用演示、库存咨询和到店指引？',
    '专业服务':'客户能否找到案例、服务范围及咨询入口？'
  }
  const link=(url,text)=>safeSource(url)?`<a href="${h(safeSource(url))}" target="_blank" rel="noopener noreferrer">${h(text)} ↗</a>`:h(text)
  const count=list.filter(({l})=>openLead(l)&&(!l.internalReview||l.internalReview.decision==='pending')).length
  return `<button data-sales="back">← 返回商务</button>
    <h1>槟城商机 · 集中审核</h1>
    <p>已收录 ${list.length} / 15　·　待审核 ${count}　·　按跟进优先级降序</p>
    <p class="sub">成交潜力参考分 = 商家匹配度（35）＋ 公开渠道（25）＋ 已回复或预约（40）。公开信息未经核实，分数不代表成交概率。已结束的商机仅供查阅。</p>
    ${!list.length?'<p class="box">未找到 penang15 批次。请确认这是之前运行 penang15.mjs 的 Codespace。</p>':''}
    <form id="penangBoard">
    ${list.map(({l,fit,channels,interest,total},i)=>{
      const review=l.internalReview
      const plan=l.sequence
      return `<section class="box penangCard">
        <div class="row spread"><h2>${i+1}. ${link(l.source,l.name)}</h2><span class="badge">${total} 分 · ${salesStages[l.stage]}</span></div>
        <p class="sub">${h(l.area)} · ${h(l.industry)} · ${openLead(l)?'匹配 '+fit+'　渠道 '+channels+'　意向 '+interest:'已停止跟进'}</p>
        <div class="opgrid">
          <div><h3>公开联系渠道</h3>${Object.entries({wa:'WhatsApp',ig:'Instagram',fb:'Facebook',mail:'Email'}).map(([k,label])=>{
            const c=l.publicContacts?.[k]
            return `<p><strong>${label}</strong>　${c?link(c.source,c.address):l.checkedContacts?'未找到':'未查询'}</p>`
          }).join('')}</div>
          <div><h3>营销痛点 · 待核实</h3><p>${h(l.note||'暂无商家备注')}</p><p>${h(questions[l.industry]||l.check)}</p><strong>服务建议</strong>　${h(l.offer)}</div>
        </div>
        <div class="line"><h3>WhatsApp 首次开发话术</h3><p>${h(plan?.first||(!l.round&&l.draft)||'暂无首稿')}</p>
        ${l.draft!==plan?.first&&l.draft?'<p><strong>当前稿</strong>　'+h(l.draft)+'</p>':''}
        ${[3,10].map((d,n)=>'<p><strong>第 '+d+' 天</strong>　'+h(plan?.followups?.[n]||'暂无跟进稿')+'</p>').join('')}
        <p class="sub">收到回复后暂停原计划 · ${h(plan?.onReply||'转人工核实')}${l.round&&l.next?' · CRM 下次提醒 '+h(l.next):''}</p></div>
        ${openLead(l)?`<div class="opgrid" data-review-id="${h(l.id)}">
          <label>内部判断<select>${Object.entries(reviewLabels).map(([k,label])=>'<option value="'+k+'" '+(review?.decision===k?'selected':'')+'>'+label+'</option>').join('')}</select></label>
          <label>审核备注<input maxlength="200" value="${h(review?.note||'')}" placeholder="需要补充或调整的内容"></label>
        </div>`:''}
        </section>`
    }).join('')}
    ${list.some(({l})=>openLead(l))?'<div class="reviewSave row spread"><small>只保存内部判断，不授权发送或改变排程。</small><button class="yellow">保存全部审核意见</button></div>':''}
    </form>`
}
$('#desk').addEventListener('submit',async e=>{
  if(e.target.id!=='penangBoard')return
  e.preventDefault()
  if(busy)return
  const rows=[]
  for(const el of e.target.querySelectorAll('[data-review-id]')){
    const id=el.dataset.reviewId,decision=el.querySelector('select').value,note=el.querySelector('input').value.trim()
    const old=state.leads.find(l=>l.id===id).internalReview
    if(decision!==(old?.decision||'pending')||note!==(old?.note||''))rows.push({id,decision,note})
  }
  if(!rows.length)return toast('没有修改')
  await act({type:'reviewPenang',rows})
})
