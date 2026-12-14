// A single same-URL browser history entry guards the whole sheet stack.
// Keep result nodes in memory so returning never replays a paid request or
// puts a user's search, answer or file choices into the URL/history state.
export function createSheets({icon,esc,locked,cleanup,onLeave,closeImage,refreshRecord,recordVersion}) {
  const root=document.getElementById('modal-root'), app=document.querySelector('.app-shell');
  const frames=[];
  let current=null, origin=null, popping=false, trigger=null;
  const marker=()=>Boolean(history.state?.echoSheet);
  function guard(){
    if(!marker()&&!popping)history.pushState({echoSheet:true},'',location.href);
  }
  if(marker())history.replaceState(null,'',location.href);
  document.addEventListener('click',e=>{
    trigger=e.target.closest('button,summary,a');
  },true);
  function viewport(){
    const vv=window.visualViewport;
    if(vv&&Math.abs(vv.scale-1)<0.02){
      root.style.setProperty('--visible-height',vv.height+'px');
      root.style.setProperty('--visible-top',vv.offsetTop+'px');
    }else{
      root.style.removeProperty('--visible-height');
      root.style.removeProperty('--visible-top');
    }
  }
  window.visualViewport?.addEventListener('resize',viewport);
  window.visualViewport?.addEventListener('scroll',viewport);
  function focus(el){
    if(el?.isConnected)el.focus({preventScroll:true});
  }
  function remember(label,refresh){
    if(!current)return;
    const sheet=current.sheet;
    frames.push({...current,label,refresh,y:sheet.scrollTop,
      selected:sheet.contains(trigger)?trigger:null});
  }
  function show(title,body,{focus:target='button',className='',view='',label='',refresh=null,replace=false}={}){
    if(locked())return;
    document.getElementById('toast')?.classList.remove('show');
    closeImage();
    const old=current;
    if(!old){
      origin=trigger?.isConnected?trigger:document.activeElement;
      guard();
    }else if(!replace){
      if(old.label&&old.view!==view)remember(old.label,old.refresh);
      else if(old.sheet.dataset.captureId && className!=='record-sheet'){
        const id=old.sheet.dataset.captureId;
        remember('收藏详情',()=>refreshRecord(id));
      }
    }
    const parent=frames.at(-1);
    if(document.activeElement?.matches('input,textarea,select,[contenteditable="true"]'))document.activeElement.blur();
    viewport();
    root.innerHTML=`<div class="modal-overlay"><section class="sheet ${className}" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabindex="-1">
      <div class="sheet-head">${parent?`<button class="icon-button sheet-back" data-action="back" aria-label="返回${esc(parent.label)}" title="返回${esc(parent.label)}">${icon('chevron')}</button>`:''}
      <h2 id="sheet-title">${title}</h2>
      <button class="icon-button" data-action="close" aria-label="关闭">${icon('close')}</button></div>${body}</section></div>`;
    app.inert=true;
    document.body.classList.add('modal-open');
    const sheet=root.querySelector('.sheet');
    const edit=sheet.querySelector('form[data-id]');
    if(edit)edit.dataset.version=recordVersion(edit.dataset.id)||'';
    current={sheet,overlay:sheet.parentNode,view,label,refresh};
    if(parent && className==='record-sheet'){
      const btn=document.createElement('button');
      btn.type='button'; btn.className='text-button return-link'; btn.dataset.action='back';
      btn.textContent='← 返回'+parent.label;
      sheet.querySelector('.sheet-head').after(btn);
    }
    setTimeout(()=>{if(current?.sheet===sheet&&!sheet.contains(document.activeElement))focus(target==='.sheet'?sheet:sheet.querySelector(target))},0);
    return sheet;
  }
  function finish(fromBrowser=false){
    closeImage();
    cleanup();
    frames.length=0;
    current=null;
    root.replaceChildren();
    document.body.classList.remove('modal-open');
    app.inert=false;
    focus(origin);origin=trigger=null;
    if(!fromBrowser&&marker()&&!popping){popping=true;history.back()}
  }
  function back(fromBrowser=false){
    if(!current)return;
    if(document.querySelector('.image-viewer')){closeImage();return}
    if(onLeave(current.sheet)===false)return;
    const frame=frames.pop();
    if(!frame){finish(fromBrowser);return}
    current=null;
    if(frame.refresh) {
      frame.refresh();
      if(!current)finish(fromBrowser);
    }else{
      root.replaceChildren(frame.overlay);
      current=frame;
    }
    if(current){
      current.sheet.scrollTop=frame.y;
      if(frame.selected?.isConnected){
        current.sheet.querySelectorAll('.last-opened').forEach(n=>n.classList.remove('last-opened'));
        frame.selected.classList.add('last-opened');
        focus(frame.selected);
      } else focus(current.sheet);
    }
  }
  function toRecord(id){
    // A save/cancel re-renders the current record, preserving its source list.
    if(frames.at(-1)?.sheet.dataset.captureId===id)frames.pop();
  }
  window.addEventListener('popstate',()=>{
    if(popping){popping=false;if(current)guard();return}
    if(!current){if(marker())history.replaceState(null,'',location.href);return}
    if(!marker())back(true);
    if(current)guard();
  });
  return {show,finish,back,toRecord,hasParent:()=>frames.length>0,remember,
    parent:()=>frames.at(-1)?.view,view:()=>current?.view};
}
