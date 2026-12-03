import { request } from 'playwright'
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'

const [dist, report] = process.argv.slice(2)
const origin = 'https://seoul-gangnam-24.glazeddeck64.chatgpt.site'
if (!dist || !report || !process.env.PHASE247_SITE_TOKEN)
  throw Error('Pass the Sites dist and report paths and supply the owner credential via the environment')
const base = resolve(dist)
const entries = (await readdir(base, {recursive:true, withFileTypes:true})).filter(p=>p.isFile())
const files = entries.map(p=>relative(base,join(p.parentPath,p.name))).sort()
const identity = {'OAI-Sites-Authorization':'Bearer ' + process.env.PHASE247_SITE_TOKEN}
const client = await request.newContext({proxy:process.env.HTTPS_PROXY ? {server:process.env.HTTPS_PROXY} : undefined})
const sha = bytes=>createHash('sha256').update(bytes).digest('hex')
const observations = []
try {
  const queue = [...files]
  async function worker() {
    while (queue.length) {
      const path = queue.shift()
      const actualURL = new URL(path === 'index.html' ? '/' : '/' + path, origin)
      if (actualURL.origin !== origin) throw Error('Unexpected asset origin')
      const expected = sha(await readFile(join(base,path)))
      let match = false
      let status = 0
      let digest = null
      let bytes = null
      for (let attempt=0; attempt<3 && !match; attempt++) {
        try {
          const response = await client.get(actualURL.href, {headers:identity, maxRedirects:0, timeout:60000})
          try {
            status = response.status()
            const body = await response.body()
            bytes = body.length
            digest = sha(body)
            match = response.ok() && digest === expected
          } finally { await response.dispose() }
          if (status < 500) break
        } catch { status = 0 }
      }
      observations.push({path,status,bytes,match,sha256:digest})
    }
  }
  await Promise.all(Array.from({length:4},worker))
  observations.sort((a,b)=>a.path.localeCompare(b.path))
  await writeFile(report,JSON.stringify({origin,files:observations},null,2)+'\n')
  const failures = observations.filter(f=>!f.match)
  console.log('Deployed files matching production build:',observations.length-failures.length,'/',files.length)
  if (failures.length) {console.log('Differences:',failures.map(f=>[f.path,f.status]));process.exitCode=1}
} finally { await client.dispose() }
