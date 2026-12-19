'use strict'
window.OrbitFolders=function({contextMenu,make,disc,link,glyph,action,mini,submit,input,show,showFolder,fail,toast,confirmation,
  closePanel,clone,commit,bindSiteMenu,uuid,bySlot,beginDrag,endDrag,getPages,pageIndex,maxPages}){
  const store=window.OrbitStore
  const limit=500
  function remaining(page){
    const widgets=page.widgets.reduce((n,w)=>n+store.frameSlots(w.slot,store.frameOf(w)).length,0)
    return 72-page.items.length-(page.folders?.length||0)-widgets
  }
  function group(next,to,source,target,merge){
    const page=next.pages[to]
    const names=new Set((page.folders||[]).map(f=>f.name))
    let name='文件夹'
    for(let n=2;names.has(name);n++)name='文件夹 '+n
    page.items=page.items.filter(s=>s!==target)
    const f={id:uuid(),name,items:[target,source]}
    try{
      store.placeFolder(page,f,target.slot)
      commit(next,'已创建「'+name+'」 · 右键可改名',to,{focusFolder:f.id,merge})
    }catch(err){fail(err)}
  }
  function tile(folder,editing){
    const enter=()=>editing?manage(folder):open(folder)
    const count=folder.items.length
    const el=action('',enter,editing?'folder-tile':'slot folder-tile')
    if(!editing)el.dataset.slot=folder.slot
    el.dataset.folder=folder.id
    el.setAttribute('aria-label',folder.name+'，文件夹，'+folder.items.length+' 个网站')
    el.setAttribute('aria-haspopup','dialog')
    const cover=make('span','folder-cover'+(count<=4?' quad':''))
    for(let i=0;i<(count<=4?4:9);i++){
      const item=folder.items[i]
      cover.append(item?disc(item):make('span','vacancy'))
    }
    if(!folder.items.length)cover.replaceChildren(glyph('plus'))
    el.append(cover,make('span','caption',folder.name))
    el.oncontextmenu=e=>contextMenu(e,el,folder.name,[
      ['打开','open',()=>open(folder)],['设置','sliders',()=>manage(folder)]
    ])
    el.draggable=true
    el.ondragstart=e=>beginDrag(e,'folder',folder.id)
    el.ondragend=endDrag
    return el
  }

  function receive(next,to,source,id,merge){
    const folder=next.pages[to].folders.find(f=>f.id===id)
    if(folder.items.length>=limit)return toast('这个文件夹已满')
    folder.items.push(source)
    try{
      store.normalizeFolder(folder)
      commit(next,'已移入「'+folder.name+'」',to,{focusFolder:folder.id,merge})
    }catch(err){fail(err)}
  }

  function dropMember(from,folder,id,index,preferred){
    try{
      const next=clone()
      const to=store.releaseSite(next.pages,from,folder.id,id,maxPages(),index,preferred)
      const note=folder.items.length===2?'已移出，文件夹已解散':'已移至第 '+(to+1)+' 页'
      commit(next,note,to,{dragged:true}).then(ok=>{
        if(!ok)return
        const site=document.querySelector('#grid .site[data-id="'+CSS.escape(id)+'"]')
        site?.scrollIntoView({block:'nearest',inline:'nearest'})
        site?.classList.add('just-released')
      })
    }catch(err){fail(err)}
  }

  function open(folder){
    const n=pageIndex()
    let arranging=false,saving=false,noticeTimer,renaming
    const edit=mini('编辑文件夹','edit',toggle)
    edit.classList.add('folder-edit')
    const notice=make('span','folder-notice')
    notice.setAttribute('role','status')
    const controls=make('div','folder-controls',notice,edit)
    const grid=make('div','folder-grid')
    const search=input('','搜索文件夹内的网站',512)
    search.type='search'
    search.setAttribute('aria-label','搜索文件夹内的网站')
    search.hidden=true
    const browser=make('div','folder-browser',search,grid)
    browser.dataset.columns=Math.min(5,folder.items.length)
    browser.setAttribute('aria-keyshortcuts','/')
    function title(){
      if(!arranging){heading.textContent=folder.name;return}
      const name=action(folder.name,rename,'folder-name')
      name.setAttribute('aria-label','重命名文件夹 '+folder.name)
      heading.replaceChildren(name)
    }
    function rename(){
      if(saving||renaming)return
      const field=input(folder.name,'文件夹名称',128,true)
      field.setAttribute('aria-label','文件夹名称')
      field.className='folder-name-input'
      function finish(cancel){
        field.onblur=null
        const name=field.value.trim()
        title()
        if(cancel||!name||name===folder.name)return
        const next=clone()
        next.pages[n].folders.find(f=>f.id===folder.id).name=name
        renaming=commit(next,'已重命名文件夹',n,{keepContent:browser}).then(ok=>{
          if(!ok||!browser.isConnected)return
          folder=getPages()[n].folders.find(f=>f.id===folder.id)
          title()
        }).finally(()=>{renaming=null})
      }
      field.onblur=()=>finish(false)
      field.onkeydown=e=>{
        e.stopPropagation()
        if(e.isComposing||!['Enter','Escape'].includes(e.key))return
        e.preventDefault()
        finish(e.key==='Escape')
        heading.firstElementChild?.focus({preventScroll:true})
      }
      heading.replaceChildren(field)
      field.focus()
      field.select()
    }
    async function toggle(){
      if(renaming)await renaming
      if(saving)return
      arranging=!arranging
      title()
      edit.title=arranging?'完成整理':'编辑文件夹'
      edit.setAttribute('aria-label',edit.title)
      edit.setAttribute('aria-pressed',String(arranging))
      edit.replaceChildren(glyph(arranging?'check':'edit'))
      notice.textContent=''
      browser.dataset.columns=Math.min(5,folder.items.length)
      list(true)
    }
    async function release(s,cell,button){
      if(renaming)await renaming
      if(saving||!arranging||!cell.isConnected)return
      saving=true
      try{
        const next=clone()
        const to=store.releaseSite(next.pages,n,folder.id,s.id,maxPages())
        const message='已移至第 '+(to+1)+' 页'
        const keepContent=folder.items.length>2?browser:null
        const saved=await commit(next,'「'+s.name+'」'+message,n,{keepContent})
        if(!saved||!keepContent||!browser.closest('dialog[open]'))return
        folder=getPages()[n].folders?.find(f=>f.id===folder.id)
        if(!folder)return
        const focused=button===document.activeElement
        const neighbor=cell.nextElementSibling||cell.previousElementSibling
        cell.remove()
        if(!neighbor||!neighbor.isConnected)list(true)
        if(focused)(neighbor?.querySelector('.folder-remove')||edit).focus({preventScroll:true})
        clearTimeout(noticeTimer)
        notice.textContent=message
        noticeTimer=setTimeout(()=>notice.textContent='',1800)
      }catch(err){fail(err)}finally{saving=false}
    }
    function draggable(el,s){
      el.draggable=true
      el.ondragstart=e=>{
        if(saving||renaming){e.preventDefault();return}
        beginDrag(e,'member',s.id,folder)
      }
      el.ondragend=endDrag
    }
    function list(preserveScroll=false){
      const offset=preserveScroll?grid.scrollTop:0
      const term=search.value.trim().toLowerCase()
      const items=folder.items.filter(s=>matches(s,term))
      grid.replaceChildren()
      for(const s of items){
        if(arranging){
          const cell=make('div','folder-link folder-member')
          const remove=mini('将「'+s.name+'」移出文件夹','close',()=>release(s,cell,remove))
          remove.className='folder-remove'
          cell.append(make('span','folder-icon',disc(s),remove),make('span','caption',s.name))
          draggable(cell,s)
          grid.append(cell)
          continue
        }
        const a=link(s.url)
        a.className='folder-link'
        a.setAttribute('aria-label',s.name)
        a.append(disc(s),make('span','caption',s.name))
        draggable(a,s)
        bindSiteMenu(a,s,n,folder)
        grid.append(a)
      }
      if(!items.length&&term)grid.append(make('p','folder-empty','没有匹配的网站'))
      grid.scrollTop=offset
    }
    search.oninput=()=>list()
    list()
    const heading=showFolder(folder.name,browser,controls,e=>{
      if(e.isComposing||e.ctrlKey||e.altKey||e.metaKey||!folder.items.length)return
      if(e.key==='/'&&e.target!==search){
        e.preventDefault()
        search.hidden=false
        search.focus()
      }
    })
    const first=grid.querySelector('a')||edit
    first.focus({preventScroll:true})
  }
  function matches(site,term){
    return (site.name+' '+site.url).toLowerCase().includes(term)
  }
  function returnSite(page,s){
    const slot=store.free(page)
    if(slot<0)throw new Error('本页放不下移出的网站，请先腾出空位。')
    s.slot=slot
    page.items.push(s)
  }
  function dissolve(folder,back=()=>manage(folder)){
    const n=pageIndex()
    const overflow=Math.max(0,folder.items.length-remaining(getPages()[n])-1)
    const summary=overflow?'本页放不下的 '+overflow+' 个网站会移到 '+Math.ceil(overflow/72)+' 个新导览页。':'所有网站都会放回本页。'
    confirmation('解散文件夹','解散「'+folder.name+'」？'+summary,()=>{
      const next=clone(),page=next.pages[n]
      const source=page.folders.find(f=>f.id===folder.id)
      page.folders=page.folders.filter(f=>f!==source)
      let dest=page
      for(const site of source.items){
        if(store.free(dest)<0){
          dest={id:uuid(),name:folder.name,icon:'pager-grid',items:[],widgets:[]}
          next.pages.push(dest)
        }
        returnSite(dest,site)
      }
      page.items.sort(bySlot)
      commit(next,'已解散文件夹，网站全部保留')
    },back,'确认解散')
  }
  function manage(folder=null){
    const pages=getPages(),n=pageIndex(),page=pages[n]
    const name=input(folder?.name||'','文件夹名称',128,true)
    name.name='folderName'
    name.setAttribute('aria-label','文件夹名称')
    const old=folder?.items||[]
    const chosen=new Set(old.map(s=>s.id))
    const scope=make('select','pick-from')
    scope.setAttribute('aria-label','网站来源')
    pages.forEach((p,i)=>scope.add(new Option(i===n?'本页 · '+p.name:(i+1)+' · '+p.name,i)))
    scope.value=String(n)
    const filter=input('','搜索网站',512)
    filter.type='search'
    filter.setAttribute('aria-label','筛选网站')
    const hint=make('small','pick-hint')
    hint.setAttribute('role','status')
    const save=submit(folder?'保存':'创建文件夹')
    const grid=make('div','pick-grid')
    const capacity=remaining(page)-(folder?0:1)
    function update(){
      const released=page.items.filter(s=>chosen.has(s.id)).length
      const returned=old.filter(s=>!chosen.has(s.id)).length
      const need=returned-released-capacity
      const limitReached=chosen.size>limit
      let msg='已选 '+chosen.size+' 个'
      if(limitReached)msg+=' · 文件夹最多放 '+limit+' 个网站'
      else if(need>0)msg+=' · 请再选本页 '+need+' 个网站腾出空间'
      else if(!folder&&!chosen.size)msg+=' · 可先创建空文件夹'
      else if(returned)msg+=' · '+returned+' 个网站将移回本页'
      else if(chosen.size>9)msg+=' · 封面显示前 9 个'
      hint.textContent=msg
      save.disabled=limitReached||need>0
    }
    function display(){
      const i=Number(scope.value)
      const items=i===n?old.concat(page.items):pages[i].items
      const term=filter.value.trim().toLowerCase()
      grid.replaceChildren()
      for(const s of items.filter(s=>matches(s,term))){
        const b=action('',()=>{
          if(chosen.has(s.id))chosen.delete(s.id)
          else chosen.add(s.id)
          b.setAttribute('aria-pressed',String(chosen.has(s.id)))
          update()
        },'pick-site')
        b.setAttribute('aria-label',s.name)
        b.setAttribute('aria-pressed',String(chosen.has(s.id)))
        b.dataset.id=s.id
        b.append(disc(s),make('span','caption',s.name),make('span','pick-check',glyph('check')))
        grid.append(b)
      }
      if(!grid.childElementCount)grid.append(make('p','folder-empty',term?'没有匹配的网站':'这一页没有散放的网站，可切换其他页面。'))
      grid.scrollTop=0
    }
    scope.onchange=display
    filter.oninput=display
    const actions=make('div','actions')
    if(folder)actions.append(action('解散文件夹',()=>dissolve(folder),'action warn'))
    actions.append(action('取消',folder?()=>open(folder):closePanel,'action'),save)
    const form=make('form','folder-editor',name,make('div','picker-tools',scope,filter),hint,grid,actions)
    form.onsubmit=e=>{
      e.preventDefault()
      if(save.disabled)return
      if(!name.value.trim())return fail('请输入文件夹名称。')
      try{
        const next=clone(),target=next.pages[n]
        const f=folder?target.folders.find(x=>x.id===folder.id):{id:uuid(),slot:-1,items:[]}
        const members=new Map(f.items.map(s=>[s.id,s]))
        for(const p of next.pages){
          p.items=p.items.filter(s=>{
            if(!chosen.has(s.id))return true
            members.set(s.id,s)
            return false
          })
        }
        const removed=f.items.filter(s=>!chosen.has(s.id))
        f.name=name.value.trim()
        f.items=Array.from(chosen,id=>members.get(id))
        if(folder&&removed.length)store.afterMemberRemoved(target,f)
        else if(folder)store.normalizeFolder(f)
        else store.placeFolder(target,f)
        for(const s of removed)returnSite(target,s)
        target.items.sort(bySlot)
        commit(next,folder?'已更新「'+f.name+'」':'已创建「'+f.name+'」',n,{focusFolder:f.id})
      }catch(err){fail(err)}
    }
    display();update()
    show(folder?'编辑文件夹':'新建文件夹',form)
    name.focus()
  }
  return {tile,open,manage,group,receive,dissolve,dropMember}
}
