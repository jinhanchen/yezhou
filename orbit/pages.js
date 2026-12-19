'use strict'
// 拖动期间保留源节点和滚动位置。临时页只接收放置，保存成功后才切换实际页码。
window.OrbitDragPages=function({deck,tabs,make,fillGrid,selectTab,reduced,drop}){
  let origin,preview,from,shown,hover,timer,events
  function disarm(){
    clearTimeout(timer)
    hover=null
    delete deck.dataset.edge
  }
  function reveal(to,edge){
    if(to===shown)return
    const sign=to>shown?1:-1
    const previous=preview||origin
    previous.removeAttribute('id')
    previous.firstElementChild.removeAttribute('id')
    preview?.remove()
    preview=null
    origin.inert=to!==from
    origin.classList.toggle('drag-origin',origin.inert)
    if(to!==from){
      const grid=make('div','page-grid dragging')
      preview=make('div','page drag-preview',grid)
      fillGrid(to,grid)
      deck.append(preview)
    }
    shown=to
    const active=preview||origin
    active.id='stage'
    active.firstElementChild.id='grid'
    if(!reduced.matches)active.animate([
      {opacity:.15,transform:'translateX('+sign*24+'px)'},{opacity:1,transform:'none'}
    ],{duration:210,easing:'cubic-bezier(.2,.72,.28,1)'})
    // 不改变页签宽度，否则窄屏上鼠标不动也会误触相邻页。
    tabs.querySelector('[aria-current]')?.removeAttribute('aria-current')
    const button=tabs.children[to]
    button.setAttribute('aria-current','page')
    if(edge)button.scrollIntoView({block:'nearest',inline:'nearest'})
    OrbitClock.update()
  }
  function track(e){
    const tab=e.target.closest('#pages button')
    const edge=!tab&&deck.contains(e.target)&&
      (e.clientX<28?'left':e.clientX>=innerWidth-28?'right':null)
    const target=tab||edge||null
    if(target===hover)return
    disarm()
    if(!target)return
    const to=tab?Array.prototype.indexOf.call(tabs.children,tab):shown+(edge==='left'?-1:1)
    if(to===shown||!tabs.children[to])return
    hover=target
    if(edge)deck.dataset.edge=edge
    // 一个边缘每次进入只翻一页，停在边缘也不会一路翻到底。
    timer=setTimeout(()=>{
      delete deck.dataset.edge
      reveal(to,edge)
    },tab?400:560)
  }
  function start(index,memberDrag){
    from=shown=index
    origin=deck.querySelector('#stage')
    tabs.classList.add('drag-tabs')
    events=new AbortController()
    const options={signal:events.signal,capture:true}
    document.addEventListener('dragover',track,options)
    document.addEventListener('dragleave',e=>{
      if(!e.relatedTarget)disarm()
    },options)
    if(memberDrag){
      const route=e=>memberDrag(e,shown)
      // 快速甩到空格后可能只有一次 dragover，进入遮罩时就要让页面接管。
      document.addEventListener('dragenter',route,options)
      document.addEventListener('dragover',route,options)
      document.addEventListener('drop',route,options)
      return
    }
    // 目标页网格外的留白也允许快捷放置。原页的留白仍然用于取消。
    function blank(e){
      if(!preview||e.target.closest('.slot'))return
      e.preventDefault()
      if(e.type==='drop')drop(shown)
      else e.dataTransfer.dropEffect='move'
    }
    deck.addEventListener('dragover',blank,options)
    deck.addEventListener('drop',blank,options)
  }
  function stop(){
    events?.abort()
    events=null
    tabs.classList.remove('drag-tabs')
    if(preview)preview.inert=true
    disarm()
  }
  function restore(){
    if(!origin)return
    stop()
    if(preview){
      preview.remove()
      origin.inert=false
      origin.classList.remove('drag-origin')
      origin.id='stage'
      origin.firstElementChild.id='grid'
      selectTab()
    }
    preview=origin=null
  }
  return {start,stop,restore}
}

window.OrbitPages=function({make,action,mini,glyph,disc,artURL,clone,commit,pageForm,pageMenu,getData,getCurrent,getDrag}){
  // 预览和计数都按页上实际可见的图标，一个文件夹只占一个位置。
  const iconCount=p=>p.items.length+(p.folders?.length||0)+p.widgets.length

  function paint(preview,page,prefs){
    const wall=make('span','preview-wall')
    if(prefs.wall!=='plain'){
      const img=new Image()
      img.alt='';img.draggable=false
      img.src=prefs.wall==='custom'?prefs.photo:artURL(prefs.wall,true)
      wall.append(img)
    }
    wall.style.opacity=1-(prefs.transparency||0)/100
    if(prefs.blur)wall.style.filter='blur('+prefs.blur/8+'px)'
    const grid=make('span','preview-grid')
    function put(el,slot){
      el.style.gridColumnStart=1+slot%12
      el.style.gridRowStart=1+Math.floor(slot/12)
      grid.append(el)
    }
    for(const site of page.items)put(disc(site),site.slot)
    for(const folder of page.folders||[]){
      const group=make('span','preview-folder',...folder.items.slice(0,9).map(disc))
      if(folder.items.length>4)group.classList.add('dense')
      put(group,folder.slot)
    }
    for(const w of page.widgets){
      if(w.kind){
        const tile=OrbitWidgets.face({make,glyph},w)
        const {cols,rows}=OrbitStore.frameOf(w)
        tile.style.gridColumnEnd='span '+cols
        tile.style.gridRowEnd='span '+rows
        put(tile,w.slot)
        continue
      }
      const tile=make('span','preview-widget',glyph(w.span===4?'ai':'paper'))
      if(w.span===4){
        tile.style.gridColumnEnd='span 4'
        tile.style.gridRowEnd='span 2'
      }
      put(tile,w.slot)
    }
    preview.append(wall,grid)
  }

  // 设置和底栏共用排序规则。按 ID 保留当前页，保存成功后才更新缩略图。
  async function move(strip,from,to,button=0){
    const data=getData(),active=data.pages[getCurrent()].id
    if(from===to||to<0||to>=data.pages.length||!strip.isConnected)return
    const next=clone(),[moved]=next.pages.splice(from,1)
    next.pages.splice(to,0,moved)
    const content=strip.closest('.page-options'),scroll=strip.scrollLeft
    const ok=await commit(next,'已调整导览页顺序',next.pages.findIndex(p=>p.id===active),{keepContent:content})
    if(!ok||!strip.isConnected)return
    if(!content){
      strip.scrollLeft=scroll
      strip.children[to].focus({preventScroll:true})
      strip.children[to].scrollIntoView({block:'nearest',inline:'nearest'})
      return
    }
    const updated=options(to).content
    content.replaceWith(updated)
    updated.querySelector('.page-strip').scrollLeft=scroll
    const row=updated.querySelectorAll('.row')[to]
    const buttons=row.querySelectorAll('button')
    ;(buttons[button].disabled?buttons[0]:buttons[button]).focus({preventScroll:true})
  }

  // 拖动期间只预演新位置。用静止时的边界判断落点，避免让位动画反过来触发换位。
  let cancelSort=null
  function bindStrip(strip){
    const rows=[...strip.children]
    if(rows.length<2)return
    const cards=strip.classList.contains('page-strip')
    rows.forEach((row,i)=>{
      row.classList.add('page-handle')
      row.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0||getDrag()||cancelSort||e.target.closest('.mini'))return
        // 触屏用原生横向滚动和设置中的左右移动按钮。
        if(e.pointerType==='touch')return
        track(strip,rows,i,e,cards)
      }
      row.onkeydown=e=>{
        if(!e.shiftKey||!['ArrowLeft','ArrowRight'].includes(e.key))return
        e.preventDefault();e.stopPropagation()
        if(!cancelSort)move(strip,i,i+(e.key==='ArrowLeft'?-1:1))
      }
    })
  }

  function track(strip,rows,from,down,cards){
    const source=rows[from],id=down.pointerId
    const events=new AbortController(),options={capture:true,signal:events.signal}
    let ghost,boxes,rect,step,frame,lastTime,to=from,x=down.clientX,y=down.clientY
    const initialScroll=strip.scrollLeft,names=cards?getData().pages.map(p=>p.name):null
    const panel=strip.closest('dialog')
    const cancel=()=>finish(false)

    function lift(){
      strip.setPointerCapture(id)
      rows.forEach(row=>row.getAnimations().filter(a=>a.effect.getKeyframes().some(k=>k.transform)).forEach(a=>a.cancel()))
      rect=strip.getBoundingClientRect()
      boxes=rows.map(row=>row.getBoundingClientRect())
      const box=boxes[from]
      step=box.width+parseFloat(getComputedStyle(strip).columnGap)
      const copy=source.cloneNode(true)
      copy.removeAttribute('title')
      copy.classList.remove('page-handle','new-tab')
      if(!cards&&getComputedStyle(source.querySelector('span')).display==='none')copy.querySelector('span').hidden=true
      ghost=make('div','page-drag-ghost '+(cards?'drag-card':'drag-tab'),copy)
      ghost.inert=true
      ghost.popover='manual'
      Object.assign(ghost.style,{width:box.width+'px',height:box.height+'px',fontSize:getComputedStyle(source).fontSize})
      ;(panel||document.body).append(ghost)
      ghost.showPopover()
      strip.classList.add('sorting-pages')
      source.classList.add('dragging-page')
      cancelSort=cancel
      // 被拖起的按钮不能在松手或按 Esc 时触发切页或打开右键菜单。
      const guard=new AbortController()
      const once={signal:guard.signal,capture:true,once:true}
      window.addEventListener('click',e=>{
        if(e.detail&&e.pointerId===id){e.preventDefault();e.stopImmediatePropagation()}
        guard.abort()
      },once)
      window.addEventListener('pointerdown',()=>guard.abort(),once)
    }
    function preview(next){
      if(to===next)return
      to=next
      const first=boxes[from],end=boxes[to]
      const offset=to>from?end.right-first.right:end.left-first.left
      rows.forEach((row,i)=>{
        const dir=i>from&&i<=to?-1:i>=to&&i<from?1:0
        const dx=i===from?offset:dir*step
        row.style.translate=dx?dx+'px 0':''
        if(cards){
          const pos=i===from?to:i+dir
          row.querySelector('.page-title span').textContent=(pos+1)+' · '+names[i]
        }
      })
    }
    const inside=()=>x>=rect.left-22&&x<=rect.right+22&&y>=rect.top-36&&y<=rect.bottom+36
    function position(){
      if(!inside()){preview(from);return}
      const point=x+strip.scrollLeft-initialScroll
      // 按相邻标签自身的宽度计算切换点，窄标签也有稳定的停留区。
      let next=from
      while(next<boxes.length-1&&point>boxes[next+1].left+boxes[next+1].width*.42)next++
      while(next<=from&&next>0&&point<boxes[next-1].right-boxes[next-1].width*.42)next--
      preview(next)
    }
    function scroll(time){
      frame=0
      if(!inside()||strip.scrollWidth<=strip.clientWidth)return
      const edge=Math.min(rect.width/4,cards?54:32)
      const distance=Math.max(0,x-rect.right+edge)-Math.max(0,rect.left+edge-x)
      if(!distance)return
      const before=strip.scrollLeft
      const elapsed=Math.min(32,time-(lastTime||time-16))
      lastTime=time
      strip.scrollLeft+=Math.sign(distance)*Math.max(1,Math.min(1,Math.abs(distance)/edge)*elapsed*.64)
      if(strip.scrollLeft!==before){
        position()
        frame=requestAnimationFrame(scroll)
      }
    }
    function follow(e){
      if(e.pointerId!==id)return
      if(!source.isConnected||getDrag())return cancel()
      x=e.clientX;y=e.clientY
      if(!ghost){
        if(Math.hypot(x-down.clientX,y-down.clientY)<5)return
        lift()
      }
      ghost.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%)'
      position()
      if(!frame)frame=requestAnimationFrame(scroll)
    }
    async function finish(drop){
      if(events.signal.aborted)return
      events.abort()
      if(!ghost)return
      cancelSort=null
      cancelAnimationFrame(frame)
      if(strip.hasPointerCapture(id))strip.releasePointerCapture(id)
      ghost.remove()
      const save=drop&&inside()&&source.isConnected&&to!==from
      // 提交会重新绘制整个条带。在此之前保持预览，避免原顺序闪回一帧。
      try{
        if(save)await move(strip,from,to)
      }finally{
        strip.classList.remove('sorting-pages')
        if(source.isConnected){
          source.classList.remove('dragging-page')
          preview(from)
          if(!drop||!inside())strip.scrollLeft=initialScroll
        }
      }
    }
    window.addEventListener('pointermove',follow,options)
    window.addEventListener('pointerup',e=>{
      if(e.pointerId!==id)return
      if(ghost)follow(e)
      finish(true)
    },options)
    window.addEventListener('pointercancel',e=>{if(e.pointerId===id)cancel()},options)
    strip.addEventListener('lostpointercapture',e=>{if(e.target===strip&&e.pointerId===id)cancel()},options)
    window.addEventListener('keydown',e=>{
      if(ghost&&e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel()}
    },options)
    window.addEventListener('blur',cancel,{signal:events.signal})
    window.addEventListener('resize',cancel,options)
    panel?.addEventListener('close',cancel,options)
  }

  function options(reveal=getCurrent()){
    const {pages,prefs}=getData()
    const add=action('新建导览页',()=>pageForm(),'text-link','plus')
    const summary=make('small','',pages.length+' 页 · '+pages.reduce((n,p)=>n+iconCount(p),0)+' 个图标')
    const strip=make('div','page-strip')
    const content=make('div','page-options',make('div','pref-line',summary,add),strip)
    // 只解码进入可视区域及相邻一屏的图标，避免打开设置就渲染整个备份。
    const lazy=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries){
        if(!isIntersecting)continue
        lazy.unobserve(target)
        paint(target,pages[target.dataset.index],prefs)
      }
    },{root:strip,rootMargin:'0px 100%'})
    for(const [i,p] of pages.entries()){
      const label='第 '+(i+1)+' 页「'+p.name+'」'
      const preview=make('span','page-preview')
      preview.dataset.index=i
      preview.setAttribute('aria-hidden','true')
      lazy.observe(preview)
      const openMenu=e=>{
        e.preventDefault()
        pageMenu(e,i,edit)
      }
      const edit=action('',openMenu,'page-edit')
      edit.setAttribute('aria-haspopup','menu')
      edit.setAttribute('aria-label','编辑'+label)
      edit.append(preview,make('span','page-title',make('span','',(i+1)+' · '+p.name),glyph('edit')))
      const left=mini('左移'+label,'next',()=>move(strip,i,i-1,1))
      const right=mini('右移'+label,'next',()=>move(strip,i,i+1,2))
      left.disabled=i===0;right.disabled=i===pages.length-1
      const count=make('small','',iconCount(p)+' 个图标')
      const row=make('div','row',edit,make('div','page-foot',count,left,right))
      row.oncontextmenu=openMenu
      if(i===getCurrent())row.setAttribute('aria-current','page')
      strip.append(row)
    }
    bindStrip(strip)
    strip.onwheel=e=>{
      if(e.ctrlKey||e.shiftKey||e.deltaX||strip.scrollWidth<=strip.clientWidth)return
      const before=strip.scrollLeft
      strip.scrollLeft+=e.deltaY
      if(strip.scrollLeft!==before)e.preventDefault()
    }
    requestAnimationFrame(()=>strip.children[reveal]?.scrollIntoView({block:'nearest',inline:'nearest'}))
    return {content}
  }
  return {options,bindTabs:strip=>{cancelSort?.();bindStrip(strip)},iconCount,sorting:()=>!!cancelSort}
}
