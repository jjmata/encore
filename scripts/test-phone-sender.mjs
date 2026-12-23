// Exercise the phone page with no screen picker, network or real permissions.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'

const script = new Script(readFileSync(new URL('../phone/sender.js',import.meta.url),'utf8'))
function phone(picker, search = '?direction=stage') {
  const elements = {}
  const calls = {requested:0, sent:[], closed:0}
  const element = name => ({
    name, value:'', children:[],
    classList: { toggle(key,on) {this[key] = on} },
    replaceChildren(...children) {this.children = children},
    removeAttribute(key) {delete this[key]}
  })
  const state = Object.assign(new EventTarget(), {
    document:{getElementById:id => elements[id] ||= element(id), createElement:element},
    isSecureContext:true, Peer:class {}, RTCPeerConnection:class {}, location:{search}, URLSearchParams,
    clearInterval, setInterval, navigator:{mediaDevices:{getDisplayMedia:picker}},
    EncorePhoneLink(options) {
      calls.requested++
      calls.callbacks = options
      return {close(){calls.closed++}, share(stream){calls.sent.push(stream)}}
    }
  })
  state.qrcode = (version, correction) => ({addData(value, mode){calls.qrPayload=value;calls.qrMode=mode;calls.qrCorrection=correction},make(){},createDataURL(){return 'data:image/gif;base64,fixture'}})
  state.window = state
  script.runInNewContext(state)
  function pair(youtube) {
    elements.pin.value = '123 456'
    elements.pin.oninput()
    elements.pair.onsubmit({preventDefault(){}})
    assert.equal(calls.callbacks.code,'123456')
    calls.callbacks.onMatch('2789', youtube)
    assert.equal(elements.match.textContent,'2789')
  }
  return {state,elements,calls,pair}
}
{
  const {elements} = phone(undefined)
  assert(elements.connect.disabled)
  assert.match(elements.status.textContent,/Safari/)
}
{
  let allow, taps = 0
  const {elements,pair,calls} = phone(options => {
    taps++
    assert.equal(options.audio,false)
    assert.equal(options.video,true)
    return new Promise(resolve => {allow = resolve})
  })
  pair()
  assert.equal(taps,0,'pairing never triggers capture')
  const picked = elements.share.onclick()
  assert.equal(taps,1,'request directly in the tap handler')
  elements.cancel.onclick()
  let stopped = false
  allow({getTracks:() => [{stop(){stopped = true}}]})
  await picked
  assert(stopped && !calls.sent.length,'cancel releases late capture')
}
{
  let declined = true
  const screen = {getVideoTracks:() => [{applyConstraints(){throw Error('Unsupported')}}]}
  const {elements,pair,calls,state} = phone(async options => {
    assert.equal(options.preferCurrentTab,undefined)
    if (declined) throw Object.assign(Error(),{name:'NotAllowedError'})
    return screen
  })
  pair()
  await elements.share.onclick()
  assert(!elements.share.disabled && !calls.sent.length)
  declined = false
  await elements.share.onclick()
  assert.equal(calls.sent[0],screen)
  calls.callbacks.onLive('PL1234567890')
  assert(elements.player.hidden && elements.youtubeNote.hidden, 'the standard flow never accepts a playlist')
  state.dispatchEvent(new Event('visibilitychange'))
  assert.equal(calls.closed,0,'switching music apps keeps sharing alive')
  state.dispatchEvent(new Event('pagehide'))
  assert.equal(calls.closed,1)
  assert(elements.live.hidden && !elements.pair.hidden)
}
const list = 'PLzX_1-a2B3C4'
{
  const {elements:ui,pair,calls} = phone(async () => { throw Object.assign(Error(),{name:'InvalidStateError'}) })
  pair(true)
  await ui.share.onclick()
  assert.match(ui.status.textContent,/keep it in front/)
  assert(!ui.share.disabled && !ui.player.children.length && !calls.sent.length)
  ui.cancel.onclick()
}
for (const end of ['cancel','pagehide','disconnect']) {
  const {elements:ui,pair,calls,state} = phone(async options => {
    assert(options.preferCurrentTab && options.selfBrowserSurface === 'include')
    assert.equal(options.audio,false)
    return {getVideoTracks:() => [{getSettings:() => ({displaySurface:'browser'})}]}
  })
  pair(true)
  assert(!ui.youtubeNote.hidden && !ui.tabHint.hidden && ui.screenHint.hidden)
  calls.callbacks.onLive(list)
  assert(!ui.player.children.length, 'no loading before permission')
  await ui.share.onclick()
  assert(!ui.player.children.length, 'no loading during connection')
  calls.callbacks.onLive(list)
  const [frame] = ui.player.children
  assert.equal(frame.name,'iframe')
  assert.equal(frame.src,'https://www.youtube-nocookie.com/embed?listType=playlist&list='+list+'&playsinline=1')
  assert(frame.allowFullscreen && frame.referrerPolicy === 'strict-origin-when-cross-origin')
  assert(!ui.cancel.hidden && ui.cancel.textContent === 'Stop sharing')
  assert(!ui.player.hidden && !ui.external.hidden && ui.sender.classList.watching)
  calls.callbacks.onLive(list)
  assert.equal(ui.player.children[0],frame,'reconnection does not restart playback')
  assert.equal(ui.external.href,'https://www.youtube.com/playlist?list='+list)
  assert.match(ui.external.textContent,/outside the shared tab/)
  ui.external.onclick()
  assert.equal(ui.player.children[0].name,'button','opening YouTube stops the embed')
  ui.player.children[0].onclick()
  assert.equal(ui.player.children[0].src,frame.src)
  if (end === 'cancel') ui.cancel.onclick()
  if (end === 'pagehide') state.dispatchEvent(new Event('pagehide'))
  if (end === 'disconnect') calls.callbacks.onEnd('Disconnected.')
  calls.callbacks.onLive(list)
  assert(ui.player.hidden && !ui.player.children.length && !ui.external.href)
  assert(ui.youtubeNote.hidden && !ui.sender.classList.watching && !ui.pair.hidden)
}
for (const id of [null,[list],'PLabc','PL'+'a'.repeat(79),'XX1234567890',list+'&autoplay=1']) {
  const {elements:ui,pair,calls} = phone(async () => ({}))
  pair(true)
  await ui.share.onclick()
  calls.callbacks.onLive(id)
  assert(!ui.player.children.length && !ui.pair.hidden && calls.closed === 1)
}
console.log('Passed phone permissions, playlist handoff, switching and cleanup checks')

{
  const {elements:ui,calls} = phone(async () => ({}), '')
  assert.equal(calls.requested,0,'opening the phone page does not start pairing')
  assert.equal(ui.direction.textContent,'Enter stage code instead')
  assert(!ui.reversePair.hidden && ui.forwardPair.hidden)
  ui.createQr.onclick()
  assert(calls.callbacks.reverse && !calls.callbacks.code)
  const token = '1234567890abcdef'.repeat(2)
  calls.callbacks.onCode(token)
  assert.equal(calls.qrPayload,'ENCORE-PHONE-V1:'+token.toUpperCase())
  assert.equal(calls.qrCorrection,'H')
  assert.equal(calls.qrMode,'Alphanumeric')
  assert(!ui.reverseQr.hidden && ui.direction.disabled)
  calls.callbacks.onMatch('3781',false)
  assert(ui.reverseQr.hidden && !ui.check.hidden)
  ui.cancel.onclick()
  assert(ui.reverseQr.hidden && !ui.reversePair.hidden)
  ui.direction.onclick()
  assert(!ui.forwardPair.hidden && ui.reversePair.hidden)
}

{
  const {elements:ui,calls} = phone(async () => ({}), '?direction=stage')
  assert(!ui.forwardPair.hidden && ui.reversePair.hidden,'scanning stage QR opens PIN directly')
  assert.equal(calls.requested,0)
}
