import { chromium } from '@playwright/test'
import { pathToFileURL } from 'node:url'
const url = pathToFileURL('docs/design/mockup.html').href
const browser = await chromium.launch()
for (const [screen, theme, w, h] of [['dash','light',375,1700],['dash','dark',375,1700],['dash','light',1440,1100],['dash','dark',1440,1100],['add','light',375,900],['add','dark',1440,900]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  await page.goto(`${url}?screen=${screen}&theme=${theme}`)
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: `docs/design/${screen}-${theme}-${w}.png`, fullPage: true })
  await page.close()
}
await browser.close()
const hex = (h) => [1,3,5].map(i => parseInt(h.slice(i,i+2),16)/255).map(c => c <= 0.03928 ? c/12.92 : ((c+0.055)/1.055)**2.4)
const L = (h) => { const [r,g,b] = hex(h); return 0.2126*r+0.7152*g+0.0722*b }
const cr = (a,b) => { const [x,y] = [L(a),L(b)].sort((m,n)=>n-m); return ((x+0.05)/(y+0.05)).toFixed(2) }
const light = { bg:'#f6f5f2', surface:'#ffffff', soft:'#e6eef7' }, dark = { bg:'#121315', surface:'#1a1c1f', soft:'#1b2a3a' }
for (const [name, t, fg] of [['L text','light','#1c1b19'],['L muted','light','#5d5a55'],['L accent','light','#1e5a96'],['L ok','light','#2c7a4b'],['L warn','light','#9a5800'],['L danger','light','#b3261e'],['D text','dark','#ebe9e5'],['D muted','dark','#a29f99'],['D accent','dark','#8ab4e6'],['D ok','dark','#6cc08b'],['D warn','dark','#e2a85c'],['D danger','dark','#f2877d']]) {
  const s = t === 'light' ? light : dark
  console.log(name, 'bg', cr(fg, s.bg), 'surface', cr(fg, s.surface), 'soft', cr(fg, s.soft))
}
console.log('L btn', cr('#ffffff','#1e5a96'), 'D btn', cr('#0f1a26','#8ab4e6'))
