import fs from 'node:fs'
import {createKnowledgeImageV5} from '@knolo/core'
import {createHash} from 'node:crypto'
import {spawn,spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'

import path from 'node:path'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))

const policy={version:1,default:'deny',rules:['query','read'].map(action=>({effect:'allow',action,principal:'reader',kind:'chunk'}))}
const cases=[
['offset','Constant offset | 固定偏移. Work in integer milliseconds. For matching spoken cues at 5000,55000,105000 with target starts 3500,53500,103500 the target minus source is always -1500. Subtract 1500 from starts AND ends. Keep durations unchanged. Reject a negative start instead of clipping speech.'],
['drift','Linear drift | 均匀漂移. Fit target = b + (source-a)*(d-b)/(c-a) using ordered pairs a to b and c to d. Check an independent middle anchor before export. Example 5000 to 4000 and 105000 to 102000 gives scale 0.98. Expect 55000 to become 53000 and 57000 to become 54960. Round only once per endpoint.'],
['cut','Splice discontinuity | 中间剪切. If the middle anchor residual exceeds the chosen tolerance, stop the global fit. Example endpoints 5000 to 4000 and 105000 to 102000 predict 53000 at 55000. Observed 54000 leaves +1000 ms. Check for a missing scene, misidentified speech or a speed change. Request anchors on each side before retiming.'],
['validation','Export checks | 交付复核. Reject nonincreasing anchor pairs and collapsed cue intervals after rounding. Flag overlaps for review, including overlapping speakers. Preserve multiline text and cue order. Compare first, middle and last starts against audio. Three matching samples cannot rule out local edits.']]
const image=createKnowledgeImageV5({actor:'cue-lab',policy,objects:cases.map(([id,text])=>({kind:'chunk',bytes:new TextEncoder().encode(text),meta:{source:id+'.md'}}))})
const write=(f,x)=>fs.writeFileSync(f,JSON.stringify(x,null,2)+'\n')
fs.writeFileSync('cue.knolo',image.bytes)
write('policy.json',policy)
const sha256=createHash('sha256').update(image.bytes).digest('hex')
console.log(Object.keys(image),image.stateRoot)
write('pin.json',{sha256,stateRoot:image.stateRoot})
const abs=f=>path.resolve(f)
write('local.json',{agentId:'mcp',auditDir:abs('audit'),mounts:[{id:'cue',path:abs('cue.knolo'),sha256,stateRoot:image.stateRoot,policyPath:abs('policy.json'),agents:['mcp'],principal:'reader'}]})
const bin=(pkg,file)=>path.join(fileURLToPath(import.meta.resolve('@knolo/core')).split(/[/\\]core[/\\]dist/)[0],pkg,'bin',file+'.mjs')
const calls=[{method:'initialize',id:1,params:{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'cue-lab',version:'1'}}},{method:'notifications/initialized'},{id:2,method:'tools/call',params:{name:'knolo_search',arguments:{imageId:'cue',query:'splice discontinuity'}}}]

import {createInterface} from 'node:readline'
const child=spawn(process.execPath,[bin('mcp','knolo-mcp'),'--config',abs('local.json')],{timeout:10000})
child.stderr.pipe(process.stderr)
const send=c=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',...c})+'\n')
send(calls[0])
let answer
for await(const line of createInterface({input:child.stdout})){
 const msg=JSON.parse(line)
 if(msg.id===1){send(calls[1]);send(calls[2])}
 if(msg.id===2){answer=msg;child.stdin.end();break}
}


const result=JSON.parse(answer.result.content[0].text)
assert.equal(result.hits.length,1)
assert.match(result.hits[0].excerpt,/stop the global fit/)
const cli=(...args)=>{
 const r=spawnSync(process.execPath,[bin('cli','knolo'),'receipt',...args],{encoding:'utf8'})
 assert.equal(r.status,0,r.stderr)
 return JSON.parse(r.stdout)
}
cli('export',result.hits[0].receiptId,'--config','local.json','--out','bundle.json','--redact')
const verified=cli('verify','bundle.json','--pack','cue.knolo')
assert.equal(verified.ok,true)
assert.equal(verified.byteSha256,sha256)
assert.equal(verified.decision,'allow')
write('verify.json',verified)
const cited=cli('cite','bundle.json','--pack','cue.knolo')
assert.equal(cited.pack.stateRoot,image.stateRoot)
write('cite.json',cited)
function predict([a,b],[c,d],x){
 if(c<=a||d<=b)throw Error('unordered')
 return Math.round(b+(x-a)*(d-b)/(c-a))
}
for(const [actual,expected] of [[53000,'consistent'],[54000,'stop'],[53080,'consistent'],[53081,'stop']]){
 const residual=actual-predict([5000,4000],[105000,102000],55000)
 assert.equal(Math.abs(residual)>80?'stop':'consistent',expected)
}
assert.equal(predict([5000,4000],[105000,102000],57000),54960)
assert.equal(predict([5000,3500],[105000,103500],55000),53500)
assert.throws(()=>predict([5,4],[5,7],6))
console.log('PASS: retrieval, replay, cite and seven timing checks')
