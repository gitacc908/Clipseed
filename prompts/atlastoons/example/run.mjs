import puppeteer from 'puppeteer-core'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
fs.mkdirSync('threeframes',{recursive:true});let b=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--allow-file-access-from-files','--enable-gpu','--enable-unsafe-swiftshader','--disable-background-timer-throttling']})
try{
let p=await b.newPage()
p.on('pageerror',e=>console.log(e.message,e.stack));p.on('console',e=>console.log(e.text().slice(0,200)))
await p.goto(pathToFileURL(process.cwd()+'/page.html').href+'?w='+(process.env.SIZE||1080))
let [a,h]=process.argv.slice(2),seq=a?Array.from({length:h-a},(_,i)=>(+a+i)/60):[.6,1.7,2.8,3.98,5.4,7.2,8.2,9.6,11.8,13.2,15.6,17,18.4,19.4,20.9,23,24.3,25.5,27,28.5,29.98,31,32,33,34.4,35.7,37,38.4,39.8,41.5,42.6,44,45.4,46.5,47.38,48]
for(let [i,t] of seq.entries()){
let data=await p.evaluate(t=>window.draw(t),t)
fs.writeFileSync((a?'threeframes/'+(+a+i):'v'+i)+'.jpg',Buffer.from(data,'base64'))
if(i%250===0)console.log(i,new Date())}
}finally{await b.close()}
