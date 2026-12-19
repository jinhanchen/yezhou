'use strict'
window.OrbitExtras=function({make,action,show,input,store,toast,fail,onClose,getRev}){
  const host='com.orbit.launcher'
  async function request(key,notice){
    if(!await chrome.permissions.request({permissions:[key]}))throw Error(notice)
  }
  async function send(message){
    let response
    try{response=await chrome.runtime.sendNativeMessage(host,message)}
    catch{throw Error('未连接到页舟本机助手，请检查当前用户的助手安装和扩展 ID。')}
    if(response?.ok!==true)throw Error(response?.error||'本机助手未能完成操作。')
    return response
  }
  async function requestNotifications(){
    await request('notifications','未获得通知权限，请允许 Chrome 通知后重试。')
    if(await chrome.notifications.getPermissionLevel()!=='granted')throw Error('请先在 Chrome 中开启通知权限。')
  }
  function prepare(w,original){
    const box=make('div','widget-extra')
    if(w.kind==='alarm'){
      box.append(make('small','','请保持 Chrome 运行，并允许 Windows 显示 Chrome 通知。'))
      box.beforeSave=async start=>{
        if(w.enabled||start)await requestNotifications()
      }
    }else if(w.kind==='map'){
      box.append(make('small','','点开地图后可定位。仅在点「定位」时读取当前位置，OpenStreetMap 会加载附近区域。'))
    }else{
      const path=input('',original?'留空保留原绑定，换电脑后请重新输入':'粘贴 .lnk 快捷方式或 .exe 的完整路径',1024,!original)
      path.name='path';path.autocomplete='off';path.spellcheck=false
      box.append(make('label','','本机程序路径',path),make('small','','在资源管理器里右键「复制文件地址」。仅支持本地程序和无参数的快捷方式，保存时请核对 Windows 确认框中的目标。'))
      box.beforeSave=async()=>{
        box.binding=null
        const value=path.value.trim().replace(/^"([^"]+)"$/,'$1')
        if(!value&&original&&await store.launcher(w.id,getRev()))return
        if(!/^[A-Za-z]:\\[^"*?<>|:\u0000-\u001f]+\.(?:lnk|exe)$/i.test(value))throw Error('请输入本地 .lnk 或 .exe 的完整路径，不含启动参数。')
        await request('nativeMessaging','未获得本机通信权限，无法绑定程序。')
        if(!box.closest('dialog[open]'))return
        const token=crypto.randomUUID()
        await send({action:'bind',id:token,path:value})
        box.binding={id:w.id,token}
      }
    }
    return box
  }
  function locateMap(ready,denied){
    const reject=err=>denied(err?.code===1?'定位被拒绝，请检查 Chrome 和 Windows 的位置权限。':'暂时无法获取位置，请检查网络和系统定位后重试。')
    try{
      navigator.geolocation.getCurrentPosition(({coords})=>ready(coords),reject,
        {timeout:12000,maximumAge:0,enableHighAccuracy:false})
    }catch{reject()}
  }
  function mapFrame(coords){
    const lat=Number(coords.latitude.toFixed(3)),lon=Number(coords.longitude.toFixed(3))
    const src=new URL('https://www.openstreetmap.org/export/embed.html')
    src.searchParams.set('bbox',[lon-.014,lat-.009,lon+.014,lat+.009].map(n=>n.toFixed(3)).join(','))
    src.searchParams.set('layer','mapnik')
    src.searchParams.set('marker',lat+','+lon)
    const frame=make('iframe')
    frame.title='当前位置附近的地图'
    frame.referrerPolicy='no-referrer'
    frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups')
    frame.src=src.href
    return frame
  }
  function showMap(w){
    const idle='点「定位」查看附近地图。开放街图将收到约 100 米精度的位置，关闭后不保留坐标。'
    const info=make('small','',idle)
    info.setAttribute('role','status')
    const viewer=make('div','map-view')
    let requestId=0
    const locate=action('定位',()=>{
      const id=++requestId
      info.textContent='正在获取当前位置…'
      locate.disabled=true
      locateMap(coords=>{
        if(id!==requestId||!viewer.closest('dialog[open]'))return
        locate.disabled=false
        info.textContent='附近区域 · 设备定位精度约 '+Math.ceil(coords.accuracy)+' 米，标记已取近似值。'
        locate.textContent='重新定位'
        viewer.replaceChildren(mapFrame(coords))
      },reason=>{
        if(id!==requestId||!viewer.closest('dialog[open]'))return
        locate.disabled=false
        info.textContent=reason
      })
    },'action primary')
    function clear(){
      requestId++
      viewer.replaceChildren()
      locate.disabled=false
      locate.textContent='定位'
      info.textContent=idle
    }
    const leave=()=>{if(document.hidden)clear()}
    show(w.name,make('div','widget-extra',viewer,info,locate))
    document.addEventListener('visibilitychange',leave)
    onClose(()=>{
      document.removeEventListener('visibilitychange',leave)
      clear()
    })
  }

  // 未定位时只画装饰性街区和指南针，不读取位置或获取地图瓦片。
  function vector(viewBox,cls){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox',viewBox)
    svg.setAttribute('class',cls)
    svg.setAttribute('aria-hidden','true')
    svg.setAttribute('preserveAspectRatio','xMidYMid slice')
    return svg
  }
  function path(svg,d,fill,stroke='none',width=0){
    const p=document.createElementNS(svg.namespaceURI,'path')
    p.setAttribute('d',d)
    p.setAttribute('fill',fill)
    p.setAttribute('stroke',stroke)
    p.setAttribute('stroke-width',width)
    svg.append(p)
  }
  function drawMap(){
    const svg=vector('0 0 240 200','map-drawing')
    path(svg,'M0 0H240V200H0Z','#edf0ee')
    path(svg,'M-8 118L39 98Q52 92 59 110L99 203H0ZM172 0L178 72Q177 83 191 79L249 51V0Z','#b9e9c2')
    path(svg,'M33 0L57 55L95 39L78 0M188 150L201 204L250 181L235 125Z','#dce4e8')
    path(svg,'M-20 33L60 0M-5 83L204 -7M-4 122L248 13M0 161L252 53M15 209L251 105M119 213L248 157M-12 72L47 203M5 -8L98 206M32 -8L127 206M76 -8L170 206M133 -12L222 211M175 -8L253 173','none','#fff',4)
    path(svg,'M156 -16C144 22 164 44 122 85S154 153 99 219','none','#c3eafa',35)
    path(svg,'M156 -16C144 22 164 44 122 85S154 153 99 219','none','#83cff0',30)
    const roads='M-12 30C63 40 79 94 146 103S196 137 259 139M-6 188L81 141C145 107 127 89 178 68L246 38'
    path(svg,roads,'none','#fff',12)
    path(svg,roads,'none','#ffda8a',6)
    path(svg,'M175 -8L185 56Q189 65 199 66L246 66M238 75L196 110Q184 116 178 134L156 208','none','#fff',6)
    path(svg,'M4 183C42 170 29 138 65 133M193 9Q176 45 216 36T254 42','none','#f6fff9',2)
    return svg
  }
  function mapTile(slot,b,w){
    slot.classList.add('map-slot')
    const icon=vector('0 0 24 24','map-compass')
    path(icon,'M12 2L19 20L12 16L5 20Z','#3380f8')
    path(icon,'M12 2V16L5 20Z','#1851bc')
    const status=make('span','map-status','未定位')
    b.querySelector('.widget-map').replaceChildren(drawMap(),icon,status)
    b.setAttribute('aria-label',w.name+'，未定位')
    const viewer=make('div','map-live')
    const locate=action('定位',begin,'map-locate')
    const cross=vector('0 0 24 24','')
    path(cross,'M6 6L18 18M18 6L6 18','none','currentColor',2.2)
    const close=action('',()=>{stop?.();locate.focus({preventScroll:true})},'map-close')
    close.append(cross)
    close.setAttribute('aria-label','关闭地图')
    close.hidden=true
    slot.append(viewer,locate,close)
    let stop
    function begin(){
      const grid=slot.closest('#grid:not(.editing)')
      if(!grid||stop||document.hidden)return
      const controller=new AbortController()
      const {signal}=controller
      const observer=new MutationObserver(()=>stop?.())
      // 翻页会卸下当前网格的 id，重绘会替换子项。即使网格被缓存也不能保留地图。
      observer.observe(grid,{attributes:true,attributeFilter:['id'],childList:true})
      stop=()=>{
        stop=null
        controller.abort()
        observer.disconnect()
        viewer.replaceChildren()
        status.textContent='未定位'
        b.setAttribute('aria-label',w.name+'，未定位')
        locate.hidden=false
        close.hidden=true
      }
      window.addEventListener('pagehide',stop,{signal})
      document.addEventListener('visibilitychange',()=>{if(document.hidden)stop?.()},{signal})
      status.textContent='定位中…'
      locate.hidden=true
      close.hidden=false
      close.focus({preventScroll:true})
      locateMap(coords=>{
        if(signal.aborted||!grid.isConnected||grid.id!=='grid')return
        viewer.replaceChildren(mapFrame(coords))
        b.setAttribute('aria-label',w.name+'，附近区域')
      },reason=>{
        if(signal.aborted)return
        stop()
        toast(reason)
        locate.focus({preventScroll:true})
      })
    }
  }
  async function open(w){
    if(w.kind==='map')return showMap(w)
    if(w.kind!=='app')return
    const token=await store.launcher(w.id,getRev())
    if(!token)return toast('请右键此图标，重新绑定本机程序')
    if(!await chrome.permissions.contains({permissions:['nativeMessaging']}))return fail('请右键此图标重新绑定程序，并允许本机通信。')
    await send({action:'open',id:token})
  }
  return {prepare,open,mapTile,requestNotifications}
}
