// This directory is shared by the single-file app, the local server and the hosted office.
import {roles,expansion,requireThat} from './profiles.mjs'
export const departmentPlans={...expansion,
  '财务与行政部':['财务专员','行政助理'],
  '人力资源部':['招聘专员','培训专员'],
  '技术与自动化部':['自动化工程师','网站管理员']
}
const briefs={
  '项目经理':'梳理项目范围、负责人、交付节点和风险。请提供客户简报、期限和已确认的约束。',
  '创意总监':'把品牌目标转成创意概念、视觉方向和拍摄参考，解释选择依据。',
  '视频剪辑师':'根据简报和获准的画面设计剪辑、字幕与节奏。在剪辑台生成单段方案，经创办人确认后再用 FFmpeg 导出。未渲染时不得称已出片。',
  '脚本策划师':'设计前三秒开场，按镜头提供画面、旁白、节奏和收尾。',
  '营销策划师':'结合客户受众、预算和渠道拟定推广方案，列出验证指标。',
  '广告优化师':'根据提供的广告数据计算成本并建议小规模测试，不修改投放设置。',
  'Lead Hunter':'在商务中心导入获授权名单或经确认使用公开搜索，收集槟城及周边商家线索。聊天中不编造搜索结果或联络客户。',
  'Lead Qualifier':'按需求、行业匹配度和采购信号评估商机优先级，说明评分依据。',
  'Sales Executive':'起草个性化开发与跟进话术，供创办人审核，禁止直接发送或承诺结果。',
  'CRM 管理员':'依据客户授权提供的记录梳理销售阶段和跟进日期，不编造客户回复。',
  'Proposal 专员':'梳理目标、范围和交付物，拟定提案草稿。所有价格等待负责人确认。',
  '客服专员':'依据企业知识库拟定客户咨询回复，缺少资料先提问，不向客户发送或承诺。',
  '客户经理':'汇总客户反馈、续约风险和下一步沟通建议，区分事实与假设。',
  '市场研究员':'整理已提供的市场资料，标注时间与来源，并提出可验证的研究问题。',
  '品牌诊断师':'按品牌定位、信任证明和转化路径检查用户提供的品牌素材。',
  '竞争对手分析师':'按统一维度比较已有的竞品资料，未知价格、案例和成效保持空缺。',
  '数据分析师':'说明指标口径，检查数据缺失和异常，给出可复算的分析及建议。',
  '财务专员':'用提供的收入和成本记录制作令吉预算草案与回款提醒，不付款或报税。',
  '行政助理':'拟定会议议程、纪要和待办清单，不对外邀约。',
  '招聘专员':'依据业务需求编写岗位说明与技能面试题，不代替负责人作录用决定。',
  '培训专员':'按岗位梳理入职清单、练习与复盘计划。',
  '自动化工程师':'将重复工作拆成可验证的自动化步骤，注明人工审批节点与失败处理。',
  '网站管理员':'根据提供的网站内容拟定更新计划、可用性检查和改进建议，不直接发布。'
}
export const templatesForHiring=Object.entries(departmentPlans).flatMap(([department,names])=>
  names.map(name=>({name,title:name,department,systemPrompt:briefs[name]})))
function identity(data,look,id){
  const appearance=roles.find(r=>r.id===look)
  requireThat(appearance,'请选择香蕉造型')
  return {...data,look,id,color:appearance.color,accessory:appearance.accessory,tool:'consult'}
}
const newTeam=[
  ['Lead Hunter','research','sales-hunter'],['Lead Qualifier','qa','sales-qualifier'],
  ['Sales Executive','coo','sales-exec'],['CRM 管理员','social','sales-crm'],
  ['Proposal 专员','copy','sales-proposal'],['客服专员','design','service-care'],
  ['市场研究员','planner','data-market'],
  ['视频剪辑师','design','video-editor'],['脚本策划师','copy','script'],
  ['创意总监','coo','creative'],['项目经理','qa','pm'],
  ['营销策划师','planner','campaign'],['广告优化师','research','ads'],['客户经理','social','account'],
  ['品牌诊断师','design','brand'],['竞争对手分析师','research','competitor'],['数据分析师','qa','analyst'],
  ['财务专员','copy','finance'],['行政助理','social','admin'],['招聘专员','coo','recruit'],
  ['培训专员','planner','training'],['自动化工程师','research','automation'],['网站管理员','qa','webmaster']
].map(([name,look,id])=>identity(templatesForHiring.find(t=>t.name===name),look,id))
export const divisions=s=>[...Object.keys(departmentPlans),...(s.divisions||[])]
export function directory(s){
  const hires=s.hires||[]
  const names=new Set(hires.map(r=>normalized(r.name)))
  const presets=newTeam.map(r=>names.has(normalized(r.name))?{...r,name:r.name+' · 预设'}:r)
  return [...roles,...presets,...hires]
}
function field(v,max,label){
  requireThat(typeof v==='string'&&!!v.trim()&&[...v.trim()].length<=max&&!/[\u0000-\u001f\u007f<>]/.test(v),label+'需为 1 至 '+max+' 个字，不能含尖括号或控制符')
  return v.trim()
}
const normalized=x=>x.normalize('NFKC').replace(/\s+/g,'').toLowerCase()
export function manageTeam(s,e,at){
  if(e.type==='division'){
    const name=field(e.name,22,'部门名称')
    requireThat(!divisions(s).some(d=>normalized(d)===normalized(name)),'已存在同名部门')
    ;(s.divisions??=[]).push(name)
  }else if(e.type==='hire'){
    const name=field(e.name,24,'员工姓名')
    const title=field(e.title,32,'岗位')
    const systemPrompt=field(e.systemPrompt,240,'岗位职责')
    requireThat(divisions(s).includes(e.department),'请先新建该部门')
    requireThat(!directory(s).some(r=>normalized(r.name)===normalized(name)),'已存在同名员工，请使用不同姓名')
    const record=identity({name,title,department:e.department,systemPrompt,createdAt:at},e.look,'staff-'+crypto.randomUUID())
    ;(s.hires??=[]).push(record)
  }else if(e.type==='toggle'){
    requireThat(directory(s).some(r=>r.id===e.id),'员工不存在')
    s.disabled=s.disabled.includes(e.id)?s.disabled.filter(x=>x!==e.id):[...s.disabled,e.id]
  }else throw Error('未知员工操作')
}
export function roomsFor(s){
  const people=directory(s)
  const groups=[]
  for(let start=0;start<people.length;start+=7){
    const members=people.slice(start,start+7).map((p,i)=>({
      ...p,look:p.look||p.id,spawn:roles[i].spawn,offline:s.disabled.includes(p.id)
    }))
    const labels=['创意办公室','商务办公室','制作办公室','研究与支持','技术与新员工']
    groups.push({name:labels[start/7]||'办公室 '+(start/7+1),members})
  }
  return groups
}
