// Generate a real QR and decode its RGBA pixels without a camera or network.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const jsQR = require('../src/vendor/jsQR.js')
const global = {}
new Script(readFileSync(new URL('../src/vendor/qrcode.js',import.meta.url),'utf8')).runInNewContext(global)
const legacy = 'encore-phone-v1:'+'a19c345670bdeda9'.repeat(2)
for (const [payload,mode,correction] of [[legacy,'Byte','Q'],[legacy,'Byte','M'],[legacy.toUpperCase(),'Alphanumeric','H']]) for (const scale of [3,7]) {
const qr = global.qrcode(0,correction)
qr.addData(payload,mode); qr.make()
const modules = qr.getModuleCount(), padding = 4*scale, size = modules*scale+2*padding
const pixels = new Uint8ClampedArray(size*size*4).fill(255)
for (let row=0; row<modules; row++) for (let col=0; col<modules; col++) {
  if (!qr.isDark(row,col)) continue
  for (let y=0;y<scale;y++) for (let x=0;x<scale;x++) {
    const i = ((padding+row*scale+y)*size+padding+col*scale+x)*4
    pixels[i]=pixels[i+1]=pixels[i+2]=0
  }
}
assert.equal(jsQR(pixels,size,size,{inversionAttempts:'attemptBoth'}).data,payload)
for(let i=0;i<pixels.length;i+=4)for(let k=0;k<3;k++)pixels[i+k]=255-pixels[i+k]
assert.equal(jsQR(pixels,size,size,{inversionAttempts:'attemptBoth'}).data,payload)
}
console.log('Passed actual QR encoder/decoder round-trip')
