'use strict'
window.OrbitClock=(()=>{
  const pad=n=>String(n).padStart(2,'0')
  const timeText=n=>(n>=3600?pad(Math.floor(n/3600))+':':'')+pad(Math.floor(n/60)%60)+':'+pad(n%60)
  const left=w=>w.deadline?Math.max(0,Math.ceil((w.deadline-Date.now())/1000)):w.remaining
  const modeOf=w=>w.mode||'daily'
  const styleOf=w=>w.style||(w.mode==='timer'?'analog':'both')
  const clocks=new WeakMap()
  let ticker=0

  function svg(tag,attrs){
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
    return el
  }

  // 时针和分针共用表盘的几何中心。倒计时圆环按剩余比例绘制。
  function dial(timer){
    const s=svg('svg',{viewBox:'0 0 100 100',class:'clock-dial','aria-hidden':true})
    const circle=(r,cls)=>svg('circle',{cx:50,cy:50,r,class:cls})
    if(timer){
      const arc=circle(46,'timer-arc')
      arc.setAttribute('pathLength','100')
      arc.setAttribute('transform','rotate(-90 50 50)')
      s.append(circle(46,'timer-track'),arc)
      return s
    }
    s.append(circle(48,'clock-bezel'))
    for(let i=0;i<60;i++){
      const major=i%5===0
      s.append(svg('path',{d:major?'M50 7v5':'M50 7v1.6',class:major?'tick-major':'tick-minor',transform:'rotate('+i*6+' 50 50)'}))
    }
    for(const [n,x,y] of [[12,50,23],[3,79,52],[6,50,81],[9,21,52]]){
      const number=svg('text',{x,y,'text-anchor':'middle','dominant-baseline':'central'})
      number.textContent=n
      s.append(number)
    }
    s.append(svg('path',{class:'art-hour',d:'M50 54V29'}),svg('path',{class:'art-minute',d:'M50 55V16'}),
      svg('path',{class:'clock-second',d:'M50 59V12'}),circle(3,'clock-pin'))
    return s
  }

  function display(make,w){
    const root=make('span','widget-content widget-alarm clock-face')
    const mode=modeOf(w),style=styleOf(w)
    root.dataset.mode=mode
    root.dataset.style=style
    root.setAttribute('aria-hidden','true')
    root.classList.toggle('off',mode==='daily'&&!w.enabled)
    if(style!=='digital')root.append(dial(mode==='timer'))
    root.append(make('b'),make('small'))
    refresh(root,w)
    return root
  }

  function refresh(face,w){
    const mode=modeOf(w),value=face.querySelector('b'),status=face.querySelector('small')
    if(mode==='timer'){
      const n=left(w),arc=face.querySelector('.timer-arc')
      value.textContent=timeText(n)
      face.classList.toggle('long-time',n>=3600)
      face.classList.toggle('expired',n===0)
      if(arc)arc.style.strokeDasharray=(n/w.seconds*100)+' 100'
      if(!face.classList.contains('blocked'))status.textContent=n===0?'时间到':w.deadline?'倒计时':n===w.seconds?'未开始':'已暂停'
      return
    }
    const now=new Date()
    const [h,m]=mode==='clock'?[now.getHours(),now.getMinutes()]:w.time.split(':').map(Number)
    const s=mode==='clock'?now.getSeconds():0
    const set=(name,degree)=>face.querySelector(name)?.setAttribute('transform','rotate('+degree+' 50 50)')
    set('.art-hour',h%12*30+m/2+s/120)
    set('.art-minute',m*6+s/10)
    set('.clock-second',s*6)
    const text=pad(h)+':'+pad(m)
    if(value.textContent!==text)value.textContent=text
    if(!face.classList.contains('blocked'))status.textContent=mode==='clock'?'本地时间':w.enabled?'每日提醒':'已关闭'
  }

  // 只有当前可见网格共用一个计时器。切页和休眠后按截止时间重新计算。
  function update(){
    clearTimeout(ticker)
    if(document.hidden)return
    let again=false,finished=false
    for(const node of document.querySelectorAll('#grid .clock-face')){
      const tick=clocks.get(node)
      if(!tick)continue
      const state=tick()
      if(state==='active')again=true
      if(state==='finished')finished=true
    }
    if(finished)chrome.runtime.sendMessage({type:'sync-alarms'}).catch(()=>{})
    if(again)ticker=setTimeout(update,1000-Date.now()%1000+10)
  }
  document.addEventListener('visibilitychange',update)
  window.addEventListener('pageshow',update)

  function mount(slot,b,w,{make,action,clone,commit,getCurrent,getData,extras,fail}){
    const face=b.firstElementChild
    const timed=w.mode==='timer'
    let last=timed?left(w):0,play,reset
    if(timed){
      slot.classList.add('countdown-slot')
      let busy=false
      async function change(restart){
        if(busy)return
        busy=true
        const page=getData().pages[getCurrent()]
        try{
          const running=w.deadline&&left(w)>0
          if(!restart&&!running)await extras.requestNotifications()
          if(!slot.isConnected||page!==getData().pages[getCurrent()])return
          const next=clone(),item=next.pages[getCurrent()].widgets.find(v=>v.id===w.id)
          if(!item)return
          if(restart){
            item.remaining=w.seconds
            item.deadline=0
          }else if(running){
            item.remaining=Math.max(1,left(w))
            item.deadline=0
          }else{
            item.remaining=left(w)||w.seconds
            item.deadline=Date.now()+item.remaining*1000
          }
          await commit(next,restart?'倒计时已重置':running?'倒计时已暂停':'倒计时已开始')
        }catch(error){fail(error)}
        finally{busy=false}
      }
      play=action('',()=>change(false),'timer-toggle')
      reset=action('',()=>change(true),'timer-reset')
      reset.setAttribute('aria-label','重置倒计时')
      const icon=svg('svg',{viewBox:'0 0 24 24','aria-hidden':true})
      icon.append(svg('path',{d:'M4 5v6h6M4.4 11a8 8 0 1 1 1.8 6',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round',fill:'none'}))
      reset.append(icon)
      slot.append(make('div','timer-controls',play,reset))
    }
    function tick(){
      const remaining=timed?left(w):0
      const finished=last>0&&remaining===0
      last=remaining
      if(w.mode==='clock'||timed)refresh(face,w)
      const status=face.querySelector('small').textContent
      const text=face.querySelector('b').textContent
      b.setAttribute('aria-label',w.name+' '+text+'，'+status)
      if(timed){
        const label=!remaining?'重来':w.deadline?'暂停':remaining===w.seconds?'开始':'继续'
        if(play.textContent!==label)play.textContent=label
        play.setAttribute('aria-label',label+'倒计时')
      }
      if(finished)return 'finished'
      if(w.mode==='clock'||(remaining&&w.deadline))return 'active'
    }
    if(w.enabled||(timed&&w.deadline&&last)){
      chrome.permissions.contains({permissions:['notifications']})
        .then(ok=>ok&&chrome.notifications.getPermissionLevel()).catch(()=>false).then(level=>{
          if(level==='granted')return
          face.classList.add('off','blocked')
          face.querySelector('small').textContent='需授权'
          tick()
        })
    }
    clocks.set(face,tick)
    tick()
  }

  function editor({make,action},w,original,form,save,name,header){
    const modes={clock:'时钟',daily:'每日闹钟',timer:'倒计时'}
    const layouts={clock:['analog','digital','both'],daily:['analog','digital','both'],timer:['analog','digital']}
    const labels={analog:'表盘',digital:'数字',both:'组合'}
    const choices=make('div','clock-modes'),looks=make('div','clock-looks')
    const time=make('input'),enabled=make('input')
    const daily=make('div','clock-daily',make('label','','提醒时间',time),make('label','option','每天提醒',enabled))
    const inputs=['小时','分钟','秒'].map((unit,i)=>{
      const el=make('input')
      el.name=['hours','minutes','seconds'][i];el.type='number';el.inputMode='numeric'
      el.min='0';el.max=i?'59':'23';el.step='1'
      el.setAttribute('aria-label',unit)
      return el
    })
    const durations=make('div','timer-fields',...inputs.map(el=>make('label','',el,el.getAttribute('aria-label'))))
    const presets=make('div','timer-presets')
    const timer=make('div','clock-duration',durations,presets)
    let mode=modeOf(w),style=styleOf(w)
    const selectedStyle={[mode]:style}
    let previousName=name.value
    const autoName=!original
    time.type='time';time.name='time';time.required=true;time.value=w.time
    enabled.type='checkbox';enabled.name='enabled';enabled.checked=w.enabled
    const duration=()=>inputs.reduce((n,el)=>n*60+Number(el.value),0)
    function setDuration(n){
      const values=[Math.floor(n/3600),Math.floor(n/60)%60,n%60]
      inputs.forEach((el,i)=>el.value=pad(values[i]))
    }
    setDuration(w.seconds||300)
    const starts=()=>mode==='timer'&&(!original||original.mode!=='timer'||duration()!==original.seconds)
    const draft=()=>({
      mode,style,enabled:mode==='daily'&&enabled.checked,time:time.value||w.time,
      seconds:Math.max(1,duration()),remaining:Math.max(1,duration()),deadline:0
    })
    function paint(){
      const state=draft()
      const preview=display(make,state)
      header.replaceWith(preview)
      header=preview
      for(const button of looks.children){
        const v=button.dataset.clockStyle
        button.setAttribute('aria-pressed',String(v===style))
        button.firstChild.replaceWith(display(make,{...state,style:v}))
      }
      for(const button of presets.children)button.setAttribute('aria-pressed',String(Number(button.dataset.duration)===duration()))
      save.textContent=starts()?'开始倒计时':'保存'
    }
    function select(value){
      mode=value
      style=selectedStyle[mode]||'analog'
      if(autoName&&name.value===previousName)name.value=previousName=mode==='daily'?'闹钟':modes[mode]
      for(const item of choices.children)item.setAttribute('aria-pressed',String(item.dataset.clockMode===value))
      daily.hidden=time.disabled=enabled.disabled=mode!=='daily'
      timer.hidden=mode!=='timer'
      inputs.forEach(el=>el.disabled=timer.hidden)
      form.dataset.mode=mode
      looks.replaceChildren(...layouts[mode].map(v=>{
        const label=mode==='timer'&&v==='analog'?'环形':labels[v]
        const button=action('',()=>{selectedStyle[mode]=style=v;paint()},'clock-choice')
        button.dataset.clockStyle=v
        button.append(make('span'),make('span','',label))
        button.setAttribute('aria-label',label)
        return button
      }))
      paint()
    }
    for(const [key,value] of Object.entries(modes)){
      const button=action(value,()=>{if(key!==mode)select(key)},'')
      button.dataset.clockMode=key
      choices.append(button)
    }
    for(const minutes of [1,5,10,25]){
      const button=action(minutes+' 分钟',()=>{setDuration(minutes*60);paint()},'')
      button.dataset.duration=minutes*60
      presets.append(button)
    }
    inputs.forEach(el=>{el.oninput=paint;el.onblur=()=>{if(el.validity.valid)el.value=pad(Number(el.value))}})
    enabled.onchange=time.oninput=paint
    form.insertBefore(choices,form.firstChild)
    form.append(looks,daily,timer)
    select(mode)
    return {
      prepare(){
        if(mode==='timer'&&(!Number.isInteger(duration())||duration()<1||duration()>86399))throw Error('请设置 1 秒到 23 小时 59 分 59 秒之间的倒计时。')
        const state=draft()
        w.enabled=state.enabled
        w.time=state.time
        if(mode==='daily')delete w.mode
        else w.mode=mode
        if(style==='both')delete w.style
        else w.style=style
        const start=starts()
        if(start)Object.assign(w,{seconds:duration(),remaining:duration(),deadline:0})
        else if(mode==='timer')Object.assign(w,{seconds:original.seconds,remaining:original.remaining,deadline:original.deadline})
        else {delete w.seconds;delete w.remaining;delete w.deadline}
        return start
      },
      start(){if(starts())w.deadline=Date.now()+w.seconds*1000}
    }
  }
  return {display,mount,editor,update,left}
})()
