'use strict'
;(()=>{
  const labels={note:'便签',alarm:'闹钟',album:'相册',map:'地图',app:'本机应用'}
  const art=document.getElementById('widget-art').content
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  function photo(src){
    const img=new Image()
    img.alt='';img.draggable=false;img.src=src
    return img
  }
  function face({make},w,preview=false){
    if(w.kind==='alarm'&&!preview)return OrbitClock.display(make,w)
    const icon=art.querySelector('[data-art="'+w.kind+'"]').cloneNode(true)
    const el=make('span','widget-content widget-'+w.kind,icon)
    el.setAttribute('aria-hidden','true')
    if(w.kind==='note'&&w.text&&!preview){
      icon.querySelector('.art-lines').remove()
      el.append(make('span','',w.text.slice(0,64)))
    }
    if(w.kind==='album'&&w.photos.length&&!preview){
      const image=photo(w.photos[0]),{x,y}=OrbitStore.frameOf(w)
      image.style.objectPosition=x+'% '+y+'%'
      el.replaceChildren(image)
    }
    return el
  }

  async function compress(file){
    if(!/^image\/(jpeg|webp|png|avif|gif)$/i.test(file.type))throw Error('请选择 JPG、PNG、WebP、AVIF 或 GIF 图片。')
    let source
    try{source=await createImageBitmap(file)}catch{throw Error('无法读取「'+file.name+'」，请换一张图片。')}
    try{
      const canvas=document.createElement('canvas')
      const ctx=canvas.getContext('2d',{alpha:false})
      let scale=Math.min(1,1920/Math.max(source.width,source.height))
      for(const quality of [.91,.83,.76,.72,.68,.65]){
        canvas.width=Math.max(1,Math.round(source.width*scale))
        canvas.height=Math.max(1,Math.round(source.height*scale))
        ctx.imageSmoothingQuality='high'
        ctx.fillStyle='white'
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.drawImage(source,0,0,canvas.width,canvas.height)
        const url=canvas.toDataURL('image/jpeg',quality)
        if(url.startsWith('data:image/jpeg;base64,')&&url.length<=512*1024*4/3)return url
        scale*=.8
      }
      throw Error('「'+file.name+'」压缩后仍然过大，请换一张图片。')
    }finally{source.close()}
  }

  function OrbitWidgets({make,action,glyph,mini,submit,input,show,fail,confirmation,closePanel,clone,commit,contextMenu,
    uuid,getData,getCurrent,store,maxPages=()=>store.pageLimit,extras}){
    const draw=(w,preview=false)=>face({make},w,preview)
    function draft(kind){
      const defaults={note:{text:''},alarm:{time:'08:00',enabled:true},album:{photos:[]}}
      return {id:uuid(),name:labels[kind],slot:0,span:1,kind,...defaults[kind]}
    }
    function add(){
      const choices=make('div','widget-choices')
      for(const [kind,name] of Object.entries(labels)){
        const b=action('',()=>edit(draft(kind)),'widget-choice')
        b.dataset.add=kind
        b.append(draw(draft(kind),true),make('span','',kind==='alarm'?'时钟与闹钟':name))
        b.style.setProperty('--sequence',choices.childElementCount)
        choices.append(b)
      }
      show('添加小组件',choices)
    }
    function tile(w,editing){
      const configure=()=>edit(structuredClone(w),w)
      const open=()=>{
        if(w.kind==='alarm')configure()
        else if(w.kind==='note'||w.kind==='album')detail(w)
        else Promise.resolve(extras.open(w)).catch(fail)
      }
      const b=action('',editing?configure:open,'site widget-tile')
      b.dataset.widget=w.id;b.dataset.kind=w.kind
      b.draggable=true
      b.append(draw(w),make('span','caption',w.name))
      b.setAttribute('aria-haspopup','menu')
      b.oncontextmenu=e=>contextMenu(e,b,w.name,[
        ['打开','open',open],
        ['设置','sliders',configure],
        ['删除小组件','trash',()=>remove(w,closePanel)]
      ])
      const slot=make('div','slot',b)
      slot.dataset.slot=w.slot
      if(w.kind!=='app'){
        const frame=store.frameOf(w)
        slot.classList.add('widget-slot')
        slot.style.setProperty('--frame-w',frame.cols)
        slot.style.setProperty('--frame-h',frame.rows)
        b.setAttribute('aria-label',w.name)
        const face=b.firstElementChild
        if(w.kind==='note'){
          face.replaceChildren(make('strong','',w.name),make('span','',w.text))
        }else if(w.kind==='alarm'){
          OrbitClock.mount(slot,b,w,{make,action,clone,commit,getCurrent,getData,extras,fail})
        }else if(w.kind==='map'){
          face.replaceChildren()
          extras.mapTile(slot,b,w)
        }
        if(editing){
          // 相册封面拖动用于取景，从左上角移动整个相册。
          b.draggable=w.kind!=='album'
          frameEditor(slot,b,w)
        }
      }
      return slot
    }

    // 直接在网格上修改构图。只保存尺寸和取景百分比，照片本身保持不变。
    function frameEditor(slot,b,w){
      const page=getData().pages[getCurrent()],base=store.frameOf(w)
      const index=getCurrent()
      const limit=store.frameLimit(w.kind)
      const expandable=w.kind==='note'||w.kind==='album'
      const resize=mini('调整大小','resize',sizes)
      resize.classList.add('widget-resize')
      if(expandable)resize.classList.add('large-sizes')
      const mover=mini('拖动小组件','move',()=>edit(structuredClone(w),w))
      mover.classList.add('widget-move')
      mover.draggable=true
      const badge=make('span','widget-dimensions')
      badge.hidden=true
      slot.append(mover,resize,badge)
      const start=f=>store.resizeStart(page,w,f)
      const fits=f=>start(f)>=0
      const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
      const image=b.querySelector('.widget-album img')
      const apply=f=>{
        const origin=start(f)
        const dx=origin%12-w.slot%12,dy=Math.floor(origin/12)-Math.floor(w.slot/12)
        slot.style.translate=origin!==w.slot&&matchMedia('(min-width:951px)').matches?
          'calc(var(--cell) * '+dx+') calc(var(--cell) * '+dy+')':''
        slot.style.setProperty('--frame-w',f.cols)
        slot.style.setProperty('--frame-h',f.rows)
        if(image)image.style.objectPosition=f.x+'% '+f.y+'%'
      }
      async function save(f){
        if(!slot.isConnected||getCurrent()!==index||getData().pages[index]!==page)return apply(base)
        if(!fits(f)){apply(base);return fail('这里没有足够的连续空位，请先移动小组件或周围图标。')}
        if(f.cols===base.cols&&f.rows===base.rows&&f.x===base.x&&f.y===base.y)return
        const next=clone(),item=next.pages[getCurrent()].widgets.find(v=>v.id===w.id)
        if(!item)return
        item.frame=f
        item.slot=start(f)
        next.pages[getCurrent()].widgets.sort((a,b)=>a.slot-b.slot)
        const resized=f.cols!==base.cols||f.rows!==base.rows
        const ok=await commit(next,resized?'已调整小组件大小':'已调整照片位置')
        if(!ok)return apply(base)
        const tile=document.querySelector('#grid [data-widget="'+CSS.escape(w.id)+'"]')
        tile?.scrollIntoView({block:'nearest',inline:'nearest'})
      }
      function customSize(){
        const grid=make('div','size-grid'),value=make('strong','')
        const status=make('div','size-reading',make('span','','宽 × 高'),value)
        grid.setAttribute('role','group')
        grid.setAttribute('aria-label','按格选择尺寸')
        const cells=[]
        let selected
        function highlight(f){
          value.textContent=f.cols+' × '+f.rows
          for(const cell of cells)
            cell.button.classList.toggle('in-size',cell.cols<=f.cols&&cell.rows<=f.rows)
        }
        for(let rows=1;rows<=limit.rows;rows++){
          for(let cols=1;cols<=limit.cols;cols++){
            const f={...base,cols,rows}
            const current=cols===base.cols&&rows===base.rows
            const button=action('',()=>current?closePanel():save(f),'')
            button.setAttribute('aria-label',cols+' × '+rows)
            button.setAttribute('aria-pressed',String(current))
            button.disabled=!fits(f)
            button.tabIndex=current?0:-1
            if(current)selected=button
            if(!button.disabled){
              button.onpointerenter=()=>highlight(f)
              button.onfocus=()=>highlight(f)
              button.onkeydown=e=>{
                const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
                const step=directions[e.key]
                if(!step)return
                e.preventDefault()
                const target=cells.find(c=>c.cols===cols+step[0]&&c.rows===rows+step[1])
                if(!target||target.button.disabled)return
                button.tabIndex=-1
                target.button.tabIndex=0
                target.button.focus()
              }
            }
            cells.push({button,cols,rows})
            grid.append(button)
          }
        }
        grid.onpointerleave=()=>highlight(cells.find(c=>c.button===document.activeElement)||base)
        show('自定义尺寸',status,grid,make('small','size-hint','选择右下角的格子即可应用。暗格表示空间不足。'))
        selected.focus({preventScroll:true})
        highlight(base)
      }
      function sizes(e){
        const presets=[[1,1],[2,1],[1,2],[2,2],[3,2],[4,2],[3,3],[4,3]]
        if(expandable)presets.push([4,4],[5,3],[6,4],[8,4])
        const entries=presets.map(([cols,rows])=>{
          const f={...base,cols,rows}
          return [cols+' × '+rows,base.cols===cols&&base.rows===rows?'check':'grid',()=>save(f),!fits(f)]
        })
        if(expandable)entries.push(null,['自定义尺寸','resize',customSize])
        if(image)entries.push(['照片居中','image',()=>save({...base,x:50,y:50})])
        contextMenu(e,resize,'调整大小',entries)
      }
      function gesture(target,pan){
        const click=target.onclick
        let moved=false
        target.onclick=e=>{if(e.detail&&moved){e.preventDefault();return}click(e)}
        target.onpointerdown=down=>{
          if(!down.isPrimary||down.button!==0)return
          moved=false
          const id=down.pointerId,cell=slot.getBoundingClientRect().height/base.rows
          const visibleCols=Number(getComputedStyle(slot).getPropertyValue('--cols'))||12
          const frame={...base}
          let overflowX=0,overflowY=0
          if(pan){
            if(!image.naturalWidth)return
            const scale=Math.max(image.clientWidth/image.naturalWidth,image.clientHeight/image.naturalHeight)
            overflowX=scale*image.naturalWidth-image.clientWidth
            overflowY=scale*image.naturalHeight-image.clientHeight
          }
          const controller=new AbortController(),opts={signal:controller.signal}
          target.setPointerCapture(id)
          slot.classList.add('adjusting')
          function finish(accept){
            controller.abort()
            if(target.hasPointerCapture(id))target.releasePointerCapture(id)
            slot.classList.remove('adjusting','framing','blocked')
            badge.hidden=true
            if(!moved)return
            if(accept)save(frame)
            else apply(base)
          }
          function update(e){
            if(e.pointerId!==id)return
            const dx=e.clientX-down.clientX,dy=e.clientY-down.clientY
            if(!moved&&Math.hypot(dx,dy)<4)return
            moved=true
            slot.classList.add('framing')
            if(pan){
              if(overflowX>1)frame.x=clamp(Math.round(base.x-dx*100/overflowX),0,100)
              if(overflowY>1)frame.y=clamp(Math.round(base.y-dy*100/overflowY),0,100)
            }else{
              const delta=Math.round(dx/cell)
              frame.cols=delta<0?Math.max(1,Math.min(base.cols,visibleCols)+delta):
                clamp(base.cols+delta,1,limit.cols)
              frame.rows=clamp(base.rows+Math.round(dy/cell),1,limit.rows)
              const allowed=fits(frame)
              slot.classList.toggle('blocked',!allowed)
              badge.hidden=false
              badge.textContent=allowed?frame.cols+' × '+frame.rows:'空间不足'
              if(!allowed)return
            }
            apply(frame)
          }
          target.addEventListener('pointermove',update,opts)
          target.addEventListener('pointerup',e=>{if(e.pointerId===id){update(e);finish(true)}},opts)
          const cancel=()=>finish(false)
          window.addEventListener('lostpointercapture',e=>{
            if(e.pointerId===id)cancel()
          },{...opts,capture:true})
          target.addEventListener('pointercancel',cancel,opts)
          window.addEventListener('blur',cancel,opts)
          window.addEventListener('resize',cancel,opts)
          window.addEventListener('keydown',e=>{
            if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel()}
          },{...opts,capture:true})
        }
      }
      gesture(resize,false)
      if(image){
        gesture(b,true)
        b.setAttribute('aria-description','拖动照片调整取景，点按打开相册设置')
      }
    }

    function detail(w){
      const change=action('编辑',()=>edit(structuredClone(w),w),'text-link','edit')
      const bar=make('div','widget-bar',change)
      const box=make('div','widget-detail',bar)
      if(w.kind==='note')box.prepend(make('div','widget-paper',w.text))
      else{
        const photos=w.photos,image=photo(photos[0])
        let index=0
        box.prepend(image)
        if(photos.length>1){
          const count=make('small','','1 / '+photos.length)
          count.setAttribute('aria-live','polite')
          function step(delta){
            index=(index+delta+photos.length)%photos.length
            image.src=photos[index]
            if(!reduced.matches){
              image.getAnimations().forEach(a=>a.cancel())
              image.animate([{opacity:.35,transform:'translateX('+delta*18+'px)'},{opacity:1,transform:'translateX(0)'}],
                {duration:240,easing:'cubic-bezier(.22,1,.36,1)'})
            }
            count.textContent=(index+1)+' / '+photos.length
          }
          const prev=mini('上一张','next',()=>step(-1)),next=mini('下一张','next',()=>step(1))
          bar.prepend(prev,count,next)
          image.onclick=()=>step(1)
          box.onkeydown=e=>{
            if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
              e.preventDefault()
              step(e.key==='ArrowLeft'?-1:1)
            }
          }
        }
      }
      show(w.name,box)
      change.focus({preventScroll:true})
    }

    function photoPicker(w,save){
      const field=make('input'),strip=make('div','widget-photos'),status=make('small')
      field.type='file';field.name='photos';field.multiple=true
      field.accept='image/jpeg,image/png,image/webp,image/avif,image/gif'
      const picker=make('label','widget-file',glyph('plus'),'添加照片',field)
      const box=make('div','widget-picker',picker,strip,status)
      status.setAttribute('role','status')
      function render(){
        strip.replaceChildren(...w.photos.map((src,i)=>{
          const remove=mini('移除第 '+(i+1)+' 张照片','close',()=>{
            w.photos.splice(i,1)
            if(!i&&w.frame)Object.assign(w.frame,{x:50,y:50})
            render()
          })
          return make('span','',photo(src),remove)
        }))
        status.textContent=w.photos.length+' / 9 张 · 第一张作为封面'
        field.disabled=picker.hidden=w.photos.length===9
      }
      field.onchange=async()=>{
        const files=[...field.files]
        field.value=''
        if(files.length+w.photos.length>9)return fail('一个相册最多放 9 张照片。')
        save.disabled=field.disabled=true
        strip.inert=true
        try{
          const added=[]
          for(const file of files){
            status.textContent='正在处理第 '+(added.length+1)+' 张照片…'
            added.push(await compress(file))
            if(!box.isConnected)return
          }
          w.photos.push(...added)
        }catch(e){if(box.isConnected)fail(e)}
        finally{strip.inert=save.disabled=false;render()}
      }
      render()
      return box
    }

    function remove(original,cancel){
      const note=original.kind==='app'?'删除后将解除本机绑定，撤销只能恢复图标。':''
      confirmation('删除小组件','确定删除「'+original.name+'」及其内容吗？'+note,()=>{
        const next=clone(),page=next.pages[getCurrent()]
        // 旧备份的助手没有 id，按所在格定位，避免连带移除同页的其他助手。
        const index=page.widgets.findIndex(item=>original.id?item.id===original.id:!item.id&&item.slot===original.slot)
        if(index<0)return fail('这个小组件已移动，请重新打开。')
        page.widgets.splice(index,1)
        commit(next,'已删除「'+original.name+'」')
      },cancel)
    }
    function edit(w,original){
      const kind=w.kind,save=submit(),name=input(w.name,'小组件名称',128,true)
      name.name='name'
      const mark=draw(w,true)
      const form=make('form','widget-form',make('div','widget-name',mark,make('label','','名称',name)))
      form.dataset.kind=kind
      form.oninput=()=>{document.getElementById('error').hidden=true}
      name.oninput=()=>{w.name=name.value}
      if(kind==='note'){
        const text=make('textarea')
        text.name='text';text.value=w.text;text.maxLength=4000;text.required=true
        text.placeholder='写下要记住的事…'
        text.oninput=()=>{w.text=text.value}
        form.append(make('label','','内容',text))
      }
      const clock=kind==='alarm'?OrbitClock.editor({make,action},w,original,form,save,name,mark):null
      if(kind==='album')form.append(photoPicker(w,save))
      const extra=['alarm','app','map'].includes(kind)?extras.prepare(w,original):null
      if(extra)form.append(extra)
      const buttons=make('div','actions',action('取消',original?closePanel:add),save)
      if(original){
        const del=action('删除',()=>remove(original,()=>edit(w,original)),'action warn')
        del.dataset.widgetDelete=''
        buttons.prepend(del)
      }
      form.append(buttons)
      form.onsubmit=async e=>{
        e.preventDefault()
        if(save.disabled)return
        w.name=name.value.trim()
        if(!w.name)return fail('请输入小组件名称。')
        if(kind==='note'&&!w.text.trim())return fail('请填写便签内容。')
        if(kind==='album'&&!w.photos.length)return fail('请先选择照片。')
        let index=getCurrent()
        const pages=getData().pages
        if(!original){
          while(index<pages.length&&store.free(pages[index])<0)index++
          if(index>=maxPages())return fail('已达到导览页上限，请先腾出空位。')
        }
        form.inert=save.disabled=true
        try{
          const start=clock?.prepare()
          if(extra?.beforeSave)await extra.beforeSave(start)
          if(start)clock.start()
          if(!form.isConnected||!form.closest('dialog[open]')||getData().pages!==pages)return
          const next=clone()
          if(!next.pages[index]){
            next.pages.push({id:uuid(),name:'新页面 '+(index+1),icon:'pager-grid',items:[],widgets:[]})
          }
          const page=next.pages[index]
          if(original){
            const i=page.widgets.findIndex(item=>item.id===original.id)
            if(i<0)throw Error('小组件已变更，请重新打开。')
            page.widgets[i]=w
          }else{
            const frame={cols:2,rows:2,x:50,y:50}
            const start=kind==='app'?-1:store.free(page,frame)
            if(start>=0)w.frame=frame
            w.slot=start<0?store.free(page):start
            page.widgets.push(w)
          }
          const saved=await commit(next,original?'已更新「'+w.name+'」':'已添加到「'+page.name+'」',index,{binding:extra?.binding})
          if(saved&&!original){
            const item=document.querySelector('#grid [data-widget="'+CSS.escape(w.id)+'"]')
            item?.scrollIntoView({block:'nearest',inline:'nearest'})
            if(item&&!reduced.matches)item.animate([{opacity:.15,transform:'translateY(9px) scale(.8)'},{opacity:1,transform:'translateY(0) scale(1)'}],
              {duration:310,easing:'cubic-bezier(.22,1,.36,1)'})
          }
        }catch(error){if(form.closest('dialog[open]'))fail(error)}
        finally{form.inert=save.disabled=false}
      }
      show((original?'编辑':'添加')+(kind==='alarm'?'时钟与闹钟':labels[kind]),form)
      ;(form.querySelector('textarea')||name).focus()
    }
    return {add,tile,remove}
  }
  OrbitWidgets.face=face
  window.OrbitWidgets=OrbitWidgets
})()
