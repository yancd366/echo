import {getAll, compareAndWrite} from './storage.js';
import {uid} from './domain.js';

// One recoverable device draft, never included in capture sync or exported settings.
// Keep the Blob objects out of sessionStorage, and object URLs out of IndexedDB.
export function createDraft(onError) {
  const id='local-capture-draft';
  let previous, queue=Promise.resolve(), ready=false;
  async function read() {
    await queue;
    previous=(await getAll('settings')).find(r=>r.id===id);
    ready=true;
    if(previous) return structuredClone(previous);
    try{return JSON.parse(sessionStorage.getItem('echo-capture-draft'))||{}}catch{return {}}
  }
  function write(text,note,files) {
    if(!ready)return;
    const next=text||note||files.length ? {
      id,text,note,files:files.map(({preview,...file})=>file),version:uid()
    } : undefined;
    queue=queue.then(async()=>{
      if(!next&&!previous)return;
      const ok=await compareAndWrite('settings',id,previous,
        {settings:next?{put:[next]}:{remove:[id]}});
      if(!ok) throw Error('另一页有新草稿。当前内容仍在此页，请保存后再切换。');
      previous=next;
    }).catch(error=>onError(error));
  }
  async function clear() {
    await queue;
    if(previous)await compareAndWrite('settings',id,previous,{settings:{remove:[id]}});
    previous=undefined;
    ready=false;
    try{sessionStorage.removeItem('echo-capture-draft')}catch{}
  }
  return {read,write,clear};
}
