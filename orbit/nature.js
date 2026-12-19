'use strict'

// Draw in the wallpaper's 1672 × 941 coordinates. The caller handles framing and timing.
window.OrbitNature=(()=>{
  const {sin,cos,PI}=Math
  const tau=PI*2
  const clamp=x=>Math.min(1,Math.max(0,x))
  const wrap=x=>x-Math.floor(x)
  const smooth=x=>x*x*(3-2*x)
  const mix=(a,b,t)=>a+(b-a)*t

  function canvas(width,height){
    const el=document.createElement('canvas')
    el.width=width;el.height=height
    return el
  }

  // A small repeating noise lattice keeps foam and fog deterministic across repaints.
  let values
  function lattice(){
    const data=new Float32Array(65536)
    let seed=5783
    for(let i=0;i<data.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      data[i]=seed/4294967296
    }
    return data
  }
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y)
    const a=i&255,b=(i+1)&255,u=(j&255)<<8,v=((j+1)&255)<<8
    const dx=smooth(x-i)
    return mix(mix(values[u+a],values[u+b],dx),mix(values[v+a],values[v+b],dx),smooth(y-j))
  }

  // Glints are long and dim in the distance and break into shorter pulses nearby.
  let spark
  function makeSpark(){
    const el=canvas(80,18)
    const lens=el.getContext('2d')
    lens.scale(1,.225)
    const shine=lens.createRadialGradient(40,40,0,40,40,40)
    shine.addColorStop(0,'#fffbdb')
    shine.addColorStop(.21,'#ffdecca8')
    shine.addColorStop(1,'#ffecd600')
    lens.fillStyle=shine;lens.fillRect(0,0,80,80)
    return el
  }
  function ripples(c,t,moon){
    spark??=makeSpark()
    const count=moon?239:162
    for(let i=0;i<count;i++){
      const depth=values[i],phase=values[i+250]*tau
      const angle=(moon?2.3:1.76)*t+phase
      const glint=.5+.5*sin(angle+sin(phase*14+t))
      const x=(moon?484:502)+(values[i+500]-.5)*(moon?148+182*depth:105+211*depth)+sin(angle)*(5+depth*11)
      const y=(moon?505:660)+depth*(moon?351:232)+cos(angle*.72)*(1+depth*4)
      const span=(6+depth*18+values[i+750]*27)*(.65+.65*glint)
      c.globalAlpha=(moon?.92:.61)*glint*glint
      c.drawImage(spark,x-span/2,y,span,(moon?3:2)+depth*3)
    }
  }

  // Petal ridges, sepals and gold stamens are painted once, then carried by each twig.
  function bloom(shade){
    const el=canvas(80,80)
    const c=el.getContext('2d')
    c.translate(40,40)
    const g=c.createLinearGradient(0,0,0,-36)
    g.addColorStop(0,'#a52052');g.addColorStop(.34,shade?'#b54776':'#db648a')
    g.addColorStop(.8,shade?'#dd78b2':'#ffaac7');g.addColorStop(1,shade?'#f6acd5':'#ffd1e0')
    for(let i=0;i<5;i++){
      c.rotate(tau/5)
      c.beginPath();c.moveTo(0,2)
      c.bezierCurveTo(-22,-14,-22,-36,-5,-35)
      c.lineTo(0,-31)
      c.bezierCurveTo(9,-43,30,-25,0,2)
      c.fillStyle=g;c.fill()
      c.strokeStyle='#83194288';c.lineWidth=1;c.stroke()
      for(let n=-1;n<=1;n++){
        c.beginPath();c.moveTo(0,-6);c.quadraticCurveTo(n*5,-12,n*7,-29)
        c.strokeStyle='#ffdeed68';c.lineWidth=.9;c.stroke()
      }
    }
    for(let i=0;i<19;i++){
      c.rotate(2.4)
      const r=5+values[1200+i]*7
      c.beginPath();c.moveTo(0,0);c.lineTo(r,0)
      c.strokeStyle='#ffe4a591';c.stroke()
      c.fillStyle='#ffd778';c.fillRect(r,-1,2.3,2.3)
    }
    return el
  }
  function leaf(){
    const el=canvas(80,40),c=el.getContext('2d')
    const g=c.createLinearGradient(0,6,0,34)
    g.addColorStop(0,'#8c7864');g.addColorStop(.47,'#363739')
    g.addColorStop(.52,'#89654f');g.addColorStop(1,'#38202e')
    c.fillStyle=g;c.beginPath();c.moveTo(2,20)
    c.quadraticCurveTo(24,-12,78,8);c.quadraticCurveTo(40,52,2,20);c.fill()
    c.strokeStyle='#deaa8066';c.lineWidth=1.6
    c.beginPath();c.moveTo(2,20);c.quadraticCurveTo(36,22,78,8);c.stroke()
    return el
  }
  let flowers,foliage
  // Branches grow from existing knots. Wind propagates to flexible ends with a delay.
  const branches=[
    [380,98,1,[[0,0],[81,33],[134,41],[193,60],[225,92],[292,115],[360,120],[402,140]]],
    [752,28,1,[[0,0],[79,21],[135,34],[200,78],[269,88],[320,110],[371,108]]],
    [65,268,1,[[0,0],[50,30],[91,52],[121,59],[164,89],[211,101],[239,123]]],
    [1629,141,-1,[[0,0],[45,27],[82,61],[112,65],[157,61],[181,68]]],
    [1666,782,-1,[[0,0],[74,6],[137,-2],[210,25],[267,38],[336,34],[389,49],[426,45]]]
  ]
  function spring(c,t){
    flowers??=[bloom(false),bloom(true)]
    foliage??=leaf()
    ripples(c,t,false)
    c.globalAlpha=1
    const gust=sin(.92*t)+.44*sin(1.73*t)+.18*sin(2.6*t)
    for(const [index,[x,y,dir,knots]] of branches.entries()){
      c.save();c.translate(x,y);c.scale(dir,1);c.lineCap='round'
      let prevX=0,prevY=0
      for(let i=1;i<knots.length;i++){
        const u=i/(knots.length-1),s=index*60+i*7
        const phase=1.9*t-.95*u+x*.003
        const bend=(gust*.9+sin(phase)*.68)*u**1.7
        const [bx,by]=knots[i]
        const px=bx-3.6*bend,py=by+14*bend
        c.beginPath();c.moveTo(prevX,prevY)
        c.quadraticCurveTo(mix(prevX,px,.45),mix(prevY,py,.4)+6*values[s],px,py)
        c.strokeStyle='#301724';c.lineWidth=5-u*3.75;c.stroke()
        c.strokeStyle='#b56e63a3';c.lineWidth=.7;c.stroke()
        prevX=px;prevY=py
        const r=10+values[s+1]*9-u*5
        const side=i%2?1:-1
        c.save();c.translate(px,py);c.rotate(.16*bend+.17*sin(phase*2+i))
        c.save();c.rotate(-side*(.32+values[s+2]+.27*sin(phase*1.7)))
        c.drawImage(foliage,0,-r*.51,r*2.45,r*1.08);c.restore()
        const tx=r*(.5+values[s+3]),ty=r*side*1.6
        c.beginPath();c.moveTo(0,0);c.lineTo(tx,ty);c.strokeStyle='#562436';c.lineWidth=1.7;c.stroke()
        c.save();c.translate(tx,ty);c.rotate(values[s+6]*3)
        c.drawImage(flowers[1],-r*.81,-r*.52,r*1.62,r*(.73+.72*values[s+5]))
        c.restore()
        c.rotate(values[s+4]*tau);c.drawImage(flowers[i%2],-r,-r,2*r,2*r)
        if(values[s+2]>.26)c.drawImage(flowers[0],-.3*r,-1.64*r,r*1.5,r*1.3)
        c.restore()
      }
      c.restore()
    }
  }

  // Each breaker carries aerated foam, a blue crest, then a translucent sheet of water.
  function surfStrip(seed){
    const el=canvas(1080,105),c=el.getContext('2d')
    const image=c.createImageData(el.width,el.height),d=image.data
    for(let i=0;i<el.width;i++){
      const edge=78+9*sin(i*.027+seed)+12*(noise(i*.054,seed)-.5)
      for(let j=0;j<el.height;j++){
        const broad=noise(i*.025,j*.046+seed)
        const middle=noise(i*.113,j*.176+seed)
        const grit=noise(i*.47,j*.49+seed)
        const depth=edge-j+8*(broad-.5)+4*(grit-.5)
        const line=clamp(1-Math.abs(depth)*.21)
        const fade=clamp(1-depth/69)*clamp(1+depth*.24)
        const foam=clamp((.45*broad+.34*middle+.21*grit-.57+.22*line)*5)
        const sparkle=clamp((grit-.67)*4)*foam
        const k=4*(i+j*el.width)
        d[k]=12+foam*71+sparkle*93
        d[k+1]=73+foam*114+line*44+sparkle*43
        d[k+2]=148+foam*87+line*60
        d[k+3]=fade*(66+102*line+foam*174)
      }
    }
    c.putImageData(image,0,0)
    return el
  }
  let foam
  function tide(c,t){
    foam??=[surfStrip(11),surfStrip(89)]
    ripples(c,t,true)
    c.save()
    c.transform(1,-.17,0,1,0,949)
    for(let i=0;i<3;i++){
      const age=wrap(t/9+i/3)
      const crest=1-((age-.67)/.67)**2
      const lift=-119+crest*151
      const width=2170+54*sin(.62*t+i)
      const depth=45+112*crest
      c.globalAlpha=clamp(age*4)*clamp((1-age)*4)*(.39+.46*crest)
      c.drawImage(foam[i%2],-261+132*sin(.38*t+i*2.2),lift-depth*.74,width,depth)
    }
    c.restore()
  }

  // Fractal densities with sunset light on their windward edges. Each bank travels
  // at its own altitude, drifting past distant peaks before the nearer vapor.
  function mist(seed){
    const el=canvas(360,118),c=el.getContext('2d')
    const image=c.createImageData(el.width,el.height),d=image.data
    for(let i=0;i<el.width;i++){
      let above=0
      for(let j=0;j<el.height;j++){
        const x=i*.022,y=j*.029+seed
        const n=.46*noise(x,y)+.28*noise(2*x,2*y)+.17*noise(4*x,4*y)+.09*noise(9*x,9*y)
        const gradient=1-((i-180)/180)**2-((j-59)/59)**2
        const den=clamp(gradient*.66+n*1.46-.92)
        const sunlight=clamp(.18+(den-above)*5.3+.35*n)
        above=mix(above,den,.32)
        const k=4*(i+j*el.width)
        d[k]=90+158*sunlight
        d[k+1]=101+68*sunlight
        d[k+2]=166+42*sunlight
        d[k+3]=255*den*clamp(gradient*3)
      }
    }
    c.putImageData(image,0,0)
    return el
  }
  let clouds,glow
  function valley(c,t){
    clouds??=[mist(0),mist(9),mist(37)]
    for(let layer=0;layer<3;layer++){
      const width=435+layer*216,height=[99,151,254][layer],count=6-layer
      for(let i=0;i<count;i++){
        const k=layer*12+i
        const u=wrap(i/count+t*(.004+.003*layer)+.12*layer)
        const x=320+u*(1352+width)-width
        const y=[488,563,718][layer]+height*(values[k+100]-.5)*.47+9*sin(.72*t+i)
        c.globalAlpha=clamp(u*6)*clamp((1-u)*7)*(.46+.10*layer)
        c.drawImage(clouds[k%3],x,y,width,height)
      }
    }
    if(!glow){
      glow=c.createRadialGradient(0,0,0,0,0,48)
      glow.addColorStop(0,'#ffca54');glow.addColorStop(.23,'#ff9439a6');glow.addColorStop(1,'#ff550000')
    }
    c.globalCompositeOperation='lighter';c.fillStyle=glow
    for(const x of [203,242,281,323]){
      c.save();c.translate(x,406)
      c.globalAlpha=.25+.115*sin(t*3.3+x)+.08*sin(t*6+x*.73)
      c.fillRect(-48,-48,96,96)
      c.restore()
    }
  }

  const scenes={sakura:spring,moonsea:tide,lanterns:valley}
  function draw(key,c,t){
    if(!Object.hasOwn(scenes,key))return
    values??=lattice()
    c.save()
    scenes[key](c,t)
    c.restore()
  }
  draw.release=key=>{
    if(key==='moonsea')foam=null
    if(key==='sakura')flowers=foliage=null
    if(key==='lanterns')clouds=glow=null
    if(!foam&&!flowers){
      spark=null
      if(!clouds)values=null
    }
  }
  return draw
})()
