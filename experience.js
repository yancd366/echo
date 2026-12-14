// Shared display and eligibility rules. Never replace the original capture.
export const personal = c => Boolean(c && !c.demo && !c.archived);

export function fileKind(a) {
  if (!a) return 'file';
  if (/^audio\//i.test(a.type) || /\.(mp3|m4a|aac|ogg|wav|webm)$/i.test(a.name)) return 'audio';
  if (/^image\//i.test(a.type) || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(a.name)) return 'image';
  if (/^(text\/|application\/pdf)/i.test(a.type) || /\.(pdf|txt|md|csv)$/i.test(a.name)) return 'document';
  return 'file';
}

export function attachmentPresentation(files) {
  const first = files[0];
  const kind = fileKind(first);
  const fallback = {image:'图片',document:'文档',audio:'录音',file:'附件'}[kind];
  const title = (first?.name || fallback) + (files.length>1 ? ` 等 ${files.length} 个附件` : '');
  const status = {audio:'needs_transcript',document:'needs_text',image:'needs_vision',file:'local'}[kind];
  return {title, status, kind};
}

export function displayUnderstanding(c, files) {
  const u=c.understanding;
  if (u.engine!=='local-rule-v1' || !c.attachmentIds.length || c.url) return u;
  const list=c.attachmentIds.map(id=>files.find(a=>a.id===id)).filter(Boolean);
  if (!list.length) return {...u,status:'missing'};
  const {title,status,kind}=attachmentPresentation(list);
  const read=list[0].extractedText && ['audio','document'].includes(kind);
  const replaceTitle=!c.original.trim() && (c.fileTitle || u.title==='一张新截图');
  return {...u,title:replaceTitle?title:u.title,status:read?'ready':status};
}

export function latestJob(jobs, id) {
  let latest;
  for(const job of jobs) {
    if(job.captureId!==id) continue;
    const when=j=>Date.parse(j.finishedAt || j.createdAt) || 0;
    if(!latest || when(job)>=when(latest)) latest=job;
  }
  return latest;
}

export function taskOrder(a,b) {
  const due=c=>Date.parse(c.task?.deadline)||Infinity;
  return due(a)-due(b) || Number(b.task?.priority||0)-Number(a.task?.priority||0)
    || Date.parse(a.task.confirmedAt)-Date.parse(b.task.confirmedAt);
}

export function reviewOrder(a,b) {
  const time=value=>Date.parse(value)||0;
  return time(b.end||b.generatedAt)-time(a.end||a.generatedAt) || time(b.generatedAt)-time(a.generatedAt);
}

export async function indexCandidates(records, vectors, model, hashOf) {
  const current=new Map(vectors.filter(v=>v.model===model).map(v=>[v.captureId,v]));
  const valid=[], pending=[];
  for (const c of records.filter(personal).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))) {
    const v=current.get(c.id);
    if(!v && pending.length>=10) continue;
    const hash=await hashOf(c);
    if (v && v.hash===hash && v.vector?.length) valid.push(v);
    else if(pending.length<10) pending.push({c,hash});
  }
  return {valid,pending};
}

export function matchExcerpt(c, query) {
  const terms=query.toLowerCase().split(/\s+/).filter(Boolean);
  if(!terms.length) return '';
  for(const field of [c.note,c.original,c.task?.title,c.transcript,c.fileText,c.sourceDocument?.text,...(c.additions||[]).map(a=>a.original),c.understanding.summary,c.understanding.topic,...(c.topicNames||[])]) {
    if(!field)continue;
    const pos=terms.map(term=>field.toLowerCase().indexOf(term)).find(p=>p>=0);
    if(pos!==undefined)return (pos>12?'…':'')+field.slice(Math.max(pos-12,0),pos+30);
  }
  return '';
}
