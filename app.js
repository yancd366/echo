import {personal,displayUnderstanding,taskOrder,reviewOrder,matchExcerpt} from './experience.js';
import {createDraft} from './drafts.js';
import {createSheets} from './sheets.js';
import {firstVersion} from './record-history.js';
import {createOpenReview} from './review-on-open.js';
import {createRecordUI} from './record-ui.js';
import {addRecordHistory,unreferencedAttachmentIds,needsOrganization} from './record-history.js';
import {createAccountUI} from './account-ui.js';
import {createSyncUI} from './sync-ui.js';
import {createFeatures} from './features-ui.js';
import {removeCaptureReferences} from './advanced.js';
import {TYPES,uid,iso,safeURL,canonicalURL,splitSharedText,makeCapture,confirmTask,isAvailable,recommend,reviewWindow,dueReviewWindow,buildReview,reviewRecords,searchCaptures,migrateLegacy,validateCapture} from './domain.js';
import {load,migrate,attachmentFromData,writeChecked,writeBatch,compareAndWrite,copyAttachments,exportBackup} from './storage.js';
const P={trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',sun:'M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 1.4 1.4m10 10 1.4 1.4M5.6 18.4 1.4-1.4m10-10 1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',home:'m3 10 9-7 9 7M5 9v12h14V9M10 21v-7h4v7',inbox:'M4 4h16v16H4zM4 13h5l1 3h4l1-3h5',review:'M5 3h14v18H5zM9 7h6M9 11h6M9 15h4',spark:'m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z',search:'m16 16 5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 8 0 0 1 16 0v2',arrow:'M5 12h14m-5-5 5 5-5 5',chevron:'m9 5 7 7-7 7',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',check:'m5 12 4 4L19 6',close:'m6 6 12 12M6 18 18 6',link:'m9 15 6-6M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m0 2 1-1a4 4 0 1 1 6 6l-5 5a4 4 0 0 1-6 0',image:'M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M8 7h.01',mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8',file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h6',calendar:'M4 5h16v16H4zM8 2v6m8-6v6M4 10h16',send:'m3 3 18 9-18 9 4-9zM7 12h14',leaf:'M20 3C9 2 2 7 5 15s16 4 15-12M5 19 16 8',archive:'M3 3h18v5H3zM5 8v13h14V8M9 12h6',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',upload:'M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5',book:'M3 3h7l2 2 2-2h7v17h-7l-2 2-2-2H3zM12 5v17',shield:'m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6zM8 12l3 3 5-6',edit:'m16 3 5 5-12 12-6 1 1-6zM13 6l5 5',bell:'M5 16V9a7 7 0 0 1 14 0v7l2 3H3zM10 22h4',wifi:'M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0M12 20h.01',more:'M5 12h.01M12 12h.01M19 12h.01'};
const icon=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]||P.spark}"/></svg>`;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const $=s=>document.querySelector(s);
const defaults={id:'preferences',reviewEnabled:true,reviewKind:'week',reviewDay:0,reviewTime:'20:30',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Shanghai'};
let state={captures:[],attachments:[],reviews:[],settings:defaults};let page='today',filter='全部',searchQuery='',searchMode='search',reviewKind='week',reviewOffset=0,typeFilter='全部类型',currentReview=null,minutes=15,staged=[],chatMessages=[],toastTimer,busy=false,pendingFilter=null;const blobURLs=new Map();
const byId=id=>state.captures.find(c=>c.id===id);
const active=()=>state.captures.filter(personal);
const tasks=()=>active().filter(c=>isAvailable(c)).sort(taskOrder);
const ordered=items=>[...items].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
const displayed=c=>displayUnderstanding(c,state.attachments);
const titleOf=c=>displayed(c).title;
const isLater=c=>c.task?.status==='open' && new Date(c.task.snoozeUntil)>new Date();
let focusTask=null, demoMode=false;
const sheets=createSheets({icon,esc,recordVersion:id=>byId(id)?.updatedAt,locked:()=>account.locked(),closeImage:()=>recordUI.closeViewer(),
  cleanup:()=>{features.onClose();focusTask=null;pendingImport=null},
  onLeave:sheet=>{
    if(sheet.querySelector('#capture-form[aria-busy=true]'))return false;
    if(sheet.matches('.recording-sheet'))return features.leaveRecording();
    if(sheet.querySelector('form[data-dirty]')&&!window.confirm('放弃这次尚未保存的修改？'))return false;
    return true;
  },
  refreshRecord:id=>{if(byId(id))detail(id)}
});
const modal=sheets.show,closeModal=()=>sheets.finish();
const draft=createDraft(error=>toast(error.message||'暂时无法保存本机草稿，请先收进 Echo。'));
let draftText='',draftNote='',draftReady=false,pendingImport=null;
function previewFile(a){
  if(/^image\/(png|jpeg|gif|webp)$/.test(a.type))a.preview=URL.createObjectURL(a.blob);
  return a;
}
async function loadDraft(){
  if(draftReady)return;
  const saved=await draft.read();
  draftText=saved.text||'';draftNote=saved.note||'';
  staged=(saved.files||[]).map(previewFile);draftReady=true;
}
function rememberDraft(){
  if(!$('#capture-form'))return;
  draftText=$('#capture-text').value;draftNote=$('#capture-note').value;
  draft.write(draftText,draftNote,staged);
  const clear=$('[data-action="clear-draft"]');
  if(clear)clear.hidden=!draftText&&!draftNote&&!staged.length;
}
function releaseDraft(){
  for(const a of staged)if(a.preview)URL.revokeObjectURL(a.preview);
  staged=[];draftText=draftNote='';draftReady=false;
}
async function clearDraft(){
  await draft.clear();releaseDraft();
}

function status(c) {
  if(c.archived)return '已归档';
  if(c.task?.status==='done')return '已完成';
  if(isLater(c))return '稍后再说';
  if(c.muted)return '停止推荐';
  if(c.task)return '待行动';
  if(c.aiNeedsRefresh)return '材料已更新';
  const u=displayed(c);
  if(u.engine==='ai')return 'AI 已整理';
  if(u.engine==='user')return '已整理';
  return ({needs_text:'可读文字',needs_transcript:'可转写',needs_vision:'等待识图',needs_source:'待补内容',ready:'已有文字',missing:'缺少原件'})[u.status]||'已收好';
}
function dateText(iso){const d=new Date(iso),now=new Date();if(d.toDateString()===now.toDateString())return'今天';now.setDate(now.getDate()-1);if(d.toDateString()===now.toDateString())return'昨天';return`${d.getMonth()+1} 月 ${d.getDate()} 日`}
function toast(text,action){
  clearTimeout(toastTimer);
  const node=$('#toast');node.replaceChildren(document.createTextNode(text));
  if(action){
    const button=document.createElement('button');button.textContent=action.label;
    button.onclick=()=>{node.classList.remove('show');Promise.resolve(action.run()).catch(e=>toast(e.message))};
    node.append(button);
  }
  node.classList.add('show');
  toastTimer=setTimeout(()=>{node.classList.remove('show');node.replaceChildren()},action?5200:3000);
}
function media(id){const a=state.attachments.find(a=>a.id===id);if(!a?.blob)return'';if(!blobURLs.has(id))blobURLs.set(id,URL.createObjectURL(a.blob));return blobURLs.get(id)}
function imageFor(c){const a=c.attachmentIds.map(id=>state.attachments.find(a=>a.id===id)).find(a=>a?.type?.startsWith('image/')&&a.type!=='image/svg+xml');return a?media(a.id):c.cover||''}
function chip(c){return`<span class="tag ${c.understanding.type==='知识资料'?'purple':c.understanding.type==='购物研究'?'amber':''}">${esc(c.understanding.type)}</span>`}
function seed(){const now=new Date();const sample=[['温榆河的秋天，想骑车去看看','温榆河公园的河边绿道，适合轻松骑行。\n路线和距离是演示内容，出发前请自行核实。','这个周末想试试','想要体验','户外与生活',60,'assets/ride.svg',true,1],['试试这款整理收藏的小工具','一款可以整理浏览器收藏、建立阅读清单的效率工具。','花几分钟看看适不适合自己','知识资料','效率与工具',5,'assets/tools.svg',true,.4],['关于 AI 记忆机制的几个思路','记忆可以分为原始材料、理解结果和用户修正。思考如何保留来源，让理解可以重新计算。','找时间读一读','知识资料','AI 与技术',15,'assets/knowledge.svg',false,.15],['检查一下空调滤网','找时间看看空调滤网是否需要清洁。','周末在家时检查一下','待办任务','生活小事',15,null,true,2],['一个自己的小项目','把零碎灵感收起来，在合适的时候重新出现。','','灵感想法','AI 与技术',30,null,false,3],['留一点时间，去公园发呆','不必每段时间都拿来提高效率，有空走走、看看树也很好。','','纯粹收藏','户外与生活',15,'assets/ride.svg',false,8]];return sample.map(([title,text,note,type,topic,mins,cover,task,days])=>{let c=makeCapture({text,note},new Date(now.getTime()-days*86400000));c.understanding={...c.understanding,title,type,topic,minutes:mins};c.cover=cover;c.demo=true;c.source='示例记录';if(task)c=confirmTask(c,new Date(c.createdAt));return c})}
function header(){$('#app-header').innerHTML=`<a href="#today" class="brand" aria-label="Echo 首页"><span class="brand-bars"><i></i><i></i><i></i></span>echo</a><div class="header-actions"><span class="header-status"><i></i>${navigator.onLine?(state.cloud?.enabled?'云同步开启':'本机保存'):'离线可用'}</span><button class="icon-button" data-action="search" aria-label="搜索与问答">${icon('search')}</button><button class="avatar" data-action="profile" aria-label="我的空间">Y</button></div>`;document.body.classList.toggle('offline',!navigator.onLine)}
function nav(){const a=(id,title,ico)=>`<a href="#${id}" class="nav-item ${page===id?'active':''}" ${page===id?'aria-current="page"':''}>${icon(ico)}<span>${title}</span></a>`;$('#bottom-nav').innerHTML=a('today','今天','home')+a('inbox','收藏','inbox')+'<button class="nav-capture" data-action="capture" aria-label="随手收集">＋</button>'+a('review','回顾','review')+a('profile','我的','user')}
function row(c){const img=imageFor(c);return`<button class="record-row" data-action="detail" data-id="${c.id}">${img?`<img class="record-thumbnail" src="${esc(img)}" alt="" loading="lazy">`:`<span class="record-symbol">${icon(c.understanding.type==='知识资料'?'book':c.url?'link':'spark')}</span>`}<span class="record-copy"><h3>${esc(titleOf(c))}</h3>${c.note||c.understanding.summary&&c.understanding.summary!==titleOf(c)?`<p>${esc(c.note||c.understanding.summary)}</p>`:''}<span class="record-meta">${chip(c)}<span>${esc(status(c))} · ${dateText(c.createdAt)}${c.demo?' · 示例':''}</span></span></span><span class="chevron">${icon('chevron')}</span></button>`}
function taskRow(c){
  const t=c.task, done=t.status==='done';
  const date=v=>new Date(v).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const details=[t.minutes+' 分钟',isLater(c)?date(t.snoozeUntil)+' 恢复':t.deadline?date(t.deadline):c.understanding.topic,
    t.steps?.length?`${t.steps.filter(x=>x.done).length}/${t.steps.length} 步`:'',c.muted?'停止推荐':''].filter(Boolean).join(' · ');
  return `<div class="task-row ${done?'done':''}">
    <button class="task-check ${done?'checked':''}" data-action="complete" data-id="${c.id}" aria-label="${done?'重新打开':'完成'}：${esc(t.title)}"><span>${done?icon('check'):''}</span></button>
    <button class="task-info" data-task="true" data-action="detail" data-id="${c.id}"><strong>${esc(t.title)}</strong><small>${esc(details)}</small></button>
    ${!done?isLater(c)?`<button class="text-button" data-action="resume-task" data-id="${c.id}">恢复</button>`:`<button class="task-later" data-action="later" data-id="${c.id}" aria-label="稍后处理：${esc(t.title)}">${icon('clock')}</button>`:''}
  </div>`;
}
function empty(title='给下一个想法，留点位置。',sub='看到喜欢的、突然想到的，先交给 Echo。'){return`<div class="empty"><span>✳</span><h3>${title}</h3><p>${sub}</p><button class="primary" data-action="capture">＋ 记下第一个想法</button></div>`}
function home(){const d=new Date(),personal=active().filter(c=>!c.demo),available=tasks().filter(c=>!c.demo),recent=ordered(personal).slice(0,3),ids=new Set(personal.map(c=>c.id)),unread=state.reviews.filter(r=>!r.seenAt&&r.captureIds.some(id=>ids.has(id))).length,pending=personal.filter(needsOrganization).length;const entries=[['spark','AI 整理',pending?pending+' 条待整理':'整理新增收藏','data-feature="batch"'],['search','搜索找回','本机关键词','data-action="search"'],['book','AI 问答','引用收藏回答','data-feature="ask-ai"'],['check','待行动',available.length+' 件待完成','data-action="all-tasks"'],['review','周期回顾',unread?unread+' 份未读':'日 · 周 · 月','data-action="review"'],['clock','现在做什么','按时间、地点挑选','data-feature="context"']];return`<div class="page-toolbar"><h1>今天</h1><span class="page-meta">${d.getMonth()+1} 月 ${d.getDate()} 日 · ${['周日','周一','周二','周三','周四','周五','周六'][d.getDay()]}</span></div><button class="capture-bar" data-action="capture"><span class="capture-plus">＋</span><span><strong>随手收集</strong><small>文字 · 链接 · 截图 · 录音 · 文件</small></span>${icon('arrow')}</button><div class="main-features" role="group" aria-label="主要功能">${entries.map(([ico,title,sub,action])=>`<button ${action}>${icon(ico)}<strong>${title}</strong><small>${sub}</small></button>`).join('')}</div>${!recent.length?`<section class="welcome-empty"><h2>还没有个人收藏</h2><p>先存一段文字或一张截图。是否加入待办，由你决定。</p>
<button class="secondary" data-action="capture">添加第一条收藏</button>${state.captures.some(c=>c.demo&&!c.archived)?'<button class="text-button" data-action="demos">浏览示例</button>':''}</section>`:`<section class="section home-tasks"><div class="section-title"><h2>现在可做 <span class="count">${available.length}</span></h2><button class="text-button" data-action="all-tasks">查看全部 ${icon('chevron')}</button></div><div class="task-list">${available.length?available.slice(0,2).map(taskRow).join(''):'<p class="compact-empty">暂无可做事项，可在收藏中确认或恢复。</p>'}</div></section><section class="section home-recent"><div class="section-title"><h2>最近记录</h2><button class="text-button" data-action="inbox">全部收藏 ${icon('chevron')}</button></div><div class="small-records">${recent.map(row).join('')}</div></section>`}<div id="home-resurfacing"></div>`}

function collectionCard(c){const img=imageFor(c),title=String(titleOf(c)),summary=String(c.understanding.summary||c.note||'');return`<article class="collection-card compact-card"><button class="card-open" data-action="detail" data-id="${c.id}" aria-label="打开收藏：${esc(title)}"><span class="card-source">${icon(c.url?'link':c.attachmentIds.length?'image':'file')}<span>${dateText(c.createdAt)} · ${esc(c.demo?'示例':c.source)}</span></span>${img?`<img class="card-thumbnail" src="${esc(img)}" alt="${c.demo?'示例缩略图':'收藏缩略图'}" loading="lazy">`:''}<h3>${esc(title)}</h3>${!img&&summary.trim()!==title.trim()?`<p class="card-summary">${esc(summary)}</p>`:''}<span class="card-status">${chip(c)}<span>${esc(status(c))}</span></span></button><button class="card-delete" data-action="delete-confirm" data-origin="collection" data-id="${c.id}" aria-label="删除收藏：${esc(title)}">${icon('trash')}</button></article>`}

function inbox(){
  const opts=['全部','待行动','稍后','已完成','已归档'];
  const examples=state.captures.filter(c=>c.demo);
  const pool=demoMode?examples:state.captures.filter(c=>!c.demo);
  const visible=pool.filter(c=>filter==='已归档'?c.archived:!c.archived);
  const typeOK=c=>typeFilter==='全部类型'||c.understanding.type===typeFilter;
  const list=ordered(visible.filter(c=>typeOK(c)&&(
    filter==='待行动'?isAvailable(c):filter==='稍后'?isLater(c):
    filter==='已完成'?c.task?.status==='done':filter==='已停止'?c.muted:true)));
  const taskList=!demoMode&&['待行动','稍后','已完成'].includes(filter);
  if(taskList)list.sort(filter==='稍后'?(a,b)=>Date.parse(a.task.snoozeUntil)-Date.parse(b.task.snoozeUntil):
    filter==='已完成'?(a,b)=>Date.parse(b.task.completedAt)-Date.parse(a.task.completedAt):taskOrder);
  const filtered=typeFilter!=='全部类型'||filter!=='全部';
  const later=active().filter(isLater).length,muted=active().filter(c=>c.muted).length;
  const total=pool.filter(c=>!c.archived).length;
  return `<div class="page-toolbar collection-head"><h1>${demoMode?'示例':'收藏'} <span class="page-count">${filtered&&filter!=='已归档'?list.length+' / '+total:list.length}</span></h1>
    <div class="toolbar-options"><select id="collection-type" class="type-filter" aria-label="收藏类型">${['全部类型',...TYPES].map(t=>`<option ${typeFilter===t?'selected':''}>${t}</option>`).join('')}</select>
    <button class="text-button toolbar-add" data-action="${demoMode?'demos':'capture'}">${demoMode?'返回':'＋ 收集'}</button></div></div>
    ${demoMode?'<p class="helper-note">演示内容单独展示，不进入个人统计、推荐或问答。</p>':`<button class="search-box" data-action="search">${icon('search')} 搜索全部个人收藏…</button>`}
    <div class="collection-filters"><div class="tabs" role="group" aria-label="收藏状态">${(demoMode?['全部','已归档']:opts).map(f=>`<button class="tab ${filter===f?'active':''}" data-action="filter" data-filter="${f}" aria-pressed="${filter===f}">${f}</button>`).join('')}</div></div>
    ${filtered||muted&&!demoMode?`<div class="filter-info">
      ${filtered?`<span>${filter} · ${list.length} 条</span><button data-action="reset-filters">清除筛选</button>`:''}
      ${filter==='待行动'&&later?`<button data-action="filter" data-filter="稍后">稍后 ${later}</button>`:''}
      ${muted&&!demoMode?`<button data-action="filter" data-filter="已停止">停止推荐 ${muted}</button>`:''}
    </div>`:''}
    ${!list.length?`<div class="compact-empty">${filtered?'没有符合筛选条件的记录。':'暂无个人记录，点「＋ 收集」添加。'}</div>`:
      taskList?`<div class="task-list">${list.map(taskRow).join('')}</div>`:
      `<div class="collection-list">${list.map(collectionCard).join('')}</div>`}
    ${!demoMode&&examples.length?`<button class="text-button demo-link" data-action="demos">单独查看示例 ${examples.length} ${icon('chevron')}</button>`:''}`;
}

const reviewSelections=[['all','本期收藏'],['open','其中未完成'],['done','其中已完成']];
const findReview=id=>currentReview?.id===id?currentReview:state.reviews.find(r=>r.id===id);
function reviewBody(r,{fromHistory=false}={}){const list=reviewRecords(state.captures,r),ids=new Set(list.map(c=>c.id));const groups=r.groups.map(g=>({...g,items:[...new Set(g.ids)].filter(id=>ids.has(id)).map(byId)})).filter(g=>g.items.length);return`<article class="review-paper"><div class="review-stats" role="group" aria-label="查看回顾记录">${reviewSelections.map(([key,label])=>{const count=reviewRecords(state.captures,r,key).length;return`<button data-action="review-records" data-id="${esc(r.id)}" data-stat="${key}" data-from-history="${fromHistory}" aria-label="查看${label}，共 ${count} 条"><strong>${count}</strong><small>${label} ${icon('chevron')}</small></button>`}).join('')}</div><p class="review-scope-line">按收藏时间归期 · 行动按当前状态统计</p>${features.reviewAIBlock(r)}
${groups.length?groups.map((g,n)=>`<section class="review-group"><h3><span class="group-index">0${n+1}</span>${esc(g.name)}</h3>${g.items.slice(0,3).map(c=>`<button class="source-link" data-action="detail" data-id="${c.id}"><span>${esc(titleOf(c))}</span>${icon('chevron')}</button>`).join('')}</section>`).join(''):'<p class="compact-empty">这段时间还没有个人记录，示例不计入回顾。</p>'}<p class="review-bottom">按收藏时间归入本期，示例与归档不计入；行动展示当前状态，尚未完成包含稍后事项。完成数指本期收藏中已完成的事项。<br>整理于 ${new Date(r.generatedAt).toLocaleString('zh-CN')}<br>${r.cloud?'AI 重点显示于上方，行动状态以本机最新记录为准。':'主题按个人收藏归类。'}</p></article>`}
function reviewRecordsView(id,selection='all',fromHistory=false){const r=findReview(id);if(!r)return toast('这份回顾已更新，请重新打开。');if(!reviewSelections.some(([key])=>key===selection))return;const records=ordered(reviewRecords(state.captures,r,selection)),label=reviewSelections.find(([key])=>key===selection)[1];const emptyText={all:'本期没有个人收藏，示例、归档和已删除的记录不计入。',open:'本期收藏里暂无已确认且尚未完成的事项。只有你确认加入行动后才会计入。',done:'本期收藏里还没有已完成的事项。这里展示当前进展，不按完成日期统计。'};modal(`${label} · ${records.length}`,`<button class="text-button review-back" data-action="review-return" data-id="${esc(r.id)}" data-from-history="${fromHistory}">← 返回${fromHistory?'历史回顾':'本期回顾'}</button><p class="sheet-sub review-scope">${esc(r.label)} · 按收藏时间归入本期<br>展示当前状态；尚未完成包含稍后与停止推荐的事项。</p><div class="review-list-tabs" role="group" aria-label="回顾明细筛选">${reviewSelections.map(([key,title])=>`<button class="tab ${key===selection?'active':''}" data-action="review-records" data-id="${esc(r.id)}" data-stat="${key}" data-from-history="${fromHistory}" aria-pressed="${key===selection}">${title}<span>${reviewRecords(state.captures,r,key).length}</span></button>`).join('')}</div><div class="review-record-list">${records.map(c=>`<button class="review-record-row" data-action="review-record-detail" data-id="${c.id}" data-review="${esc(r.id)}" data-stat="${selection}" data-from-history="${fromHistory}"><span><strong>${esc(selection==='all'?titleOf(c):c.task.title)}</strong><small>${dateText(c.createdAt)} · ${esc(c.understanding.type)} · ${c.muted?'停止推荐 · ':''}${esc(status(c))}</small></span>${icon('chevron')}</button>`).join('')||`<p class="compact-empty">${emptyText[selection]}</p>`}</div>`,{className:'review-records-sheet',view:'review-list',label:'回顾清单',refresh:()=>reviewRecordsView(id,selection,fromHistory)});$('.sheet').dataset.reviewId=r.id}
function reviewHistory(r){
  modal(esc(r.label)+' · 历史回顾',reviewBody(r,{fromHistory:true}),{view:'past',label:'历史回顾',refresh:()=>reviewHistory(findReview(r.id)||r)})
}

function review(){const schedule=state.settings;return`<div class="page-toolbar"><h1>回顾</h1><button class="text-button" data-action="review-settings" aria-label="回顾设置">${icon('calendar')} ${schedule.reviewEnabled?`${schedule.reviewKind==='week'?`每${['周日','周一','周二','周三','周四','周五','周六'][schedule.reviewDay]}`:schedule.reviewKind==='month'?'每月1日':'每天'} ${schedule.reviewTime}`:'已暂停'} · 设置 ${icon('chevron')}</button></div><div class="period-control"><div class="tabs" role="group" aria-label="回顾周期">${[['week','每周'],['day','每天'],['month','每月'],['history','历史']].map(([k,t])=>`<button class="tab ${reviewKind===k?'active':''}" data-action="review-kind" data-kind="${k}" aria-pressed="${reviewKind===k}">${t}</button>`).join('')}</div></div>${reviewKind==='history'?[...state.reviews].sort(reviewOrder).map(r=>`<button class="history-card" data-action="history" data-id="${esc(r.id)}"><span><h3>${esc(r.label)} · ${r.key.includes('day:')?'每日':r.key.includes('month:')?'每月':'每周'}回顾</h3><p>${reviewRecords(state.captures,r).length} 条记录 · ${r.seenAt?'已查看':'未查看'}</p></span>${icon('chevron')}</button>`).join('')||'<div class="compact-empty">还没有保存的回顾，先打开本期看看。</div>':`<div class="period-nav"><button data-action="prev-period" aria-label="上一期">←</button><span>${esc(currentReview?.label||'正在整理…')}</span><button data-action="next-period" aria-label="下一期" ${reviewOffset>=0?'disabled':''}>→</button></div><div class="review-actions"><button class="text-button" data-action="refresh-review">刷新本期</button>
${currentReview&&reviewRecords(state.captures,currentReview).length?`<button class="primary compact-primary" data-feature="ai-review">${currentReview.ai?'更新 AI 重点':'AI 整理本期'}</button>`:'<small>空周期无需 AI 整理</small>'}</div>
${currentReview?reviewBody(currentReview):'<p class="compact-empty">正在整理…</p>'}`}<p class="review-notice">到期后打开 Echo 时整理。自动 AI 回顾可在「我的」设置。</p>`}
function profile(){const count=state.attachments.reduce((sum,a)=>sum+a.size,0);return`<div class="page-toolbar"><h1>我的</h1></div><section class="profile-card"><span class="profile-avatar">✳</span><div><h2>收藏与行动</h2><p>${active().length} 条收藏 · ${active().filter(c=>c.task?.status==='done').length} 件小事已完成<br>${state.cloud?.enabled?'已开启云同步，原件也带在身边。':'仅本机保存 · 云同步未开启'}</p></div></section>
  <section class="settings-section backups">
    <div class="settings-row"><span><strong>备份与恢复</strong><p>含原始附件 · ${(count/1048576).toFixed(1)} MB</p></span>
    <div><button class="text-button" data-action="export">导出</button><button class="text-button" data-action="import">导入</button></div></div>
  </section><p class="settings-title">按自己的节奏</p><div class="settings-section"><div class="settings-row"><div><strong>周期回顾</strong><p>${state.settings.reviewEnabled?'到期后，下次打开补齐回顾':'已暂停自动补齐，可手动查看'}</p></div><button class="toggle ${state.settings.reviewEnabled?'on':''}" role="switch" aria-checked="${state.settings.reviewEnabled}" aria-label="开启周期回顾" data-action="toggle-review"><i></i></button></div><button class="settings-row" style="width:100%;text-align:left" data-action="review-settings"><span><strong>回顾时间</strong><p>设置适合你的日常节奏</p></span><span class="setting-value">${state.settings.reviewTime} ${icon('chevron')}</span></button></div><div class="settings-section"><div class="settings-row"><div><strong>收起示例内容</strong><p>归档 ${state.captures.filter(c=>c.demo&&!c.archived).length} 条示例，你的记录不受影响</p></div><button class="text-button" data-action="hide-demo">收起 ${icon('archive')}</button></div></div><div class="install-banner">${icon('upload')}<span>想随手打开？<br>可用浏览器菜单将 Echo 添加到主屏幕。Android 安装后可尝试系统分享；iPhone 暂用粘贴或导入。</span></div><p class="privacy-note">${icon('shield')} <strong>${state.cloud?.enabled?'本机与 Echo 私有存储共同保存。':'内容保存在这台设备的浏览器里。'}</strong><br>AI 仅在你启用或操作后发送相关材料。清理浏览器数据可能移除记录，建议定期导出备份。</p><p class="version-label">ECHO · PERSONAL ASSISTANT 0.10.0</p>`}
function render(){if(account.gate())return;header();nav();$('#main').innerHTML=({today:home,inbox,review,profile}[page]||home)();features.decorate();syncUI.decorate();account.decorate();recordUI.layoutCards()}
function go(p){if(page===p){render();return}location.hash=p}
async function openReview(){if(reviewKind==='history')return;const now=new Date();const w=reviewWindow(reviewKind,now,1+reviewOffset);if(new Date(w.end)>now)w.end=now.toISOString();const r=buildReview(state.captures,w,now);{const existing=state.reviews.find(x=>x.id===r.id);r.aiError=existing?.aiError;if(existing?.ai&&JSON.stringify(existing.captureIds)===JSON.stringify(r.captureIds))r.ai=existing.ai};r.seenAt=iso();await writeBatch({reviews:{put:[r]}});state.reviews=state.reviews.filter(x=>x.id!==r.id).concat(r);currentReview=r}
const catchUp=createOpenReview({loadState:load,writeReview:r=>writeBatch({reviews:{put:[r]}}),replaceState:s=>{state=s},onReview:r=>features.afterPeriodicReview(r)});
async function route(){if(account.locked()){account.gate();return}const candidate=location.hash.slice(1);page=['today','inbox','review','profile'].includes(candidate)?candidate:candidate==='memory'?'inbox':candidate==='assistant'?'today':'today';demoMode=pendingFilter==='示例';filter=demoMode?'全部':pendingFilter||'全部';typeFilter='全部类型';pendingFilter=null;await catchUp();if(page==='review')await openReview();render();window.scrollTo({top:0});if(candidate==='assistant')openSearch('chat')}


async function capture(){
  if($('.sheet')?.querySelector('#capture-form'))return;
  await loadDraft();
  if(account.locked())return;
  const cloud=state.cloud?.enabled,ai=state.settings.ai?.autoOrganize;
  modal('随手收集',`<form id="capture-form">
    <textarea class="field" id="capture-text" name="text" placeholder="记个想法，或粘贴分享链接…" aria-label="收集内容" aria-describedby="keyboard-voice-help" maxlength="50000">${esc(draftText)}</textarea>
    <div class="capture-types">
      <button type="button" data-action="choose-file" aria-label="添加图片或文件">${icon('image')}图片/文件</button>
      <button type="button" data-action="paste" aria-label="粘贴链接">${icon('link')}粘贴</button>
      <button type="button" data-action="voice" aria-controls="keyboard-voice-help" aria-expanded="false">${icon('mic')}键盘语音</button>
      <button type="button" data-feature="record">${icon('mic')}录音</button>
    </div>
    <p id="keyboard-voice-help" class="input-help" role="status" hidden></p>
    <input class="hidden-input" id="capture-files" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif,audio/*,.pdf,.txt,.md" multiple>
    <div id="staged-files" class="attachments"></div>
    <details class="optional-note" ${draftNote?'open':''}><summary>想留着做什么？<span>选填</span></summary>
      <input aria-label="想留着做什么" class="field" id="capture-note" name="note" placeholder="比如周末想试试" maxlength="2000" value="${esc(draftNote)}">
    </details>
    <p class="capture-note">${cloud?'已开同步，保存后上传文字和原件。':'原件先保存在本机。'}${ai?'保存后会自动发送给 AI 整理。':'AI 整理需另行操作。'}</p>
    <p class="sheet-footnote" id="file-count"></p>
    <p id="capture-error" class="inline-error" role="alert"></p>
    <div class="sheet-actions"><button type="button" data-action="clear-draft" class="text-button" ${!draftText&&!draftNote&&!staged.length?'hidden':''}>放弃草稿</button><button class="primary" id="capture-submit" type="submit">收进 Echo ${icon('arrow')}</button></div>
  </form>`,{className:'capture-sheet',focus:'.sheet',view:'capture',label:'收集草稿'});
  stagedView();
}
function discardPrompt(){
  modal('放弃这份草稿？',`<p class="helper-note">会清除尚未提交的文字、想法和 ${staged.length} 个附件。已保存的收藏不受影响。</p>
  <div class="sheet-actions"><button class="primary" data-action="back">继续编辑</button><button class="secondary danger" data-action="discard-draft">放弃草稿</button></div>`)
}
function stagedView(){
  $('#file-count').textContent=`附件 ${staged.length} / 6 · 每个最多 10 MB`;
  $('#staged-files').innerHTML=staged.map(a=>`<span class="attachment-chip">${a.preview?`<img src="${esc(a.preview)}" alt="附件预览">`:icon('file')}<span class="name">${esc(a.name)}</span><button type="button" data-action="remove-file" data-id="${a.id}" aria-label="移除 ${esc(a.name)}">${icon('close')}</button></span>`).join('')}
function detail(id,task=false){
  if(task)focusTask=id;
  if(focusTask!==id)focusTask=null;
  recordUI.detail(id);
}

function edit(id){const c=byId(id);if(!c)return;const u=displayed(c);modal('编辑整理结果',`<form id="edit-form" data-id="${id}"><label class="label" for="edit-title">标题</label><input class="field" id="edit-title" name="title" value="${esc(u.title)}" maxlength="100" required><label class="label" for="edit-summary">摘要与要点</label><textarea class="field" id="edit-summary" name="summary" style="min-height:130px">${esc(u.summary)}</textarea><div class="form-row"><div><label class="label" for="edit-type">类型</label><select class="field" id="edit-type" name="type">${TYPES.map(t=>`<option ${t===u.type?'selected':''}>${t}</option>`).join('')}</select></div><div><label class="label" for="edit-topic">主题</label><input class="field" id="edit-topic" name="topic" value="${esc(u.topic)}" maxlength="40" required></div></div><label class="label" for="edit-note">我的想法</label><input class="field" id="edit-note" name="note" value="${esc(c.note)}" maxlength="2000"><p class="helper-note">此次修改会加入整理历史；已确认的行动安排单独编辑。</p><div class="sheet-actions"><button class="secondary" type="button" data-action="detail" data-id="${id}">取消</button><button class="primary" type="submit">保存修改</button></div></form>`)}

async function update(id,fn,message,{close=true}={}){state=await load();const original=byId(id);if(!original)return;
const form=$('.sheet form[data-id]');
if(form?.dataset.id===id&&form.dataset.version&&form.dataset.version!==original.updatedAt)throw Error('这条记录已有更新，请重新打开后核对修改。');
const c=structuredClone(original);fn(c);c.updatedAt=iso();addRecordHistory(original,c,{kind:'user_edit',message:'修改整理结果'});if(!await compareAndWrite('captures',id,original,{captures:{put:[c]}},()=>true,{remote:false}))throw Error('这条收藏刚刚有修改，请重新打开检查后保存。');state.captures=state.captures.map(x=>x.id===id?c:x);if(close){$('.sheet form')?.removeAttribute('data-dirty');sheets.toRecord(id);if(sheets.hasParent())sheets.back();else closeModal()}render();if(message)toast(message)}
function openSearch(mode='search',query=''){searchMode=mode;if(mode==='search')searchQuery=query;modal('搜索与问答',`<p class="sheet-sub">范围为全部未归档个人收藏，不含示例。</p><div class="tabs" style="margin:5px 0 17px"><button class="tab ${mode==='search'?'active':''}" data-action="search-mode" data-mode="search">关键词</button><button class="tab ${mode==='chat'?'active':''}" data-action="search-mode" data-mode="chat">本机助手</button><button class="tab" data-feature="ask-ai">AI 问答</button><button class="tab" data-feature="semantic">语义</button></div><div id="search-content"></div>`,{focus:'.sheet',view:'search',label:mode==='search'?'搜索结果':'本机助手'});searchContent()}
function searchContent(){if(searchMode==='search'){$('#search-content').innerHTML=`<div class="search-field">${icon('search')}<input class="field" id="search-input" type="search" aria-label="搜索记忆" placeholder="骑行、之前那款工具、空调…" autocomplete="off"></div><p class="sheet-footnote" style="text-align:left">搜索标题、原文、备注和主题 · 当前为关键词检索</p><div id="search-results"></div>`;$('#search-input').value=searchQuery;searchResults(searchQuery);$('#search-input').focus({preventScroll:true})}else{$('#search-content').innerHTML=`<p class="hint">${icon('spark')} 本机按关键词和时间查找，不发送给模型。</p><div class="search-prompts"><button data-action="prompt" data-text="我有哪些想做的事？">有哪些想做的事？</button><button data-action="prompt" data-text="找找骑行相关收藏">找找骑行收藏</button><button data-action="prompt" data-text="我有15分钟">我有 15 分钟</button></div><div id="chat-messages">${chatMessages.map(m=>`<div class="chat-message ${m.role}">${esc(m.text)}${(m.ids||[]).map(id=>byId(id)?`<button class="source-link" data-action="detail" data-id="${id}">${esc(byId(id).understanding.title)} ${icon('chevron')}</button>`:'').join('')}</div>`).join('')}</div><form class="chat-input" id="chat-form"><input class="field" id="chat-text" placeholder="还记得一点什么？" aria-label="本机助手" required maxlength="500"><button class="primary" aria-label="发送">${icon('send')}</button></form>`;$('#chat-text').focus()}}
function searchResults(q){
  const list=searchCaptures(active().map(c=>({...c,understanding:displayed(c)})),q);
  const words=q.trim().split(/\s+/).filter(Boolean);
  const highlight=text=>{
    const term=words.find(w=>text.toLowerCase().includes(w.toLowerCase()));
    if(!term)return esc(text);
    const at=text.toLowerCase().indexOf(term.toLowerCase());
    return esc(text.slice(0,at))+'<mark>'+esc(text.slice(at,at+term.length))+'</mark>'+esc(text.slice(at+term.length));
  };
  $('#search-results').innerHTML=list.length?
    `<p class="result-count">${list.length} 条结果${list.length>30?' · 显示前 30 条，请增加关键词':''}</p>`+
    list.slice(0,30).map(c=>{
      const excerpt=matchExcerpt(c,q);
      return `<button class="search-result" data-action="detail" data-id="${c.id}"><span class="result-icon">${icon(c.url?'link':'book')}</span>
      <span><strong>${highlight(c.understanding.title)}</strong>${excerpt&&excerpt!==c.understanding.title?`<small>${highlight(excerpt)}</small>`:''}
      <small>${esc(c.understanding.topic)} · ${dateText(c.createdAt)} · ${status(c)}</small></span>${icon('chevron')}</button>`
    }).join(''):'<p class="compact-empty">没有匹配的个人收藏。试试更短的关键词。</p>';
}
function chat(text){let list=[],reply='';if(/分钟|小时/.test(text)){const n=Number(text.match(/\d+/)?.[0]||15)*(/小时/.test(text)?60:1);list=recommend(active(),n);reply=list.length?`找到了 ${list.length} 件 ${n} 分钟内能开始的小事。它们都是你明确确认想做的。`:'这个时长内暂时没有合适的待行动事项。休息一会儿也很好。'}else if(/想做|待办|行动/.test(text)){list=tasks().slice(0,5);reply=list.length?'这些是你确认想做、还没有完成的事。挑一件轻松的开始就好。':'现在没有等待行动的事项，享受这份轻松。'}else{const aliases=[['骑行','自行车','路线','户外'],['ai','论文','技术','模型'],['工具','软件','效率'],['空调','清理','生活']];const words=aliases.find(g=>g.some(w=>text.toLowerCase().includes(w)))||text.replace(/找找|相关|收藏|之前|那个|什么|的|？/g,' ').split(/\s+/).filter(Boolean);list=active().filter(c=>words.some(w=>[c.original,c.note,c.understanding.title,c.understanding.topic].join(' ').toLowerCase().includes(w))).slice(0,5);reply=list.length?`找到了 ${list.length} 条相关记录，打开原始内容看看当时的想法。`:'暂时没有找到相关记录。试试更明确的关键词，比如「骑行」或「工具」。'}chatMessages.push({role:'user',text},{role:'assistant',text:reply,ids:list.map(c=>c.id)});chatMessages=chatMessages.slice(-12);searchContent()}
function recommendation(){const list=recommend(state.captures.filter(c=>!c.demo),minutes);modal('给此刻，一点小方向。',`<p class="sheet-sub">从你确认想做的事情里挑选。<br>完成一件就好，休息一下也很好。</p><div class="time-options" role="group" aria-label="空闲时间">${[5,15,30,60].map(n=>`<button class="${minutes===n?'active':''}" data-action="minutes" data-minutes="${n}" aria-pressed="${minutes===n}">${n===60?'1 小时':n+' 分钟'}</button>`).join('')}</div>${list.length?list.map(c=>`<section class="recommend-card"><div class="tiny-label">${icon('clock')} ${c.task.minutes} 分钟 · ${esc(c.understanding.topic)}</div><h3 style="margin-top:10px">${esc(c.task.title)}</h3><p>${c.note?`你曾说：「${esc(c.note)}」`:'你已确认想做这件事。'}<br>时间够用，而且还没有完成。</p><button class="primary" data-action="detail" data-id="${c.id}">就从这件开始 ${icon('arrow')}</button></section>`).join(''):'<div class="empty"><span>☁</span><h3>这个时长里，暂时没有合适的事。</h3><p>可以选更长一点的时间，<br>或先去休息一下。</p></div>'}`)}
function reviewSettings(){const s=state.settings;modal('回顾设置',`<p class="sheet-sub">到期后，下次打开自动补齐最近一期。<br>关闭网页后不运行回顾；AI 重点可手动生成，或在 AI 设置中单独开启。</p><form id="review-settings-form"><label class="label" for="review-frequency">回顾频率</label><select id="review-frequency" class="field" name="kind"><option value="week" ${s.reviewKind==='week'?'selected':''}>每周 · 慢慢整理一周的想法</option><option value="day" ${s.reviewKind==='day'?'selected':''}>每天 · 看看今天收下了什么</option><option value="month" ${s.reviewKind==='month'?'selected':''}>每月 · 回顾上个月的关注</option></select><div class="form-row"><div id="weekday-field"><label class="label" for="review-weekday">每周哪一天</label><select class="field" id="review-weekday" name="day">${['周日','周一','周二','周三','周四','周五','周六'].map((d,n)=>`<option value="${n}" ${n===s.reviewDay?'selected':''}>${d}</option>`).join('')}</select></div><div><label class="label" for="review-time">几点回顾</label><input class="field" id="review-time" name="time" type="time" value="${esc(s.reviewTime)}" required></div></div><p class="hint">${icon('calendar')} 使用当前设备时区：${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}。修改后开启周期回顾，也可以在「我的」里暂停。</p><div class="sheet-actions"><button class="primary" type="submit">保存回顾设置</button></div></form>`);$('#weekday-field').hidden=s.reviewKind!=='week'}

async function saveCapture(form,voice=null){
  if(form?.getAttribute('aria-busy')==='true')throw Error('请等待原件读取完成。');
  if(form)rememberDraft();
  const files=[...staged,...(voice?[voice]:[])].map(({preview,...attachment})=>attachment);
  if(files.length>6)throw Error('最多保存 6 个附件，请先移除一个。');
  const c=makeCapture({text:draftText,note:draftNote,attachments:files});
  if(voice)c.source='语音记录';
  const duplicate=active().find(x=>(c.canonicalUrl&&x.canonicalUrl===c.canonicalUrl)||(!c.url&&c.original&&x.original===c.original));
  let record=c;
  if(duplicate){
    record=structuredClone(duplicate);
    record.additions=[...(record.additions||[]),{original:c.original,note:c.note,capturedAt:c.createdAt}];
    record.attachmentIds.push(...c.attachmentIds);
    if(c.note)record.note=[record.note,c.note].filter(Boolean).join('\n');
    record.updatedAt=iso();
    record.aiNeedsRefresh=['ai','user'].includes(record.understanding.engine);
    addRecordHistory(duplicate,record,{kind:'materials_added',message:'合并补充材料',force:true,
      details:{added:files.map(({id,name})=>({id,name}))}});
  } else firstVersion(c);
  if(!await compareAndWrite('captures',record.id,duplicate,
      {captures:{put:[record]},attachments:{put:files},vectors:{remove:[record.id]}},()=>!account.locked(),{remote:false}))
    throw Error('记录刚刚有更新，草稿仍在，请再试一次。');
  await clearDraft();
  state=await load();
  if(account.locked())return;
  closeModal();render();
  const hidden=page==='inbox'&&(demoMode||filter!=='全部'||typeFilter!=='全部类型');
  toast(duplicate?'已合并到原收藏':hidden?'已存到全部收藏':'已收进 Echo',{label:duplicate?'查看合并结果':'查看这条',run:()=>detail(record.id)});
  features.afterCapture(record.id);
}
async function finishRecording(a){
  if(!a.size)throw Error('没有录到声音，原草稿已保留。');
  if(a.size>10*1024*1024)throw Error('录音超过 10 MB，请缩短录音。');
  try{await saveCapture(null,a)}catch(e){
    if(!account.locked()&&staged.length<6){
      staged.push(a);draft.write(draftText,draftNote,staged);
      closeModal();await capture();
    }
    throw e;
  }
}
async function exportData(button){button.disabled=true;try{const backup=await exportBackup(state);const blob=new Blob([JSON.stringify(backup)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`echo-backup-${new Date().toLocaleDateString('sv-SE')}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);toast('已导出包含原始附件的备份。')}finally{button.disabled=false}}
function importView(){modal('导入备份',`<p class="sheet-sub">选择 Echo 导出的 JSON 备份。相同 ID 会合并，未在备份中的本机记录会保留。</p><label class="secondary" style="width:100%;cursor:pointer" for="backup-file">${icon('upload')} 选择备份文件</label><input id="backup-file" type="file" accept=".json,application/json" class="hidden-input"><p class="sheet-footnote">支持当前版本与旧版备份 · 最大 80 MB<br>当前设置保留，不会导入服务密钥或外部任务。</p><p id="import-status" class="inline-error" role="status"></p>`)}
async function importData(file){if(file.size>80*1024*1024)throw Error('备份超过 80 MB，请选择较小的备份。');const data=JSON.parse(await file.text());let captures=[],attachments=[];if([2,3].includes(data.version)&&data.app==='echo'){if(!Array.isArray(data.captures)||data.captures.length>10000||!Array.isArray(data.attachments)||data.attachments.length>30000)throw Error('备份数据格式无效');captures=data.captures.map(validateCapture);for(const a of data.attachments){if(!a||typeof a.id!=='string'||!/^[\w-]{1,100}$/.test(a.id)||typeof a.data!=='string'||!/^data:[^,]*;base64,/.test(a.data)||a.data.length>15*1024*1024)throw Error('备份中的附件无效');const blob=attachmentFromData(a.data);if(blob.size>10*1024*1024)throw Error('备份包含超过 10 MB 的附件');attachments.push({id:a.id,name:String(a.name||'附件'),type:blob.type||'application/octet-stream',size:blob.size,blob,extractedText:String(a.extractedText||'').slice(0,100000),extraction:a.extraction||null})}}else if(Array.isArray(data.items)){if(data.items.length>10000)throw Error('备份记录过多');captures=migrateLegacy(data.items);for(let n=0;n<data.items.length;n++){const i=data.items[n],raw=i.fileData||(i.image?.startsWith('data:')?i.image:null);if(!raw)continue;if(!/^data:[^,]*;base64,/.test(raw)||raw.length>15*1024*1024)throw Error('旧备份附件格式无效');const blob=attachmentFromData(raw);if(blob.size>10*1024*1024)throw Error('旧备份单个附件不能超过 10 MB。');const a={id:uid(),name:String(i.fileName||'旧版图片'),type:blob.type,size:blob.size,blob};attachments.push(a);captures[n].attachmentIds.push(a.id)}}else throw Error('请选择 Echo 导出的备份文件');
const topics=(Array.isArray(data.topics)?data.topics:[]).filter(t=>t&&typeof t.id==='string'&&/^[\w-]{1,100}$/.test(t.id)&&typeof t.name==='string').slice(0,1000).map(t=>({id:t.id,name:t.name.slice(0,40),createdAt:t.createdAt||iso()}));const reviewCandidates=Array.isArray(data.reviews)?data.reviews:[];const reviews=reviewCandidates.filter(r=>typeof r.id==='string'&&/^(?:cloud-)?(day|week|month):\d{4}-\d{2}-\d{2}$/.test(r.id)&&Array.isArray(r.captureIds)&&Array.isArray(r.groups)&&Number.isFinite(Date.parse(r.generatedAt))&&typeof r.label==='string').map(r=>({...r,key:r.id,captureIds:r.captureIds.filter(id=>typeof id==='string'),groups:r.groups.filter(g=>g&&typeof g.name==='string'&&Array.isArray(g.ids)).map(g=>({...g,ids:g.ids.filter(id=>typeof id==='string')}))}));const syncConflicts=(Array.isArray(data.syncConflicts)?data.syncConflicts:[]).filter(c=>c&&['captures','topics'].includes(c.kind)&&typeof c.recordId==='string'&&/^[\w-]{1,100}$/.test(c.recordId)&&c.id===c.kind+':'+c.recordId&&c.local?.record?.id===c.recordId).map(c=>({...c,local:{...c.local,record:c.kind==='captures'?validateCapture(c.local.record):c.local.record},remote:Array.isArray(c.remote)?c.remote:[]}));const snapshot=await load();
  const changes={captures:{put:captures},attachments:{put:attachments},reviews:{put:reviews},topics:{put:topics},syncConflicts:{put:syncConflicts}};
  const overlap=k=>changes[k].put.filter(row=>snapshot[k].some(r=>r.id===row.id)).length;
  if(!$('#import-status'))return;
  pendingImport={snapshot,changes};
  modal('确认恢复备份',`<div class="restore-summary"><strong>新增 ${captures.length-overlap('captures')} 条收藏 · 同 ID 覆盖 ${overlap('captures')} 条</strong>
    <p>包含 ${captures.filter(c=>!c.demo).length} 条个人记录和 ${captures.filter(c=>c.demo).length} 条示例</p>
    <p>附件 ${attachments.length} 个（覆盖 ${overlap('attachments')} 个）</p>
    <p>回顾 ${reviews.length} 份 · 专题 ${topics.length} 个 · 待处理差异 ${syncConflicts.length} 处</p></div>
    <p class="hint">备份内同 ID 的内容会替换本机版本，其他记录及设置保留。${snapshot.cloud.enabled?'已开启同步，恢复内容也会同步。':''}覆盖前建议先导出本机备份。</p>
    <div class="sheet-actions"><button class="secondary" data-action="close">取消</button><button class="primary" data-action="restore-backup">确认恢复</button></div>`);
}
async function restoreBackup(){
  if(!pendingImport)return;
  const {changes,snapshot}=pendingImport;
  const {captures:{put:captures},attachments:{put:attachments}}=changes;
  await writeChecked(changes,snapshot);
  for(const a of attachments){if(blobURLs.has(a.id))URL.revokeObjectURL(blobURLs.get(a.id));blobURLs.delete(a.id)}state=await load();currentReview=null;closeModal();render();toast(`已恢复 ${captures.length} 条记录和 ${attachments.length} 个附件。`)}
function later(id){modal('稍后处理',`<p class="sheet-sub">先放一放也没关系。这段时间里，不会再次推荐。</p><div class="capability-list">${[[1,'明天再说','明早 9:00'],[3,'过几天','三天后 9:00'],[7,'下周再看看','七天后 9:00']].map(([n,t,sub])=>`<button class="history-card" style="margin:0" data-action="snooze" data-id="${id}" data-days="${n}"><span><h3>${t}</h3><p>${sub}</p></span>${icon('clock')}</button>`).join('')}</div><button class="text-button" style="margin-top:10px" data-action="detail" data-id="${id}">返回原记录</button>`)}
function confirmTaskView(id){const c=byId(id);modal('加入待行动',`<p class="sheet-sub">只有你确认后，它才会进入待行动和空闲时间推荐。</p><form id="task-form" data-id="${id}"><label class="label" for="task-title">想做的事</label><input id="task-title" class="field" name="title" value="${esc(c.understanding.suggestedAction?.title||titleOf(c))}" maxlength="100" required><label class="label" for="task-minutes">大约需要多久</label><select id="task-minutes" class="field" name="minutes">${[5,15,30,60].map(n=>`<option value="${n}" ${n===c.understanding.minutes?'selected':''}>${n} 分钟</option>`).join('')}</select><label class="checkbox-line"><input name="plan" type="checkbox">确认后安排时间和步骤</label><div class="sheet-actions"><button type="button" class="secondary" data-action="detail" data-id="${id}">先收藏就好</button><button class="primary" type="submit">确认，我想做</button></div></form>`)}
async function setPreferences(patch){const s={...state.settings,...patch};await writeBatch({settings:{put:[s]}});state.settings=s;render()}
function deleteView(id,fromList=false){const c=byId(id);if(!c)return;modal('删除这条记录？',`<p class="danger-note">「${esc(c.understanding.title)}」的原始内容、附件和关联行动会一起删除，并从回顾中移除。${state.cloud?.enabled?'已开启云同步，联网后也会删除云端及其他设备上的这条记录。':''}删除后不能在 App 中恢复，已导出的备份不会被删除。</p><div class="sheet-actions"><button class="secondary" data-action="${fromList?'close':'detail'}" data-id="${id}">保留记录</button><button class="primary" style="background:#a57f61" data-action="delete" data-id="${id}">确认删除</button></div>`)}
async function removeCapture(id){const c=byId(id);const unused=unreferencedAttachmentIds(state,c.attachmentIds,{excludingCapture:id});const reviews=removeCaptureReferences(state.reviews,id);await writeBatch({captures:{remove:[id]},attachments:{remove:unused},reviews:{put:reviews},vectors:{remove:[id]},jobs:{remove:state.jobs.filter(j=>j.captureId===id).map(j=>j.id)}});unused.forEach(aid=>{if(blobURLs.has(aid))URL.revokeObjectURL(blobURLs.get(aid));blobURLs.delete(aid)});state=await load();chatMessages=[];if(currentReview)currentReview=state.reviews.find(r=>r.id===currentReview.id)||null;closeModal();render();toast('原件、关联行动和回顾引用已一并删除。')}
async function handleAction(b){const {action,id}=b.dataset;switch(action){case'capture':await capture();break;case'back':case'close':sheets.back();break;
case'clear-draft':discardPrompt();break;
case'discard-draft':await clearDraft();closeModal();toast('已放弃未提交的草稿。');break;case'profile':go('profile');break;case'inbox':go('inbox');break;case'review':go('review');break;case'all-tasks':if(page==='inbox'){filter='待行动';render()}else{pendingFilter='待行动';go('inbox')}break;case'demos':
 if(page!=='inbox'){pendingFilter='示例';go('inbox');break}
 demoMode=!demoMode;typeFilter='全部类型';filter='全部';render();window.scrollTo({top:0,behavior:'instant'});break;
case'reset-filters':typeFilter='全部类型';filter='全部';render();break;
case'filter':filter=b.dataset.filter;render();break;case'detail':detail(id,b.dataset.task==='true');break;case'edit':edit(id);break;case'confirm-task':confirmTaskView(id);break;case'resume-task':await update(id,c=>{if(c.task)c.task.snoozeUntil=null;c.muted=false},'已恢复到待行动。');break;
case'complete':{const original=byId(id)?.task;if(!original)break;await update(id,c=>{if(!c.task)return;c.task.status=c.task.status==='done'?'open':'done';c.task.completedAt=c.task.status==='done'?iso():null;c.task.snoozeUntil=null},'');const after=byId(id)?.task;
  toast(after?.status==='done'?'已完成行动':'已重新打开行动',{label:'撤销',run:()=>update(id,c=>{
    if(JSON.stringify(c.task)!==JSON.stringify(after))throw Error('行动已更新，请打开后核对。');
    c.task=original;
  },'已撤销。',{close:false})});break}case'later':later(id);break;case'snooze':await update(id,c=>{const d=new Date();d.setDate(d.getDate()+Number(b.dataset.days));d.setHours(9,0,0,0);c.task.snoozeUntil=d.toISOString()},'');toast('已延后至 '+new Date(byId(id).task.snoozeUntil).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}),{label:'现在恢复',run:()=>update(id,c=>{if(c.task)c.task.snoozeUntil=null},'已恢复。',{close:false})});break;case'archive':await update(id,c=>c.archived=!c.archived,byId(id)?.archived?'已恢复到收藏。':'已归档，可以在收藏里找回。');break;case'restore':await update(id,c=>c.archived=false,'已恢复到收藏。');break;case'mute':await update(id,c=>c.muted=!c.muted,byId(id)?.muted?'已恢复推荐。':'以后不再主动推荐这条，记录仍然保留。');break;case'delete-confirm':deleteView(id,b.dataset.origin==='collection');break;case'delete':await removeCapture(id);break;case'search':openSearch();break;case'search-mode':openSearch(b.dataset.mode,searchQuery);break;case'prompt':chat(b.dataset.text);break;case'recommend':recommendation();break;case'minutes':minutes=Number(b.dataset.minutes);recommendation();break;case'review-kind':reviewKind=b.dataset.kind;reviewOffset=0;await openReview();render();break;case'review-records':reviewRecordsView(id,b.dataset.stat,b.dataset.fromHistory==='true');break;case'review-return':sheets.back();break;
case'review-record-detail':detail(id,b.dataset.stat!=='all');break;
case'refresh-review':await openReview();render();toast('本期回顾已更新。');break;case'prev-period':reviewOffset--;await openReview();render();break;case'next-period':if(reviewOffset<0)reviewOffset++;await openReview();render();break;case'history':{const r=state.reviews.find(r=>r.id===id);if(r){const viewed={...r,seenAt:iso()};await writeBatch({reviews:{put:[viewed]}});state.reviews=state.reviews.map(x=>x.id===id?viewed:x);reviewHistory(viewed)}break}case'review-settings':reviewSettings();break;case'toggle-review':await setPreferences({reviewEnabled:!state.settings.reviewEnabled});toast(state.settings.reviewEnabled?'已开启到期后打开整理。':'已暂停周期回顾。');break;case'capabilities':features.roadmap();break;case'export':await exportData(b);break;case'restore-backup':await restoreBackup();break;case'import':importView();break;case'hide-demo':{const demos=state.captures.filter(c=>c.demo&&!c.archived).map(c=>({...c,archived:true,updatedAt:iso()}));await writeBatch({captures:{put:demos}});state=await load();render();toast('示例已收起，可在「已归档」里恢复。');break}case'choose-file':$('#capture-files').click();break;case'remove-file':{const a=staged.find(a=>a.id===id);if(a?.preview)URL.revokeObjectURL(a.preview);staged=staged.filter(a=>a.id!==id);stagedView();rememberDraft();break}case'paste':try{if(!navigator.clipboard?.readText)throw Error();const text=await navigator.clipboard.readText();$('#capture-text').value+=text;rememberDraft();$('#capture-text').focus();if(!text)toast('剪贴板里没有文字。')}catch{toast('请长按输入框，使用系统粘贴。');$('#capture-text').focus()}break;case'voice':startVoice(b);break}}
document.addEventListener('click',async e=>{const button=e.target.closest('[data-action]');if(!button){if(e.target.classList.contains('modal-overlay')&&!busy)sheets.back();return}if(busy||account.locked())return;try{busy=true;await handleAction(button)}catch(error){toast(error.message||'这次没有保存成功，请重试。')}finally{busy=false}});
document.addEventListener('submit',async e=>{if(!['capture-form','edit-form','task-form','chat-form','review-settings-form'].includes(e.target.id))return;e.preventDefault();if(busy)return;const form=e.target;const submit=form.querySelector('[type="submit"]')||form.querySelector('button.primary');try{busy=true;if(submit)submit.disabled=true;const f=new FormData(form);if(form.id==='capture-form')await saveCapture(form);if(form.id==='edit-form')await update(form.dataset.id,c=>{const u=c.understanding;u.title=String(f.get('title')).trim();u.summary=String(f.get('summary')).trim();u.type=String(f.get('type'));u.topic=String(f.get('topic')).trim();u.engine='user';u.revision=(Number(u.revision)||0)+1;delete c.fileTitle;c.aiNeedsRefresh=false;c.note=String(f.get('note')).trim();u.intent=c.note;u.intentOrigin=c.note?'user':'unknown';},'已保存修改，并加入整理历史。',{close:false});if(form.id==='edit-form')detail(form.dataset.id);if(form.id==='task-form'){const plan=f.has('plan');await update(form.dataset.id,c=>{const confirmed=confirmTask(c);c.task=confirmed.task;c.task.title=String(f.get('title')).trim();c.task.minutes=Number(f.get('minutes'));c.muted=false},plan?'':'已加入待行动。',{close:!plan});if(plan){detail(form.dataset.id,true);features.taskSettings(form.dataset.id)}}if(form.id==='chat-form')chat($('#chat-text').value.trim());if(form.id==='review-settings-form'){const patch={reviewKind:String(f.get('kind')),reviewDay:Number(f.get('day')),reviewTime:String(f.get('time')),reviewEnabled:true,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone};await setPreferences(patch);await catchUp();closeModal();render();toast('新的回顾节奏已保存。')}}catch(error){if(form.id==='capture-form'&&$('#capture-error'))$('#capture-error').textContent=error.message;else toast(error.message||'保存失败，请重试。')}finally{busy=false;if(submit)submit.disabled=false}});
document.addEventListener('input',e=>{
  const edit=e.target.closest('#edit-form,#feature-task-form,#supplement-form,#task-form');
  if(edit)edit.dataset.dirty='true';
  if(['capture-text','capture-note'].includes(e.target.id))rememberDraft();if(e.target.id==='search-input'){searchQuery=e.target.value;searchResults(searchQuery)}});
document.addEventListener('change',async e=>{try{if(e.target.id==='collection-type'){typeFilter=e.target.value;render()}if(e.target.id==='review-frequency')$('#weekday-field').hidden=e.target.value!=='week';if(e.target.id==='capture-files'){const files=[...e.target.files];if(staged.length+files.length>6)throw Error('一次最多保存 6 个附件。');if(files.some(f=>f.size>10*1024*1024))throw Error('单个附件最多 10 MB。');if(files.some(f=>/svg|html|javascript/i.test(f.type)))throw Error('暂不支持这种文件，请使用常见图片或 PDF。');const form=$('#capture-form');
  if(!files.length||!form||form.getAttribute('aria-busy')==='true')return;
  form.setAttribute('aria-busy','true');
  const controls=[...form.querySelectorAll('button')].filter(el=>!el.disabled);
  controls.forEach(el=>el.disabled=true);
  $('#file-count').textContent='正在保存原件到草稿…';
  try{
    const originals=await copyAttachments(files);
    if(!form.isConnected||account.locked())return;
    staged.push(...originals.map(previewFile));
    rememberDraft()
  }finally{
    form.removeAttribute('aria-busy');
    controls.forEach(el=>el.disabled=false);e.target.value='';
    if(form.isConnected)stagedView();
  }
}
if(e.target.id==='backup-file'&&e.target.files[0]){if(busy)return;busy=true;$('#import-status').textContent='正在核对记录和原始附件…';await importData(e.target.files[0])}}catch(error){if($('#import-status'))$('#import-status').textContent=error.message;else toast(error.message)}finally{busy=false}});
function startVoice(){const help=$('#keyboard-voice-help'),input=$('#capture-text');if(!help||!input)return;help.textContent='点键盘上的麦克风说话，文字会填在这里。如需保存原声，请选「录音」。';help.hidden=false;$('[data-action="voice"]')?.setAttribute('aria-expanded','true');input.focus({preventScroll:true})}
document.addEventListener('keydown',e=>{if(account.locked())return;if(!$('.sheet')&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();capture()}if(!$('.sheet')&&(e.metaKey||e.ctrlKey)&&e.key==='/'){e.preventDefault();openSearch()}if(e.key==='Escape'&&!busy)sheets.back();if(e.key==='Tab'&&$('.sheet')){const nodes=Array.from($('.sheet').querySelectorAll('button:not(:disabled),a[href],input:not([type="file"]),textarea,select')).filter(el=>el.getClientRects().length);const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}});
window.addEventListener('hashchange',()=>route().catch(e=>toast(e.message)));window.addEventListener('online',header);window.addEventListener('offline',header);
async function init(){try{const legacy=Boolean(localStorage.getItem('echo-memory-v1'));await migrate();state=await load();if(!state.settings){state.settings=defaults;const captures=state.captures.length||legacy?[]:seed();await writeBatch({settings:{put:[defaults]},captures:{put:captures}});state=await load()}await account.init();if(new URL(location.href).searchParams.has('shared')){history.replaceState(null,'',location.pathname+location.hash);toast('系统分享已保存到收藏。')}if('serviceWorker'in navigator){navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!$('.sheet')&&!$('#owner-login-form')&&!state.jobs.some(j=>j.status==='running'))location.reload();else toast('新版本已准备好，当前操作完成后关闭并重新打开即可更新。')});navigator.serviceWorker.register('sw.js',{type:'module'}).catch(()=>{})}}catch(error){$('#main').innerHTML=`<div class="empty"><span>☁</span><h3>暂时无法打开本机存储。</h3><p>${esc(error.message)}<br>请确认浏览器允许此网站保存数据，然后刷新重试。原有数据没有被清除。</p><button class="primary" id="retry-load">重新打开</button></div>`;$('#retry-load').onclick=init}}
const recordUI=createRecordUI({titleOf,displayed,sheets,focusTask:id=>focusTask===id,getState:()=>state,replaceState:s=>{state=s},modal,toast,esc,icon,media,render,status,decorateDetail:c=>features.decorateDetail(c),invalidateMedia:aid=>{if(blobURLs.has(aid))URL.revokeObjectURL(blobURLs.get(aid));blobURLs.delete(aid)},markSeen:id=>{const c=byId(id);if(!c)return;const seen={...c,seenAt:iso()};compareAndWrite('captures',id,c,{captures:{put:[seen]}}).then(ok=>{if(ok)state.captures=state.captures.map(x=>x.id===id&&JSON.stringify(x)===JSON.stringify(c)?seen:x)}).catch(()=>{})}});
const account=createAccountUI({esc,toast,modal,closeModal,icon,getPage:()=>page,signedIn:async()=>{state=await load();await loadDraft();await features.init();syncUI.init();await route()},lock:()=>{syncUI.client.stop();features.lock();releaseDraft();$('#toast').replaceChildren();for(const url of blobURLs.values())URL.revokeObjectURL(url);blobURLs.clear();chatMessages=[];currentReview=null}});
const syncUI=createSyncUI({sheets,getState:()=>state,replaceState:s=>{state=s},modal,toast,esc,icon,render,getPage:()=>page,afterRemote:()=>{for(const url of blobURLs.values())URL.revokeObjectURL(url);blobURLs.clear();chatMessages=[];if(currentReview)currentReview=state.reviews.find(r=>r.id===currentReview.id)||null;const id=$('.sheet')?.dataset.captureId;if(id&&!byId(id))closeModal()}});
const features=createFeatures({titleOf,sheets,finishRecording,canRecord:()=>staged.length<6,openSearch,getState:()=>state,replaceState:s=>{state=s},modal,closeModal,toast,esc,icon,detail,render,getReview:()=>currentReview,setReview:r=>{currentReview=r},getPage:()=>page,media,go});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!account.locked()&&!$('.sheet'))catchUp().then(changed=>{if(changed)render()}).catch(()=>toast('本次回顾尚未整理，可打开回顾页重试。'))});
init();
