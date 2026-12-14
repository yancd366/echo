import {uid,iso} from './domain.js';
const fields=['title','summary','type','topic','minutes','intent','intentOrigin','engine','model','generatedAt','tags','limitations'];
export function organizationSnapshot(c){const result={};for(const key of fields)if(c.understanding?.[key]!==undefined)result[key]=structuredClone(c.understanding[key]);result.assignedTopics=[...(c.topicNames||[])];return{understanding:result,note:String(c.note||'')}}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function addRecordHistory(before,after,{kind='user_edit',message='',details=null,snapshot=null,at=iso(),force=false}={}){const previous=organizationSnapshot(before),current=snapshot||organizationSnapshot(after);if(!force&&same(previous,current))return after;const history=structuredClone(Array.isArray(before.history)?before.history:[]);if(!history.length)history.push({id:uid(),at:before.updatedAt||before.understanding?.generatedAt||before.createdAt,kind:'baseline',message:'升级前已有版本',snapshot:previous,partial:true});history.push({id:uid(),at,kind,message,details:details?structuredClone(details):null,snapshot:current});after.history=history;return after}
export function historyChanges(before,after){const labels={title:'标题',summary:'摘要',type:'类型',topic:'主题',minutes:'预估用时',intent:'收藏意图',tags:'标签',limitations:'说明',assignedTopics:'所属专题'};const changed=[];for(const [key,label]of Object.entries(labels))if(!same(['tags','limitations','assignedTopics'].includes(key)?before?.understanding?.[key]||[]:before?.understanding?.[key],['tags','limitations','assignedTopics'].includes(key)?after?.understanding?.[key]||[]:after?.understanding?.[key]))changed.push(label);if(before?.note!==after?.note)changed.push('我的想法');return changed}
export function isTextExtractable(a){return Boolean(a&&(/^(text\/|application\/pdf)/i.test(a.type||'')||/\.(pdf|txt|md|csv)$/i.test(a.name||'')))}
export function unreferencedAttachmentIds(state,ids,{excludingCapture=null}={}){const used=new Set((state.captures||[]).filter(c=>c.id!==excludingCapture).flatMap(c=>c.attachmentIds||[]));for(const conflict of state.syncConflicts||[]){for(const id of conflict.local?.record?.attachmentIds||[])used.add(id)}return ids.filter(id=>!used.has(id))}
export function removeCaptureAttachment(before,attachment,remainingAttachments){const after=structuredClone(before);after.attachmentIds=after.attachmentIds.filter(id=>id!==attachment.id);after.fileText=remainingAttachments.filter(a=>after.attachmentIds.includes(a.id)).map(a=>a.extractedText||'').join('\n');if(attachment.type?.startsWith('audio/'))after.transcript=remainingAttachments.filter(a=>after.attachmentIds.includes(a.id)&&a.type?.startsWith('audio/')).map(a=>a.extractedText||'').filter(Boolean).join('\n');after.aiNeedsRefresh=Boolean(['ai','user'].includes(after.understanding.engine)||after.aiDraft);delete after.aiDraft;after.updatedAt=iso();return addRecordHistory(before,after,{kind:'attachment_removed',message:'移除附件',details:{removed:[{id:attachment.id,name:attachment.name,type:attachment.type}]},force:true})}

export function previousOrganizationSnapshot(history,index){for(let n=index-1;n>=0;n--)if(history[n].kind!=='ai_proposed')return history[n].snapshot;return null}

export function needsOrganization(c){return Boolean(c.aiNeedsRefresh)||!['ai','user'].includes(c.understanding?.engine)}

export function extractionCandidates(c,attachments,onlyId=null){return attachments.filter(a=>c.attachmentIds.includes(a.id)&&(!onlyId||a.id===onlyId)&&isTextExtractable(a)&&!a.extractedText)}

// A known first save is different from an imported legacy baseline.
export function firstVersion(c) {
  c.history=[{id:uid(),at:c.createdAt,kind:'baseline',message:'首次保存',snapshot:organizationSnapshot(c),partial:false}];
  return c;
}
