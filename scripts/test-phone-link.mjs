// Exercise both ends of the phone link without a signaling service or a display picker.
import { strict as assert } from 'node:assert'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { webcrypto as crypto } from 'node:crypto'
import { Script } from 'node:vm'

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
const script = new Script(read('phone/link.js'))
// All three pages must request the same version of the pairing script.
const pairingModule = read('src/phone.js').match(/import\('\.\/phone\/(link\.js\?v=\d+)'\)/)?.[1]
assert.ok(pairingModule, 'the stage must request a versioned pairing script')
assert.ok(read('phone/index.html').includes('src="' + pairingModule + '"'))
assert.ok(read('camera/index.html').includes('src="../phone/' + pairingModule + '"'))
const settle = () => new Promise(resolve => setImmediate(resolve))
const peers = new Map(), timers = new Set(), sent = [], ice = []
class Channel extends EventEmitter {
  send(data) { queueMicrotask(() => this.remote.emit('data', structuredClone(data))) }
  close() {
    if (!this.open) return
    this.open = this.remote.open = false
    queueMicrotask(() => { this.emit('close'); this.remote.emit('close') })
  }
}
class Peer extends EventEmitter {
  constructor(id) {
    super()
    this.id = id
    peers.set(id, this)
    queueMicrotask(() => this.emit('open', id))
  }
  connect(id, options) {
    assert.match(options.label, /^encore-(phone|camera|phone-reverse)$/)
    const other = peers.get(id)
    const local = new Channel()
    queueMicrotask(() => {
      if (!other) return this.emit('error', {type:'peer-unavailable'})
      const remote = new Channel()
      Object.assign(local, {...options, peer:id, remote})
      Object.assign(remote, {...options, peer:this.id, remote:local})
      other.emit('connection', remote)
      local.open = remote.open = true
      remote.emit('open')
      local.emit('open')
    })
    return local
  }
  disconnect() { peers.delete(this.id) }
  destroy() { this.disconnect() }
}
const track = kind => Object.assign(new EventTarget(), {
  kind, readyState:'live', stop() { this.readyState = 'ended' }
})
class MediaStream {
  constructor(tracks = [track('video')]) { this.tracks = tracks }
  getTracks() { return [...this.tracks] }
  getVideoTracks() { return this.tracks.filter(t => t.kind === 'video') }
  getAudioTracks() { return this.tracks.filter(t => t.kind === 'audio') }
}
let nextOfferTracks
class RTCPeerConnection {
  tracks = []
  addTrack(t, stream) {
    if (this.stream) assert.equal(stream, this.stream, 'send both tracks in one sync group')
    this.stream = stream
    assert.ok(stream.getTracks().includes(t))
    sent.push(t.kind)
    this.tracks.push(t.kind)
  }
  getReceivers() { return this.receivers }
  async createOffer() {
    const kinds = nextOfferTracks ?? this.tracks
    nextOfferTracks = undefined
    return {type:'offer', sdp:'offer', kinds}
  }
  async createAnswer() { return {type:'answer', sdp:'answer'} }
  async setLocalDescription(desc) {
    // An ICE candidate can arrive before the opposite side receives the SDP.
    this.onicecandidate({candidate:{toJSON:() => desc.type}})
    this.localDescription = {toJSON:() => desc}
    if (desc.type === 'answer') this.connected()
  }
  connected() { this.connectionState = 'connected'; this.onconnectionstatechange() }
  async addIceCandidate(value) { ice.push([value, this.remoteDescription.type]) }
  async setRemoteDescription(desc) {
    this.remoteDescription = desc
    if (desc.type === 'offer') {
      this.receivers = desc.kinds.map(kind => ({track:track(kind)}))
      for (const receiver of this.receivers) this.ontrack(receiver)
    } else this.connected()
  }
  close() { this.closed = true }
}
function open(code, role, playlist, reverse, wallAudio) {
  const page = {crypto, Peer, RTCPeerConnection, MediaStream,
    setTimeout(fn) { timers.add(fn); return fn }, clearTimeout(fn) { timers.delete(fn) }}
  page.window = page
  script.runInNewContext(page)
  const state = {videos:[], ends:[], orientations:[]}
  state.link = page.EncorePhoneLink({code, role, playlist, reverse, wallAudio,
    onCode(value) { state.code = value },
    onMatch(value, youtube, audio) { state.match = value; state.youtube = youtube; state.wallAudio = audio },
    onVideo(stream) { state.videos.push(stream) }, ...(role === 'camera' && !code ? {onOrientation(value) { state.orientations.push({...value}) }} : {}), onEnd(msg) { state.ends.push(msg) },
    onLive(id) { state.live = true; state.playlist = id }
  })
  return state
}
async function pair(role, playlist, wallAudio) {
  const stage = open(undefined, role, playlist, false, wallAudio)
  await settle()
  assert.match(stage.code, /^\d{6}$/)
  const room = role === 'camera' ? 'encore-camera-' : 'encore-stage-'
  assert.ok(peers.has(room + stage.code), 'Encore uses separate rooms for each phone role')
  const phone = open(stage.code, role)
  await settle()
  assert.match(stage.match, /^\d{4}$/)
  assert.equal(stage.match, phone.match, 'both devices see the same confirmation')
  assert.equal(peers.size, 0, 'paired devices retire their public IDs')
  assert.equal(stage.videos.length, 0, 'pairing alone never sends a picture')
  return {stage, phone}
}
for (const audioFirst of [false, true]) {
  const {stage, phone} = await pair('camera', undefined, true)
  assert.equal(phone.wallAudio, true)
  const video = track('video'), audio = track('audio'), extra = track('audio')
  sent.length = 0
  if (audioFirst) nextOfferTracks = ['audio', 'video']
  await phone.link.share(new MediaStream([video, audio, extra]), {screenAudio:true})
  await settle()
  assert.deepEqual(sent, ['video','audio'])
  assert.equal(extra.readyState, 'ended')
  assert.equal(audio.readyState, 'live')
  assert.equal(stage.videos.length, 1, 'attach combined media exactly once')
  const [remote] = stage.videos
  assert.equal(remote.getVideoTracks().length, 1)
  assert.equal(remote.getAudioTracks().length, 1)
  assert.ok(stage.live && phone.live)
  if (audioFirst) video.dispatchEvent(new Event('ended'))
  else stage.link.close()
  await settle()
  assert.ok([video, audio, ...remote.getTracks()].every(t => t.readyState === 'ended'))
}
// A cached stage, camera-only request, unsupported source, or lyrics link
// must all preserve video and discard any unexpected audio.
for (const [role, capable, requested, ended] of [
  ['camera', false, true], ['camera', true, false], ['camera', true, true, true], ['phone', true, true]
]) {
  const {stage, phone} = await pair(role, undefined, capable)
  assert.equal(phone.wallAudio, capable && role === 'camera')
  const audio = track('audio')
  if (ended) audio.stop()
  await phone.link.share(new MediaStream([track('video'), audio]), {screenAudio:requested})
  await settle()
  assert.equal(audio.readyState, 'ended')
  assert.equal(stage.videos[0].getAudioTracks().length, 0)
  stage.link.close()
  await settle()
}
for (const [advertised, offered] of [
  [false, ['video','audio']], [true, ['video']], [true, ['audio','audio']],
  [true, ['video','video']], [true, ['video','audio','audio']]
]) {
  const {stage, phone} = await pair('camera', undefined, true)
  nextOfferTracks = offered
  await phone.link.share(new MediaStream([track('video'),track('audio')]), {screenAudio:advertised})
  await settle()
  assert.equal(stage.videos.length, 0, 'unexpected tracks must never reach playback')
  assert.equal(stage.ends.length, 1)
}
{
  const id = 'PLC77007E23FF423C6'
  assert.throws(() => open(undefined,'camera',id), /Invalid playlist/)
  assert.throws(() => open(undefined,'phone',id+'&foo=1'), /Invalid playlist/)
  const {stage, phone} = await pair('phone',id)
  assert.equal(phone.youtube,true)
  assert.equal(phone.playlist,undefined)
  const stream = new MediaStream()
  await phone.link.share(stream)
  await settle()
  assert.equal(phone.playlist,id)
  assert.equal(stage.playlist,undefined)
  assert.equal(stage.videos[0].getAudioTracks().length,0)
  stage.link.close()
  await settle()
  assert.equal(stream.getTracks()[0].readyState,'ended')
}
{
  const stage = open(undefined,'camera')
  await settle()
  const lyrics = open(stage.code)
  await settle()
  assert(lyrics.ends.length && !stage.match, 'screen sharing cannot address a camera room')
  stage.link.close()
  const screen = open()
  await settle()
  const camera = open(screen.code,'camera')
  await settle()
  assert(camera.ends.length && !screen.match, 'a camera code must come from Videowall')
  screen.link.close()
}
{
  const lyrics = await pair()
  const camera = await pair('camera')
  const screenStream = new MediaStream(), cameraStream = new MediaStream([track('video'),track('audio')])
  await Promise.all([lyrics.phone.link.share(screenStream),camera.phone.link.share(cameraStream)])
  await settle()
  assert(camera.stage.live && lyrics.stage.live)
  assert(camera.phone.link.orientation(90,true))
  assert(!camera.phone.link.orientation(45,true))
  assert(!lyrics.phone.link.orientation(90,true))
  await settle()
  assert.deepEqual(camera.stage.orientations,[{angle:90,landscape:true}])
  assert.deepEqual(lyrics.stage.orientations,[])
  assert.equal(cameraStream.getAudioTracks()[0].readyState, 'ended')
  camera.stage.link.close()
  await settle()
  assert.match(camera.phone.ends[0], /Camera stopped/)
  assert.equal(cameraStream.getVideoTracks()[0].readyState, 'ended')
  assert.equal(screenStream.getVideoTracks()[0].readyState, 'live')
  assert(!lyrics.phone.ends.length)
  lyrics.stage.link.close()
  await settle()
}
for (const stoppedBy of ['stage', 'browser']) {
  const {stage, phone} = await pair()
  sent.length = ice.length = 0
  const audio = track('audio')
  const stream = new MediaStream([track('video'), audio])
  await phone.link.share(stream)
  await settle()
  assert.deepEqual(sent, ['video'])
  assert.equal(audio.readyState, 'ended', 'discard unexpected audio at the source')
  assert.deepEqual(ice, [['offer','offer'], ['answer','answer']])
  assert(stage.live && phone.live)
  assert.equal(timers.size, 0, 'a connected video session does not expire')
  assert.equal(stage.videos.length, 1)
  assert.equal(stage.videos[0].getVideoTracks().length, 1)
  assert.equal(stage.videos[0].getAudioTracks().length, 0)
  if (stoppedBy === 'stage') stage.link.close()
  else stream.getVideoTracks()[0].dispatchEvent(new Event('ended'))
  await settle()
  assert.equal(stream.getTracks()[0].readyState, 'ended', 'both exit paths release phone capture')
  assert.equal(phone.ends.length, 1)
  if (stoppedBy === 'browser') assert.equal(stage.ends.length, 1)
}
{
  const {stage, phone} = await pair()
  phone.link.close()
  await settle()
  const late = new MediaStream()
  await phone.link.share(late)
  assert.equal(late.getTracks()[0].readyState, 'ended', 'release late picker results')
  assert.equal(stage.videos.length, 0)
}
{
  const stage = open()
  await settle()
  for (const expire of [...timers]) expire()
  assert.match(stage.ends[0], /expired/)
}
{
  const phone = open('123456')
  await settle()
  assert.equal(phone.ends.length, 1, 'unknown stage code ends the attempt')
  assert(!phone.match)
}
{
  const phone = open(undefined,'phone',undefined,true)
  await settle()
  assert.match(phone.code,/^[a-f0-9]{32}$/)
  assert(peers.has('encore-phone-reverse-'+phone.code))
  const stage = open(phone.code,'phone',undefined,true)
  await settle()
  assert.equal(stage.match, phone.match)
  assert.match(stage.match,/^\d{4}$/)
  assert.equal(peers.size,0)
  assert.equal(stage.videos.length,0)
  const stream = new MediaStream([track('video'),track('audio')])
  await phone.link.share(stream)
  await settle()
  assert(stage.live && phone.live)
  assert.equal(stage.videos.length,1)
  assert.equal(stream.getAudioTracks()[0].readyState,'ended')
  // The new default QR direction and an independent Videowall source must
  // coexist. Neither source requests audio here.
  const wall = await pair('camera')
  const wallVideo = new MediaStream([track('video'),track('audio')])
  await wall.phone.link.share(wallVideo)
  await settle()
  assert(wall.stage.live && stage.live)
  assert.equal(wall.stage.videos.length,1)
  assert.equal(wallVideo.getAudioTracks()[0].readyState,'ended')
  wall.stage.link.close()
  await settle()
  assert.equal(wallVideo.getVideoTracks()[0].readyState,'ended')
  assert.equal(stream.getVideoTracks()[0].readyState,'live')
  assert(!phone.ends.length)
  stage.link.close()
  await settle()
  assert.equal(stream.getVideoTracks()[0].readyState,'ended')
  assert.throws(() => open('123456','phone',undefined,true), /Invalid pairing code/)
  assert.throws(() => open(undefined,'camera',undefined,true), /Reverse pairing/)
}
assert.equal(peers.size, 0)
assert.equal(timers.size, 0)
console.log('Passed phone pairing, Videowall audio negotiation, video-only streaming, teardown and invalid code checks')
