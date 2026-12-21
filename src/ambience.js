// Encore's sound field is synthesized locally, only after the listener opts in.
(() => {
  'use strict';
  const hz = 22050, tau = Math.PI * 2;
  const rand = () => Math.random() * 2 - 1;
  let ac, out, room, on = false, suspendTimer, previous = -1, foot = 0;
  const soles = [];

  // A narrow band of overlapping voices. Normalize each filter to keep its
  // energy consistent across the different vowel centres and bandwidths.
  function band(samples, at, width, amount, period, drift) {
    const r = Math.exp(-Math.PI * width / hz), r2 = r * r;
    const a = 2 * r * Math.cos(tau * at / hz);
    const level = Math.sqrt(1 - r2) * amount;
    const block = Math.round(hz * .018);
    let u = 0, v = 0, n = 0, env = 0;
    for (let i = 0; i < samples.length; i += block) {
      const target = level * (1.22 + drift * Math.sin(tau * i / hz / period) + .27 * rand());
      const delta = (target - env) / block;
      const end = Math.min(i + block, samples.length);
      for (let j = i; j < end; ++j) {
        const x = rand();
        const y = x - n + a * u - r2 * v;
        n = x;
        v = u;
        u = y;
        env += delta;
        samples[j] += y * env;
      }
    }
  }

  function crowd(seconds, pitch) {
    const b = ac.createBuffer(1, Math.floor(seconds * hz), hz);
    const data = b.getChannelData(0);
    band(data, 198, 160, .010, 6.3, .22);
    band(data, 470 * pitch, 185, .012, 4.9, .37);
    band(data, 735 * pitch, 215, .011, 7.6, .54);
    band(data, 1100, 310, .007, 3.4, .38);
    band(data, 1660 * pitch, 460, .004, 8.1, .5);
    band(data, 2560, 790, .003, 5.3, .46);
    // Crossfade a spare 150 ms into the loop point.
    const tail = Math.round(.15 * hz), length = data.length - tail;
    for (let i = 0; i < tail; ++i) {
      const a = i / tail * Math.PI / 2;
      data[i] = data[i] * Math.sin(a) + data[i + length] * Math.cos(a);
    }
    return b;
  }

  // Brief pockets of applause, with different tempos, and an occasional
  // distant whistle. These run on longer independent loops in each stand.
  function reactions(seconds) {
    const b = ac.createBuffer(1, Math.floor(seconds * hz), hz);
    const data = b.getChannelData(0);
    for (let wave = 0; wave < 4; ++wave) {
      const start = .3 + (seconds - 5) * wave / 4 + Math.random() * 2;
      for (let person = 0; person < 16; ++person) {
        const pace = .235 + rand() * .072;
        const phase = start + Math.random() * 1.35;
        const gain = .011 + .026 * Math.random();
        const count = 4 + Math.floor(Math.random() * 7);
        for (let j = 0; j < count; ++j) {
          const offset = Math.floor((phase + j * pace + .015 * rand()) * hz);
          let env = gain * (1 + .3 * rand()), lo = 0, hi = 0;
          for (let i = 0; i < 1100; ++i) {
            lo += .52 * (rand() - lo);
            hi += .15 * (lo - hi);
            data[offset + i] += env * (lo - hi) * Math.min(1, i / 22);
            env *= .9954;
          }
        }
      }
    }
    const offset = Math.floor(hz * (4 + Math.random() * (seconds - 7)));
    const duration = Math.floor((.61 + .16 * rand()) * hz);
    let phase = 0, flutter = 0;
    const pitch = 1830 + 205 * rand();
    for (let i = 0; i < duration; ++i) {
      const t = i / duration;
      flutter = .96 * flutter + 3.1 * rand();
      const f = pitch + 245 * Math.sin(t * 3.9) + 24 * Math.sin(41 * t) + flutter;
      phase += tau * f / hz;
      data[offset + i] += .011 * Math.sin(phase) * Math.sin(Math.PI * t) ** 2;
    }
    return b;
  }

  function stepSound() {
    const b = ac.createBuffer(1, Math.floor(hz * .34), hz);
    const data = b.getChannelData(0), base = 88 + 6 * rand();
    let wood = 0, rubber = 0;
    for (let i = 0; i < data.length; ++i) {
      const t = i / hz, toe = Math.max(t - .066, 0);
      wood += .09 * (rand() - wood);
      rubber += .53 * (wood - rubber);
      const deck = .155 * Math.sin(tau * base * t) * Math.exp(-23 * t)
        + .069 * Math.sin(tau * base * 1.74 * t) * Math.exp(-39 * t);
      const scuff = .42 * (wood - rubber) * Math.exp(-16 * toe)
        + .034 * Math.sin(tau * base * 2.5 * toe) * Math.exp(-35 * toe);
      data[i] = Math.min(1, t / .004) * (deck + .26 * wood * Math.exp(-55 * t))
        + Math.min(1, toe / .008) * scuff;
    }
    return b;
  }

  function reflections() {
    const rate = ac.sampleRate;
    const b = ac.createBuffer(2, Math.round(1.95 * rate), rate);
    for (let ch = 0; ch < 2; ++ch) {
      const d = b.getChannelData(ch);
      let low = 0, env = .019 * Math.sqrt(44100 / rate);
      const decay = Math.exp(-3.08 / rate);
      for (let i = Math.floor(.042 * rate); i < d.length; ++i) {
        low += .41 * (rand() - low);
        d[i] = env * low;
        env *= decay;
      }
      for (const t of [.027,.055,.081,.13,.174]) {
        d[Math.floor((t + rand() * .007) * rate)] += .16 * Math.exp(-6 * t);
      }
    }
    return b;
  }

  function launch(b, pan, tail = 0) {
    const source = ac.createBufferSource(), pos = ac.createStereoPanner();
    source.buffer = b;
    source.loop = true;
    source.loopEnd = b.duration - tail;
    pos.pan.value = pan;
    source.connect(pos);
    pos.connect(out);
    pos.connect(room);
    source.start();
  }

  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    out = ac.createGain();
    out.gain.value = 0;
    out.connect(ac.destination);
    room = ac.createConvolver();
    room.normalize = false;
    room.buffer = reflections();
    room.connect(out);
    for (let i = 0; i < 5; ++i) soles.push(stepSound());
    launch(crowd(10.41, .969), -.73, Math.round(.15 * hz) / hz);
    launch(crowd(13.78, 1.027), .73, Math.round(.15 * hz) / hz);
    launch(reactions(23.5), -.46);
    launch(reactions(31.8), .49);
  }

  let vocalOn=false;
  window.hall = {
    vocal(live){
      vocalOn=live;
      if(out&&on)out.gain.setTargetAtTime(live ? .35 : .86,ac.currentTime,.13);
    },
    set(value) {
      if (!ac && !value) return false;
      try {
        if (!ac) init();
        if (!ac || !out) return false;
        on = !!value;
        clearTimeout(suspendTimer);
        if (on) ac.resume().catch(() => {});
        const time = ac.currentTime;
        out.gain.cancelScheduledValues(time);
        out.gain.setTargetAtTime(on ? (vocalOn ? .35 : .86) : 0, time, on ? .135 : .038);
        if (!on) suspendTimer = setTimeout(() => {
          if (!on) ac.suspend().catch(() => {});
        }, 255);
        return on;
      } catch (_) {
        on = false;
        return false;
      }
    },
    step() {
      if (!on || !ac || !soles.length || ac.currentTime < previous + .145) return;
      previous = ac.currentTime;
      const s = ac.createBufferSource();
      s.buffer = soles[foot++ % soles.length];
      s.playbackRate.value = 1 + rand() * .046;
      s.connect(out);
      s.connect(room);
      s.start();
    }
  };
})();


// Local stage monitor. The input is never attached to a recorder or network sink.
(() => {
 'use strict';
 const {min,max,hypot,cos,sin,exp,sqrt}=Math;
 const clamp=(v,lo,hi)=>max(lo,min(hi,v));
 const rig=EncoreCam.mic;
 // Split the first reflections, then diffuse the decay into the upper stands.
 // Keeping delay taps in the impulse response avoids a recirculating delay line.
 function arena(ac,firstMs=22){
   // Scale the whole room, including the strong return at 117 ms. Moving
   // just the first tap would leave that second syllable in the mix.
   const rate=ac.sampleRate*firstMs/22;
   const b=ac.createBuffer(2,Math.ceil(1.55*rate),ac.sampleRate);
   let state=5932;
   const noise=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/2147483648-1};
   const arrivals=[
     [[.022,.062],[.039,-.044],[.055,.054],[.083,.039],[.117,.105],[.196,-.03],[.241,.017]],
     [[.029,.055],[.042,.051],[.062,-.044],[.091,.041],[.129,.095],[.183,.034],[.233,-.022]]
   ];
   for(let c=0;c<2;c++){
     const a=b.getChannelData(c);let power=0;
     for(let i=Math.floor(.045*rate);i<a.length;i++){
       const t=i/rate-.045, n=noise()*min(1,t/.045)*exp(-4.75*t);
       a[i]=n;power+=n*n;
     }
     const k=.168/sqrt(power);
     for(let i=0;i<a.length;i++)a[i]*=k;
     for(const [t,g] of arrivals[c])a[Math.round(t*rate)]+=g;
   }
   return b;
 }
 // Rigid eye-to-mouth offset. WebXR supplies the full head basis, including roll.
 function pickup(eye,yaw,pitch,head,heading=0){
   let fx,fy,fz,ux,uy,uz;
   if(head){
     const c=cos(heading),s=sin(heading);
     fx=-head[8]*c+head[10]*s;fy=-head[9];fz=-head[8]*s-head[10]*c;
     ux=head[4]*c-head[6]*s;uy=head[5];uz=head[4]*s+head[6]*c;
   }else{
     fx=sin(yaw)*cos(pitch);fy=sin(pitch);fz=-cos(yaw)*cos(pitch);
     ux=-sin(yaw)*sin(pitch);uy=cos(pitch);uz=cos(yaw)*sin(pitch);
   }
   const x=eye[0]+.092*fx-.105*ux-rig.center[0];
   const y=eye[1]+.092*fy-.105*uy-rig.center[1];
   const z=eye[2]+.092*fz-.105*uz-rig.center[2];
   const d=hypot(x,y,z),inv=1/max(.01,d);
   const facing=clamp(-(x*fx+y*fy+z*fz)*inv,-1,1);
   const axis=clamp((y*sin(rig.slope)-z*cos(rig.slope))*inv,-1,1);
   const near=clamp((d-.075)/.16,0,1);
   const off=near*(1-(.64+.36*facing)*(.61+.39*axis));
   const falloff=1/sqrt(1+(d/.435)**2.54);
   const fade=clamp((7-d)/3,0,1);
   return {d,gain:falloff*(1-off)*fade*fade*(3-2*fade),
     warmth:3.5*exp(-d/.37),air:1.4-4.5*off-3.2*min(1,d/3)};
 }
 function mixGraph(ac,stream){
   const input=ac.createMediaStreamSource(stream);
   function gain(amount){const n=ac.createGain();n.gain.value=amount;return n}
   function eq(type,hz,db=0,q=.8){
     const n=ac.createBiquadFilter();n.type=type;n.frequency.value=hz;
     n.Q.value=q;n.gain.value=db;return n;
   }
   const mono=gain(1.5);mono.channelCount=1;mono.channelCountMode='explicit';
   const lo=eq('lowshelf',170),hi=eq('highshelf',5700);
   const distance=gain(0),send=gain(0),sum=gain(1),master=gain(0);
   const vocal=input.connect(mono).connect(eq('highpass',78,0,-2.5)).connect(eq('peaking',285,-2.2,1.05))
     .connect(eq('peaking',3050,2.65,.8));
   // Apply dynamics before distance so stepping away still lowers the volume.
   let dynamics;
   if(window.EncoreTests?.pa){
     // Measure loudness in parallel to avoid compressor look-ahead on the vocal.
     const rectifier=ac.createWaveShaper(),control=ac.createWaveShaper();
     const magnitude=new Float32Array(4097),reduction=new Float32Array(4097);
     const makeup=2.8;
     for(let i=0;i<magnitude.length;i++){
       const a=magnitude[i]=Math.abs(i/2048-1);
       reduction[i]=makeup*((1+(a/.05)**4)**((1/3.5-1)/4)-1);
     }
     rectifier.curve=magnitude;control.curve=reduction;
     dynamics=gain(makeup);
     vocal.connect(rectifier).connect(eq('lowpass',18,0,-6)).connect(control).connect(dynamics.gain);
   }else{
     dynamics=ac.createDynamicsCompressor();
     dynamics.threshold.value=-25;dynamics.knee.value=13;dynamics.ratio.value=3.5;
     dynamics.attack.value=.004;dynamics.release.value=.145;
   }
   vocal.connect(dynamics).connect(lo).connect(hi).connect(distance);
   distance.connect(sum);
   const roomInput=distance.connect(eq('highpass',175,0,-3)).connect(eq('lowpass',5300,0,-3));
   send.connect(sum);
   // Bounded, near-linear soft knee for unexpected peaks.
   const ceiling=ac.createWaveShaper(),curve=new Float32Array(4097);
   for(let i=0;i<curve.length;i++){
     const x=i/2048-1,a=Math.abs(x);
     curve[i]=a<=.45?x:Math.sign(x)*(.45+.36*Math.tanh((a-.45)/.36));
   }
   ceiling.curve=curve;
   const analyser=ac.createAnalyser();analyser.fftSize=1024;
   const block=new Float32Array(analyser.fftSize);
   sum.connect(master).connect(ceiling).connect(analyser).connect(ac.destination);
   const last=new Map();
   function aim(p,n,tau=.025){
     if(Math.abs((last.get(p)??-1000)-n)<.0002)return;
     p.setTargetAtTime(n,ac.currentTime,tau);last.set(p,n);
   }
   // Fade only the reflections while dragging. Build one impulse response
   // once the slider settles, leaving the direct voice and mic untouched.
   let room=null,roomMs=0,swap;
   function setRoom(ms,depth){
     clearTimeout(swap);
     if(ms===roomMs){aim(send.gain,ms?depth:0);return}
     function replace(){
       if(room){roomInput.disconnect();room.disconnect();room=null}
       roomMs=ms;
       if(!ms)return;
       room=ac.createConvolver();room.normalize=false;room.buffer=arena(ac,ms);
       roomInput.connect(room).connect(send);
       aim(send.gain,depth);
     }
     if(!room){replace();return}
     aim(send.gain,0,.008);
     swap=setTimeout(replace,60);
   }
   let amount=0,enabled=true,starting=true;
   function setOutput(){
     aim(master.gain,enabled?amount:0,starting ? .2 : enabled ? .055 : .008);starting=false;
   }
   return {
     set(level,echo,firstMs=22){
       amount=4.45*(clamp(level,0,100)/100)**2;
       setRoom(echo>0?clamp(Math.round(firstMs),0,22):0,clamp(echo,0,100)/36);
       setOutput();
     },
     track(p){
       aim(distance.gain,p.gain);aim(lo.gain,p.warmth,.045);aim(hi.gain,p.air,.045);
     },
     audible(value){enabled=value;setOutput()},
     level(){
       analyser.getFloatTimeDomainData(block);
       let energy=0;
       for(let i=0;i<block.length;i++)energy+=block[i]*block[i];
       return clamp((20*Math.log10(sqrt(energy/block.length)+1e-6)+56)/54,0,1);
     },
     cut(){clearTimeout(swap);input.disconnect();master.gain.cancelScheduledValues(ac.currentTime);master.gain.value=0;analyser.disconnect()}
   };
 }
 window.EncorePA={arena,pickup,mixGraph};
})();
