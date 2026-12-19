'use strict'
;(() => {
const $=id=>document.getElementById(id)
const store=window.OrbitStore
const paths={
  resize:'M4 14v6h6M20 10V4h-6M4 20l6-6m10-10-6 6',move:'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  search:'M21 21l-5-5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
  plus:'M12 4v16M4 12h16',close:'M6 6l12 12M18 6 6 18',down:'M6 9l6 6 6-6',up:'M6 15l6-6 6 6',
  home:'M3 10l9-7 9 7v11h-6v-7H9v7H3z',
  insertPage:'M9 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M16 7v10m-5-5h10',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  folder:'M2 6a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM12 10v7m-3.5-3.5h7',
  code:'M7 7l-5 5 5 5M17 7l5 5-5 5M14 5l-4 14',
  spa:'M12 21C5 20 2 16 2 9c6 0 10 5 10 12Zm0 0c7-1 10-5 10-12-6 0-10 5-10 12ZM7 10a15 15 0 0 1 5-8 15 15 0 0 1 5 8',
  star:'M12 2l3 7 7 .6-5.4 5L18 22l-6-3.8L6 22l1.4-7.4-5.4-5L9 9z',
  edit:'M3 21l5-1 13-13-4-4L4 16zM14 6l4 4',
  open:'M13 5h6v6M19 5l-9 9M9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  copy:'M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2',
  image:'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM3 17l5-5 4 4 4-5 5 5M14 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  check:'M4 12l5 5 11-11',
  play:'M7 4l12 8-12 8z',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.2c-1.5 1-2 1.3-2 2.8m0 3v.1',
  next:'M9 6l6 6-6 6',
  preview:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  ai:'M10 3q.5 8.5 9 9-8.5.5-9 9-.5-8.5-9-9 8.5-.5 9-9ZM19 2v6m-3-3h6',
  send:'M5 11l7-7 7 7M12 5v15',
  paper:'M4 3h12l4 4v14H4zM8 11h8m-8 5h6M15 3v5h5',
  save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  load:'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
  restore:'M3 3v6h6M3.5 9a9 9 0 1 1 0 6M12 7v6l4 2'
}
const deck=$('deck'), panel=$('panel'), body=$('panel-body'), query=$('query'), results=$('results')
let $grid=$('grid')
const sheets=new Map()
let turning=null
const engines={google:'Google',bing:'Bing',baidu:'百度',duck:'DuckDuckGo'}
const aiNames={chatgpt:'ChatGPT',deepseek:'DeepSeek',gemini:'Gemini'}
const scenePhotos={meteors:'milky',polar:'boreal',fireflies:'woods',snow:'ice'}
let playScene
const {walls}=store
const liveWall=key=>Object.hasOwn(walls.live,key)
const wallpapers={...walls.photo,...walls.live,...walls.art,custom:'本地图片'}
function artURL(key,thumb=false){
  const base=key==='motion'?'still':scenePhotos[key]||key
  if(liveWall(key)||Object.hasOwn(walls.photo,base)){
    if(thumb)return 'wallpapers/thumbs/'+base+'.jpg'
    return base==='still'?'earth.webp':'wallpapers/'+base+'.webp'
  }
  return 'wallpapers/'+base+'.svg'
}
const engineURL={google:'https://www.google.com/search?q=',bing:'https://www.bing.com/search?q=',baidu:'https://www.baidu.com/s?wd=',duck:'https://duckduckgo.com/?q='}
const staticWallpaper=matchMedia('(prefers-reduced-motion: reduce)')
let data,rev,current=0,editing=false,drag=null,busy=false,toastTimer,highlight=-1
let sync,lastWheel=0
const uuid=()=>crypto.randomUUID()
const bySlot=(x,y)=>x.slot-y.slot
const sites=p=>p.items.concat((p.folders||[]).flatMap(f=>f.items))
const total=d=>d.pages.reduce((sum,p)=>sum+sites(p).length,0)
const pageLabel=(p,i)=>(i+1)+' · '+p.name
const clone=()=>structuredClone(data)
function make(tag,cls,...children){
  const n=document.createElement(tag)
  if(cls)n.className=cls
  n.append(...children)
  return n
}
function glyph(key){
  if(key==='add-site'||key==='add-widget')return $('add-icons').content.querySelector('.'+key).cloneNode(true)
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg'), path=document.createElementNS(ns,'path')
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.85,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))svg.setAttribute(k,v)
  if(key==='sliders'){
    for(const [y,x] of [[6,9],[18,15]]){
      const line=path.cloneNode()
      line.setAttribute('d','M0 '+y+'H'+(x-3)+'m6 0H24M'+x+' '+(y-3)+'a3 3 0 1 1 0 6a3 3 0 1 1 0-6')
      svg.append(line)
    }
    return svg
  }
  path.setAttribute('d',paths[key]||paths.grid)
  svg.append(path)
  return svg
}
function action(text,fn,cls='action',icon){
  const b=make('button',cls)
  b.type='button'
  if(icon)b.append(glyph(icon))
  if(text)b.append(text)
  if(fn)b.onclick=fn
  return b
}
function mini(title,icon,fn){
  const b=action('',fn,'mini',icon)
  b.title=title
  b.setAttribute('aria-label',title)
  return b
}
function removeButton(label,run){
  const b=action('',run,'edit-remove','close')
  b.setAttribute('aria-label',label)
  b.setAttribute('aria-haspopup','dialog')
  return b
}
function fail(error){
  const msg=error instanceof Error?error.message:String(error)
  if(!panel.open)return toast(msg)
  $('error').textContent=msg
  $('error').hidden=false
  $('error').scrollIntoView({block:'nearest'})
}
function toast(msg,undo,avoid=null,dragged=false){
  clearTimeout(toastTimer)
  const el=$('message')
  el.hidden=false
  el.replaceChildren(msg)
  if(undo)el.append(action('撤销',undo,''))
  const duration=undo?(dragged?5000:8500):3900
  if(undo&&dragged){
    const progress=make('span','undo-progress')
    progress.setAttribute('aria-hidden','true')
    progress.style.setProperty('--countdown',duration+'ms')
    el.append(progress)
  }
  el.classList.remove('short','away')
  if(innerWidth>=1001&&el.offsetWidth<=innerWidth*.30&&el.offsetWidth+innerWidth*.023+12<$('find').getBoundingClientRect().left)
    el.classList.add('short')
  else if(avoid&&avoid.getBoundingClientRect().bottom>el.getBoundingClientRect().top-10)
    el.classList.add('away')
  toastTimer=setTimeout(()=>el.hidden=true,duration)
}
function lastPage(){
  try{return localStorage.getItem('orbit:page')}catch{return null}
}
function remember(){
  try{
    if(data.prefs.remember)localStorage.setItem('orbit:page',data.pages[current].id)
    else localStorage.removeItem('orbit:page')
  }catch{}
}
let pendingNotice=null
function syncAlarms(){
  const warn=()=>fail('未能更新闹钟，请重新打开导航页重试。')
  chrome.runtime.sendMessage({type:'sync-alarms'}).then(ok=>{if(!ok)warn()},warn)
}
function hasReminders(layout){
  return layout.pages.some(p=>p.widgets.some(w=>w.kind==='alarm'&&
    (w.mode==='timer'?w.deadline>0:w.enabled)))
}
async function commit(next,note,page=current,{restore=false,undo=false,focusFolder=null,merge=null,keepContent=null,binding=null,pushPage=false,dragged=!!drag}={}){
  if(busy)return
  busy=true
  try{
    if(preferenceBatch&&!await flushPreferences())return
    merge?.target.classList.add('pending-merge')
    // 换 Logo 的弹窗可能跨过其他标签页的保存。只在最新布局上改对应字段，撤销也以它为准。
    const patch=typeof next==='function'
    const base=patch?await store.open(window.orbitSeed):{data:data,rev}
    const prev=base.data
    let before=current
    if(patch){
      const draft=structuredClone(prev)
      const visible=draft
      before=visible.pages.findIndex(p=>p.id===data.pages[current].id)
      if(before<0)throw new Error('当前页已被移除，请关闭弹窗后重试。')
      page=before
      next(visible)
      next=draft
    }
    const previousBinding=binding&&!undo?{id:binding.id,token:await store.launcher(binding.id,rev)}:null
    const saved=await store.saveSnapshot(next,base.rev,restore?prev:null,binding)
    const clean=saved.data
    rev=saved.rev
    if(hasReminders(prev)||hasReminders(clean)){
      syncAlarms()
    }
    data=clean
    current=Math.min(page,data.pages.length-1)
    // 保存期间用户可能已关闭再打开旧文件夹。只保留发起本次移出的那一个弹窗。
    const keepOpen=panel.open&&keepContent!==null&&body.contains(keepContent)
    if(!keepOpen)panel.close()
    remember()
    render(pushPage)
    const tile=focusFolder?$grid.querySelector('[data-folder="'+CSS.escape(focusFolder)+'"]'):null
    if(tile){
      tile.scrollIntoView({block:'nearest',inline:'nearest'})
      if(merge)merge.play(tile)
      else tile.classList.add('just-updated')
    }
    const savedRev=rev
    const notify=()=>toast(note,undo?null:()=>savedRev===rev?commit(prev,'已撤销',before,{undo:true,binding:previousBinding}):toast('内容已更新，无法撤销此前操作'),tile,dragged)
    // 背景里的撤销按钮在模态框打开时不可点击，等用户关掉文件夹再开始计时。
    pendingNotice=keepOpen?notify:null
    if(!pendingNotice)notify()
    sync?.postMessage(rev)
    return true
  }catch(e){fail(e)}finally{
    merge?.target.classList.remove('pending-merge')
    dragPages.restore()
    busy=false
    if(pendingRev>rev)refresh().catch(fail)
  }
}
// 导入的 128×128 PNG 可能已包含透明留白。只延伸矩形图片的纯色边框，
// 不更改原始图像，不替换自定义底色，也不把透明的文字标志涂成同色。
// 按图片内容复用测量结果。保存后网站对象会重建，用户换图时也不会沿用旧测量。
const logoStyles=new Map()
let logoChars=0
function logoStyle(key,img){
  if(logoStyles.has(key))return logoStyles.get(key)
  const style=measureLogo(img)
  if(key.length>256*1024)return style
  while(logoStyles.size>=192||logoChars+key.length>4*1024*1024){
    const oldest=logoStyles.keys().next().value
    logoChars-=oldest.length
    logoStyles.delete(oldest)
  }
  logoStyles.set(key,style)
  logoChars+=key.length
  return style
}
const probe=make('canvas')
probe.width=probe.height=64
const pixels=probe.getContext('2d',{willReadFrequently:true})
function measureLogo(img){
  if(!pixels||img.naturalWidth!==img.naturalHeight)return null
  pixels.clearRect(0,0,64,64)
  pixels.drawImage(img,0,0,64,64)
  const rgba=pixels.getImageData(0,0,64,64).data
  let left=64,top=64,right=-1,bottom=-1
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    if(rgba[(y*64+x)*4+3]<180)continue
    left=Math.min(left,x);right=Math.max(right,x)
    top=Math.min(top,y);bottom=Math.max(bottom,y)
  }
  const at=(x,y)=>(64*y+x)*4
  if(!left&&!top&&right===63&&bottom===63){
    // 方图自带极细的亮边时，圆周的四个切点会露白。仅在四边都符合时略放大。
    const sides=d=>[at(32,d),at(32,63-d),at(d,32),at(63-d,32)]
    const inside=sides(1)
    const rim=sides(0).every((p,i)=>rgba[p+3]>245&&rgba[inside[i]+3]>245&&
      [0,1,2].every(c=>rgba[p+c]-rgba[inside[i]+c]>64))
    // 额外留一个采样像素，避免缩成文件夹小图时再次混入亮边。
    return rim?{color:'#fff',zoom:64/60}:null
  }
  if(right-left<12||bottom-top<12)return null
  const edge=[]
  for(let x=left+1;x<right;x++)edge.push(at(x,top+1),at(x,bottom-1))
  for(let y=top+1;y<bottom;y++)edge.push(at(left+1,y),at(right-1,y))
  const median=k=>edge.map(i=>rgba[i+k]).sort((a,b)=>a-b)[edge.length>>1]
  const r=median(0),g=median(1),b=median(2)
  const delta=i=>Math.max(Math.abs(rgba[i]-r),Math.abs(rgba[i+1]-g),Math.abs(rgba[i+2]-b))
  const uniform=edge.filter(i=>rgba[i+3]>225&&delta(i)<24).length/edge.length
  const shortSide=Math.min(right-left+1,bottom-top+1)
  if(uniform<.70){
    // 边缘是渐变且中心有镂空时，保留镂空处的对比色，仅放大底图。
    const continuous=edge.filter(i=>rgba[i+3]>145&&delta(i)<65).length/edge.length
    if(continuous<.88||shortSide<44)return null
    return {color:'#fff',zoom:Math.min(1.5,68/shortSide)}
  }
  let radius=0
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
    const i=at(x,y)
    if(rgba[i+3]>175&&delta(i)>54)radius=Math.max(radius,Math.hypot(x-31.5,y-31.5))
  }
  if(!radius)return null
  const zoom=Math.min(1.34,64/shortSide,29/radius)
  return {color:'rgb('+r+','+g+','+b+')',zoom:Math.max(1,zoom)}
}
// 按字形可见边界对齐，避免小写字母和带下伸部的字母因基线位置偏下。
function initialGlyph(name){
  const letter=Array.from(name.trim())[0]||'·'
  if(!pixels)return letter
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg'),text=document.createElementNS(ns,'text')
  svg.setAttribute('viewBox','0 0 200 200')
  svg.classList.add('initial-glyph')
  svg.setAttribute('aria-hidden','true')
  text.style.font=pixels.font='110px "Segoe UI","Microsoft YaHei UI",sans-serif'
  pixels.textAlign='center'
  const m=pixels.measureText(letter)
  text.setAttribute('text-anchor','middle')
  text.setAttribute('x',100+(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2)
  text.setAttribute('y',100+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)
  text.textContent=letter
  svg.append(text)
  return svg
}
function disc(s){
  const face=make('span','disc-face')
  const el=make('span','disc'+(s.icon?' picture':''),face)
  if(s.bg)face.style.backgroundColor=s.bg
  const fallback=()=>{el.classList.remove('picture');face.replaceChildren(initialGlyph(s.name))}
  if(s.icon){
    const img=new Image()
    img.alt='';img.draggable=false
    if(!s.bg){
      const fit=style=>{
        if(!style)return
        face.style.backgroundColor=style.color
        if(style.zoom>1)img.style.transform='scale('+style.zoom+')'
      }
      const key=s.icon
      if(logoStyles.has(key))fit(logoStyles.get(key))
      else img.onload=()=>fit(logoStyle(key,img))
    }
    img.onerror=fallback;img.src=s.icon;face.append(img)
  }else fallback()
  return el
}
function link(url){
  const a=make('a')
  a.href=store.href(url)
  a.target=data.prefs.newTab?'_blank':'_self'
  a.rel='noopener noreferrer'
  return a
}
const menu=$('siteMenu')
function closeMenu(){
  if(menu.matches(':popover-open'))menu.hidePopover()
}
async function copyURL(url){
  try{await navigator.clipboard.writeText(url)}
  catch{
    const field=input(url,'',8192)
    field.readOnly=true
    show('复制网址',pair('请按 Ctrl+C 复制',field))
    field.select()
    return
  }
  const notice=panel.open&&body.querySelector('.folder-notice')
  if(!notice)return toast('网址已复制')
  notice.textContent='网址已复制'
  setTimeout(()=>{if(notice.textContent==='网址已复制')notice.textContent=''},1800)
}
function contextMenu(e,el,name,entries){
  e.preventDefault()
  if(drag||busy)return
  closeMenu()
  hideAppend()
  const adding=el===$('plus')
  const sizeMenu=el.classList.contains('large-sizes')
  menu.classList.toggle('size-menu',sizeMenu)
  menu.classList.toggle('add-menu',adding)
  menu.classList.toggle('page-menu',el.matches('#pages button,.page-edit'))
  const host=el.closest('dialog')||document.body
  if(menu.parentElement!==host)host.append(menu)
  menu.replaceChildren(...entries.map(entry=>{
    if(!entry)return make('hr')
    const [label,icon,run,disabled=false]=entry
    const btn=action(label,()=>{closeMenu();run()},icon==='trash'?'danger':'',icon)
    btn.setAttribute('role','menuitem')
    if(sizeMenu&&icon==='check')btn.setAttribute('aria-current','true')
    btn.tabIndex=-1
    btn.disabled=disabled
    return btn
  }))
  menu.setAttribute('aria-label',name)
  const rect=el.getBoundingClientRect()
  // 滚到图标后马上右键时，滚动事件可能比菜单晚到。只在图标移位后收起。
  const dismissOnMove=()=>{
    const now=el.getBoundingClientRect()
    if(now.left!==rect.left||now.top!==rect.top)closeMenu()
  }
  document.addEventListener('scroll',dismissOnMove,true)
  menu.onbeforetoggle=ev=>{
    if(ev.newState==='closed'){
      el.removeAttribute('aria-expanded')
      document.removeEventListener('scroll',dismissOnMove,true)
    }
  }
  el.setAttribute('aria-expanded','true')
  menu.showPopover()
  // 鼠标点击点就是菜单左上角。只有右侧、底部空间不足时才向内收。
  const keyboard=!e.clientX&&!e.clientY&&e.button!==2
  const x=keyboard?rect.left:e.clientX,y=keyboard?rect.bottom:e.clientY
  const left=Math.max(0,Math.min(x,innerWidth-menu.offsetWidth-(adding?8:0)))
  // 右侧空间不足向左收时，避开整排工具按钮，保留再次点击加号的空间。
  const top=adding&&left<x?rect.bottom+6:y
  menu.style.left=left+'px'
  menu.style.top=Math.max(0,Math.min(top,innerHeight-menu.offsetHeight))+'px'
  const buttons=[...menu.querySelectorAll('button:enabled')]
  menu.onkeydown=key=>{
    key.stopPropagation()
    if(key.key==='Escape'||key.key==='Tab'){
      if(key.key==='Escape')key.preventDefault()
      closeMenu()
      el.focus({preventScroll:true})
      return
    }
    const index=buttons.indexOf(document.activeElement),n=buttons.length
    const prev=(index+n-1)%n,after=(index+1)%n
    const next={ArrowUp:prev,ArrowDown:after,ArrowLeft:adding||sizeMenu?prev:null,ArrowRight:adding||sizeMenu?after:null,Home:0,End:n-1}[key.key]
    if(Number.isInteger(next)){
      key.preventDefault()
      buttons[next].focus()
    }
  }
  buttons[0].focus({preventScroll:true})
}
function removeShortcut(s,back,dragged=false){
  const href=store.href(s.url)
  const pinned=data.pages.some(page=>sites(page).some(item=>store.href(item.url)===href))
  const remove=()=>{
    const next=clone()
    const index=next.dock.findIndex(item=>item.id===s.id)
    if(index<0)return fail('这个快捷方式已移除。')
    next.dock.splice(index,1)
    commit(next,'已从底栏移除',current,{dragged})
  }
  // 直接存到底栏的网站未必有原图标。移除唯一入口前仍要确认。
  if(dragged&&pinned)return remove()
  const detail=pinned?'从底栏移除「'+s.name+'」？导览页上的网站会保留。':'「'+s.name+'」仅保存在底栏，确定移除这个网址吗？'
  confirmation('移除快捷方式',detail,remove,back,'确认移除')
}
function bindSiteMenu(el,s,from,source=null){
  el.setAttribute('aria-haspopup','menu')
  el.oncontextmenu=e=>contextMenu(e,el,s.name,[
    ['打开','open',()=>navigate(s.url)],
    ['复制网址','copy',()=>copyURL(s.url)],null,
    ['重命名','edit',()=>siteForm(s,from,source,'name')],
    ['更换 Logo','image',()=>siteForm(s,from,source,'logo')],
    ['设置','sliders',()=>siteForm(s,from,source)],
    ...(from===-1?[null,['从底栏移除','trash',()=>removeShortcut(s)]]:[])
  ])
}
function site(s,isDock=false){
  const edit=()=>siteForm(s,isDock?-1:current)
  const el=editing?action('',edit,''):link(s.url)
  el.dataset.id=s.id
  el.setAttribute('aria-label',s.name)
  el.append(disc(s))
  if(!isDock){
    el.className='site'
    el.append(make('span','caption',s.name))
  }
  el.draggable=true
  el.ondragstart=e=>beginDrag(e,isDock?'shortcut':'site',s.id)
  el.ondragend=endDrag
  bindSiteMenu(el,s,isDock?-1:current)
  return el
}
const folders=OrbitFolders({contextMenu,make,disc,link,glyph,action,mini,submit,input,show,showFolder,fail,toast,confirmation,
  closePanel,clone,commit,bindSiteMenu,uuid,bySlot,beginDrag,endDrag,
  maxPages:()=>store.pageLimit,
  getPages:()=>data.pages,pageIndex:()=>current})
const pageManager=OrbitPages({pageMenu,make,action,mini,glyph,disc,artURL,clone,commit,pageForm,
  getData:()=>data,getCurrent:()=>current,getDrag:()=>drag})
const widgets=OrbitWidgets({contextMenu,make,action,glyph,mini,submit,input,show,fail,confirmation,closePanel,clone,commit,
  uuid,store,getData:()=>data,getCurrent:()=>current,maxPages:()=>store.pageLimit,
  extras:OrbitExtras({make,action,show,input,store,toast,fail,getRev:()=>rev,onClose:fn=>{dispose=fn}})})
const dock=$('dock')
const tabsBar=$('pages'),rail=tabsBar.parentElement,appendPage=$('appendPage')
appendPage.append(glyph('plus'))
let addTimer
function hideAppend(){
  clearTimeout(addTimer)
  rail.classList.remove('show-add')
}
function canAppend(){
  return !appendPage.disabled&&!drag&&!busy&&!panel.open&&!menu.matches(':popover-open')&&!pageManager.sorting()
}
// 只响应末页右侧的一段，留出从页签到圆形按钮的移动路径。
rail.onpointermove=e=>{
  if(e.pointerType==='touch'||e.buttons||!canAppend())return
  clearTimeout(addTimer)
  const last=tabsBar.lastElementChild
  if(!last)return
  const tab=last.getBoundingClientRect()
  const end=tabsBar.getBoundingClientRect().right
  if(rail.classList.contains('show-add')){
    if(e.clientX<tab.left&&!e.target.closest('.page-append'))hideAppend()
    return
  }
  if(tab.right<=end+1&&e.clientX>=tab.right-Math.min(24,tab.width*.4)){
    addTimer=setTimeout(()=>{
      if(!canAppend()||!rail.matches(':hover'))return
      // 保持鼠标下的末页不动。托盘右侧没有余量时改从末页上方浮出。
      const room=innerWidth-rail.parentElement.getBoundingClientRect().right
      rail.classList.toggle('above',room<appendPage.offsetWidth+15)
      rail.classList.add('show-add')
    },75)
  }
}
rail.onpointerleave=()=>{
  clearTimeout(addTimer)
  addTimer=setTimeout(hideAppend,110)
}
tabsBar.onpointerdown=()=>clearTimeout(addTimer)
appendPage.onclick=()=>{
  if(canAppend())insertPageAfter(data.pages.length-1)
}
const dragPages=OrbitDragPages({deck,tabs:tabsBar,make,fillGrid,selectTab,reduced:staticWallpaper,drop:to=>placeDrag(to)})
dock.setAttribute('role','group')
dock.setAttribute('aria-label','底栏快捷方式')
function dockIssue(items,href,replacing=false){
  if(items.some(item=>store.href(item.url)===href))return '这个网站已在底栏。'
  if(!replacing&&items.length>=store.dockLimit)return '底栏最多放 '+store.dockLimit+' 个快捷方式，请先移除一个。'
  return ''
}
// 预览和保存使用同一个空位。移除快捷方式后，空位可能在两个图标之间。
function dockSource(){
  return data.pages[drag.from].items.find(s=>s.id===drag.id)
}
function clearDockPreview(){
  dock.classList.remove('dock-over')
  if(!drag?.preview)return
  drag.preview.remove()
  drag.preview=null
  dock.scrollLeft=drag.dockScroll
}
dock.ondragenter=dock.ondragover=e=>{
  if(drag?.kind!=='site')return
  e.preventDefault()
  e.dataTransfer.dropEffect='copy'
  if(drag.preview)return
  const source=dockSource()
  if(!source||dockIssue(data.dock,store.href(source.url)))return
  const slot=store.free({items:data.dock})
  const index=data.dock.filter(item=>item.slot<slot).length
  drag.dockScroll=dock.scrollLeft
  drag.preview=make('span','dock-preview',disc(source))
  drag.preview.setAttribute('aria-hidden','true')
  dock.classList.add('dock-over')
  dock.insertBefore(drag.preview,dock.children[index]||null)
  drag.preview.scrollIntoView({block:'nearest',inline:'nearest'})
}
dock.ondragleave=e=>{
  if(!dock.contains(e.relatedTarget))clearDockPreview()
}
dock.ondrop=async e=>{
  if(drag?.kind!=='site')return
  e.preventDefault()
  const source=dockSource()
  endDrag()
  if(!source)return
  const error=dockIssue(data.dock,store.href(source.url))
  if(error)return toast(error)
  const next=clone()
  const item={...source,id:uuid(),slot:store.free({items:next.dock})}
  next.dock.push(item)
  next.dock.sort(bySlot)
  if(await commit(next,'已添加到底栏',current,{dragged:true})){
    const shortcut=dock.children[next.dock.indexOf(item)]
    shortcut.scrollIntoView({block:'nearest',inline:'nearest'})
    shortcut.classList.add('just-pinned')
  }
}
dock.onwheel=e=>{
  if(e.ctrlKey||e.metaKey||e.deltaX||dock.scrollWidth<=dock.clientWidth)return
  dock.scrollLeft+=e.deltaY
  e.preventDefault()
}
// 先于网格和页签处理底栏拖动。只在页面内收到有效 drop 才移除，Esc 和拖出窗口均取消。
function dragShortcut(e){
  if(drag?.kind!=='shortcut')return
  e.stopPropagation()
  e.preventDefault()
  const {clientX:x,clientY:y}=e,rect=dock.getBoundingClientRect()
  const outside=x<rect.left-10||x>rect.right+10||y<rect.top-10||y>rect.bottom+10
  const release=outside&&x>=0&&x<innerWidth&&y>=0&&y<innerHeight&&
    !e.target.closest('input,textarea,select,dialog,#siteMenu')
  if(e.type==='dragover'){
    dock.classList.toggle('dock-unpin',release)
    e.dataTransfer.dropEffect=release?'move':'none'
    return
  }
  const shortcut=data.dock.find(s=>s.id===drag.id)
  endDrag()
  if(release&&shortcut)removeShortcut(shortcut,null,true)
}
document.addEventListener('dragover',dragShortcut,true)
document.addEventListener('drop',dragShortcut,true)
function beginDrag(e,kind,id,folder=null){
  if(busy||drag||pageManager.sorting()){e.preventDefault();return}
  finishTurn()
  OrbitMerge.cancel()
  hideAppend()
  drag={kind,id,el:e.currentTarget,from:current}
  if(kind==='shortcut'||kind==='member'){
    closeMenu()
    e.dataTransfer.clearData()
    if(kind==='shortcut')drag.el.classList.add('unpinning')
  }
  e.dataTransfer.effectAllowed=kind==='site'?'copyMove':'move'
  e.dataTransfer.setData('application/x-orbit',kind)
  if(kind==='site'){
    dock.classList.add('dock-ready')
    dock.classList.toggle('dock-full',data.dock.length>=store.dockLimit)
  }
  const disc=(kind==='site'||kind==='shortcut'||kind==='member')&&drag.el.querySelector('.disc')
  if(disc)e.dataTransfer.setDragImage(disc,disc.offsetWidth/2,disc.offsetHeight/2)
  if(kind==='member'){
    drag.folder=folder
    dragPages.start(current,memberDrag)
    return
  }
  if(kind!=='shortcut'){
    const item=data.pages[current][dragList(kind)].find(x=>x.id===id)
    drag.frame=store.frameOf(item)
    if(kind==='widget'){
      drag.widget=item
      const tile=drag.el.closest('.slot').querySelector('.widget-tile')
      e.dataTransfer.setDragImage(tile,tile.offsetWidth/2,tile.offsetHeight/2)
    }
    $grid.classList.add('dragging')
    dragPages.start(current)
  }
}
// 弹窗内松手不移出。越过弹窗边界才解除模态，保留源节点供原生拖动结束或取消。
function memberDrag(e,shown){
  if(drag?.kind!=='member')return
  e.preventDefault()
  e.stopPropagation()
  e.dataTransfer.dropEffect='none'
  const {clientX:x,clientY:y}=e
  if(panel.open){
    const r=panel.getBoundingClientRect()
    if(x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom)return
    closePanel()
    $grid.classList.add('dragging')
  }
  const el=document.elementFromPoint(x,y)
  const tab=el?.closest('#pages button')
  const index=tab?Array.prototype.indexOf.call(tabsBar.children,tab):shown
  const cell=el?.closest('.slot')
  const preferred=cell?Number(cell.dataset.slot):undefined
  const {from,folder,id}=drag
  const cancel=!tab&&(!deck.contains(el)||(index===from&&preferred===folder.slot))
  if(cancel){
    drag.target?.classList.remove('member-landing')
    delete deck.dataset.release
    return
  }
  const {to,slot}=store.releaseTarget(data.pages,index,preferred,folder)
  const create=to===data.pages.length
  const blocked=create&&pageLimitReached()
  if(!blocked)e.dataTransfer.dropEffect='move'
  if(e.type==='drop'){
    try{folders.dropMember(from,folder,id,index,preferred)}finally{endDrag()}
    return
  }
  const target=to===shown?deck.querySelector('#grid [data-slot="'+slot+'"]'):tabsBar.children[to]
  if(drag.target!==target){
    drag.target?.classList.remove('member-landing')
    drag.target=target
  }
  target?.classList.add('member-landing')
  // 窄窗原页会收起空格，强行显示落点会把鼠标下的文件夹挤走。
  if(create)deck.dataset.release=blocked?'请先腾出空位':'松手放入新页面'
  else if(to===from&&shown===from&&matchMedia('(max-width:950px)').matches)deck.dataset.release='松手移到本页'
  else delete deck.dataset.release
}
function dragList(kind){return {site:'items',folder:'folders',widget:'widgets'}[kind]}
function endDrag(){
  if(!drag)return
  drag.target?.classList.remove('member-landing')
  delete deck.dataset.release
  if(drag.kind==='shortcut')drag.el.classList.remove('unpinning')
  dragPages.stop()
  if(!busy)dragPages.restore()
  clearDockPreview()
  drag=null
  dock.classList.remove('dock-ready','dock-full','dock-unpin')
  $grid.classList.remove('dragging')
  clearLanding()
  refresh().catch(fail)
}
const footprint=make('div','drop-layout')
footprint.setAttribute('aria-hidden','true')
function clearLanding(){
  footprint.remove()
  document.querySelectorAll('.over,.drop-cell,.drop-blocked').forEach(n=>{
    n.classList.remove('over','group-drop','swap-drop','drop-cell','drop-blocked')
  })
}
function landing(to,slot){
  const dest=data.pages[to]
  if(slot==null)return store.free(dest,drag.frame)
  if(to===drag.from&&drag.widget)return store.moveStart(dest,drag.widget,slot)
  return store.resizeStart(dest,{slot},drag.frame)
}
function showFootprint(grid,to,start){
  if(footprint.parentElement===grid&&Number(footprint.dataset.start)===start)return
  const {cols,rows}=drag.frame
  const mark=make('div','drop-footprint')
  footprint.dataset.start=start
  footprint.replaceChildren()
  if(!matchMedia('(max-width:950px)').matches){
    mark.style.gridColumn=(start%12+1)+' / span '+cols
    mark.style.gridRow=(Math.floor(start/12)+1)+' / span '+rows
    footprint.append(mark)
  }else{
    // 窄屏松手后空格会收起。用同一个 CSS 网格预排落点之前的内容，不复制图片和事件。
    const page=data.pages[to],source=drag.widget
    const before=[]
    for(const item of [...page.items,...(page.folders||[]),...page.widgets]){
      if(item===source)continue
      const slot=item.slot===start?source.slot:item.slot
      if(slot<start)before.push({slot,frame:store.frameOf(item)})
    }
    for(const item of [...before.sort(bySlot),{frame:drag.frame,mark}]){
      const cell=item.mark||make('i')
      cell.style.gridColumn='span min('+item.frame.cols+', var(--cols))'
      cell.style.gridRow='span '+item.frame.rows
      footprint.append(cell)
    }
  }
  grid.append(footprint)
}
function placeDrag(to,slot,mode,el,e){
  if(!drag||drag.kind==='shortcut')return
  const {from,kind,id}=drag
  try{
    if(slot==null&&to===from)return
    const next=clone(),src=next.pages[from],dest=next.pages[to]
    const key=dragList(kind),item=src[key].find(x=>x.id===id)
    if(!item)return
    if(mode==='group-drop'||mode==='folder-drop'){
      const target=mode==='group-drop'?el.querySelector('.site'):el
      const merge=OrbitMerge.capture(drag.el,target,e)
      src.items=src.items.filter(x=>x!==item)
      if(mode==='folder-drop')return folders.receive(next,to,item,el.dataset.folder,merge)
      return folders.group(next,to,item,dest.items.find(x=>x.slot===slot),merge)
    }
    if(to===from&&drag.widget){
      slot=landing(to,slot)
      if(slot<0)return toast('这里放不下，请换个空位')
    }
    if(to!==from){
      const vacant=landing(to,slot)
      if(vacant<0)return toast(slot==null?'目标页空间不足，请先腾出空位':'这里放不下，请换个空位')
      src[key]=src[key].filter(x=>x!==item)
      item.slot=vacant
      ;(dest[key]??=[]).push(item)
    }else{
      if(item.slot===slot)return
      const target=src.items.find(x=>x.slot===slot)||src.folders?.find(x=>x.slot===slot)||src.widgets.find(x=>x.slot===slot)
      if(target)target.slot=item.slot
      item.slot=slot
    }
    for(const list of [dest.items,dest.folders,dest.widgets])list?.sort(bySlot)
    const saved=commit(next,'已移动'+(kind==='folder'?'文件夹':'')+'「'+item.name+'」',to,{focusFolder:kind==='folder'?id:null})
    if(from!==to&&kind!=='folder')saved.then(ok=>{
      if(!ok)return
      const cell=$grid.querySelector('[data-slot="'+item.slot+'"]')
      cell?.scrollIntoView({block:'nearest',inline:'nearest'})
      if(!staticWallpaper.matches)cell?.animate([
        {scale:'.94',opacity:.68},{scale:'1',opacity:1}
      ],{duration:270,easing:'ease-out'})
    })
  }finally{endDrag()}
}
function dropOn(el,to,slot){
  const site=el.querySelector('.site[data-id]')
  const folder=el.matches('.folder-tile,.folder-shell')
  function intent(e){
    if(drag.kind!=='site'||drag.id===site?.dataset.id||(!site&&!folder))return ''
    const swap=to===drag.from?'swap-drop':''
    if(editing||e.shiftKey)return swap
    if(folder)return 'folder-drop'
    const face=site.querySelector('.disc'),box=site.getBoundingClientRect()
    // 以未缩放的圆心判定，悬停预览缩小时落区不会随之抖动。
    const dx=e.clientX-box.left-face.offsetLeft-face.offsetWidth/2
    const dy=e.clientY-box.top-face.offsetTop-face.offsetHeight/2
    return Math.hypot(dx,dy)<face.offsetWidth*.44?'group-drop':swap
  }
  el.ondragover=e=>{
    if(!drag)return
    e.preventDefault();e.dataTransfer.dropEffect='move'
    if(slot!=null&&drag.widget){
      const start=landing(to,slot)
      el.classList.toggle('drop-blocked',start<0)
      if(start<0)footprint.remove()
      else showFootprint(el.parentElement,to,start)
      return
    }
    el.classList.add('over')
    const mode=intent(e)
    el.classList.toggle('group-drop',mode==='group-drop')
    el.classList.toggle('swap-drop',mode==='swap-drop')
    if(to!==drag.from){
      const start=mode?null:landing(to,slot)
      el.classList.toggle('drop-blocked',start===-1)
      if(slot!=null)el.classList.toggle('drop-cell',start!=null&&start>=0)
    }
  }
  el.ondragleave=e=>{
    if(el.contains(e.relatedTarget))return
    el.classList.remove('over','group-drop','swap-drop','drop-blocked','drop-cell')
    if(drag?.widget&&slot!=null&&!e.relatedTarget?.closest?.('.slot')?.ondragover)footprint.remove()
  }
  el.ondrop=e=>{
    if(!drag)return
    e.preventDefault()
    placeDrag(to,slot,intent(e),el,e)
  }
}
function widget(w){
  if(w.span===4){
    const q=make('input');q.placeholder='输入问题';q.maxLength=8000;q.required=true
    q.setAttribute('aria-label','AI 提问')
    const go=action('',null,'','send');go.type='submit';go.title='提问';go.setAttribute('aria-label','提问')
    const form=make('form','ask',q,go)
    form.onsubmit=e=>{e.preventDefault();askAI(q.value.trim())}
    return make('div','slot wide',make('strong','',glyph('ai'),w.name),make('small','',aiHint()),form)
  }
  const a=link('https://scholar.google.com/')
  a.className='site';a.setAttribute('aria-label',w.name+' · 打开 Google 学术搜索')
  a.append(make('span','disc',make('span','disc-face',glyph('paper'))),make('span','caption','学术搜索'))
  return make('div','slot',a)
}
function fillGrid(index=current,grid=$grid){
  const p=data.pages[index], fragment=document.createDocumentFragment()
  grid.classList.toggle('editing',editing)
  grid.setAttribute('aria-label',pageLabel(p,index))
  const taken=new Set()
  for(let i=0;i<72;i++){
    if(taken.has(i))continue
    const folder=p.folders?.find(f=>f.slot===i)
    if(folder){
      const tile=folders.tile(folder,editing)
      const cell=editing?make('div','slot folder-shell',tile,
        removeButton('解散文件夹 '+folder.name,()=>folders.dissolve(folder,closePanel))):tile
      if(editing)cell.dataset.slot=i
      dropOn(cell,index,i)
      fragment.append(cell)
      continue
    }
    const w=p.widgets.find(w=>w.slot===i)
    if(w){
      const cell=w.kind?widgets.tile(w,editing):widget(w)
      if(editing)cell.append(removeButton('删除小组件 '+w.name,()=>widgets.remove(w,closePanel)))
      if(w.kind){
        for(const handle of cell.querySelectorAll('.widget-move,.widget-tile[draggable=true]')){
          handle.ondragstart=e=>beginDrag(e,'widget',w.id)
          handle.ondragend=endDrag
        }
        dropOn(cell,index,i)
      }
      const frame=store.frameOf(w)
      if(frame.cols>1||frame.rows>1){
        // 保留备份的 12 列坐标，窄窗口只压缩显示宽度。
        cell.style.gridColumn='span min('+frame.cols+', var(--cols, 12))';cell.style.gridRow='span '+frame.rows
        store.frameSlots(i,frame).forEach(n=>taken.add(n))
      }
      fragment.append(cell);continue
    }
    const cell=make('div','slot')
    const s=p.items.find(x=>x.slot===i)
    cell.dataset.slot=i
    if(s){
      cell.append(site(s))
      if(editing)cell.append(removeButton('删除网站 '+s.name,()=>removeSite(s,index)))
    }
    dropOn(cell,index,i)
    fragment.append(cell)
  }
  grid.replaceChildren(fragment)
}
let tabsOverflow=true
function selectTab(smooth=false){
  OrbitClock.update()
  tabsBar.querySelector('[aria-current]')?.removeAttribute('aria-current')
  tabsBar.children[current].setAttribute('aria-current','page')
  if(!smooth||tabsOverflow)revealTab(smooth)
}
function revealTab(smooth=false){
  tabsOverflow=tabsBar.scrollWidth>tabsBar.clientWidth
  if(!tabsOverflow)return
  const active=tabsBar.children[current]
  if(!active)return
  const box=tabsBar.getBoundingClientRect(),tab=active.getBoundingClientRect()
  const delta=Math.min(0,tab.left-box.left-6)||Math.max(0,tab.right-box.right+6)
  // 快速反向翻页时也要停止上一次尚未完成的滚动。
  tabsBar.scrollTo({left:tabsBar.scrollLeft+delta,behavior:smooth&&!staticWallpaper.matches?'smooth':'instant'})
}
function finishTurn(){
  if(!turning)return
  for(const a of turning){
    const sheet=a.effect.target
    a.cancel()
    if(sheet.inert)sheet.remove()
  }
  turning=null
}
function startTurn(out,into,style,direction){
  const pair=OrbitTurn(out,into,style,direction)
  turning=pair
  pair[0].onfinish=()=>{if(turning===pair)finishTurn()}
}
function renderGrid(pushPage=false){
  hideAppend()
  appendPage.disabled=pageLimitReached()
  const home=data.pages[0]
  $('welcome').hidden=editing||data.pages.length!==1||!!(home.items.length||home.folders?.length||home.widgets.length||data.dock.length)
  dragPages.restore()
  closeMenu()
  OrbitMerge.cancel()
  // 布局、编辑状态或数据改变时丢弃旧页，避免重用过期的链接和事件。
  finishTurn()
  sheets.clear()
  const push=pushPage&&!staticWallpaper.matches
  const oldTabs=push?[...$('pages').children,$('dock')].map(el=>el.getBoundingClientRect().left):[]
  for(const a of $('dock').getAnimations())a.cancel()
  const previous=$('stage')
  let active=previous
  if(push){
    previous.inert=true
    previous.removeAttribute('id')
    $grid.removeAttribute('id')
    $grid=make('div','page-grid')
    $grid.id='grid'
    active=make('div','page',$grid)
    active.id='stage'
    deck.append(active)
  }
  sheets.set(current,active)
  fillGrid()
  $('addWidget').hidden=!editing
  $('arrange').setAttribute('aria-label',editing?'完成整理':'整理图标')
  $('arrange').setAttribute('aria-pressed',editing)
  $('arrange').replaceChildren(glyph(editing?'check':'edit'))
  $('arrange').title=editing?'完成整理':'整理图标'
  const tabs=data.pages.map((p,i)=>{
    const b=action('',()=>switchTo(i),'',p.icon.slice(6))
    b.append(make('span','',p.name))
    b.title=p.name
    b.setAttribute('aria-label',pageLabel(p,i))
    b.setAttribute('aria-haspopup','menu')
    b.oncontextmenu=e=>pageMenu(e,i,b)
    dropOn(b,i)
    return b
  })
  $('pages').replaceChildren(...tabs)
  pageManager.bindTabs($('pages'))
  dock.replaceChildren(...data.dock.map(s=>{
    const tile=site(s,true)
    return editing?make('div','dock-entry',tile,removeButton('移除快捷方式 '+s.name,()=>removeShortcut(s))):tile
  }))
  selectTab()
  if(push){
    startTurn(previous,active,'slide',1)
    // 排除刚插入的页签，让两侧原有页签从各自的旧位置平滑移开。
    const shifted=[...tabs.filter((_,i)=>i!==current),$('dock')]
    const offsets=shifted.map((el,i)=>oldTabs[i]-el.getBoundingClientRect().left)
    shifted.forEach((el,i)=>{
      const dx=offsets[i]
      if(Math.abs(dx)>.5&&Math.abs(dx)<180)
        el.animate([{transform:'translateX('+dx+'px)'},{transform:'translateX(0)'}],
          {duration:340,easing:'cubic-bezier(.22,1,.36,1)'})
    })
  }
}
function switchTo(i){
  if(busy||drag||$grid.querySelector('.adjusting'))return
  closeMenu()
  const n=data.pages.length
  const next=(i+n)%n
  if(next===current)return
  hideAppend()
  OrbitMerge.cancel()
  closeResults();query.value=''
  const previous=$('stage'), cached=sheets.get(next)
  const incoming=cached||make('div','page',make('div','page-grid'))
  const forward=i>current
  const reverse=turning?.some(a=>a.effect.target===incoming)
  if(!reverse)finishTurn()
  incoming.inert=false
  previous.removeAttribute('id')
  $grid.removeAttribute('id')
  previous.inert=true
  current=next
  incoming.id='stage'
  $grid=incoming.firstElementChild
  $grid.id='grid'
  if(!cached)fillGrid()
  if(!incoming.isConnected){
    deck.append(incoming)
    if(cached&&incoming.dataset.scrolled)incoming.scrollTop=0
  }
  if(staticWallpaper.matches)previous.remove()
  else if(reverse)turning.forEach(a=>a.reverse())
  else startTurn(previous,incoming,data.prefs.transition,forward?1:-1)
  sheets.delete(next)
  sheets.set(next,incoming)
  if(sheets.size>5)sheets.delete(sheets.keys().next().value)
  remember()
  selectTab(true)
}
function wallpaper(){
  const still=$('still'),pref=data.prefs
  const transparency=pref.transparency||0
  $('scenery').style.opacity=1-transparency/100
  const blur=pref.blur||0
  $('scenery').style.filter=blur?'blur('+blur+'px)':''
  $('scenery').style.inset=blur?(-2*blur)+'px':''
  still.hidden=pref.wall==='plain'||transparency===100
  if(still.hidden){
    still.removeAttribute('srcset')
    still.removeAttribute('src')
  }else{
    const src=pref.wall==='custom'?pref.photo:artURL(pref.wall)
    if(still.getAttribute('src')!==src){
      // object-fit: cover 在竖窗中按高度裁切。由 Chrome 按物理像素选择清晰度。
      const base=scenePhotos[pref.wall]||pref.wall
      if(Object.hasOwn(walls.photo,base)&&base!=='still'){
        still.sizes=base==='woods'?'max(100vw, 100vh * 16 / 9)':'max(100vw, 151vh)'
        still.srcset='wallpapers/medium/'+base+'.webp 1920w, '+src+' 3840w'
      }else still.removeAttribute('srcset')
      still.src=src
    }
  }
  const animate=!staticWallpaper.matches&&!document.hidden&&transparency<100
  const effect=animate&&liveWall(pref.wall)&&pref.wall!=='motion'?pref.wall:''
  const note=body.querySelector('.motion-note')
  if(note)note.hidden=!staticWallpaper.matches||!liveWall(pref.wall)
  $('effects').hidden=!effect
  if(effect)playScene??=OrbitMotion($('effects'))
  playScene?.(effect)
  still.classList.toggle('earth-drift',animate&&pref.wall==='motion')
}
function render(pushPage=false){
  wallpaper()
  renderGrid(pushPage)
  renderProvider()
  closeResults()
}
function renderProvider(){
  const engine=engines[data.prefs.engine]
  $('provider').replaceChildren(make('span','engine',engine[0]),glyph('down'))
  $('provider').title=engine+' · 切换搜索引擎'
}


function closeResults(){
  highlight=-1
  results.hidden=true
  results.replaceChildren()
}
function navigate(url){
  try{link(url).click()}catch{toast(url.length>8192?'链接过长，请缩短提问或搜索内容。':'无法打开此网址，请检查后重试。')}
}
function aiHint(){
  const key=data.prefs.ai
  return key==='chatgpt'?'提交后在 ChatGPT 中打开问题':'复制问题并打开 '+aiNames[key]+'，请粘贴发送'
}
function askAI(q){
  if(!q)return
  const ai=data.prefs.ai
  if(ai==='chatgpt')navigate('https://chatgpt.com/?q='+encodeURIComponent(q))
  else{
    navigator.clipboard?.writeText(q).catch(()=>toast('未能复制，请手动复制问题'))
    navigate(ai==='gemini'?'https://gemini.google.com/app':'https://chat.deepseek.com/')
  }
  closeResults()
}
function webSearch(q){
  if(!q)return
  if(/^[?？]/.test(q))return askAI(q.slice(1).trim())
  let url=engineURL[data.prefs.engine]+encodeURIComponent(q)
  if(/^(?:[a-z][\w+.-]*:\/\/|https?:|[^\s/]+:[^\s/]*@)/i.test(q)||/^(?:localhost|[^\s/?#]+\.[^\s/?#]+)(?::\d+)?(?:[/?#].*)?$/i.test(q)){
    try{url=store.href(q)}catch(e){closeResults();return fail(e)}
  }
  closeResults()
  navigate(url)
}
function localResults(){
  closeResults()
  const q=query.value.trim(), key=q.toLowerCase()
  if(!q)return
  const ai=/^[?？]/.test(q)
  const first=action(ai?aiHint():'用 '+engines[data.prefs.engine]+' 搜索或打开网址',()=>webSearch(q),'',ai?'ai':'search')
  first.append(make('small','','Enter'))
  results.append(first)
  if(!ai){
    function matches(items,location){
      for(const s of items){
        if(results.childElementCount>=9)break
        if(!(s.name+' '+s.url).toLowerCase().includes(key))continue
        const a=link(s.url)
        a.append(disc(s),make('span','resultname',s.name),make('small','',location))
        a.onclick=closeResults
        results.append(a)
      }
    }
    data.pages.forEach((p,i)=>{
      const label=pageLabel(p,i)
      matches(p.items,label)
      for(const f of p.folders||[])matches(f.items,label+' / '+f.name)
    })
    matches(data.dock,'底栏')
  }
  results.hidden=false
}
function chooseEngine(){
  if(!results.hidden&&results.dataset.mode==='engines'){closeResults();return}
  closeResults()
  results.dataset.mode='engines'
  for(const [k,name] of Object.entries(engines)){
    const b=action(name,()=>{
      closeResults()
      const next=clone();next.prefs.engine=k
      commit(next,'搜索引擎已切换到 '+name).then(()=>query.focus())
    },'',data.prefs.engine===k?'check':'search')
    results.append(b)
  }
  results.hidden=false
}
let dispose=()=>{}
function show(title,...nodes){
  closeMenu()
  dispose()
  dispose=()=>{}
  closeResults()
  $('error').hidden=true
  $('panel-title').textContent=title
  $('message').hidden=true
  body.replaceChildren(...nodes)
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
}
function showFolder(title,content,controls,onKey){
  show(title,content)
  $('panel-top').append(controls)
  panel.addEventListener('keydown',onKey)
  dispose=()=>{
    controls.remove()
    panel.removeEventListener('keydown',onKey)
  }
  return $('panel-title')
}
function closePanel(){
  flushPreferences()
  panel.close()
}
function pair(label,field,cls=''){return make('label',cls,label,field)}
function input(value,placeholder,max,required=false){
  const el=make('input')
  el.value=value;el.placeholder=placeholder;el.maxLength=max
  el.autocomplete='off';el.required=required
  return el
}
function select(entries,val){
  const el=make('select')
  for(const [v,k] of Object.entries(entries))el.add(new Option(k,v))
  el.value=val
  return el
}
function submit(text='保存'){
  const btn=action(text,null,'action primary')
  btn.type='submit'
  return btn
}
function confirmation(title,text,proceed,back,yes='确认删除'){
  show(title,make('p','',text),make('div','actions',action('取消',back||closePanel),action(yes,proceed,'action warn')))
}
function chooseFile(accept,handle){
  const field=make('input')
  field.type='file';field.accept=accept
  field.onchange=async()=>{
    if(!field.files.length)return
    try{await handle(field.files[0])}catch(e){fail(e)}
  }
  field.click()
}
function nextPageName(){
  const names=new Set(data.pages.map(p=>p.name))
  let number=data.pages.length+1
  while(names.has('新页面 '+number))number++
  return '新页面 '+number
}
function sameLogo(a,b){
  return a.icon===b.icon&&a.bg===b.bg
}
// 固定时复制了网站。只有网址一一对应时，才可以在两个入口间同步图片。
function logoPartner(layout,site){
  const href=store.href(site.url)
  const matches=s=>store.href(s.url)===href
  const pinned=layout.dock.filter(matches)
  if(pinned.length!==1)return null
  const entries=layout.pages.flatMap(sites).filter(matches)
  if(entries.length!==1)return null
  if(pinned[0].id===site.id)return entries[0]
  return entries[0].id===site.id?pinned[0]:null
}
function removeOriginal(lot,original){
  const index=lot?.items.findIndex(s=>s.id===original.id)
  if(index==null||index<0){
    fail('这个网站的位置已改变，请重新打开后再试。')
    return false
  }
  lot.items.splice(index,1)
  return true
}
function removeSite(original,from,source=null,back=closePanel){
  const label=pageLabel(data.pages[from],from)+(source?' / '+source.name:'')
  confirmation('删除网站','从「'+label+'」移除「'+original.name+'」？',()=>{
    const next=clone(),page=next.pages[from]
    const lot=source?page.folders?.find(f=>f.id===source.id):page
    if(!removeOriginal(lot,original))return
    if(source)store.afterMemberRemoved(page,lot)
    commit(next,'已删除网站',current,{focusFolder:source?.id})
  },back)
}
function siteForm(original=null,from=current,source=null,section='all'){
  const isEdit=!!original
  const addr=input(original?.url||'','例如 example.com',8192,true)
  addr.name='url';addr.spellcheck=false
  const name=input(original?.name||'','留空使用域名',512)
  name.name='name'
  const locations=new Map(),dest=make('select')
  dest.name='page'
  const initial=source?'folder:'+source.id:String(from)
  function addOption(key,label,page,full,id=null){
    const disabled=full&&!(isEdit&&initial===key)
    const op=new Option(label+(disabled?'（已满）':''),key)
    op.disabled=disabled
    dest.add(op)
    locations.set(key,{label,page,id})
  }
  data.pages.forEach((p,i)=>addOption(String(i),pageLabel(p,i),i,store.free(p)<0))
  // 只在可见导览页中向后查找。新页等到网站保存时一起写入，取消不产生空页。
  let target=initial,newName
  if(!isEdit){
    let index=from
    while(index<data.pages.length&&dest.options[index].disabled)index++
    if(index<data.pages.length)target=String(index)
    else if(data.pages.length<store.pageLimit){
      target='new'
      newName=nextPageName()
      addOption(target,'新建「'+newName+'」',index,false)
    }else{
      target=''
      const limit=new Option('已达页数上限，请手动选择位置','')
      limit.disabled=true
      dest.add(limit)
    }
  }
  addOption('-1','底栏',-1,data.dock.length>=store.dockLimit)
  data.pages.forEach((p,i)=>{
    for(const f of p.folders||[])addOption('folder:'+f.id,pageLabel(p,i)+' / '+f.name,i,f.items.length>=500,f.id)
  })
  function location(next,key){
    const {page,id}=locations.get(key)
    if(page<0)return {items:next.dock}
    const p=next.pages[page]
    return id?p?.folders?.find(f=>f.id===id):p
  }
  dest.value=target
  const info=make('small')
  info.id='icon-status'
  const sample=make('div','sample')
  const getLogo=action('从网站获取图标',requestLogo,'action')
  getLogo.id='fetch-icon';getLogo.hidden=true
  const save=submit()
  const logoOnly=section==='logo'
  const partner=logoOnly?logoPartner(data,original):null
  const syncLogo=make('input')
  if(partner){
    syncLogo.type='checkbox'
    syncLogo.id='sync-logo'
    syncLogo.checked=sameLogo(original,partner)
    syncLogo.onchange=updateSave
  }
  dest.onchange=updateSave
  const form=make('form')
  const actions=make('div','actions')
  if(isEdit&&section==='all'&&from===-1)actions.append(action('从底栏移除',()=>removeShortcut(original,()=>siteForm(original,from)),'action warn'))
  else if(isEdit&&section==='all')actions.append(action('删除',()=>{
    removeSite(original,from,source,()=>siteForm(original,from,source))
  },'action warn'))
  actions.append(action('取消',source?()=>folders.open(source):closePanel),save)
  if(section==='name'){
    name.required=true
    form.className='rename-site'
    form.append(pair('网站名称',name),actions)
    show('重命名',form)
  }else if(section==='logo'){
    form.className='logo-site'
    info.setAttribute('role','status')
    form.append(sample,info,getLogo)
    if(partner)form.append(make('label','option sync-logo',from===-1?'同步更新导览页图标':'同步更新底栏快捷方式',syncLogo))
    form.append(actions)
    show('更换 Logo',form)
  }else{
    form.append(pair('网址',addr),pair('网站名称',name),pair('保存位置',dest),sample,info,getLogo,actions)
    show(isEdit?'编辑网站':'添加网站',form)
  }
  let icon=original?.icon||'',bg=original?.bg||'',origin=original?.origin||'letter',logo=original?.logo||''
  let pending=null,timer,version=0,mode='ready',requested='',saving=false
  function normalized(){try{return store.href(addr.value)}catch{return ''}}
  function fallbackName(){const url=normalized();return url?new URL(url).hostname.replace(/^www\./,''):''}
  function view(message){
    const pic=disc({icon,bg,name:name.value.trim()||fallbackName()||'+'})
    pic.id='sample-icon'
    const upload=action('上传图片',()=>chooseFile('image/png,image/jpeg,image/webp,.ico',async file=>{
      if(!form.isConnected)return
      cancelPending()
      const token=++version
      state('loading','正在处理图片…')
      try{
        const result=await OrbitLogo.raster(file)
        if(token!==version)return
        use(result,'upload','已选用本地图片')
      }catch(e){if(token===version)state('ready',e.message)}
    }))
    let preview=pic
    if(logoOnly){
      const before=make('div','logo-choice',disc(original),make('small','','当前'))
      const after=make('div','logo-choice',pic,make('small','','新图标'))
      preview=make('div','logo-compare',before,glyph('next'),after)
    }
    sample.replaceChildren(preview,upload,action('文字图标',()=>{cancelPending();use('','text','使用名称的第一个字')}))
    if(original&&globalThis.chrome?.runtime?.id)
      sample.append(action('重新获取',()=>reset(true)))
    if(message!==undefined)info.textContent=message
  }
  function cancelPending(){
    version++
    clearTimeout(timer)
    pending?.abort()
    pending=null
  }
  function updateSave(){
    const unchanged=logoOnly&&sameLogo(original,{icon,bg})&&
      !(partner&&syncLogo.checked&&!sameLogo(partner,{icon,bg}))
    save.disabled=saving||mode==='loading'||!dest.value||unchanged
  }
  function state(next,msg){
    mode=next
    updateSave()
    info.textContent=msg
    getLogo.hidden=!['miss','upgrade'].includes(next)||!requested||!globalThis.chrome?.permissions?.request
    if(!getLogo.hidden)getLogo.textContent='授权从 '+new URL(requested).hostname+' 查找高清图标'
  }
  function use(value,kind,msg,next='ready'){
    icon=value;bg='';origin=kind;logo=''
    const unchanged=logoOnly&&sameLogo(original,{icon,bg})
    state(next,unchanged?'和当前图标相同。请换张图片或选择其他方式。':msg)
    view()
  }
  function reset(retry=false){
    cancelPending()
    requested=normalized()
    if(original&&addr.value.trim()===original.url.trim()&&!retry){
      ;({icon,bg,origin,logo}=original)
      state(section==='logo'?'upgrade':'ready',section==='logo'?'上传图片、改用文字或重新获取图标。':'已保存的图标。修改网址后将重新获取。')
      view()
      return
    }
    if(!retry){icon='';bg='';origin='letter';logo=''}
    view()
    if(!requested){state('ready','输入网址后，自动查找 Chrome 缓存中的图标。');return}
    if(!globalThis.chrome?.runtime?.id){state('ready','在 Chrome 扩展中可自动获取图标。当前可上传图片。');return}
    const token=version
    state('loading','正在查找 Chrome 中的图标…')
    timer=setTimeout(async()=>{
      pending=new AbortController()
      let result
      try{result=await OrbitLogo.cached(requested,pending.signal)}catch{}
      if(token!==version)return
      if(result)use(result,'site','已从 Chrome 获取。预览模糊时可查找高清图标。','upgrade')
      else state('miss','缓存里没有图标。你可以授权访问该网站首页和图标，或保留当前预览。')
    },310)
  }
  async function requestLogo(){
    if(!['miss','upgrade'].includes(mode)||requested!==normalized())return
    cancelPending()
    const token=version
    pending=new AbortController()
    state('loading','正在比较网站提供的图标…')
    try{
      const width=sample.querySelector('#sample-icon img')?.naturalWidth||0
      const minimum=icon?(width>128?Math.min(256,width):96):0
      const result=await OrbitLogo.fetchSite(requested,pending.signal,minimum)
      if(token!==version)return
      if(result)use(result,'site','已从网站取得图标，保存后可离线显示。')
      else state('miss','没有找到可用图标。可重新获取、上传图片或使用文字。')
    }catch(e){
      if(token===version)state('miss',e.message||'暂时未能读取图标，请重试或上传图片。')
      else if(e.name==='PermissionCleanupError')fail(e)
    }
  }
  dispose=cancelPending
  if(section==='name'){
    name.focus()
    name.select()
  }else{
    addr.oninput=()=>reset()
    name.oninput=()=>view()
    reset()
    if(section==='logo')sample.querySelector('button').focus()
    else addr.focus()
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    if(mode==='loading'||saving||save.disabled)return
    try{
      if(logoOnly){
        const fields={icon,bg,logo,origin}
        const paired=partner&&syncLogo.checked
        const pageId=data.pages[from]?.id
        const matches=(a,b)=>a?.id===b.id&&a.url===b.url&&sameLogo(a,b)
        saving=true
        updateSave()
        await commit(layout=>{
          const page=layout.pages.find(p=>p.id===pageId)
          const list=from===-1?layout.dock:source?page?.folders?.find(f=>f.id===source.id)?.items:page?.items
          const site=list?.find(s=>s.id===original.id)
          if(!matches(site,original))throw new Error('这个网站已移动或图标已在其他标签页更改。请重新打开后再试。')
          if(paired){
            const other=logoPartner(layout,site)
            if(!matches(other,partner))throw new Error('另一个入口已更改。可以取消同步后再保存。')
            Object.assign(other,fields)
          }
          Object.assign(site,fields)
        },paired?'已同步更换两个入口的 Logo':'已更换 Logo',current,{focusFolder:source?.id})
        return
      }
      if(section==='name'){
        const next=clone()
        const site=location(next,initial)?.items.find(s=>s.id===original.id)
        if(!site)throw new Error('这个网站的位置已改变，请重新打开后再试。')
        if(!name.value.trim())throw new Error('请输入网站名称。')
        site.name=name.value.trim()
        saving=true
        await commit(next,'已重命名',current,{focusFolder:source?.id})
        return
      }
      const url=addr.value.trim(),href=store.href(url)
      if(href!==requested){reset();return}
      if(!dest.value)throw new Error('请先选择可用的保存位置。')
      const next=clone(),to=locations.get(dest.value)
      const create=dest.value==='new'
      if(create)next.pages.push({id:uuid(),name:newName,icon:'pager-grid',items:[],widgets:[]})
      const same=initial===dest.value
      if(isEdit){
        const prev=location(next,initial)
        if(!removeOriginal(prev,original))return
        if(source&&!same)store.afterMemberRemoved(next.pages[from],prev)
      }
      const lot=location(next,dest.value)
      if(to.page<0){
        const problem=dockIssue(lot.items,href,same&&isEdit)
        if(problem)throw new Error(problem)
      }
      const slot=same&&isEdit?original.slot:to.id?500:store.free(lot)
      if(slot<0||to.id&&lot.items.length>=500)throw new Error('当前位置已满，请选择其他页面。')
      const newSite={id:original?.id||uuid(),name:name.value.trim()||fallbackName(),url,slot,icon,bg,logo,origin}
      lot.items.push(newSite)
      lot.items.sort(bySlot)
      if(to.id)store.normalizeFolder(lot)
      saving=true
      await commit(next,'已保存到「'+(create?newName:to.label)+'」',to.page<0?current:to.page,{focusFolder:to.id,pushPage:create})
    }catch(err){fail(err)}finally{saving=false;if(logoOnly)updateSave()}
  }
}


function pageLimitReached(){return data.pages.length>=store.pageLimit}
function addPage(name,icon='pager-grid',insertAt){
  if(pageLimitReached())return fail('已达到导览页上限，无法继续新建。')
  const page={id:uuid(),name,icon,items:[],widgets:[]}
  const pages=data.pages.slice(),index=insertAt??pages.length
  pages.splice(index,0,page)
  return commit({...data,pages},'已新建导览页',index,{pushPage:insertAt!=null})
}
async function insertPageAfter(i){
  if(busy||drag)return
  if(await addPage(nextPageName(),'pager-grid',i+1)){
    query.value=''
    const tab=$('pages').children[current]
    tab.classList.add('new-tab')
    tab.focus({preventScroll:true})
  }
}
function pageMenu(e,i,el){
  const p=data.pages[i],inside=panel.open
  const back=inside?()=>settings('pages'):closePanel
  const remove=()=>{
    if(data.pages.length===1)return
    const description='将移除「'+p.name+'」及其中的 '+pageManager.iconCount(p)+' 个图标，包含文件夹内的网站和小组件内容。'
    confirmation('删除页面',description,()=>{
      const next=clone()
      next.pages.splice(i,1)
      commit(next,'已移除导览页',i<current?current-1:current)
    },back)
  }
  contextMenu(e,el,p.name,[
    ['重命名','edit',()=>pageForm(i,'name',back)],
    ['更换图标','grid',()=>pageForm(i,'icon',back)],
    ['在右侧插入新页面','insertPage',()=>insertPageAfter(i),pageLimitReached()],null,
    ['删除页面','trash',remove,data.pages.length===1]
  ])
}
function pageForm(i,mode='new',back=()=>settings('pages')){
  const p=data.pages[i]
  const pageName=input(p?.name||'','导览页名称',128,true)
  let icon=p?.icon||'pager-grid'
  const form=make('form')
  if(mode!=='icon')form.append(pair('名称',pageName))
  const picker=make('div','pager-pick')
  if(mode!=='name'){
    for(const [key,label] of Object.entries({home:'主页',grid:'方格',code:'代码',spa:'发现',star:'收藏',ai:'星光'})){
      const button=action(label,()=>{
        icon='pager-'+key
        for(const b of picker.children)b.setAttribute('aria-pressed',String(b===button))
      },'',key)
      button.setAttribute('aria-pressed',String(icon==='pager-'+key))
      picker.append(button)
    }
    form.append(picker)
  }
  form.append(make('div','actions',action('取消',back),submit()))
  form.onsubmit=e=>{
    e.preventDefault()
    const name=mode==='icon'?p.name:pageName.value.trim()
    if(!name)return fail('请输入导览页名称。')
    if(!p)return addPage(name,icon)
    const next=clone()
    Object.assign(next.pages[i],{name,icon})
    commit(next,'已更新导览页')
  }
  show({new:'新建导览页',name:'重命名',icon:'更换图标'}[mode],form)
  if(mode==='icon')picker.querySelector('[aria-pressed=true]')?.focus()
  else pageName.select()
}
function download(d,html=false){
  const suffix=new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)
  const backup=html?null:store.validate(d)
  if(backup)pauseTimers(backup)
  const content=html?store.bookmarks(d):JSON.stringify({...backup,captured:new Date().toISOString()},null,2)
  const url=URL.createObjectURL(new Blob([content],{type:html?'text/html;charset=utf-8':'application/json;charset=utf-8'}))
  const a=make('a')
  a.href=url;a.download='页舟-'+suffix+(html?'.html':'.json')
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
// 从备份恢复时保留剩余时长，避免旧截止时间触发通知。
function pauseTimers(layout){
  for(const p of layout.pages)for(const w of p.widgets){
    if(w.mode!=='timer'||!w.deadline)continue
    w.remaining=Math.min(w.seconds,OrbitClock.left(w)||w.seconds)
    w.deadline=0
  }
}
function restore(d){
  const next=store.validate(d)
  pauseTimers(next)
  let extra=''
  const widgets=next.pages.flatMap(p=>p.widgets)
  const alarms=widgets.filter(w=>w.kind==='alarm'&&w.enabled).length
  if(widgets.some(w=>w.mode==='timer'))extra+='倒计时将暂停，点开始或继续后再计时。'
  if(alarms)extra+='含 '+alarms+' 个每日闹钟，已有通知权限时会生效，否则请右键闹钟选设置重新启用。'
  if(widgets.some(w=>w.kind==='app')||data.pages.some(p=>p.widgets.some(w=>w.kind==='app')))extra+='恢复后本机应用需要重新绑定。'
  confirmation('恢复导航','恢复后显示 '+next.pages.length+' 个导览页、'+total(next)+' 个网站和 '+next.dock.length+' 个底栏入口。'+extra+'确认时会下载当前数据，并在本机保留恢复前的版本。',()=>{
    download(data)
    commit(next,'已恢复导航',0,{restore:true})
  },()=>settings('backup'),'备份当前数据并恢复')
}
function previewMigration({data:layout,stats}){
  const control=new AbortController()
  const rows=make('ol','migration-pages')
  for(const [i,p] of layout.pages.entries()){
    rows.append(make('li','',make('span','',(i+1)+' · '+p.name),make('small','',stats.perPage[i]+' 个网站')))
  }
  const status=make('p','')
  status.setAttribute('role','status')
  const back=()=>settings('backup')
  const next=action('核对并继续',()=>{try{restore(layout)}catch(error){fail(error)}},'action primary')
  const links=layout.pages.flatMap(sites).concat(layout.dock)
  const missing=links.filter(s=>!s.icon&&s.origin!=='text')
  const summary=()=>{
    const count=links.filter(s=>s.icon).length
    status.textContent=count+' 个图片图标，'+(links.length-count)+' 个文字图标。'+(stats.widgets?'跳过 '+stats.widgets+' 个旧组件。':'')
  }
  summary()
  const cache=action('用 Chrome 本机缓存补图',async()=>{
    cache.disabled=next.disabled=true
    const {signal}=control
    let cursor=0,done=0
    let budget=30*1024*1024-JSON.stringify(layout).length
    async function run(){
      while(cursor<missing.length&&!signal.aborted&&budget>0){
        const entry=missing[cursor++]
        let icon=''
        try{icon=await OrbitLogo.cached(store.href(entry.url),signal)}catch{}
        if(signal.aborted)return
        if(icon&&icon.length<=budget){
          entry.icon=icon
          entry.origin='site'
          budget-=icon.length
        }
        status.textContent='正在检查本机缓存 '+(++done)+' / '+missing.length
      }
    }
    await Promise.all(Array.from({length:4},run))
    if(signal.aborted)return
    summary()
    next.disabled=false
    cache.remove()
  })
  show('从 AiHome 迁移',
    make('strong','',stats.pages+' 页 · '+stats.sites+' 个网站 · 底栏 '+stats.dock+' 个入口'),
    rows,status,
    make('p','','只迁移网站和底栏，不联网下载图标。确认恢复会替换当前布局和设置，请先导出完整备份。'),
    ...(missing.length?[cache]:[]),
    make('div','actions',action('取消',back),next))
  dispose=()=>control.abort()
}
function importFile(migrate=false){
  const source=body.querySelector('.backup-options')
  chooseFile('.json,application/json',async file=>{
    if(file.size>48*1024*1024)throw new Error('请选择不超过 48 MB 的 JSON 文件。')
    let parsed
    try{parsed=JSON.parse((await file.text()).replace(/^\ufeff/,''))}
    catch{throw new Error('无法解析文件，请选择完整的 UTF-8 JSON 文件。')}
    const result=migrate?YezhouMigration.convert(parsed):null
    const checked=result?result.data:store.validate(parsed)
    const pictures=new Set(checked.pages.flatMap(sites).concat(checked.dock).map(s=>s.icon))
    for(const p of checked.pages)for(const w of p.widgets)if(w.kind==='album')for(const src of w.photos)pictures.add(src)
    if(checked.prefs.photo)pictures.add(checked.prefs.photo)
    for(const src of pictures){
      if(!src)continue
      const img=new Image()
      img.src=src
      try{await img.decode()}catch{throw new Error('备份中有无法读取的图片，当前导航未更改。')}
    }
    if(panel.open&&source?.isConnected){
      if(result)previewMigration(result)
      else restore(checked)
    }
  })
}
// 偏好只更新受影响的界面。缓存中暂时离开屏幕的页面也需更新链接目标。
function applyPreferences(prefs){
  const before=data.prefs
  data={...data,prefs}
  if(before.engine!==prefs.engine)renderProvider()
  if(before.remember!==prefs.remember)remember()
  if(before.newTab!==prefs.newTab){
    for(const root of [...sheets.values(),$('dock')]){
      for(const a of root.querySelectorAll('a'))a.target=prefs.newTab?'_blank':'_self'
    }
  }
  if(['wall','photo','transparency','blur'].some(key=>before[key]!==prefs[key]))wallpaper()
}
// 写入过程中只保留最新的选择。普通编辑必须等这批偏好落盘后再使用新版本号。
let preferenceBatch=null
const pendingKey='orbit:pending-preferences'
function preferenceSnapshot({engine,ai,wall,remember,newTab,transparency=0,blur=0,transition='slide'}){
  return {engine,ai,wall,remember,newTab,transparency,blur,transition}
}
// 页面卸载会中断 IndexedDB。仅在还有未写入的更改时，为当前标签保留一次刷新所需的字段。
function stashPreferences(){
  const batch=preferenceBatch
  if(!batch)return
  const next=preferenceSnapshot(data.prefs)
  if(next.wall==='custom'&&data.prefs.photo!==batch.saved.photo)delete next.wall
  const writing=batch.inFlight&&preferenceSnapshot(batch.inFlight)
  try{sessionStorage.setItem(pendingKey,JSON.stringify({rev,next,writing}))}catch{}
}
async function resumePreferences(saved){
  let pending
  try{
    const text=sessionStorage.getItem(pendingKey)
    if(!text)return
    sessionStorage.removeItem(pendingKey)
    if(performance.getEntriesByType('navigation')[0]?.type!=='reload')return
    pending=JSON.parse(text)
  }catch{return}
  if(!Number.isSafeInteger(pending?.rev)||!pending.next)return
  const current=JSON.stringify(preferenceSnapshot(saved.data.prefs))
  // 上一笔写入也可能恰好完成。其他标签页产生的新版本不能被本次刷新覆盖。
  if(saved.rev!==pending.rev&&(saved.rev!==pending.rev+1||JSON.stringify(pending.writing)!==current))return
  const next=preferenceSnapshot({...saved.data.prefs,...pending.next})
  if(JSON.stringify(next)===current)return
  const layout={...saved.data,prefs:{...next,photo:saved.data.prefs.photo}}
  saved.rev=await store.save(layout,saved.rev)
  saved.data=layout
  return true
}
function flushPreferences(){
  const batch=preferenceBatch
  if(!batch)return true
  clearTimeout(batch.timer)
  if(!batch.writing)batch.writing=writePreferences(batch)
  return batch.writing
}
async function writePreferences(batch){
  try{
    do{
      const layout=data
      batch.inFlight=layout.prefs
      rev=await store.save(layout,rev)
      batch.saved=layout.prefs
      sync?.postMessage(rev)
    }while(batch.saved!==data.prefs)
    return true
  }catch(e){
    applyPreferences(batch.saved)
    if(panel.open&&body.querySelector('.general-options'))settings()
    fail('设置未保存，已还原。'+e.message)
    return false
  }finally{
    clearTimeout(batch.timer)
    preferenceBatch=null
    if(pendingRev>rev)refresh().catch(fail)
  }
}
function generalOptions(){
  const {prefs}=data
  const engine=select(engines,prefs.engine),ai=select(aiNames,prefs.ai)
  const hint=make('small','ai-hint','提问时会复制问题，打开网页后请粘贴发送。')
  ai.onchange=()=>{hint.hidden=ai.value==='chatgpt'}
  ai.onchange()
  function flag(value){
    const f=make('input')
    f.type='checkbox';f.checked=value
    return f
  }
  const rememberPage=flag(prefs.remember),newTab=flag(prefs.newTab)
  let {wall,photo}=prefs
  let transition=prefs.transition||'slide'
  const turns=make('div','turn-options')
  let preview=null
  function stopPreview(){
    if(!preview)return
    const {pair,into}=preview
    preview=null
    pair[0].onfinish=null
    pair.forEach(a=>a.cancel())
    into.remove()
  }
  staticWallpaper.addEventListener('change',stopPreview)
  for(const [key,label] of Object.entries(store.transitions)){
    const out=glyph('grid'),sample=make('span','turn-sample',out)
    function play(){
      if(staticWallpaper.matches||preview?.out===out)return
      stopPreview()
      const into=out.cloneNode(true)
      sample.append(into)
      const pair=OrbitTurn(out,into,key,1,true)
      preview={out,into,pair}
      pair[0].onfinish=stopPreview
    }
    function leave(){if(preview?.out===out)stopPreview()}
    const b=action('',e=>{
      transition=key
      apply()
      for(const child of turns.children)child.setAttribute('aria-pressed',String(child===b))
      if(e.pointerType==='touch')play()
    },'')
    b.onpointerenter=e=>{if(e.pointerType!=='touch')play()}
    b.onfocus=()=>{if(b.matches(':focus-visible'))play()}
    b.onpointerleave=b.onblur=leave
    b.dataset.transition=key
    b.setAttribute('aria-pressed',String(transition===key))
    b.append(sample,label)
    turns.append(b)
  }
  function slider(id,label,max,unit){
    const control=make('input'),out=make('output')
    control.type='range';control.id=id
    control.min='0';control.max=max;control.step='1'
    control.value=prefs[id]||0
    control.setAttribute('aria-label',label)
    out.htmlFor.add(id)
    const update=()=>{
      out.value=control.value+unit
      control.setAttribute('aria-valuetext',out.value)
      control.style.setProperty('--fill',100*control.value/max+'%')
    }
    control.oninput=()=>{update();apply(true)}
    control.onchange=flushPreferences
    update()
    return {row:make('label','wall-opacity',label,control,out),value:()=>Number(control.value)}
  }
  const transparency=slider('transparency','背景透明度',100,'%'),blur=slider('blur','背景模糊度',24,'px')
  const reduced=make('small','motion-note','系统已开启减少动画，将显示静态背景。')
  const choices=make('div','wall-choices')
  choices.id='wall-choices'
  const groups=make('div','wall-groups')
  groups.setAttribute('role','group')
  groups.setAttribute('aria-label','壁纸分类')
  let expanded=false,category='photo'
  for(const [key,name] of Object.entries({photo:'4K 摄影',live:'动态',art:'插画'})){
    const b=action(name,()=>{category=key;arrangeChoices()},'wall-group-button')
    b.dataset.group=key
    b.setAttribute('aria-controls',choices.id)
    groups.append(b)
  }
  const expand=action('更多壁纸',()=>{
    expanded=!expanded
    category='photo'
    arrangeChoices()
  },'text-link')
  expand.setAttribute('aria-controls',choices.id)
  const enlarge=action('大图预览',openViewer,'text-link enlarge','preview')
  const wallLabel=make('span','','壁纸')
  const tiles=new Map()
  // A single preview follows the hovered tile. Only chooseWall writes preferences.
  let demo,previewCanvas,previewScene,previewTimer
  function endDemo(){
    clearTimeout(previewTimer)
    previewScene?.('')
    previewCanvas?.remove()
    demo=null
  }
  function startDemo(thumb,key){
    if(demo===thumb||staticWallpaper.matches||document.hidden)return
    endDemo()
    demo=thumb
    previewTimer=setTimeout(()=>{
      if(!thumb.isConnected||!thumb.offsetWidth)return endDemo()
      previewCanvas??=make('canvas','sample-motion')
      thumb.append(previewCanvas)
      previewScene??=OrbitMotion(previewCanvas)
      previewScene(key)
    },140)
  }
  document.addEventListener('visibilitychange',endDemo)
  staticWallpaper.addEventListener('change',endDemo)
  function arrangeChoices(){
    endDemo()
    const featured=['motion','summit','still','custom']
    if(!featured.includes(wall))featured[0]=wall
    const keys=expanded?Object.keys(walls[category]):featured
    choices.replaceChildren(...keys.map(key=>tiles.get(key)))
    wallLabel.hidden=expanded
    replace.hidden=expanded||wall!=='custom'
    groups.hidden=enlarge.hidden=!expanded
    for(const b of groups.children)b.setAttribute('aria-pressed',String(b.dataset.group===category))
    expand.setAttribute('aria-expanded',String(expanded))
    expand.replaceChildren(expanded?'收起壁纸':'更多壁纸',glyph(expanded?'up':'down'))
    form.classList.toggle('gallery',expanded)
  }
  // 打开大图保留现用壁纸。主动切换图片时才更改壁纸。
  const previous=mini('上一张','next',()=>step(-1))
  const following=mini('下一张','next',()=>step(1))
  const back=action('返回图库',leaveViewer,'text-link')
  const title=make('span','wall-name')
  title.setAttribute('aria-live','polite')
  const viewer=make('div','wall-viewer',previous,title,following,back)
  viewer.hidden=true
  function step(delta){
    const keys=Object.keys(walls[category])
    const index=keys.indexOf(wall)
    chooseWall(keys[index<0?(delta>0?0:keys.length-1):(index+delta+keys.length)%keys.length])
  }
  function openViewer(){
    endDemo()
    viewer.hidden=false
    form.classList.add('viewing')
    back.focus({preventScroll:true})
  }
  function leaveViewer(){
    viewer.hidden=true
    form.classList.remove('viewing')
    enlarge.focus()
  }
  function cancelViewer(e){
    if(viewer.hidden){flushPreferences();return}
    e.preventDefault()
    leaveViewer()
  }
  viewer.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      step(e.key==='ArrowLeft'?-1:1)
    }
  }
  panel.addEventListener('cancel',cancelViewer)
  const replace=action('更换图片',pickPhoto,'text-link')
  function importingPhoto(busy){
    choices.inert=busy
    for(const b of [replace,expand,enlarge])b.disabled=busy
  }
  function pickPhoto(){
    chooseFile('image/png,image/jpeg,image/webp',async file=>{
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024)throw new Error('请选择小于 12 MB 的 JPG、PNG 或 WebP 图片。')
      importingPhoto(true)
      try{
        const img=await createImageBitmap(file)
        const scale=Math.min(1,4096/Math.max(img.width,img.height))
        const c=make('canvas')
        try{
          c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale))
          const ctx=c.getContext('2d')
          ctx.imageSmoothingQuality='high'
          ctx.drawImage(img,0,0,c.width,c.height)
        }finally{img.close()}
        let encoded
        for(const quality of [.94,.88,.8,.72]){
          encoded=c.toDataURL('image/jpeg',quality)
          if(encoded.length<=8*1024*1024*4/3)break
        }
        if(!encoded.startsWith('data:image/jpeg;')||encoded.length>8*1024*1024*4/3)
          throw new Error('图片转换后超过 8 MB，请选择较小的图片。')
        if(!panel.open||!choices.isConnected)return
        photo=encoded
        $('error').hidden=true
        chooseWall('custom')
      }finally{importingPhoto(false)}
    })
  }
  function chooseWall(key){
    endDemo()
    if(key==='custom'&&!photo)return pickPhoto()
    wall=key
    reduced.hidden=!staticWallpaper.matches||!liveWall(wall)
    apply()
    title.textContent=wallpapers[wall]
    for(const [k,b] of tiles)b.setAttribute('aria-pressed',String(k===wall))
    replace.hidden=expanded||wall!=='custom'
    if(photo){
      const thumb=tiles.get('custom').querySelector('.swatch')
      if(!thumb.querySelector('img'))thumb.replaceChildren(make('img'))
      const img=thumb.firstChild
      img.alt=''
      if(img.getAttribute('src')!==photo)img.src=photo
    }
  }
  for(const [key,name] of Object.entries(wallpapers)){
    const b=action('',()=>chooseWall(key),'wall-choice')
    b.dataset.wall=key
    const thumb=make('span','swatch '+key)
    if(key!=='plain'&&key!=='custom')thumb.style.backgroundImage='url("'+artURL(key,true)+'")'
    if(Object.hasOwn(walls.photo,key))b.title=name+' · 4K'
    if(liveWall(key)){
      thumb.classList.add('live')
      thumb.append(glyph('play'))
      if(key!=='motion'){
        b.onpointerenter=e=>{if(e.pointerType!=='touch')startDemo(thumb,key)}
        b.onfocus=()=>{if(b.matches(':focus-visible'))startDemo(thumb,key)}
        b.onpointerleave=b.onblur=()=>{if(demo===thumb)endDemo()}
      }
      b.title=name+(scenePhotos[key]||key==='motion'?' · 4K 照片动效':' · AI 动效')
    }
    if(key==='custom')thumb.append(glyph('plus'))
    b.append(thumb,make('span','',name),make('span','marked',glyph('check')))
    tiles.set(key,b)
  }
  const help=make('p','tips','点右上角「＋」添加网站或小组件。按 / 搜索，输入 ? 向 AI 提问。用方向键或滚轮翻页。鼠标移到末页页签右缘，点圆形「＋」新建空白页。右键底部页签可重命名、更换图标或选择「在右侧插入新页面」。拖动网站、文件夹或小组件，在底部页签或页面左右边缘稍停即可翻页，再拖到空位松手。直接松在页签上可自动找空位，按 Esc 取消。把网站拖到底栏右侧，看到半透明图标后松手即可固定，最多 5 个。拖放后可在 5 秒内撤销。将快捷方式拖出底栏松开即可取消固定，原网站保留。图标叠放建文件夹，拖到名称上换位。点铅笔整理图标，拖小组件右下角调整大小，点一下可选尺寸。便签和相册可自定义至 12 × 6 格。直接拖动照片取景。')
  help.hidden=true
  const toggle=action('使用提示',()=>{
    help.hidden=!help.hidden
    toggle.setAttribute('aria-expanded',String(!help.hidden))
    if(!help.hidden)help.scrollIntoView({block:'nearest'})
  },'tips-toggle','help')
  toggle.setAttribute('aria-expanded','false')
  const controls=make('div','pref-controls',toggle)
  const form=make('form','general-options',
    make('div','wall-group',make('div','pref-line',wallLabel,groups,make('div','wall-tools',replace,enlarge,expand)),choices,transparency.row,blur.row,reduced),
    make('div','turn-picker','翻页方式',turns),
    make('div','providers',pair('搜索引擎',engine),pair('AI 提问',ai),hint),
    make('div','switches',pair('记住上次打开的导览页',rememberPage,'option'),pair('在新标签页打开网站和搜索结果',newTab,'option')),
    controls,help,viewer)
  function apply(sliding=false){
    if(!form.isConnected||!panel.open)return
    const next={engine:engine.value,ai:ai.value,wall,photo,remember:rememberPage.checked,newTab:newTab.checked,transparency:transparency.value(),blur:blur.value(),transition}
    const current={...preferenceSnapshot(data.prefs),photo:data.prefs.photo}
    if(Object.keys(next).every(k=>next[k]===current[k])){
      if(!sliding)flushPreferences()
      return
    }
    $('error').hidden=true
    const batch=preferenceBatch??={saved:data.prefs}
    applyPreferences(next)
    clearTimeout(batch.timer)
    if(sliding)batch.timer=setTimeout(flushPreferences,120)
    else flushPreferences()
  }
  chooseWall(wall)
  arrangeChoices()
  dispose=()=>{
    document.removeEventListener('visibilitychange',endDemo)
    staticWallpaper.removeEventListener('change',endDemo)
    endDemo()
    staticWallpaper.removeEventListener('change',stopPreview)
    stopPreview()
    panel.removeEventListener('cancel',cancelViewer)
    flushPreferences()
  }
  form.onchange=()=>apply()
  form.onsubmit=e=>e.preventDefault()
  return {content:form}
}
function backupOptions(){
  const complete=action('导出完整备份',()=>download(data),'action primary','save')
  const exportBox=make('div','export-box',
    make('div','',make('strong','','本机导航'),make('small','',data.pages.length+' 页 · '+total(data)+' 个网站 · 底栏 '+data.dock.length+' 个入口')),
    complete)
  function task(label,info,icon,run){
    const b=action('',run,'backup-item',icon)
    b.setAttribute('aria-label',label)
    b.append(make('span','',label,make('small','',info)),glyph('next'))
    return b
  }
  const previous=action('回到上次恢复前的版本',async()=>{
    try{
      const d=await store.previous()
      if(!previous.isConnected||!panel.open)return
      if(d)restore(d)
      else fail('本机还没有恢复记录。')
    }catch(e){fail(e)}
  },'restore-link','restore')
  const seed=action('恢复空白主页',()=>restore(window.orbitSeed),'restore-link','restore')
  const more=make('details','restore-options',make('summary','','更多恢复选项',glyph('down')),previous,seed)
  more.ontoggle=()=>{if(more.open)more.scrollIntoView({block:'nearest'})}
  return {content:make('div','backup-options',exportBox,
    make('p','backup-note','完整 JSON 包含网址、图标、便签、相册和设置，请妥善保管。'),
    task('导入 JSON 备份','适用于页舟和 Orbit 导出的备份。','load',()=>importFile()),
    task('从 AiHome 迁移','选择 global.json 或 navigation.json。','grid',()=>importFile(true)),
    task('导出 Chrome 书签','生成 HTML，不含布局和设置。','paper',()=>download(data,true)),
    more)}
}
function settings(initial='general'){
  const tabs=make('div','pref-tabs'),view=make('div','pref-view')
  tabs.setAttribute('role','tablist')
  tabs.setAttribute('aria-label','设置分类')
  view.id='pref-view'
  view.setAttribute('role','tabpanel')
  let active
  function activate(button,build){
    if(active===button)return
    dispose()
    dispose=()=>{}
    $('error').hidden=true
    active=button
    for(const b of tabs.children){
      b.setAttribute('aria-selected',String(b===active))
      b.tabIndex=b===active?0:-1
    }
    view.setAttribute('aria-labelledby',button.id)
    view.replaceChildren(build().content)
    panel.scrollTop=0
    button.focus({preventScroll:true})
  }
  for(const [key,label,build] of [['general','常规',generalOptions],['pages','导览页',pageManager.options],['backup','备份与恢复',backupOptions]]){
    const b=action(label,()=>activate(b,build),'pref-tab')
    b.id='tab-'+key
    b.setAttribute('role','tab')
    b.setAttribute('aria-controls',view.id)
    tabs.append(b)
  }
  tabs.onkeydown=e=>{
    const buttons=[...tabs.children],i=buttons.indexOf(active),n=buttons.length
    const j={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key]
    if(j===undefined)return
    e.preventDefault()
    buttons[j].click()
  }
  show('设置与备份',make('div','preferences',tabs,view))
  $('tab-'+initial).click()
}
function events(){
  deck.addEventListener('scroll',e=>{
    if(e.target.classList?.contains('page'))e.target.dataset.scrolled=e.target.scrollTop?'1':''
  },true)
  new ResizeObserver(()=>revealTab()).observe(tabsBar)
  // 翻页中不允许点击尚在移动的本机启动项。
  deck.addEventListener('click',e=>{
    if(turning&&e.target.closest('[data-kind="app"]')){
      e.preventDefault()
      e.stopPropagation()
    }
  },true)
  menu.ontoggle=e=>{
    if(e.newState==='closed'){
      menu.replaceChildren()
      menu.onkeydown=menu.onbeforetoggle=null
    }
  }
  window.addEventListener('blur',()=>{closeMenu();endDrag()})
  staticWallpaper.onchange=()=>{finishTurn();wallpaper()}
  window.addEventListener('pagehide',stashPreferences)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){endDrag();flushPreferences()}
    else refresh().catch(fail)
    wallpaper()
  })
  $('close').append(glyph('close'));$('close').onclick=closePanel
  panel.onclose=()=>{
    // 前一个 close 事件可能在下一次 showModal 之后才送达。
    if(panel.open)return
    pendingNotice?.()
    pendingNotice=null
    dispose();dispose=()=>{};refresh()
  }
  panel.addEventListener('click',e=>{
    if(e.target!==panel)return
    const r=panel.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){
      if(body.querySelector('.viewing')&&panel.requestClose)panel.requestClose()
      else closePanel()
    }
  })
  const plus=$('plus')
  plus.append(glyph('plus'))
  plus.onclick=e=>{
    if(plus.hasAttribute('aria-expanded')){e.preventDefault();closeMenu();return}
    contextMenu(e,plus,'添加',[
      ['添加网站','add-site',()=>siteForm()],
      ['添加小组件','add-widget',widgets.add]
    ])
  }
  plus.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();plus.click()}}
  $('addWidget').prepend(glyph('grid'));$('addWidget').onclick=widgets.add
  $('settings').append(glyph('sliders'));$('settings').onclick=()=>{if(!busy)settings()}
  $('arrange').onclick=()=>{
    if(busy||drag)return
    editing=!editing;renderGrid()
    if(editing)toast('左上角移动 · 右上角 × 移除 · 右下角缩放')
    else $('message').hidden=true
  }
  $('submit').append(glyph('search'))
  $('provider').onclick=chooseEngine
  $('search').onsubmit=e=>{
    e.preventDefault()
    if(highlight>=0&&!results.hidden)results.children[highlight].click()
    else webSearch(query.value.trim())
  }
  query.oninput=()=>{results.dataset.mode='sites';localResults()}
  query.onfocus=()=>{if(query.value)query.oninput()}
  query.onkeydown=e=>{
    if(!['ArrowDown','ArrowUp'].includes(e.key)||results.hidden)return
    e.preventDefault()
    const n=results.childElementCount
    highlight=highlight===-1?(e.key==='ArrowDown'?0:n-1):(highlight+(e.key==='ArrowDown'?1:-1)+n)%n
    Array.from(results.children).forEach((c,i)=>c.classList.toggle('selected',i===highlight))
    results.children[highlight].scrollIntoView({block:'nearest'})
  }
  document.addEventListener('pointerdown',e=>{if(!$('find').contains(e.target))closeResults()})
  document.addEventListener('keydown',e=>{
    if(drag){
      if(e.key==='Escape')endDrag()
      return
    }
    if(panel.open||pageManager.sorting()||e.isComposing||e.metaKey||e.altKey||e.ctrlKey)return
    if(e.key==='Escape'){
      hideAppend();closeResults();query.blur()
      if(editing){editing=false;renderGrid()}
      return
    }
    if(e.target.matches('input,select,textarea'))return
    if(e.key==='/'){e.preventDefault();query.focus()}
    else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();switchTo(current+(e.key==='ArrowRight'?1:-1))}
    else if(/^[1-9]$/.test(e.key)&&Number(e.key)<=data.pages.length)switchTo(Number(e.key)-1)
  })
  window.addEventListener('resize',()=>{
    finishTurn()
    hideAppend()
    closeMenu()
    $('message').classList.remove('short','away')
    revealTab()
  })
  window.addEventListener('wheel',e=>{
    if(menu.matches(':popover-open')){
      if(!menu.contains(e.target))closeMenu()
      return
    }
    if(e.ctrlKey||e.metaKey||panel.open||!results.hidden||drag||pageManager.sorting()||e.target.closest('footer'))return
    const stage=$('stage')
    const horiz=Math.abs(e.deltaX)>Math.abs(e.deltaY)
    if(!horiz&&stage.scrollHeight>stage.clientHeight+2)return
    const delta=horiz?e.deltaX:e.deltaY
    if(Math.abs(delta)<(e.deltaMode===0?15:1))return
    const now=Date.now()
    if(now-lastWheel<320)return
    lastWheel=now
    switchTo(current+Math.sign(delta))
  },{passive:true})
  let touch
  deck.ontouchstart=e=>{touch=e.touches.length===1?e.touches[0]:null}
  deck.ontouchend=e=>{
    if(!touch||editing||drag)return
    const x=touch.clientX-e.changedTouches[0].clientX,y=touch.clientY-e.changedTouches[0].clientY
    if(Math.abs(x)>65&&Math.abs(x)>2*Math.abs(y))switchTo(current+Math.sign(x))
    touch=null
  }
}
let pendingRev=0
async function refresh(){
  if(document.hidden||busy||preferenceBatch||panel.open||drag||pendingRev<=rev)return
  const next=await store.open(window.orbitSeed)
  if(document.hidden||busy||preferenceBatch||panel.open||drag||next.rev<=rev)return
  const prev=data.pages[current].id
  data=next.data;rev=next.rev
  current=Math.max(0,data.pages.findIndex(p=>p.id===prev))
  render()
}
async function init(){
  const saved=await store.open(window.orbitSeed)
  const resumed=await resumePreferences(saved).catch(e=>fail('设置未保存。'+e.message))
  data=saved.data;rev=saved.rev
  if(data.prefs.remember)current=Math.max(0,data.pages.findIndex(p=>p.id===lastPage()))
  events();render()
  if(hasReminders(data))syncAlarms()
  if('BroadcastChannel' in window){
    sync=new BroadcastChannel('orbit:updates')
    if(resumed)sync.postMessage(rev)
    sync.onmessage=({data:v})=>{
      if(Number.isSafeInteger(v)){pendingRev=Math.max(pendingRev,v);refresh().catch(fail)}
    }
  }
}
init().catch(e=>{
  $('stage').replaceChildren(make('p','','无法载入本地导航。'+e.message+' 请保留备份并刷新。'))
})
})()
