import {migrateLegacy,uid} from './domain.js';
const DB='echo-personal-memory',VERSION=3;let dbPromise;
const changeListeners=new Set();let changeChannel;try{if(typeof window!=='undefined'&&globalThis.BroadcastChannel){changeChannel=new BroadcastChannel('echo-storage-changes');changeChannel.onmessage=e=>{for(const listener of changeListeners)listener({...e.data,otherContext:true})}}}catch{}
function emitChange(event){for(const listener of changeListeners)listener(event);changeChannel?.postMessage(event)}
export function onStorageChange(listener){changeListeners.add(listener);return()=>changeListeners.delete(listener)}
export function database(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const req=indexedDB.open(DB,VERSION);req.onupgradeneeded=()=>{for(const name of ['captures','attachments','reviews','settings','jobs','vectors','topics','syncMeta','syncOutbox','syncConflicts'])if(!req.result.objectStoreNames.contains(name))req.result.createObjectStore(name,{keyPath:'id'})};req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();dbPromise=null};resolve(req.result)};req.onerror=()=>{dbPromise=null;reject(req.error)}});return dbPromise}
export async function getAll(store){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction(store);const r=tx.objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
export async function writeBatch(changes,{remote=false,notify=true}={}){
 const db=await database();const names=new Set(Object.keys(changes));const tracked=!remote&&['captures','topics'].some(kind=>changes[kind]?.remove?.length);
 if(tracked)for(const name of ['syncMeta','syncOutbox','settings'])names.add(name);
 await new Promise((resolve,reject)=>{let tx;try{tx=db.transaction([...names],'readwrite');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('保存未完成，请重试'));tx.onerror=()=>reject(tx.error||Error('本机存储不可用'));
 for(const [store,{put=[],remove=[]}]of Object.entries(changes)){const target=tx.objectStore(store);put.forEach(value=>target.put(value));for(const id of remove){if(tracked&&['captures','topics'].includes(store)){const requests=[target.get(id),tx.objectStore('syncMeta').get(store+':'+id),tx.objectStore('settings').get('cloud-sync')];const values=[];let pending=requests.length;requests.forEach((request,index)=>{request.onsuccess=()=>{values[index]=request.result;if(--pending)return;const [record,meta,cloud]=values;if((record&&!record.demo)&&(cloud?.enabled||meta?.heads?.length)){tx.objectStore('syncOutbox').put({id:'delete:'+store+':'+id,kind:store,recordId:id,type:'delete',operationId:uid(),deviceId:cloud?.deviceId||'device-local-unknown',createdAt:new Date().toISOString()})}}})}target.delete(id)}}
 }catch(error){try{tx?.abort()}catch{}reject(error)}});
 if(notify)emitChange({stores:Object.keys(changes),remote});
}
export async function load(){const [captures,attachments,reviews,settings,jobs,vectors,topics,syncMeta,syncOutbox,syncConflicts]=await Promise.all(['captures','attachments','reviews','settings','jobs','vectors','topics','syncMeta','syncOutbox','syncConflicts'].map(getAll));return{captures,attachments,reviews,jobs,vectors,topics,syncMeta,syncOutbox,syncConflicts,cloud:settings.find(s=>s.id==='cloud-sync')||{id:'cloud-sync',enabled:false},settings:settings.find(s=>s.id==='preferences')||null}}
export async function migrate(){const settings=await getAll('settings');if(settings.some(s=>s.id==='legacy-migrated'))return;const raw=localStorage.getItem('echo-memory-v1');if(!raw){await writeBatch({settings:{put:[{id:'legacy-migrated',at:new Date().toISOString()}]}});return}const old=JSON.parse(raw);if(!Array.isArray(old.items))return;const captures=migrateLegacy(old.items);const attachments=[];for(let n=0;n<old.items.length;n++){const i=old.items[n],data=i.fileData||(i.image?.startsWith('data:')?i.image:null);if(!data)continue;const blob=attachmentFromData(data);const attachment={id:uid(),name:i.fileName||'旧版图片',type:blob.type,size:blob.size,blob};attachments.push(attachment);captures[n].attachmentIds.push(attachment.id)}await writeBatch({captures:{put:captures},attachments:{put:attachments},settings:{put:[{id:'legacy-migrated',at:new Date().toISOString()}]}})}
// A browser File may refer to an external file that can change after selection.
// Read the bytes once, before creating previews, drafts or permanent records.
export async function fileToAttachment(file){
  const type=file.type||'application/octet-stream';
  const blob=new Blob([await file.arrayBuffer()],{type});
  if(blob.size!==file.size)throw Error('读取文件时原件发生了变化，请重新选择。');
  return {id:uid(),name:file.name,type,size:blob.size,blob,createdAt:new Date().toISOString()};
}
export async function copyAttachments(files){
  const copies=[];
  for(const file of files)copies.push(await fileToAttachment(file));
  return copies;
}
// A backup contains inline data. Decode it locally, including in an offline
// browser whose connect-src disallows data: and blob: fetches.
export function attachmentFromData(value){
  if(typeof value!=='string'||!value.startsWith('data:'))throw Error('备份附件格式无效。');
  const comma=value.indexOf(',');
  if(comma<5)throw Error('备份附件数据不完整。');
  const header=value.slice(5,comma);
  const type=header.replace(/;base64$/i,'')||'application/octet-stream';
  const raw=value.slice(comma+1);
  try{
    if(!/;base64$/i.test(header))return new Blob([decodeURIComponent(raw)],{type});
    const binary=atob(raw);
    const bytes=new Uint8Array(binary.length);
    for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
    return new Blob([bytes],{type});
  }catch{throw Error('备份附件无法解码，请使用完整的备份文件。')}
}
export function blobToData(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob)})}
export async function exportBackup(state){const attachments=await Promise.all(state.attachments.map(async a=>({id:a.id,name:a.name,type:a.type,size:a.size,extractedText:a.extractedText||'',extraction:a.extraction||null,data:await blobToData(a.blob)})));return{app:'echo',version:3,exportedAt:new Date().toISOString(),captures:state.captures,attachments,reviews:state.reviews,topics:state.topics||[],syncConflicts:state.syncConflicts||[],settings:{...state.settings,ai:state.settings.ai?{...state.settings.ai,enabled:false,autoOrganize:false,autoReview:false,autoIndex:false}:undefined}}}
// Compare inside the same transaction as applying a remote snapshot. A save in another tab wins the race.
export async function compareAndWrite(kind,id,expected,changes,guard=()=>true,{remote=true}={}){
 const db=await database(),names=new Set([kind,...Object.keys(changes)]),checkReferences=Boolean(changes.attachments?.remove?.length);
 if(checkReferences){names.add('captures');names.add('syncConflicts')}
 let applied=false;
 await new Promise((resolve,reject)=>{const tx=db.transaction([...names],'readwrite');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('同步保存未完成'));tx.onerror=()=>reject(tx.error);
 const requests=[tx.objectStore(kind).get(id),...(checkReferences?[tx.objectStore('captures').getAll(),tx.objectStore('syncConflicts').getAll()]:[])],values=[];let pending=requests.length;
 requests.forEach((request,index)=>{request.onsuccess=()=>{values[index]=request.result;if(--pending)return;try{if(!guard()||JSON.stringify(values[0])!==JSON.stringify(expected))return;
 let referenced=new Set();if(checkReferences){const revised=(rows,change={})=>rows.filter(row=>!(change.remove||[]).includes(row.id)&&!(change.put||[]).some(p=>p.id===row.id)).concat(change.put||[]);for(const capture of revised(values[1],changes.captures))for(const aid of capture.attachmentIds||[])referenced.add(aid);for(const conflict of revised(values[2],changes.syncConflicts))for(const aid of conflict.local?.record?.attachmentIds||[])referenced.add(aid)}
 for(const [store,{put=[],remove=[]}]of Object.entries(changes)){const target=tx.objectStore(store);put.forEach(value=>target.put(value));remove.forEach(id=>{if(store!=='attachments'||!referenced.has(id))target.delete(id)})}applied=true;
 }catch(error){tx.abort();reject(error)}}})});
 if(applied)emitChange({stores:Object.keys(changes),remote});return applied;
}

// Compare all affected rows before a multi-record edit or a confirmed restore.
// Either every selected row is written in this transaction or none is.
export async function writeChecked(changes, expected){
  const db=await database(), names=Object.keys(changes);
  let applied=false;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(names,'readwrite');
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error||Error('资料未写入，请重试。'));
    const reads=names.flatMap(name=>{
      const rows=new Map((expected[name]||[]).map(r=>[r.id,r]));
      return changes[name].put.map(item=>({name,item,before:rows.get(item.id),
        request:tx.objectStore(name).get(item.id)}));
    });
    if(!reads.length){applied=true;return}
    let remaining=reads.length;
    for(const {request} of reads)request.onsuccess=()=>{
      if(--remaining)return;
      if(reads.some(r=>JSON.stringify(r.request.result)!==JSON.stringify(r.before)))return;
      for(const {name,item} of reads)tx.objectStore(name).put(item);
      applied=true;
    };
  });
  if(!applied)throw Error('资料刚刚有更新，未覆盖内容，请重新核对。');
  emitChange({stores:names,remote:false});
}
