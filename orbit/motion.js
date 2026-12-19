'use strict'

;(()=>{
// The gallery preview can share a foreground renderer with the main wallpaper.
// Only the last user of a scene may release its generated textures.
const shared=new Map()
const align={sakura:.78,moonsea:.29,lanterns:.25,raincity:.5}
function changeSubject(previous,next){
  if(Object.hasOwn(align,next))shared.set(next,(shared.get(next)||0)+1)
  if(!shared.has(previous))return
  const remaining=shared.get(previous)-1
  if(remaining)shared.set(previous,remaining)
  else{
    shared.delete(previous)
    if(previous==='raincity')OrbitRain.release()
    else OrbitNature.release(previous)
  }
}

// Only the selected scene owns the foreground canvas and its frame schedule.
window.OrbitMotion = function(canvas){
  const ctx=canvas.getContext('2d')
  if(!ctx)return ()=>{}
  const {PI,sin,cos,random}=Math
  const turn=2*PI
  const range=(a,b)=>a+(b-a)*random()
  const field=(size,make)=>Array.from({length:size},(_,i)=>make(i))
  const wrap=(n,max)=>n-Math.floor(n/max)*max
  const clamp=x=>Math.min(1,Math.max(0,x))
  let scene='',frame=null,clock=0,stamp=0,w=0,h=0,unit=1,particles=[],trails=[]

  // Cache light profiles so each particle is a single small texture blit.
  function texture(width,height,draw){
    const image=document.createElement('canvas')
    image.width=width;image.height=height
    const c=image.getContext('2d')
    const gradient=draw(c)
    c.fillStyle=gradient
    c.fillRect(0,0,width,height)
    return image
  }
  function glow(rgb,core,halo){
    return texture(64,64,c=>{
      const g=c.createRadialGradient(32,32,0,32,32,32)
      g.addColorStop(0,'#fff')
      g.addColorStop(core,'rgba('+rgb+',.96)')
      g.addColorStop(core+.1,'rgba('+rgb+','+halo+')')
      g.addColorStop(.61,'rgba('+rgb+','+(halo*.21)+')')
      g.addColorStop(1,'rgba('+rgb+',0)')
      return g
    })
  }
  let ice,fly,lime,flake,mist,jade,teal
  const curtain=(a,b)=>texture(2,256,c=>{
    const g=c.createLinearGradient(0,0,0,256)
    g.addColorStop(0,a+'00')
    g.addColorStop(.32,a+'24')
    g.addColorStop(.66,b+'61')
    g.addColorStop(.85,b+'aa')
    g.addColorStop(.915,b+'ee')
    g.addColorStop(.94,'#bcffefad')
    g.addColorStop(1,b+'00')
    return g
  })
  function prepare(key){
    ice=fly=lime=flake=mist=jade=teal=null
    petal=lantern=bubble=beam=spray=aura=null
    if(['meteors','polar','whale','moonsea'].includes(key))ice=glow('192,229,255',.11,.42)
    if(key==='polar'){
      jade=curtain('#8964ff','#35f8bb')
      teal=curtain('#925bef','#4dcbff')
    }else if(key==='fireflies'){
      fly=glow('254,239,99',.073,.39)
      lime=glow('174,252,121',.069,.42)
    }else if(key==='snow'){
      flake=glow('230,243,255',.49,.63)
      mist=glow('214,236,255',.23,.72)
    }
  }
  function dot(image,x,y,r,a){
    if(a<.015||x<-r||y<-r||x>w+r||y>h+r)return
    ctx.globalAlpha=clamp(a)
    ctx.drawImage(image,x-r,y-r,2*r,2*r)
  }
  function meteor(initial,index){
    const radius=range(.58,1.34)
    return {
      x:initial?(index*.34+.33)%1+.14:range(.14,1.25),
      y:initial?.02+.17*(index%3):range(-.17,.43),
      start:initial?-range(.35,.73):clock+range(.18,2.7),
      duration:range(1,1.75),slope:range(.53,.86),
      distance:range(.45,.85),radius
    }
  }
  function stars(){
    for(const p of particles){
      const pulse=.5+.5*sin(p.phase+clock*(1.2+p.z*2))
      dot(ice,p.x*w,p.y*h,(3+7*p.z)*unit,.13+.78*pulse*pulse)
    }
  }
  function meteors(){
    stars()
    for(let i=0;i<trails.length;i++){
      const m=trails[i]
      const t=(clock-m.start)/m.duration
      if(t<0)continue
      if(t>=1){trails[i]=meteor(false,i);continue}
      const length=Math.min(w,h*1.85)*m.distance
      const dist=t*length
      const tail=Math.min(dist,(160+122*m.radius)*unit)
      const x=m.x*w-dist,y=m.y*h+dist*(m.slope+.105*t)
      const ax=x+tail,ay=y-tail*(m.slope+.21*t-.105*tail/length)
      const opacity=Math.min(1,t*6,(1-t)*4)
      const g=ctx.createLinearGradient(ax,ay,x,y)
      g.addColorStop(0,'#ad72ef00');g.addColorStop(.58,'#749bfc66')
      g.addColorStop(.92,'#adf3fece');g.addColorStop(1,'#ffffff')
      ctx.beginPath()
      ctx.moveTo(ax,ay)
      ctx.quadraticCurveTo(x+tail/2,y-tail/2*(m.slope+.21*t),x,y)
      ctx.strokeStyle=g
      ctx.globalAlpha=opacity*.18;ctx.lineWidth=6*m.radius*unit;ctx.stroke()
      ctx.globalAlpha=opacity;ctx.lineWidth=1.55*m.radius*unit;ctx.stroke()
      dot(ice,x,y,16*m.radius*unit,opacity)
    }
  }
  function polar(){
    stars()
    const step=Math.max(3,Math.ceil(w/285))
    for(let layer=0;layer<2;layer++){
      const time=clock*(layer?.33:.46)
      const phase=time+layer*2.8
      for(let x=-step;x<w;x+=step){
        const u=x/w*8
        const y=h*(.41+.092*layer+.088*sin(u+phase)+.054*sin(u*1.74-.68*phase)+.014*cos(4.3*u+.6*time))
        const height=h*(.36+.075*sin(2*u+phase)+.045*sin(8*u-phase))
        const ripple=.73+.15*sin(17*u+time)+.12*sin(8*u-1.25*phase)
        const lum=.39+.16*sin(2*u+time)
        ctx.globalAlpha=lum*ripple*(layer?.75:1)
        ctx.drawImage(layer?teal:jade,x,y-height,step,height)
      }
    }
  }
  function fireflies(){
    for(const p of particles){
      const t=clock*(.39+.44*p.z)
      const x=p.x*w+unit*(41*sin(t+p.phase)+18*sin(.75*t+p.x*9))
      const y=p.y*h+unit*(29*cos(t*1.17+p.phase)+13*sin(.6*t+p.y*8))
      const glint=.5+.5*sin(p.phase+t*(1.1+p.x*2)+sin(.73*t))
      const r=unit*(6+18*p.z*p.z)*(1+.21*glint)
      dot(p.x>.44?fly:lime,x,y,r,(.16+.84*glint*glint)*(.52+.48*p.z))
    }
  }
  function snow(){
    const wind=clock*15+32*sin(.72*clock)+76*sin(.24*clock)
    for(const p of particles){
      const speed=.2+p.z*p.z
      const sway=23*sin(clock*(.6+.7*p.z)+p.phase)
      const x=wrap(p.x*(w+40)+unit*(wind*speed+sway),w+40)-20
      const y=wrap(p.y*(h+40)+clock*unit*(19+78*speed),h+40)-20
      const near=p.z>.94
      const r=unit*(near?10+6*p.y:1.7+4*speed)
      dot(near?mist:flake,x,y,r,near?.35:.21+.53*p.z)
    }
  }
  // 缓存前景细节，动效只在当前壁纸可见时绘制。
  function sprite(paint){
    const el=document.createElement('canvas')
    el.width=el.height=80
    paint(el.getContext('2d'))
    return el
  }
  let petal,lantern,bubble,beam,spray,aura
  function sakura(){
    petal??=sprite(c=>{
      const g=c.createLinearGradient(10,8,67,74)
      g.addColorStop(0,'#fff3f8');g.addColorStop(.46,'#ffc2d9');g.addColorStop(1,'#ee6ba2')
      c.fillStyle=g
      c.beginPath()
      c.moveTo(65,72)
      c.bezierCurveTo(27,66,0,35,16,8)
      c.quadraticCurveTo(25,9,32,16)
      c.lineTo(33,5)
      c.bezierCurveTo(63,5,76,43,65,72)
      c.fill()
      c.strokeStyle='#fff9';c.lineWidth=1.5
      c.beginPath();c.moveTo(65,72);c.quadraticCurveTo(51,37,32,16);c.stroke()
    })
    const gust=44*sin(clock*.47)+11*sin(clock*1.2)
    for(const p of particles){
      const depth=.28+p.z*p.z
      const flutter=clock*(1.15+.9*p.z)+p.phase
      const x=wrap(p.x*(w+44)+unit*(clock*38*depth+gust+24*sin(flutter)),w+44)-22
      const y=wrap(p.y*(h+44)+unit*(clock*(24+39*depth)+10*cos(flutter*1.3)),h+44)-22
      const r=(2.3+7.5*p.z*p.z)*unit
      const tilt=.16+.84*Math.abs(cos(flutter*1.4))
      ctx.save()
      ctx.globalAlpha=.43+.48*p.z
      ctx.translate(x,y)
      ctx.rotate(flutter*.72+sin(flutter))
      ctx.drawImage(petal,-r*tilt,-r,2*r*tilt,2*r)
      ctx.restore()
    }
  }
  // 画布与下方图片使用相同的 cover 裁切，雨圈、光束和月光以原图坐标定位。
  function backdrop(anchor=.5){
    const width=Math.max(w,h*1672/941),height=width*941/1672
    return {width,height,x:(w-width)*anchor,y:(h-height)*.5}
  }
  function raincity(){
    const {height,y:top}=backdrop()
    const road=top+height*.665
    const drift=sin(clock*.62)*15
    ctx.strokeStyle='#d4f3ff'
    for(const p of particles){
      const z=p.z*p.z
      const fall=unit*(285+460*z)*clock
      const x=wrap(p.x*(w+20)-fall*.155+drift,w+20)-10
      const y=wrap(p.y*(h+44)+fall,h+44)-22
      const length=(6+22*z)*unit
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-.155*length,y+length)
      ctx.globalAlpha=.095+.25*z
      ctx.lineWidth=.55+z*.75
      ctx.stroke()
    }
    if(road>=h)return
    for(const p of trails){
      const f=wrap(p.phase+clock*(.92+p.z*.52),1)
      const radius=(2+f*18)*(.45+p.y)*unit
      ctx.beginPath()
      ctx.ellipse(w*p.x,road+(h-road)*p.y,radius,radius*(.09+.07*p.y),0,0,turn)
      ctx.globalAlpha=(1-f)*.37
      ctx.lineWidth=unit*.85
      ctx.stroke()
    }
  }
  // Fish move through the water in staggered schools. The tail phase travels out from
  // the caudal peduncle, with a sunlit edge that brightens as each fish turns.
  function shoal(time,x0,y0,z,count){
    for(let i=0;i<count;i++){
      const row=Math.floor(i/5),side=(i%5)-2
      const beat=time*(5.8+.85*sin(i*42))+i*15
      const d=z*(.75+.32*(.5+.5*cos(i*37)))
      const x=x0+(row*74+Math.abs(side)*21+27*sin(i*97)+12*sin(.95*time+i))*z
      const y=y0+(side*29+17*cos(i*57)+17*sin(.72*time+i*.55)-row*7)*z
      const tail=5.4*sin(beat),tip=7*sin(beat-.82)
      const tilt=-.14+.12*cos(.59*time+i*.3)
      ctx.save()
      ctx.translate(x,y);ctx.rotate(tilt);ctx.scale(d,d)
      ctx.globalAlpha=.68+.15*sin(i*7)
      ctx.fillStyle='#093750'
      ctx.beginPath();ctx.moveTo(-22,0)
      ctx.bezierCurveTo(-13,-8,6,-4,15,tail*.35-1)
      ctx.quadraticCurveTo(19,tail*.65,25,tip-5)
      ctx.lineTo(22,tip);ctx.lineTo(25,tip+5)
      ctx.quadraticCurveTo(19,tail*.65,15,tail*.35+1)
      ctx.bezierCurveTo(4,4,-13,6,-22,0);ctx.fill()
      ctx.strokeStyle='#adf6ff';ctx.lineWidth=1.3
      ctx.globalAlpha=.31+.26*cos(.4*beat)
      ctx.beginPath();ctx.moveTo(-20,-.7)
      ctx.bezierCurveTo(-11,-6,1,-3,14,tail*.35-.6)
      ctx.stroke()
      ctx.restore()
    }
  }
  function school(){
    const {width,height,x,y}=backdrop(.56)
    ctx.save();ctx.translate(x,y);ctx.scale(width/1672,height/941)
    for(let i=0;i<3;i++){
      const time=clock+13*i
      const start=1850-wrap(1360+time*58,2262)
      const depth=.67+.17*cos(i*2.2)
      shoal(time,start,643+71*sin(time*.28)+27*i,depth,18+3*i)
    }
    ctx.restore()
  }
  function whale(){
    beam??=texture(96,48,c=>{
      const g=c.createRadialGradient(48,0,0,48,0,48)
      g.addColorStop(0,'#b9fbff');g.addColorStop(1,'#6debff00')
      return g
    })
    bubble??=sprite(c=>{
      const g=c.createRadialGradient(40,40,6,40,40,36)
      g.addColorStop(0,'#06538518');g.addColorStop(.7,'#5ecbff22')
      g.addColorStop(.91,'#a0edffab');g.addColorStop(1,'#a2edff00')
      c.fillStyle=g;c.fillRect(0,0,80,80)
      c.fillStyle='white';c.beginPath();c.ellipse(26,18,10,5,-.6,0,turn);c.fill()
    })
    const {width,height,x,y}=backdrop(.56)
    ctx.save()
    ctx.globalCompositeOperation='lighter'
    for(let i=0;i<11;i++){
      const wave=clock*.54+i*4
      ctx.save()
      ctx.translate(x+width*(.045+i*.027+.009*sin(wave)),y+height*.024)
      ctx.rotate(-.18-i*.054+.056*cos(wave*.82))
      ctx.globalAlpha=.06+.039*sin(wave)
      const size=width*(.035+.039*(i%3))
      ctx.drawImage(beam,-size/2,0,size,height*.825)
      ctx.restore()
    }
    ctx.restore()
    for(const p of particles){
      const z=p.z*p.z,t=p.phase+clock*(.56+.63*z)
      const dx=wrap(p.x*w+unit*(clock*(18+21*z)+20*sin(t)+6*sin(1.8*t)),w+28)-14
      const dy=wrap(p.y*(h+26)-clock*unit*(10+38*z),h+26)-13
      dot(p.z>.71?bubble:ice,dx,dy,unit*(1.1+4.7*z),.26+.28*z+.11*sin(t*3))
    }
  }
  function lanterns(){
    lantern??=sprite(c=>{
      const g=c.createRadialGradient(40,59,2,40,49,49)
      g.addColorStop(0,'#fffbd0');g.addColorStop(.26,'#ffc551')
      g.addColorStop(.62,'#ff7635');g.addColorStop(1,'#ba301a')
      c.fillStyle=g
      c.beginPath();c.moveTo(21,66);c.lineTo(12,17)
      c.bezierCurveTo(12,0,68,0,68,17)
      c.lineTo(59,66);c.quadraticCurveTo(40,75,21,66);c.fill()
      c.fillStyle='#83240f'
      c.beginPath();c.ellipse(40,67,19,4,0,0,turn);c.fill()
      c.fillStyle='#ffeb78'
      c.beginPath();c.ellipse(40,66,6,5,0,0,turn);c.fill()
    })
    aura??=glow('255,140,43',.12,.58)
    for(const p of particles){
      const z=p.z**3
      const age=wrap(p.y+clock*(.017+.025*z),1)
      const wind=p.phase+clock*.58
      const x=w*(.18+.69*p.x+.06*age)+unit*15*sin(wind)
      const y=h*(.63+.15*z-age*.85)
      const r=unit*(2+14*z)*(.7+.53*age)
      const light=Math.min(age*10,1,(1-age)*9)*(.73+.2*p.z+.06*sin(wind*6))
      dot(aura,x,y,r*3.35,light*.88)
      ctx.save();ctx.translate(x,y);ctx.rotate(.13*cos(wind)-.07)
      ctx.globalAlpha=light;ctx.drawImage(lantern,-r,-r,r*2,r*2);ctx.restore()
    }
  }
  function moonsea(){
    spray??=glow('73,218,255',.095,.52)
    const {width,height,x,y}=backdrop(.29)
    for(const p of particles){
      const ripple=p.phase+clock*(1.45+p.z)
      const shimmer=.5+.5*cos(ripple*2.1)
      if(p.y<.2){
        dot(ice,p.x*w,y+height*p.y,unit*(2.5+4*p.z),.58*shimmer)
      }else if(p.y<.58){
        const d=(p.y-.2)/.38
        const dx=x+width*(.29+(p.x-.5)*(.095+.145*d)+.008*sin(ripple))
        const dy=y+height*(.539+.36*d+.005*cos(ripple))
        const radius=(3+9*p.z)*unit
        ctx.globalAlpha=shimmer*.93
        ctx.drawImage(ice,dx-radius,dy-2*unit,2*radius,4*unit)
      }else{
        const u=(p.x*w-x)/width
        const wave=clock*.96+u*9
        const shore=.99-.13*u-.215*u*u+.009*sin(14*u+clock*.6)
        const dy=y+height*(shore-.052*p.z+.009*sin(wave))
        dot(spray,p.x*w,dy,unit*(2.5+7.5*p.z),(.55+.43*sin(wave))*shimmer)
      }
    }
  }
  const scenes={meteors,polar,fireflies,snow,sakura,raincity,whale,lanterns,moonsea}
  // Foreground passes use image coordinates so that the projected street and shoreline
  // stay aligned with CSS object-fit:cover, including the overscan for background blur.
  function subject(){
    if(scene==='whale')return school()
    if(!Object.hasOwn(align,scene))return
    const {width,height,x,y}=backdrop(align[scene])
    ctx.save()
    ctx.translate(x,y);ctx.scale(width/1672,height/941)
    if(scene==='raincity'){
      if(!layer||!layer.hidden)OrbitRain(ctx,clock)
    }else OrbitNature(scene,ctx,clock)
    ctx.restore()
  }
  // Use the original poster until a clean road image or the first decoded whale frame
  // is ready. Release the decoder when the tab is hidden or a different scene is selected.
  let layer
  function setLayer(){
    if(layer){
      layer.onload=layer.onplaying=layer.onerror=null
      layer.remove()
      if(layer.tagName==='VIDEO'){
        layer.pause()
        layer.removeAttribute('src')
        layer.load()
      }
      layer=null
    }
    if(!canvas.parentElement||!['raincity','whale'].includes(scene))return
    const animate=scene==='whale'
    const el=document.createElement(animate?'video':'img')
    el.className='scene-layer '+scene
    el.hidden=true
    layer=el
    canvas.before(el)
    const ready=()=>{if(layer===el)el.hidden=false}
    el.onerror=()=>{el.hidden=true}
    if(animate){
      el.loop=true;el.muted=true;el.playsInline=true
      el.onplaying=ready
      el.src='wallpapers/whale-swim.webm'
      el.play().catch(()=>{})
    }else{
      el.alt=''
      el.onload=ready
      el.src='wallpapers/raincity-clear.webp'
    }
  }
  function draw(){
    ctx.clearRect(0,0,w,h)
    subject()
    scenes[scene]()
    ctx.globalAlpha=1
  }
  function resize(force=false){
    if(!scene)return
    const width=canvas.clientWidth||innerWidth,height=canvas.clientHeight||innerHeight
    const scale=Math.min(devicePixelRatio||1,1.5,Math.sqrt(1200000/(width*height)))
    const nextW=Math.max(1,Math.round(width*scale)),nextH=Math.max(1,Math.round(height*scale))
    if(!force&&nextW===w&&nextH===h)return
    w=nextW;h=nextH
    if(canvas.width!==w)canvas.width=w
    if(canvas.height!==h)canvas.height=h
    unit=Math.max(canvas.id==='effects'?.58:.1,Math.min(w/1000,h/730,1.35))
    draw()
  }
  function update(now){
    if(!scene)return
    const delta=now-stamp
    if(delta>=1000/30-1){
      clock+=Math.min(.085,delta/1000)
      stamp=now
      draw()
    }
    frame=requestAnimationFrame(update)
  }
  // 调整模糊度会改变背景的外扩范围，即使窗口本身没有改变尺寸。
  const bounds=new ResizeObserver(()=>resize())
  return function setScene(key){
    const next=Object.hasOwn(scenes,key)?key:''
    if(scene===next)return
    if(frame!==null)cancelAnimationFrame(frame)
    bounds.disconnect()
    changeSubject(scene,next)
    frame=null;scene=next;clock=0
    setLayer()
    prepare(scene)
    particles=[];trails=[]
    // Clearing pixels alone retains a full-size bitmap in every background tab.
    if(!scene){
      w=h=0
      canvas.width=canvas.height=1
      return
    }
    const count={meteors:115,polar:74,fireflies:82,snow:248,
      sakura:85,raincity:360,whale:128,lanterns:24,moonsea:340}[scene]
    particles=field(count,()=>({
      x:random(),y:scene==='fireflies'?range(.19,1):scene==='polar'?range(0,.58):random(),
      z:random(),phase:random()*turn
    }))
    if(scene==='meteors')trails=field(7,i=>meteor(i<3,i))
    if(scene==='raincity')trails=field(45,()=>({x:random(),y:random(),z:random(),phase:random()}))
    bounds.observe(canvas)
    resize(true)
    stamp=performance.now()
    frame=requestAnimationFrame(update)
  }
}
})()
