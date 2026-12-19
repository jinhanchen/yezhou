// 松手前记住原图标的位置，写入成功后直接把封面上的图标从原位移入。
// 动画不参与布局或存储。连续拖动、翻页或缩放窗口都可以马上中断。
window.OrbitMerge=(()=>{
  'use strict'
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let cleanup=null
  function cancel(){cleanup?.()}
  reduced.addEventListener('change',cancel)
  window.addEventListener('resize',cancel)
  document.addEventListener('visibilitychange',cancel)

  function box(node){
    const {left,top,width,height}=node.getBoundingClientRect()
    return {x:left+width/2,y:top+height/2,size:width}
  }

  // 沿二次曲线分开两枚图标，避免从左往右拖时一枚完全挡住另一枚。
  function path(from,to,bendX,bendY,absorb){
    const frames=[]
    for(let n=0;n<=24;n++){
      const t=n/24,arc=4*t*(1-t)
      const x=(from.x-to.x)*(1-t)+bendX*arc
      const y=(from.y-to.y)*(1-t)+bendY*arc
      const scale=1+(from.size/to.size-1)*(1-t)**1.35
      frames.push({
        transform:'translate3d('+x+'px,'+y+'px,0) scale('+scale+')',
        opacity:absorb?Math.min(1,(1-t)*4):1
      })
    }
    return frames
  }

  function capture(source,target,event){
    if(reduced.matches||document.hidden)return null
    const disc=source.querySelector('.disc')
    const stage=target.closest('.page').getBoundingClientRect()
    const from=box(disc),before=Array.from(target.querySelectorAll('.disc'),box)
    const joining=target.classList.contains('folder-tile')
    const anchor=box(target.querySelector('.folder-cover')||target.querySelector('.disc'))
    // 远距离拖放或原图标已滚出视口时，从松手处收拢，避免横穿整屏。
    if(Math.hypot(from.x-event.clientX,from.y-event.clientY)>from.size*5||
       from.y<stage.top||from.y>stage.bottom){
      from.x=event.clientX
      from.y=event.clientY
    }
    function playMerge(tile){
      if(reduced.matches||document.hidden||!tile.isConnected)return
      cancel()
      const cover=tile.querySelector('.folder-cover')
      const icons=Array.from(cover.querySelectorAll('.disc'))
      const absorb=before.length===9
      const flights=[]
      let extra=null
      cleanup=()=>{
        cleanup=null
        for(const a of flights)a.cancel()
        extra?.remove()
        tile.classList.remove('merging')
      }
      try{
        tile.classList.add('merging')
        const plate=box(cover),ends=icons.map(box)
        if(!plate.size||ends.some(p=>!p.size)){cancel();return}
        // 窄屏隐藏空格后，行首可能会排到上一行末尾。此时在新格位附近合拢。
        if(Math.hypot(plate.x-anchor.x,plate.y-anchor.y)>plate.size*2){
          for(const start of before){
            start.x+=plate.x-anchor.x
            start.y+=plate.y-anchor.y
          }
          from.x=plate.x+(plate.x>innerWidth/2?-1:1)*plate.size*.82
          from.y=plate.y
        }
        function play(node,frames,duration,easing='cubic-bezier(.27,.13,.18,1)'){
          const a=node.animate(frames,{duration,easing,fill:'both'})
          flights.push(a)
          return a
        }
        before.forEach((start,i)=>{
          play(icons[i],path(start,ends[i],0,0,false),joining?320:460)
        })
        if(!joining){
          play(tile.querySelector('.caption'),[
            {opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}
          ],310)
          for(const vacancy of cover.querySelectorAll('.vacancy')){
            play(vacancy,[{opacity:0},{opacity:1}],380)
          }
        }
        // 封面已满时只临时显示飞入的图标，前九个预览保持原顺序。
        if(absorb){
          extra=disc.cloneNode(true)
          extra.setAttribute('aria-hidden','true')
          extra.classList.add('merge-extra')
          tile.append(extra)
        }
        const incoming=extra||icons[before.length]
        const end=extra?box(extra):ends[before.length]
        const dx=from.x-end.x,dy=from.y-end.y
        const lift=Math.min(plate.size*.37,Math.hypot(dx,dy)*.3+plate.size*.12)
        const vertical=Math.abs(dy)>Math.abs(dx)
        const above=Math.min(from.y,end.y)-stage.top>lift+plate.size*.42
        const frames=path(from,end,vertical?lift:0,vertical?0:above?-lift:lift,absorb)
        const last=play(incoming,frames,550,'cubic-bezier(.32,.09,.2,1)')
        const done=cleanup
        last.onfinish=()=>{if(done===cleanup)cancel()}
      }catch{
        // 动效不可用时也保留已保存的文件夹，撤销与多标签页同步照常工作。
        cancel()
      }
    }
    return {target,play:playMerge}
  }
  return Object.freeze({capture,cancel})
})()
