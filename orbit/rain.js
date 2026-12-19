'use strict'

// Wet road seen from a camera just above the lane divider. Both directions
// share one projection. All positions are in the original 1672 × 941 plate.
window.OrbitRain=(()=>{
  const {PI,sin,cos,min,max,exp}=Math
  const tau=PI*2
  const clamp=n=>min(1,max(0,n))
  const asphalt=563
  const axis=841
  const lens=z=>9.6/max(.62,z)
  const blue='#68e9ff',white='#e1fbff',red='#ff3919'
  let profiles,shapes,beams

  function halo(c,tint,x,y,w,h,strength){
    if(!profiles.has(tint)){
      const el=document.createElement('canvas')
      el.width=el.height=128
      const g=el.getContext('2d'),shade=g.createRadialGradient(64,64,0,64,64,64)
      for(const [offset,alpha] of [[0,'ff'],[.12,'ba'],[.36,'51'],[.7,'18'],[1,'00']])
        shade.addColorStop(offset,tint+alpha)
      g.fillStyle=shade
      g.fillRect(0,0,128,128)
      profiles.set(tint,el)
    }
    c.save()
    c.globalAlpha*=strength
    c.drawImage(profiles.get(tint),x-w,y-h,w*2,h*2)
    c.restore()
  }
  function oval(c,x,y,w,h,fill){
    c.fillStyle=fill
    c.beginPath()
    c.ellipse(x,y,w,h,0,0,tau)
    c.fill()
  }
  function paint(c,x,y,x1,y1,...stops){
    const g=c.createLinearGradient(x,y,x1,y1)
    stops.forEach((color,i)=>g.addColorStop(i/(stops.length-1),color))
    return g
  }
  function fill(c,shape,color){
    if(!shapes.has(shape))shapes.set(shape,new Path2D(shape))
    c.fillStyle=color
    c.fill(shapes.get(shape))
  }

  // A fine scattering profile avoids a regular stack of bars on the water.
  function glints(tint){
    const el=document.createElement('canvas')
    el.width=144;el.height=512
    const c=el.getContext('2d')
    c.fillStyle=tint
    for(let i=0;i<2400;i++){
      const v=(i+.5)/2400,fade=sin(PI*v)**.68
      const x=72+(sin(i*6.91)+cos(i*4.89)+sin(i*.097))*(6+9*v)
      c.globalAlpha=fade*(.43+.37*cos(i*5.09))
      oval(c,x,v*512,1.5+7*(1+sin(i*2.07))**2,.34+.7*cos(i)**2,tint)
    }
    return el
  }
  function reflection(c,tint,scale,x,y,t){
    if(!beams.has(tint))beams.set(tint,glints(tint))
    c.save()
    c.translate(x,y)
    c.scale(scale,scale)
    c.globalCompositeOperation='lighter'
    halo(c,tint,0,61,33,98,.73)
    for(const s of [-1,1]){
      c.save()
      c.translate(9*s,2+2*cos(t))
      c.scale(s,1)
      c.globalAlpha*=.66+.09*sin(7*t+s)
      c.drawImage(beams.get(tint),-22,0,44,157+16*sin(t*2.4))
      c.restore()
    }
    c.restore()
  }

  // The far edge of each axle projects closer to the vanishing point.
  // Wheels turn according to distance travelled, with a separate spray wake.
  function vehicle(c,z,t,inbound){
    if(z<-3.5||z>135)return
    const side=inbound?-1:1
    const lane=side*201
    const lamp=inbound?white:red
    const alpha=clamp((135-z)/46)*exp(-.013*max(0,z-9))
    const scale=lens(z)
    const x=axis+lane*scale,y=asphalt+93*scale
    const point=(a,b,d)=>{
      const s=lens(z+d)
      return [axis+side*(201+a)*s,asphalt+(93-b)*s]
    }
    const face=(fill,...vertices)=>{
      c.beginPath()
      for(const p of vertices)c.lineTo(...point(...p))
      c.closePath()
      c.fillStyle=fill
      c.fill()
    }
    c.save()
    c.globalAlpha*=alpha
    const shadow=point(0,0,1.8)
    halo(c,'#00050a',...shadow,210*lens(z+1),99*lens(z+1),1)
    face('#020a10c9',[-91,0,.14],[89,0,.14],[99,0,4.45],[-103,0,4.45])
    // Low reflected light scattered in strips by puddles on the asphalt.
    if(z>2.25)for(const s of [-1,1])reflection(c,lamp,scale,x+s*68*scale,y,t+s)
    // Wheel wells, metallic side panels and a dark glass canopy.
    const near=point(-98,0,.78)
    const gloss=paint(c,0,near[1],0,asphalt,'#03080f','#123449','#09131d','#040c17','#13536a','#030e16')
    face('#07121e',[-89,17,0],[-95,79,0],[-67,132,1.89],[-66,132,2.78],[-85,90,3.65],[-91,68,4.39],[-92,17,4.39])
    face('#051824',[-96,79,0],[-64,132,1.89],[64,132,1.89],[96,79,0])
    face('#030c12',[-89,14,.1],[90,14,.1],[92,18,4.4],[-92,18,4.4])
    face(gloss,[-89,18,0],[-96,33,0],[-98,71,.02],[-94,91,.48],[-90,88,3.8],[-90,63,4.38],[-92,21,4.38])
    face(inbound?'#e92e2f77':'#80e8ff80',[-95,74,.09],[-98,77,.31],[-93,79,4.1])
    face('#90edf748',[-94,82,.11],[-97,87,.28],[-91,89,3.6])
    face('#012030b8',[-98,86,1.01],[-96,67,1.24],[-94,39,1.18],[-96,67,1.18])
    face('#031420',[-96,34,.36],[-97,31,.58],[-97,21,4.07],[-94,34,4.1])
    face('#5ac1d957',[-97,27,.5],[-97,29,.55],[-96,25,4.05])
    for(const d of [.78,3.6]){
      const s=lens(z+d),[u,v]=point(-98,32,d)
      if(u<-350||u>2022)continue
      face('#03080c',[-98,18,d],[-70,18,d],[-72,3,d],[-98,1,d])
      halo(c,'#00020a',u,asphalt+93*s,39*s,10*s,.91)
      c.save()
      c.translate(u,v)
      c.scale(s*min(.59,1.07/max(z+d,.1)),s)
      oval(c,0,0,38,34,'#02080e')
      oval(c,0,0,24,23,'#376278')
      oval(c,0,0,22,22,'#07121a')
      if(z<14){
        c.rotate(z*3)
        c.fillStyle='#30566c'
        for(let i=0;i<7;i++){c.rotate(tau/7);c.fillRect(-1.7,0,3.4,21)}
      }
      oval(c,0,0,6,6,'#142635')
      c.restore()
    }
    const tint=paint(c,...point(-65,130,2),...point(61,91,1),'#305976','#0e2338','#091621','#264557','#040e12')
    face('#091827',[-95,85,.46],[-66,132,1.91],[65,132,1.91],[92,85,.46])
    face('#102633',[-94,85,.8],[-66,132,1.91],[-63,131,2.73],[-86,84,3.5])
    face('#06101c',[-91,91,.99],[-68,127,1.91],[-64,126,2.71],[-86,91,3.3])
    face('#82d9e48a',[-92,91,.88],[-67,132,1.91],[-69,127,1.94])
    face('#030c15',[-87,90,1.98],[-73,129,2.03],[-75,129,2.16],[-87,90,2.1])
    face(tint,[-78,93,.81],[-63,129,1.88],[63,129,1.88],[78,93,.81])
    for(const s of [-1,1]){
      face('#02111b',[s*25,92,.86],[s*26,109,1.33],[s*46,110,1.35],[s*50,92,.86])
      const p=point(105*s,92,2.25)
      oval(c,...p,10*lens(z+2.25),5*lens(z+2.25),'#091924')
      oval(c,p[0],p[1]-3*lens(z+2.25),8*lens(z+2.25),1.25*lens(z+2.25),'#73c5d4')
    }
    face('#9ae9f9aa',[-64,132,1.9],[-51,133,2.21],[56,133,2.21],[65,132,1.9])
    face('#8acce435',[-70,95,.93],[-60,128,1.91],[-48,128,1.91],[-63,95,.93])
    face(gloss,[-95,77,.04],[-85,95,.9],[85,95,.9],[95,77,.04])
    if(z>.83){
      c.translate(x,y)
      c.scale(scale,-scale)
      halo(c,'#020710',0,8,144,36,.98)
      fill(c,'M-92 28H92V11Q92 4 88 4H69V14H-68V4H-87Q-92 4 -92 11Z','#030a10')
      fill(c,'M-92 18L-97 45L-94 76Q-94 88 -79 89L79 89Q94 88 94 76L97 45L92 18Z',
        paint(c,0,18,0,89,'#040c12','#14202b','#06101b','#070e14','#183043'))
      fill(c,'M-94 71L-93 81L-81 88H82L93 79L94 72Q0 77 -94 71',
        paint(c,-93,0,94,0,'#5dbcd3','#143448','#1e3445','#0c151d','#682222'))
      fill(c,'M-96 47L-94 74L-88 81L-90 48L-84 22L-91 22Z','#2c90a486')
      fill(c,'M96 47L94 74L88 81L90 48L84 22L91 22Z','#eb312e99')
      fill(c,'M-89 87Q-9 94 89 87L89 85L-89 85Z','#18242e')
      fill(c,'M-88 86H89V87H-88Z',paint(c,-88,0,89,0,'#3e94af','#a1c1ca','#2b596b','#993b33'))
      fill(c,'M-96 46Q0 42 96 46L96 49Q0 45 -96 49Z','#496574')
      fill(c,'M-88 18L-68 29H68L88 18Z','#03080e')
      c.fillStyle='#0c161e';c.fillRect(-19,37,38,13)
      c.fillStyle='#364656';c.fillRect(-16,39,32,9)
      c.fillStyle='#071322';for(const d of [-11,-7,-2,3,6,11])c.fillRect(d,41,2,5)
      if(inbound)fill(c,'M-34 60H34L27 49H-27Z M-63 36H63L55 27H-55Z','#010810')
      for(const s of [-1,1]){
        c.save()
        c.scale(s,1)
        fill(c,'M35 72Q69 76 91 71L89 55L39 55Z','#030a0f')
        if(inbound){
          fill(c,'M42 68L90 71L85 62L52 61Z','#c2eaff')
          halo(c,white,72,65,100,70,.95)
          halo(c,white,72,65,132,5,.56)
        }else{
          oval(c,73,23,10,7,'#344859')
          oval(c,73,23,8,5,'#03070b')
          for(const a of [56,79]){
            oval(c,a,64,10,10,'#9e190e')
            oval(c,a,64,8.5,8.5,'#ff5024')
            oval(c,a,64,7.5,7.5,'#ffb385')
            oval(c,a,64,5.8,5.8,'#70100a')
            halo(c,red,a,64,31,27,.66)
          }
          halo(c,red,68,64,71,9,.6)
          halo(c,red,68,64,45,41,.49)
        }
        c.restore()
      }
      // A broken wake of atomised water, trailing the rear tyres.
      for(const s of [-1,1])for(let i=0;i<8;i++){
        const f=(i*.373+t*2.25)%1
        const u=s*(80+f*(19+12*sin(i)))
        halo(c,'#8ed8eb',u,8+sin(i*8)*8+f*5,14+25*f,6+f*22,.14*(1-f))
      }
    }
    c.restore()
  }

  function draw(c,time){
    profiles??=new Map()
    shapes??=new Map()
    beams??=new Map()
    c.save()
    c.globalCompositeOperation='lighter'
    const pulse=.53+.19*sin(2*time)+.08*sin(5*time)
    halo(c,blue,505,75,22,102,.38*pulse)
    halo(c,blue,485,358,23,122,.36*pulse)
    halo(c,blue,522,845,72,125,.21*pulse)
    halo(c,red,1578,207,94,242,.32*(1-pulse))
    halo(c,red,1585,747,83,135,.27*(1-pulse))
    halo(c,'#ffd89c',1048,304,78,45,.19+.11*cos(time*1.5))
    c.restore()
    const outbound=(time+1.45)%12
    const incoming=(time+8.5)%16
    // Ease into traffic as the vehicle approaches the misty part of the pier.
    const distance=t=>6.45*t-3.5+5.7*(1-exp(-2*t))
    for(const t of [outbound+12,outbound])vehicle(c,distance(t),time,false)
    for(const t of [incoming-16,incoming])vehicle(c,distance(16-t),time,true)
  }
  draw.release=()=>{profiles=shapes=beams=null}
  return draw
})()
