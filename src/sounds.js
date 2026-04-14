// =====================================================
//  BRENDA'S WEATHER PAGE — Sound System '97
//  All sounds synthesized via Web Audio API
//  No external files. Pure vibes.
// =====================================================

let ctx = null
let masterGain = null
let musicPlaying = false
let musicScheduler = null
let audioUnlocked = false
let pendingPageLoad = false

const BPM = 148
const BEAT = 60 / BPM

// ---- NOTES TABLE ----
const N = {
  R:  0,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  Bb4: 466.16, Ab4: 415.30,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
  C6: 1046.50, D6: 1174.66, E6: 1318.51,
}

// ---- Twinkle Twinkle Little Star ----
// [note, beats]  (4/4, half-note = 2 beats, quarter = 1, eighth = 0.5)
const MELODY = [
  // "Twinkle twinkle little star"
  [N.C4, 1],[N.C4, 1],[N.G4, 1],[N.G4, 1],[N.A4, 1],[N.A4, 1],[N.G4, 2],
  // "How I wonder what you are"
  [N.F4, 1],[N.F4, 1],[N.E4, 1],[N.E4, 1],[N.D4, 1],[N.D4, 1],[N.C4, 2],
  // "Up above the world so high"
  [N.G4, 1],[N.G4, 1],[N.F4, 1],[N.F4, 1],[N.E4, 1],[N.E4, 1],[N.D4, 2],
  // "Like a diamond in the sky"
  [N.G4, 1],[N.G4, 1],[N.F4, 1],[N.F4, 1],[N.E4, 1],[N.E4, 1],[N.D4, 2],
  // "Twinkle twinkle little star"
  [N.C4, 1],[N.C4, 1],[N.G4, 1],[N.G4, 1],[N.A4, 1],[N.A4, 1],[N.G4, 2],
  // "How I wonder what you are"
  [N.F4, 1],[N.F4, 1],[N.E4, 1],[N.E4, 1],[N.D4, 1],[N.D4, 1],[N.C4, 2],
]

// Bass line — two notes per bar (7 bars + 1 turnaround)
const BASS = [
  [N.C3, 4],[N.F3, 4],
  [N.C3, 2],[N.G3, 2],[N.G3, 4],
  [N.C3, 4],[N.F3, 2],[N.C3, 2],
  [N.G3, 4],[N.C3, 4],
  [N.F3, 4],[N.G3, 4],
  [N.C3, 4],[N.G3, 2],[N.C3, 2],
]

// Chord stabs every 2 beats — [freq1, freq2, beats]
const CHORDS = [
  [[N.E4, N.G4], 2],  [[N.E4, N.G4], 2],
  [[N.F4, N.A4], 2],  [[N.C4, N.E4], 2],
  [[N.E4, N.G4], 2],  [[N.D4, N.G4], 2],
  [[N.E4, N.A4], 2],  [[N.D4, N.G4], 2],
  [[N.E4, N.G4], 2],  [[N.E4, N.G4], 2],
  [[N.F4, N.A4], 2],  [[N.C4, N.E4], 2],
  [[N.D4, N.G4], 2],  [[N.E4, N.G4], 2],
  [[N.C4, N.E4], 2],  [[N.G3, N.D4], 2],
  [[N.E4, N.G4], 2],  [[N.E4, N.G4], 2],
  [[N.F4, N.A4], 2],  [[N.C4, N.E4], 2],
  [[N.D4, N.G4], 2],  [[N.F4, N.A4], 2],
  [[N.G3, N.D4], 4],
]

function getCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    masterGain = ctx.createGain()
    masterGain.gain.value = 0.28
    masterGain.connect(ctx.destination)
  }
  return ctx
}

function resume() {
  const c = getCtx()
  if (c.state === 'suspended') c.resume()
  return c
}

// Call this on first user gesture to unlock Web Audio
export function unlockAudio() {
  if (audioUnlocked) return
  audioUnlocked = true
  resume()
  if (pendingPageLoad) {
    pendingPageLoad = false
    setTimeout(() => { try { _sfxPageLoadNow() } catch(e) {} }, 100)
  }
}

function canPlay() {
  return audioUnlocked && ctx && ctx.state === 'running'
}

// ---- Low-level oscillator builder ----
function osc(freq, type, gainVal, startT, endT, destination, pitchBend = false) {
  if (!freq) return
  const c = getCtx()
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.value = freq

  if (pitchBend) {
    o.frequency.setValueAtTime(freq * 1.05, startT)
    o.frequency.exponentialRampToValueAtTime(freq, startT + 0.08)
  }

  g.gain.setValueAtTime(0, startT)
  g.gain.linearRampToValueAtTime(gainVal, startT + 0.01)
  g.gain.setValueAtTime(gainVal, endT - 0.04)
  g.gain.linearRampToValueAtTime(0, endT)

  o.connect(g)
  g.connect(destination || masterGain)

  o.start(startT)
  o.stop(endT + 0.05)
}

// White noise burst for hi-hats / kicks
function noise(startT, duration, gainVal = 0.08, lowpass = 800) {
  const c = getCtx()
  const bufSize = c.sampleRate * 0.1
  const buf = c.createBuffer(1, bufSize, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1

  const src = c.createBufferSource()
  src.buffer = buf

  const filt = c.createBiquadFilter()
  filt.type = 'lowpass'
  filt.frequency.value = lowpass

  const g = c.createGain()
  g.gain.setValueAtTime(gainVal, startT)
  g.gain.exponentialRampToValueAtTime(0.001, startT + duration)

  src.connect(filt)
  filt.connect(g)
  g.connect(masterGain)
  src.start(startT)
  src.stop(startT + duration)
}

// Kick drum — sine bump
function kick(startT) {
  const c = getCtx()
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = 'sine'
  o.frequency.setValueAtTime(160, startT)
  o.frequency.exponentialRampToValueAtTime(40, startT + 0.12)
  g.gain.setValueAtTime(0.5, startT)
  g.gain.exponentialRampToValueAtTime(0.001, startT + 0.2)
  o.connect(g)
  g.connect(masterGain)
  o.start(startT)
  o.stop(startT + 0.25)
}

// Snare — noise + sine
function snare(startT) {
  noise(startT, 0.12, 0.12, 6000)
  const c = getCtx()
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = 'sine'
  o.frequency.value = 200
  g.gain.setValueAtTime(0.18, startT)
  g.gain.exponentialRampToValueAtTime(0.001, startT + 0.1)
  o.connect(g)
  g.connect(masterGain)
  o.start(startT)
  o.stop(startT + 0.15)
}

// Hi-hat
function hihat(startT, open = false) {
  noise(startT, open ? 0.2 : 0.05, 0.05, 10000)
}

// =====================================================
//  BACKGROUND MUSIC ENGINE
// =====================================================

let melodyIdx = 0
let bassIdx = 0
let chordIdx = 0
let melodyTime = 0
let bassTime = 0
let chordTime = 0

function scheduleMelody(startTime, notes) {
  let t = startTime
  for (const [freq, beats] of notes) {
    const dur = beats * BEAT
    if (freq) {
      osc(freq, 'square', 0.15, t, t + dur * 0.85, masterGain, true)
      // octave above ghost note
      osc(freq * 2, 'square', 0.04, t, t + dur * 0.4, masterGain)
    }
    t += dur
  }
  return t - startTime
}

function scheduleBass(startTime, notes) {
  let t = startTime
  for (const [freq, beats] of notes) {
    const dur = beats * BEAT
    if (freq) {
      osc(freq, 'triangle', 0.2, t, t + dur * 0.8, masterGain)
    }
    t += dur
  }
  return t - startTime
}

function scheduleChords(startTime, chords) {
  let t = startTime
  for (const [freqs, beats] of chords) {
    const dur = beats * BEAT
    for (const f of freqs) {
      osc(f, 'sawtooth', 0.04, t, t + dur * 0.6, masterGain)
    }
    t += dur
  }
  return t - startTime
}

function scheduleDrums(startTime, totalBeats) {
  const totalDur = totalBeats * BEAT
  let t = startTime
  while (t < startTime + totalDur - BEAT) {
    // 4/4 kick on 1 and 3
    const beatPos = Math.round((t - startTime) / BEAT) % 4
    if (beatPos === 0 || beatPos === 2) kick(t)
    else if (beatPos === 1 || beatPos === 3) snare(t)
    // hi-hat every half beat
    hihat(t, false)
    hihat(t + BEAT * 0.5, false)
    t += BEAT
  }
}

function startMusic() {
  if (musicPlaying) return
  if (!audioUnlocked) return
  const c = resume()
  musicPlaying = true

  const totalBeats = MELODY.reduce((s, [, b]) => s + b, 0)
  const loopDuration = totalBeats * BEAT

  function scheduleLoop() {
    if (!musicPlaying) return
    const now = c.currentTime
    const startT = now + 0.05

    scheduleMelody(startT, MELODY)
    scheduleBass(startT, BASS)
    scheduleChords(startT, CHORDS)
    scheduleDrums(startT, totalBeats)

    musicScheduler = setTimeout(scheduleLoop, (loopDuration - 0.3) * 1000)
  }

  scheduleLoop()
}

function stopMusic() {
  musicPlaying = false
  if (musicScheduler) clearTimeout(musicScheduler)
}

function toggleMusic() {
  if (musicPlaying) {
    stopMusic()
    return false
  } else {
    startMusic()
    return true
  }
}

// =====================================================
//  SOUND EFFECTS
// =====================================================

// PAGE LOAD JINGLE — ascending sparkle arpeggio
function _sfxPageLoadNow() {
  const c = resume()
  const t = c.currentTime + 0.1
  const arp = [N.C4, N.E4, N.G4, N.C5, N.E5, N.G5, N.C6]
  arp.forEach((freq, i) => {
    osc(freq, 'square', 0.14, t + i * 0.08, t + i * 0.08 + 0.25, masterGain)
    osc(freq * 2, 'sine', 0.06, t + i * 0.08, t + i * 0.08 + 0.15, masterGain)
  })
  const chord = [N.C5, N.E5, N.G5, N.C6]
  chord.forEach(f => {
    osc(f, 'square', 0.1, t + 7 * 0.08, t + 7 * 0.08 + 0.6, masterGain)
  })
}

// Queue the jingle — plays after first user interaction unlocks audio
export function sfxPageLoad() {
  if (canPlay()) {
    try { _sfxPageLoadNow() } catch(e) {}
  } else {
    pendingPageLoad = true
  }
}

// WEATHER REFRESH TADA — fanfare
export function sfxRefresh() {
  if (!canPlay()) return
  try {
    const c = resume()
    const t = c.currentTime + 0.05
    [[N.G4, 0.08],[N.C5, 0.08],[N.E5, 0.08],[N.G5, 0.4]].forEach(([f], i) => {
      osc(f, 'square', 0.18, t + i * 0.09, t + i * 0.09 + (i === 3 ? 0.5 : 0.12))
    })
    osc(N.E5, 'triangle', 0.1, t + 3 * 0.09, t + 3 * 0.09 + 0.5)
    osc(N.C5, 'triangle', 0.08, t + 3 * 0.09, t + 3 * 0.09 + 0.5)
  } catch(e) {}
}

// CURSOR SPARKLE — random high tinkle
let lastTinkle = 0
export function sfxTinkle() {
  if (!canPlay()) return
  const now = Date.now()
  if (now - lastTinkle < 80) return
  lastTinkle = now
  try {
    const c = resume()
    const t = c.currentTime
    const baseFreqs = [N.C6, N.D6, N.E6, N.G5, N.A5, N.B5]
    const freq = baseFreqs[Math.floor(Math.random() * baseFreqs.length)]
    osc(freq, 'sine', 0.06, t, t + 0.12, masterGain)
    osc(freq * 2, 'sine', 0.02, t, t + 0.06, masterGain)
  } catch(e) {}
}

// CARD HOVER BOING
export function sfxHover() {
  if (!canPlay()) return
  try {
    const c = resume()
    const t = c.currentTime
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(300, t)
    o.frequency.exponentialRampToValueAtTime(600, t + 0.05)
    o.frequency.exponentialRampToValueAtTime(400, t + 0.15)
    g.gain.setValueAtTime(0.12, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
    o.connect(g)
    g.connect(masterGain)
    o.start(t)
    o.stop(t + 0.22)
  } catch(e) {}
}

// VISITOR COUNTER TICK
export function sfxCounterTick() {
  if (!canPlay()) return
  try {
    const c = resume()
    const t = c.currentTime
    osc(N.A5, 'square', 0.08, t, t + 0.05, masterGain)
  } catch(e) {}
}

// MUSIC TOGGLE CLICK — always plays (it IS the user gesture)
export function sfxToggle(on) {
  try {
    unlockAudio()
    const c = resume()
    const t = c.currentTime + 0.02
    if (on) {
      osc(N.C5, 'square', 0.15, t,        t + 0.06)
      osc(N.E5, 'square', 0.15, t + 0.06, t + 0.12)
      osc(N.G5, 'square', 0.15, t + 0.12, t + 0.22)
    } else {
      osc(N.G5, 'square', 0.12, t,        t + 0.06)
      osc(N.E5, 'square', 0.10, t + 0.06, t + 0.12)
      osc(N.C5, 'square', 0.08, t + 0.12, t + 0.20)
    }
  } catch(e) {}
}

// UNDER CONSTRUCTION HIT
export function sfxConstruct() {
  if (!canPlay()) return
  try {
    const c = resume()
    const t = c.currentTime
    kick(t)
    noise(t + 0.05, 0.15, 0.1, 400)
    osc(N.G3, 'sawtooth', 0.15, t, t + 0.2, masterGain)
  } catch(e) {}
}

export { toggleMusic, startMusic, stopMusic }
export const isMusicPlaying = () => musicPlaying
