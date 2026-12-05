// Rendered frame intervals, including stalls. Discard time spent in a menu or another view.
export class FrameWindow {
  private samples = new Float64Array(240)
  private head = 0
  private count = 0
  reset() { this.head = this.count = 0 }
  add(ms: number) {
    if (!(ms > 0 && Number.isFinite(ms))) return
    this.samples[this.head] = ms
    this.head = (this.head + 1) % this.samples.length
    this.count = Math.min(this.samples.length, this.count + 1)
  }
  snapshot() {
    const n = this.count
    const ordered = Array.from({length:n}, (_,i) =>
      this.samples[(this.head - n + i + this.samples.length) % this.samples.length])
    const fps = (values:number[]) => values.length * 1000 / values.reduce((sum,ms)=>sum+ms,0)
    const worst = [...ordered].sort((a,b)=>b-a).slice(0,Math.ceil(n*.01))
    return {ordered, live:n ? 1000/ordered[n-1] : null, average:n ? fps(ordered) : null,
      low:n >= 100 ? fps(worst) : null}
  }
}

export class PerformanceHud {
  private readonly window = new FrameWindow()
  private previous = 0
  private painted = 0
  private mode = ''
  constructor(private readonly text:HTMLElement, private readonly graph:HTMLCanvasElement) {}
  reset() { this.window.reset(); this.previous = this.painted = 0; this.mode = '' }
  frame(now:number, mode:string, cpu:number, gpu:number|null, calls:number, triangles:number,
    width:number,height:number,backend:string,quality:string) {
    if (mode !== this.mode) { this.reset(); this.mode = mode }
    if (this.previous) this.window.add(now-this.previous)
    this.previous = now
    if (now-this.painted < 400) return
    this.painted = now
    const {ordered,live,average,low} = this.window.snapshot()
    const fmt = (n:number|null) => n === null ? '—' : n.toFixed(1)
    this.text.textContent = mode+' · '+quality+' · '+backend+' · '+width+'×'+height+'\n'
      +'FPS '+fmt(live)+' · 평균 '+fmt(average)+' · 1% Low '+fmt(low)+'\n'
      +'CPU '+fmt(cpu)+' ms · GPU '+fmt(gpu)+' ms\n'
      +'Draw '+calls+' · 활성 삼각형 '+triangles.toLocaleString('ko-KR')
    const ctx=this.graph.getContext('2d')
    if (!ctx || !ordered.length) return
    const w=this.graph.width,h=this.graph.height,frames=ordered.slice(-120)
    const scale = h / Math.max(50,...frames)
    ctx.clearRect(0,0,w,h)
    ctx.fillStyle='#b5a576'; ctx.fillRect(0,h-33.33*scale,w,1)
    ctx.beginPath()
    frames.forEach((ms,i) => {
      const x=w*(120-frames.length+i)/119, y=Math.max(1,h-ms*scale)
      if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y)
    })
    ctx.strokeStyle='#94debc';ctx.stroke()
  }
}
