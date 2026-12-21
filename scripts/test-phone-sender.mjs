// Exercise the phone page with no screen picker, network or real permissions.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'

const script = new Script(readFileSync(new URL('../phone/sender.js',import.meta.url),'utf8'))
function phone(picker) {
  const elements = {}
  const calls = {requested:0, sent:[], closed:0}
  const state = Object.assign(new EventTarget(), {
    document:{getElementById:id => elements[id] ||= {value:''}},
    isSecureContext:true, Peer:class {}, RTCPeerConnection:class {},
    clearInterval, setInterval, navigator:{mediaDevices:{getDisplayMedia:picker}},
    EncorePhoneLink(options) {
      calls.requested++
      calls.callbacks = options
      return {close(){calls.closed++}, share(stream){calls.sent.push(stream)}}
    }
  })
  state.window = state
  script.runInNewContext(state)
  function pair() {
    elements.pin.value = '123 456'
    elements.pin.oninput()
    elements.pair.onsubmit({preventDefault(){}})
    assert.equal(calls.callbacks.code,'123456')
    calls.callbacks.onMatch('2789')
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
  const {elements,pair,calls,state} = phone(async () => {
    if (declined) throw Object.assign(Error(),{name:'NotAllowedError'})
    return screen
  })
  pair()
  await elements.share.onclick()
  assert(!elements.share.disabled && !calls.sent.length)
  declined = false
  await elements.share.onclick()
  assert.equal(calls.sent[0],screen)
  calls.callbacks.onLive()
  state.dispatchEvent(new Event('visibilitychange'))
  assert.equal(calls.closed,0,'switching music apps keeps sharing alive')
  state.dispatchEvent(new Event('pagehide'))
  assert.equal(calls.closed,1)
  assert(elements.live.hidden && !elements.pair.hidden)
}
console.log('Passed phone permission, cancellation, switching and cleanup checks')
