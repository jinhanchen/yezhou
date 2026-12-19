'use strict'
importScripts('model.js')
const daily='orbit:daily:',timer='orbit:timer:'
const managed=name=>name.startsWith(daily)||name.startsWith(timer)
const catchUp=OrbitStore.timerWindow
function nextTime(time){
  const [h,m]=time.split(':').map(Number)
  const date=new Date()
  date.setHours(h,m,0,0)
  if(date.getTime()<=Date.now())date.setDate(date.getDate()+1)
  return date.getTime()
}
function duration(seconds){
  const h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60,s=seconds%60
  return [h&&h+' 小时',m&&m+' 分钟',s&&s+' 秒'].filter(Boolean).join(' ')
}
async function notify(name,w){
  const countdown=w.mode==='timer'
  // 到点时前台、浏览器闹钟和启动补发可能同时请求同步。先在同一事务中核对并登记。
  if(countdown&&!await OrbitStore.claimTimer(w.id,w.deadline))return
  const message=countdown?duration(w.seconds)+'倒计时结束':w.time+' · 页舟闹钟'
  try{
    await chrome.notifications.create(name,{type:'basic',iconUrl:'orbit128.png',title:w.name,message,priority:2,silent:false})
  }catch(error){
    // Chrome 拒绝发送时，允许下一次同步重试这一次倒计时。
    if(countdown)await OrbitStore.releaseTimer(w.id,w.deadline).catch(e=>console.warn('倒计时提醒状态恢复失败',e.message))
    throw error
  }
}
async function synchronize(fired){
  const allowed=await chrome.permissions.contains({permissions:['notifications']})&&
    await chrome.notifications.getPermissionLevel()==='granted'
  const tasks=new Map(),due=new Map()
  if(allowed){
    const {data}=await OrbitStore.open(null)
    const now=Date.now()
    for(const page of data.pages){
      for(const w of page.widgets){
        if(w.kind!=='alarm')continue
        if(w.mode==='timer'&&w.deadline>0){
          // 截止时间也是这一次倒计时的标记。重置或暂停后，旧事件无法命中新计划。
          const name=timer+w.id+':'+w.deadline
          if(w.deadline>now)tasks.set(name,w.deadline)
          else if(now-w.deadline<=catchUp)due.set(name,w)
        }else if((!w.mode||w.mode==='daily')&&w.enabled){
          const name=daily+w.id
          // 按本地钟表重新计算，避免夏令时变更后每天错开一小时。
          tasks.set(name,nextTime(w.time))
          if(fired?.name===name)due.set(name,w)
        }
      }
    }
  }
  const existing=new Map((await chrome.alarms.getAll()).map(a=>[a.name,a.scheduledTime]))
  for(const name of existing.keys()){
    if(managed(name)&&!tasks.has(name))await chrome.alarms.clear(name)
  }
  const work=[]
  for(const [name,when] of tasks){
    if(existing.get(name)!==when)work.push(chrome.alarms.create(name,{when}))
  }
  for(const [name,w] of due)work.push(notify(name,w))
  const failed=(await Promise.allSettled(work)).find(r=>r.status==='rejected')
  if(failed)throw failed.reason
}
let pending=Promise.resolve()
function update(fired){
  const job=pending.then(()=>synchronize(fired))
  pending=job.catch(e=>console.warn('闹钟同步失败',e.message))
  return job
}
chrome.alarms.onAlarm.addListener(a=>{if(managed(a.name))update(a)})
chrome.runtime.onStartup.addListener(()=>{update()})
chrome.runtime.onInstalled.addListener(()=>{update()})
chrome.permissions.onRemoved.addListener(p=>{if(p.permissions?.includes('notifications'))update()})
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(sender.id!==chrome.runtime.id||msg?.type!=='sync-alarms')return
  update().then(()=>respond(true),()=>respond(false))
  return true
})
