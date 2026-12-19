'use strict'
// 出场与入场共用同一个结束时间，反向时两个动画可以沿原轨迹退回。
window.OrbitTurn=function(out,into,style,sign=1,sample=false){
  const duration=sample?520:360
  function play(el,frames,start=0,end=1){
    return el.animate(frames,{duration:duration*(end-start),delay:duration*start,endDelay:duration*(1-end),
      fill:'both',easing:style==='zoom'?(start?'ease-out':'ease-in'):'cubic-bezier(.32,.06,.22,1)'})
  }
  if(style==='zoom'){
    const scale=x=>'scale('+x+')'
    return [play(out,[{opacity:1,visibility:'visible',transform:scale(1)},{opacity:0,visibility:'hidden',transform:scale(1-sign*.21)}],0,.42),
      play(into,[{opacity:0,visibility:'hidden',transform:scale(1+sign*.2)},{opacity:1,visibility:'visible',transform:scale(1)}],.42)]
  }
  if(style==='cube'){
    const width=out.clientWidth
    const transform=angle=>'perspective('+width*1.8+'px) translateZ(-'+width/2+'px) rotateY('+angle+'deg) translateZ('+width/2+'px)'
    return [play(out,[{transform:transform(0),opacity:1},{transform:transform(-90*sign),opacity:0}]),
      play(into,[{transform:transform(90*sign),opacity:0},{transform:transform(0),opacity:1}],.095)]
  }
  const axis=style==='push'?'Y':'X'
  const move=n=>'translate'+axis+'('+n*100*sign+'%)'
  return [play(out,[{transform:move(0)},{transform:move(-1)}]),
    play(into,[{transform:move(1)},{transform:move(0)}],.105)]
}
