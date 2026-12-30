import test from 'node:test'
import assert from 'node:assert/strict'
import {fixedToonSegments, toonEdit} from '../server/toontales-edit.js'
import {timeToon} from '../shared/toontales.ts'
const lines=['¿Y si pudieras elegir…','…a qué velocidad vivir?','“¡Ya!”']
const edit={paragraphs:lines,starts:[0,2,4]}
const words=lines.join(' ').split(' ').map((w,i)=>({w,start:i*.43,end:i*.43+.28}))

test('a supplied Toon Tales edit keeps cuts fixed while a sentence crosses them',()=>{
 const segments=fixedToonSegments(edit,lines,words,6)
 assert.deepEqual(segments.map(s=>[s.start,s.end]),[[0,2],[2,4],[4,6]])
 assert.equal(segments[1].words[0].start,words[4].start)
 const timed=timeToon(lines.map(()=>({cues:[]})),segments,6)
 assert.deepEqual(timed.map(s=>s.start),edit.starts)
 assert.equal(timed.at(-1).end,6)
})
test('reject edits that cannot match the script or audio length',()=>{
 for (const starts of [[1,2,4],[0,2,2],[0,2,NaN],[0,2],[0,2,6],[0,2,4,5],[0,3,1]]) {
  assert.throws(()=>fixedToonSegments({...edit,starts},lines,words,6),/ordered start/)
 }
 assert.throws(()=>fixedToonSegments(edit,[...lines].reverse(),words,6),/matching paragraph/)
})
test('leave existing recordings and every other style on their current clock',async()=>{
 assert.equal(fixedToonSegments(null,lines,words,6),undefined)
 for(const params of [{theme:'lifearc',voiceMode:'file'},{theme:'toontales',voiceMode:'lumean'}]){
  assert.equal(await toonEdit({...params,voiceAudio:'bad',voiceTiming:'bad'},lines),undefined)
 }
 await assert.rejects(toonEdit({theme:'toontales',voiceMode:'file',voiceAudio:'a.wav',voiceTiming:'../b.json'},lines),/valid uploaded/)
})
