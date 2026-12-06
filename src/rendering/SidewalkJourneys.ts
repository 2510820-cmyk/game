export interface Stop {x:number;z:number;kind:'walk'|'shop'|'curb'|'seat'|'bus'}
type Side = -1 | 1
// Local walking network on the two west-arm pavements. Index 0 is the
// signal-protected crossing portal. Other stops branch toward shopfronts.
export function westPavement(side:Side): Stop[] {
  const stops: Stop[]=[]
  function add(along:number,lateral:number,kind:Stop['kind']) {
    stops.push({x:-41 + along*.934 - lateral*.357, z:-13.8+along*.357+lateral*.934,kind})
  }
  add(0,side*21.3,'curb')
  for(const t of [-14,-34,-52,-72])add(t,side*22.0,'walk')
  add(-15,side*23.4,'shop');add(-35,side*23.5,side===-1?'bus':'seat');add(-54,side*23.5,'shop')
  return stops
}
const links = [[1],[0,2,5],[1,3,6],[2,4,7],[3],[1],[2],[3]]
export function nextPavementLink(from:number,to:number) {
  if (from===to)return from
  const seen = new Set([from])
  const candidates = links[from].map(node=>({node,first:node}))
  for(const {node,first} of candidates){
    if(node===to)return first
    if(seen.has(node))continue
    seen.add(node)
    for(const neighbor of links[node])if(!seen.has(neighbor))candidates.push({node:neighbor,first})
  }
  return from
}
