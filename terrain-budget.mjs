import {chromium} from 'playwright'
import {build} from 'vite'
import assert from 'node:assert/strict'
const out=await build({logLevel:'error',build:{write:false,lib:{entry:'budget-entry.mjs',name:'budget',formats:['iife']}}})
const code=(Array.isArray(out)?out[0]:out).output.find(x=>x.type==='chunk').code
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage()
 await page.route('http://127.0.0.1:5173/budget',r=>r.fulfill({contentType:'text/html',body:'<html><body></body></html>'}))
 await page.goto('http://127.0.0.1:5173/budget')
 await page.addScriptTag({content:code})
 const actual=await page.evaluate(()=>window.check())
 assert.deepEqual(actual,[96,36,420,10,0])
 console.log('PASS ambient particles, fragments, combat emission budget, point lights, frame reset',actual)
}finally{await browser.close()}
