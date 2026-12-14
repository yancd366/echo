import {SyncClient} from './sync-client.js';
import {load} from './storage.js';
import {AI_DEFAULTS} from './intelligence.js';
export function createSyncUI(ctx){const {getState,replaceState,modal,toast,esc,icon,render,getPage}=ctx;const $=s=>document.querySelector(s);let busy=false;const refresh=async()=>{replaceState(await load());ctx.afterRemote?.();render();updateStatus()};const client=new SyncClient({editing:()=>$('.sheet form[data-id]')?.dataset.id||null,onChange:refresh,onStatus:updateStatus});
function updateStatus(){const status=$('#cloud-live-status');if(status)status.textContent=client.status.message;const buttons=document.querySelectorAll('[data-cloud="sync"],[data-cloud="enable"],[data-cloud="resolve"]');buttons.forEach(b=>b.disabled=Boolean(busy||['syncing','uploading','downloading'].includes(client.status.phase)));const sub=$('#cloud-profile-status');if(sub)sub.textContent=getState().cloud.enabled?client.status.message:'两台手机，带上同一份记忆'}
function decorate(){if(getPage()!=='profile')return;const s=getState();$('.profile-card')?.insertAdjacentHTML('afterend',`<section class="settings-section"><button class="settings-row feature-row" data-cloud="settings"><span><strong>云同步 · 原件也一起带上</strong><p id="cloud-profile-status">${s.cloud.enabled?(s.cloud.lastError?'同步待重试':s.cloud.lastSyncedAt?'上次同步 '+esc(new Date(s.cloud.lastSyncedAt).toLocaleString('zh-CN')):'已开启，正在准备'):'两台手机，带上同一份记忆'}${s.syncConflicts.length?' · '+s.syncConflicts.length+' 处差异待选择':''}</p></span>${icon('upload')}</button></section>`)}
function settings(){
  const s=getState(),cfg={...AI_DEFAULTS,...s.settings.ai};
  modal('云同步',`<section class="sync-summary">
    <h3>${s.cloud.enabled?'已开启 · 文字和原件':'本设备未开启'}</h3>
    <p id="cloud-live-status" role="status">${esc(s.cloud.lastError||client.status.message)}</p>
    ${s.cloud.lastSyncedAt?`<p>最近完成 · ${esc(new Date(s.cloud.lastSyncedAt).toLocaleString('zh-CN'))}</p>`:''}</section>
    ${s.syncConflicts.length?`<button class="history-card" data-cloud="conflicts"><strong>${s.syncConflicts.length} 处差异待选择</strong>${icon('chevron')}</button>`:''}
    <p class="helper-note">两台设备都要单独开启。收藏、原件、整理结果、专题和行动会上传到私有存储，修改和删除会同步到其他设备。存储与流量可能产生费用。</p>
    <div class="sheet-actions">${s.cloud.enabled?'<button class="secondary" data-cloud="pause">暂停本设备</button><button class="primary" data-cloud="sync">立即同步</button>':'<button class="secondary" data-cloud="probe">检查连接</button><button class="primary" data-cloud="enable">开启完整同步</button>'}</div>
    <details><summary>同步范围与数据保护</summary><p class="hint">${esc(new URL(cfg.base||AI_DEFAULTS.base).hostname)}<br>传输使用 HTTPS，桶内 AES256 加密，未采用端到端加密。示例、密钥、本机设置和语义索引不上传。网页打开且联网时自动同步，离线修改下次打开后继续。暂停不会删除资料。存在不同修改时保留版本待你选择。</p></details>
    <button class="settings-row feature-row" data-cloud="schedule"><span><strong>打开 App 时回顾</strong><p>到期打开时补齐，关闭网页后不运行。</p></span>${icon('clock')}</button>`,
    {view:'cloud',label:'云同步',refresh:settings});
  $('.sheet').dataset.cloudView='settings';updateStatus()
}
function title(payload){return payload?.record?.understanding?.title||payload?.record?.name||'一条记录'}
function conflicts(){const list=getState().syncConflicts;modal('同步差异',`<p class="sheet-sub">联网前后有不同的修改时，Echo 会先停下来等你。</p>${list.map(c=>`<button class="history-card" data-cloud="conflict" data-id="${esc(c.id)}"><span><h3>${esc(title(c.local||c.remote?.[0]?.payload))}</h3><p>${c.deleted?'另一台设备已删除，本机还有修改':'本机与云端存在不同版本'}</p></span>${icon('chevron')}</button>`).join('')||'<p class="compact-empty">没有待处理的同步差异。</p>'}`,{view:'conflicts',label:'差异清单',refresh:conflicts});$('.sheet').dataset.cloudView='conflicts'}
function version(payload,label,choice,key){const r=payload?.record;if(!r)return'';return`<section class="detail-block"><h3>${esc(label)} · ${esc(title(payload))}</h3><p class="sync-original">${esc(r.original||r.name||'')}</p>${r.note?`<p>你的备注：${esc(r.note)}</p>`:''}${r.understanding?.summary?`<p>整理：${esc(r.understanding.summary)}</p>`:''}${r.task?`<p>行动：${esc(r.task.title)} · ${r.task.status==='done'?'已完成':'待行动'}${r.task.snoozeUntil?' · 已稍后处理':''}</p>`:''}${payload.attachments?.length?`<p>原件：${payload.attachments.map(a=>esc(a.name)+'（'+(a.size/1024).toFixed(1)+' KB）').join('、')}</p>`:''}<p class="hint">最后修改：${esc(new Date(r.updatedAt||r.createdAt).toLocaleString('zh-CN'))}</p>${choice?`<button class="secondary" data-cloud="resolve" data-id="${esc(key)}" data-choice="${esc(choice)}">采用${esc(label)}</button>`:''}</section>`}
function conflict(key){
  const c=getState().syncConflicts.find(c=>c.id===key);
  if(!c){conflicts();return}
  const versions=[{payload:c.local,label:'本机',choice:'local'},
    ...(c.remote||[]).map((v,i)=>({payload:v.payload,label:'云端 '+(i+1),choice:v.operationId}))].filter(v=>v.payload?.record);
  const fields=[
    ['标题',p=>title(p)],['备注',p=>p.record.note],['正文',p=>p.record.original],
    ['摘要',p=>p.record.understanding?.summary],['分类',p=>p.record.understanding?.type],
    ['专题',p=>[p.record.understanding?.topic,...(p.record.topicNames||[])].filter(Boolean).join('、')],
    ['行动',p=>p.record.task?.title],['进度',p=>p.record.task?(p.record.task.status==='done'?'已完成':'待完成'):''],
    ['计划时间',p=>p.record.task?.deadline],['延后到',p=>p.record.task?.snoozeUntil],
    ['步骤',p=>p.record.task?.steps?.map(t=>(t.done?'✓ ':'○ ')+t.text).join('、')],
    ['归档',p=>p.record.archived?'已归档':'未归档'],
    ['附件',p=>p.attachments?.map(a=>a.name+' ('+a.size+' B)').join('、')]];
  const diffs=fields.filter(([,fn])=>new Set(versions.map(v=>fn(v.payload))).size>1);
  const comparison=diffs.map(([label,fn])=>`<section class="diff-field"><h3>${label}</h3>
      ${versions.map(v=>`<p><b>${v.label}</b> ${esc(fn(v.payload)||'无')}</p>`).join('')}</section>`).join('');
  const choices=versions.map(v=>`<button class="secondary" data-cloud="resolve" data-id="${esc(key)}" data-choice="${esc(v.choice)}">采用${v.label}</button>`).join('');
  modal(c.deleted?'保留本机修改？':'对比版本',`<p class="sheet-sub">${c.deleted?'另一台设备已删除此记录。本机修改会保留到你选择。':'选择会同步到其他设备。可先关闭，稍后再决定。'}</p>
    ${c.deleted?version(c.local,'本机版本',null,key):`<div class="sync-dates">${versions.map(v=>`<p>${v.label} · ${esc(new Date(v.payload.record.updatedAt||v.payload.record.createdAt).toLocaleString('zh-CN'))}</p>`).join('')}</div>
      ${comparison||'<p class="hint">主要字段一致，请展开核对详细内容。</p>'}
      <details><summary>查看各版本原文</summary>${versions.map(v=>version(v.payload,v.label,null,key)).join('')}</details>`}
    ${c.reason==='attachment_collision'?'<p class="danger-note">附件编号冲突。采用云端版本时会生成独立编号，保留原件。</p>':''}
    <div class="sheet-actions compare-actions">${c.deleted?`<button class="secondary" data-cloud="resolve" data-id="${esc(key)}" data-choice="discard">放弃本机副本</button><button class="primary" data-cloud="resolve" data-id="${esc(key)}" data-choice="copy">另存为新记录</button>`:choices}</div>`);
  $('.sheet').dataset.cloudView='conflict';$('.sheet').dataset.cloudConflict=key;
}
function schedule(){modal('打开 App 时回顾',`<p class="sheet-sub">已启用省钱方式，全天后台检查已停止。</p><section class="detail-block"><h3>到期后，打开时整理</h3><p>按你设置的日／周／月周期，在打开 App 或返回 App 时补齐最近一期本地回顾。已有收藏、同步和历史回顾继续保留。</p><p class="hint">本地归纳不调用模型。你可以手动生成 AI 重点，或在 AI 设置中单独开启“到期打开时自动 AI 回顾”。关闭网页后不自动生成。</p></section><div class="sheet-actions"><button class="primary" data-action="review-settings">设置回顾周期</button><button class="secondary" data-feature="ai-settings">AI 整理选项</button></div>`);$('.sheet').dataset.cloudView='schedule'}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-cloud]');if(!b||busy)return;const action=b.dataset.cloud;if(action==='settings'){settings();return}if(action==='conflicts'){conflicts();return}if(action==='conflict'){conflict(b.dataset.id);return}busy=true;const openingSheet=$('.sheet');try{if(action==='schedule')await schedule();if(action==='probe'){await client.probe();client.report('ready','连接成功，私有存储已就绪。');toast('连接成功，可以开启完整同步。')}if(action==='enable'){await client.enable();if(openingSheet.isConnected)settings();toast('已开启同步，原件会一并保留。')}if(action==='sync'){await client.sync();if(openingSheet.isConnected)settings()}if(action==='pause'){await client.pause();settings()}if(action==='resolve'){if(!window.confirm('确认'+b.textContent.trim()+'？此选择会处理当前差异。'))return;await client.resolve(b.dataset.id,b.dataset.choice);ctx.sheets.back();toast('你的选择已保存。')}}catch(error){toast(error.message);const status=$('#cloud-live-status');if(status)status.textContent=error.message}finally{busy=false;updateStatus()}});
return{client,decorate,settings,init(){client.start()}}}
