// Browser-only QA. Capture the actual game master before speaker/device processing.
// Usage: node scripts/verify/capture-audio-release.mjs URL OUTPUT_DIRECTORY COMMIT [SOAK_SECONDS] [highway-speed]
import {readFile, mkdir, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {chromium} from 'playwright'

const [url, dir, commit, soakArg='0'] = process.argv.slice(2)
if (!url || !dir || !commit) throw new Error('Expected URL OUTPUT_DIRECTORY COMMIT [SOAK_SECONDS] [highway-speed]')
const out=resolve(dir), soak=Number(soakArg)
const fast = process.argv[6] === 'highway-speed'
const meterCode=await readFile(new URL('../../tests/e2e/master-meter.worklet.js',import.meta.url),'utf8')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || '/usr/bin/chromium',
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:600,height:380},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const failed=[]
  page.on('response',r=>{if(r.status()>=400 && new URL(r.url()).pathname.includes('/audio/')) failed.push([new URL(r.url()).pathname,r.status()])})
  await page.addInitScript(meterSource=>{
    // Weak references keep this observer from retaining ended game voices.
    let ctx, master, sink, meter, recorder, chunks, firstTime, graphs=0
    const refs=new Map(), ids=new WeakMap(), connected=new Set(), running=new Set(), looping=new Set()
    const decoded=new WeakMap(),bufferNames=new WeakMap(),events=[]
    let next=0
    const id=node=>{
      if(!ids.has(node)){ids.set(node,++next);refs.set(next,new WeakRef(node))}
      return ids.get(node)
    }
    const proto=AudioNode.prototype, connect=proto.connect, disconnect=proto.disconnect
    proto.connect=function(...args){
      const result=Reflect.apply(connect,this,args)
      connected.add(id(this))
      if(args[0]===this.context.destination){
        ctx=this.context;master=this;graphs++
      }
      return result
    }
    proto.disconnect=function(...args){
      const result=Reflect.apply(disconnect,this,args)
      if(!args.length) connected.delete(ids.get(this))
      return result
    }
    const originalRead=Response.prototype.arrayBuffer
    Response.prototype.arrayBuffer=async function() {
      const data=await originalRead.call(this), path=this.url && new URL(this.url).pathname.split('/audio/')[1]
      if(path) decoded.set(data,path)
      return data
    }
    const decode=BaseAudioContext.prototype.decodeAudioData
    BaseAudioContext.prototype.decodeAudioData=function(data,...rest) {
      const path=decoded.get(data)
      return decode.call(this,data,...rest).then(buf=>{if(path) bufferNames.set(buf,path);return buf})
    }
    for(const cls of [AudioBufferSourceNode,OscillatorNode]){
      // A closed context may never dispatch ended. Observe explicit stop() too.
      const stop=cls.prototype.stop
      cls.prototype.stop=function(when=0){
        const result=Reflect.apply(stop,this,[when])
        if(when<=this.context.currentTime){running.delete(ids.get(this));looping.delete(ids.get(this))}
        return result
      }
      const start=cls.prototype.start
      cls.prototype.start=function(...args){
        const n=id(this);running.add(n)
        if(this instanceof AudioBufferSourceNode && this.loop) looping.add(n)
        events.push({at:this.context.currentTime, sound:this instanceof OscillatorNode?'oscillator':bufferNames.get(this.buffer) || 'generated',loop:looping.has(n)})
        this.addEventListener('ended',()=>{running.delete(n);looping.delete(n)},{once:true})
        return Reflect.apply(start,this,args)
      }
    }
    const blocks=[],marks=[],trace=[]
    const snapshot=()=>{
      for(const [n,ref] of refs){if(!ref.deref()){refs.delete(n);connected.delete(n);running.delete(n);looping.delete(n)}}
      const d=document.getElementById('viewport')?.dataset || {}
      return {t:ctx?.currentTime ?? 0,state:ctx?.state,graphs,connections:connected.size,playingSources:running.size,loops:looping.size,
        player:d.playerState,speed:Number(d.carSpeed),rpm:Number(d.carRpm),gear:d.carGear,view:d.carView,zone:d.acousticZone,surface:d.footSurface,position:d.position}
    }
    window.releaseCapture={snapshot,marks,trace,blocks,events,
      mark(name){marks.push({name,...snapshot()})},
      async begin(){
        const path=URL.createObjectURL(new Blob([meterSource],{type:'application/javascript'}))
        try {await ctx.audioWorklet.addModule(path)} finally {URL.revokeObjectURL(path)}
        meter=new AudioWorkletNode(ctx,'master-meter',{channelCount:2,channelCountMode:'explicit'})
        meter.port.onmessage=e=>{if(e.data) blocks.push(e.data)}
        sink=ctx.createMediaStreamDestination()
        // Bypass patched connect/disconnect for these measurement-only nodes.
        Reflect.apply(connect,master,[meter]);Reflect.apply(connect,meter,[sink]);Reflect.apply(connect,master,[sink])
        chunks=[];recorder=new MediaRecorder(sink.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:96000})
        firstTime=ctx.currentTime
        recorder.ondataavailable=e=>{if(e.data.size) chunks.push(e.data)}
        recorder.start(700)
      },
      async finish(){
        const finishTime=ctx.currentTime
        await new Promise(resolve=>{meter.port.onmessage=e=>{if(e.data) blocks.push(e.data);else resolve()};meter.port.postMessage('finish')})
        const stopped=new Promise(resolve=>recorder.onstop=resolve);recorder.stop();await stopped
        Reflect.apply(disconnect,master,[sink]);Reflect.apply(disconnect,master,[meter]);Reflect.apply(disconnect,meter,[])
        meter.port.close();sink.stream.getTracks().forEach(t=>t.stop())
        const encoded=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks))})
        return {encoded,sampleRate:ctx.sampleRate,firstTime,finishTime}
      }}
  },meterCode)
  const game=new URL(url);game.searchParams.set('quality','mobile')
  if (fast) game.searchParams.set('mode','vehicle-trial')
  await page.goto(game.href,{waitUntil:'domcontentloaded'})
  const viewport=page.locator('#viewport')
  const state=(attr,value)=>page.waitForFunction(([a,v])=>document.querySelector('#viewport')?.getAttribute(a)===v,[attr,value],{timeout:100000})
  const sample=()=>page.evaluate(()=>window.releaseCapture.snapshot())
  const mark=async name=>{await page.evaluate(name=>window.releaseCapture.mark(name),name);console.log('Captured',name)}
  const delay=ms=>new Promise(r=>setTimeout(r,ms))
  const waitSpeed=(above,n)=>page.waitForFunction(([above,n])=>{const v=Number(document.querySelector('#viewport').dataset.carSpeed);return above ? v>n : Math.abs(v)<n},[above,n],{timeout:90000})
  await state('data-ready','true');await page.locator('#enter-world').click()
  await page.waitForFunction(()=>window.releaseCapture.snapshot().state==='running' && window.releaseCapture.snapshot().loops>=3,null,{timeout:60000})
  await page.evaluate(()=>window.releaseCapture.begin())
  const sampling=await page.evaluateHandle(()=>setInterval(()=>window.releaseCapture.trace.push(window.releaseCapture.snapshot()),250))
  if (fast) {
    await state('data-player-state','Driving')
    await mark('trial-idle')
    await delay(1800)
    await mark('full-throttle')
    await page.keyboard.down('w')
    try { await waitSpeed(true,18) } finally { await page.keyboard.up('w') }
    await mark('high-speed-coast')
    await delay(1800)
    await mark('brake')
    await page.keyboard.down('Space')
    try { await waitSpeed(false,.16) } finally { await page.keyboard.up('Space') }
    await mark('stationary')
    await delay(700)
  } else {
    await mark('street-idle');await delay(2200)
    await mark('walk');await page.keyboard.down('w');await delay(2000)
    await mark('run-to-door');await page.keyboard.down('Shift')
    await page.waitForFunction(()=>document.querySelector('#interact-hint')?.textContent?.includes('차량 탑승'),null,{timeout:90000})
    await page.keyboard.up('w');await page.keyboard.up('Shift')
    await mark('board');await page.keyboard.press('f');await state('data-player-state','Driving')
    await mark('idle-in-chase');await delay(2300)
    await mark('accelerate');await page.keyboard.down('w')
    await page.waitForFunction(()=>Number(document.querySelector('#viewport').dataset.carGear)>=2,null,{timeout:90000})
    await page.keyboard.up('w');await mark('D2-coast');await delay(2500)
    await page.keyboard.press('c');await state('data-car-view','orbit');await mark('orbit');await delay(1100)
    await page.keyboard.press('c');await state('data-car-view','cabin');await mark('cabin');await delay(1500)
    await mark('cabin-horn');await page.keyboard.down('h');await delay(750);await page.keyboard.up('h')
    await page.keyboard.press('c');await state('data-car-view','bonnet');await mark('bonnet');await delay(1200)
    await mark('service-brake');await page.keyboard.down('Space');await waitSpeed(false,.16);await page.keyboard.up('Space')
    await mark('stopped-exit');await page.keyboard.press('f');await state('data-player-state','OnFoot')
    await mark('street-after-exit');await delay(3200)
  }
  const {encoded,...audio}=await page.evaluate(()=>window.releaseCapture.finish())
  await writeFile(join(out,'walk-drive.webm'),Buffer.from(encoded,'base64'))
  await sampling.evaluate(id=>clearInterval(id));await sampling.dispose()
  const trace=await page.evaluate(()=>window.releaseCapture.trace)
  const pcm=await page.evaluate(()=>window.releaseCapture.blocks)
  const marks=await page.evaluate(()=>window.releaseCapture.marks)
  const events=await page.evaluate(()=>window.releaseCapture.events)
  const sum=(arr,get)=>arr.reduce((a,v)=>a+get(v),0)
  const total=sum(pcm,b=>b.samples),peak=Math.max(...pcm.map(b=>b.peak)),rms=Math.sqrt(sum(pcm,b=>b.energy)/total)
  const report={commit,browser:browser.version(),renderer:'Chromium / ANGLE SwiftShader',viewport:[600,380],preset:'mobile',route:fast?'high-speed vehicle trial':'normal walking session',...audio,
    pcm:{stereoChannelSamples:total,seconds:total/(2*audio.sampleRate),peak,peakDbfs:20*Math.log10(peak),rms,rmsDbfs:20*Math.log10(rms),clips:sum(pcm,b=>b.clips)},
    marks,trace,events:events.filter(e=>e.at>=audio.firstTime&&e.at<=audio.finishTime),soak:[],errors,failed}
  if(soak>0){
    const start=performance.now()
    const cdp=await page.context().newCDPSession(page)
    for(let cycle=0; performance.now()-start<soak*1000;cycle++){
      await page.keyboard.press('f');await state('data-player-state','Driving')
      for(let v=0;v<4;v++){await page.keyboard.press('c');await delay(250)}
      await page.keyboard.down('h');await delay(230);await page.keyboard.up('h')
      await page.keyboard.press('f');await state('data-player-state','OnFoot')
      await delay(3500)
      await cdp.send('HeapProfiler.collectGarbage')
      report.soak.push({cycle,elapsedMs:Math.round(performance.now()-start),...await sample(),heapBytes:(await cdp.send('Runtime.getHeapUsage')).usedSize})
    }
    await cdp.detach()
  }
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await page.waitForFunction(()=>window.releaseCapture.snapshot().state==='closed',null,{timeout:20000})
  report.afterDispose=await sample()
  await writeFile(join(out,'measurement.json'),JSON.stringify(report,null,2)+'\n')
  if(failed.length || report.pcm.clips || errors.length || report.afterDispose.connections || report.afterDispose.playingSources) throw Error('Review capture measurement assertions')
  console.log(JSON.stringify({pcm:report.pcm,soakCycles:report.soak.length,disposed:report.afterDispose.state,errors}))
} finally {await browser.close()}
