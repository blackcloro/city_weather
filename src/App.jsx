import { useState, useEffect, useCallback, useRef, memo } from 'react'
import './App.css'
import {
  sfxPageLoad, sfxRefresh, sfxTinkle, sfxHover,
  sfxCounterTick, sfxToggle, sfxConstruct,
  toggleMusic, unlockAudio,
} from './sounds.js'

const API_KEY   = 'e1f10a1e78da46f5b10a1e78da96f525'
const STATION_ID = 'IJGISO1'
const API_URL =
  `https://api.weather.com/v2/pws/observations/current?apiKey=${API_KEY}&stationId=${STATION_ID}&numericPrecision=decimal&format=json&units=m`
const HISTORY_URL =
  `https://api.weather.com/v2/pws/observations/all/1day?apiKey=${API_KEY}&stationId=${STATION_ID}&numericPrecision=decimal&format=json&units=m`

const REFRESH_INTERVAL = 60_000
const HISTORY_INTERVAL = 5 * 60_000

const ASSET = (p) => `${import.meta.env.BASE_URL}${p}`

const fmt0 = (v) => v.toFixed(0)
const fmt1 = (v) => v.toFixed(1)
const fmt2 = (v) => v.toFixed(2)
const SPARKLE_CHARS = ['✦', '✧', '★', '✨', '⋆', '·', '✫', '✬']
const VISITOR_COUNT = 1337042

function windDirLabel(deg) {
  const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW']
  return dirs[Math.round(deg / 22.5) % 16]
}

// ---- Sparkle trail with sound ----
function SparkleTrail() {
  const containerRef = useRef(null)
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const handleMouseMove = (e) => {
      sfxTinkle()
      if (Math.random() > 0.4) return // sparse sparkles
      const sparkle = document.createElement('span')
      sparkle.className = 'sparkle-particle'
      sparkle.textContent = SPARKLE_CHARS[Math.floor(Math.random() * SPARKLE_CHARS.length)]
      sparkle.style.left = e.clientX + 'px'
      sparkle.style.top = e.clientY + 'px'
      sparkle.style.color = `hsl(${Math.random() * 60 + 290}, 100%, 70%)`
      sparkle.style.fontSize = (Math.random() * 12 + 8) + 'px'
      container.appendChild(sparkle)
      setTimeout(() => sparkle.remove(), 800)
    }
    window.addEventListener('mousemove', handleMouseMove)
    return () => window.removeEventListener('mousemove', handleMouseMove)
  }, [])
  return <div ref={containerRef} className="sparkle-container" />
}

// ---- Marquee ----
function Marquee({ children }) {
  return (
    <div className="marquee-wrap">
      <div className="marquee-track">
        <span>{children}</span>
        <span>{children}</span>
      </div>
    </div>
  )
}

// ---- Humidity rain drops ----
function RainDrops({ humidity }) {
  const drops = Math.round(humidity / 10)
  return (
    <div className="raindrops">
      {Array.from({ length: 10 }).map((_, i) => (
        <span key={i} className={`raindrop ${i < drops ? 'raindrop--filled' : ''}`}>💧</span>
      ))}
    </div>
  )
}

// ---- Precipitation umbrellas ----
function Umbrellas({ precip }) {
  const count = precip > 0 ? Math.min(Math.ceil(precip * 10), 5) + 1 : 1
  return (
    <div className="umbrellas">
      {Array.from({ length: 5 }).map((_, i) => (
        <span key={i} style={{ opacity: i < count ? 1 : 0.2, fontSize: '1.4rem' }}>☂️</span>
      ))}
    </div>
  )
}

// ---- Spinning pinwheel for wind ----
function Pinwheel({ speed }) {
  const duration = Math.max(0.3, 5 - speed * 0.3)
  return <span className="pinwheel" style={{ animationDuration: `${duration}s` }}>🌀</span>
}

// ---- Visitor counter with tick sounds ----
function VisitorCounter({ count }) {
  const [displayed, setDisplayed] = useState(0)
  const hasRun = useRef(false)

  useEffect(() => {
    if (hasRun.current || !count) return
    hasRun.current = true
    let current = Math.max(0, count - 60)
    const interval = setInterval(() => {
      current += Math.floor(Math.random() * 7 + 3)
      sfxCounterTick()
      if (current >= count) {
        setDisplayed(count)
        clearInterval(interval)
      } else {
        setDisplayed(current)
      }
    }, 40)
    return () => clearInterval(interval)
  }, [count])

  const digits = String(displayed).padStart(7, '0').split('')
  return (
    <div className="visitor-counter">
      <div className="counter-label">✨ YOU ARE VISITOR #</div>
      <div className="counter-digits">
        {digits.map((d, i) => <span key={i} className="counter-digit">{d}</span>)}
      </div>
    </div>
  )
}

// ---- WordArt temperature ----
function WordArtTemp({ temp }) {
  return (
    <div className="wordart-wrap">
      <div className="wordart-temp">{temp.toFixed(1)}°C</div>
      <div className="wordart-shadow">{temp.toFixed(1)}°C</div>
    </div>
  )
}

// ---- Music toggle button ----
function MusicToggle() {
  const [on, setOn] = useState(false)
  const [blink, setBlink] = useState(true)

  useEffect(() => {
    const t = setInterval(() => setBlink(b => !b), 500)
    return () => clearInterval(t)
  }, [])

  const handleClick = () => {
    const nowOn = toggleMusic()
    setOn(nowOn)
    sfxToggle(nowOn)
  }

  return (
    <button
      className={`music-toggle ${on ? 'music-on' : 'music-off'}`}
      onClick={handleClick}
      title={on ? 'Stop the music' : 'Play music!!'}
    >
      <span style={{ opacity: !on && blink ? 1 : !on ? 0.4 : 1 }}>
        {on ? '🔊 MUSIC ON!!' : '🔇 CLICK 4 MUSIC!!'}
      </span>
    </button>
  )
}

// ---- Sparkline (inline SVG, no deps) ----
const Sparkline = memo(function Sparkline({ points, color = '#FF6EC7', unit = '', format = (v) => v.toFixed(1), caption = 'LAST 24 HRS!!' }) {
  const valid = (points || []).filter(p => p && typeof p.v === 'number' && Number.isFinite(p.v))
  if (valid.length < 2) return null

  const W = 300, H = 40
  let rawMin = Infinity, rawMax = -Infinity, lastV = 0
  for (const p of valid) {
    if (p.v < rawMin) rawMin = p.v
    if (p.v > rawMax) rawMax = p.v
    lastV = p.v
  }
  let min = rawMin, max = rawMax
  if (min === max) { min -= 1; max += 1 }
  const pad = (max - min) * 0.05
  min -= pad; max += pad

  const x = (i) => (i / (valid.length - 1)) * W
  const y = (v) => H - ((v - min) / (max - min)) * H

  const linePts = valid.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const areaPts = `0,${H} ${linePts} ${W},${H}`

  const gid = `sg-${color.replace('#','')}`

  return (
    <div className="sparkline-wrap" style={{ '--spark-color': color }}>
      <div className="sparkline-caption">📈 {caption}</div>
      <svg className="sparkline-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%"  stopColor={color} stopOpacity="0.55" />
            <stop offset="100%" stopColor={color} stopOpacity="0.05" />
          </linearGradient>
        </defs>
        <polygon points={areaPts} fill={`url(#${gid})`} />
        <polyline points={linePts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="sparkline-meta">
        <span>lo <strong>{format(rawMin)}{unit}</strong></span>
        <span>now <strong>{format(lastV)}{unit}</strong></span>
        <span>hi <strong>{format(rawMax)}{unit}</strong></span>
      </div>
    </div>
  )
})

// ---- Main App ----
export default function App() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [loading, setLoading] = useState(true)
  const [countdown, setCountdown] = useState(REFRESH_INTERVAL / 1000)
  const [blink, setBlink] = useState(true)
  const [history, setHistory] = useState(null)
  const firstLoad = useRef(true)

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch(HISTORY_URL)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const rows = json.observations ?? []
      const toPoint = (o, key) => ({ t: o.epoch, v: o?.[key] ?? null })
      const toMetric = (o, key) => ({ t: o.epoch, v: o?.metric?.[key] ?? null })
      setHistory({
        temp:           rows.map(o => toMetric(o, 'tempAvg')),
        humidity:       rows.map(o => toPoint(o, 'humidityAvg')),
        windSpeed:      rows.map(o => toMetric(o, 'windspeedAvg')),
        pressure:       rows.map(o => toMetric(o, 'pressureMax')),
        precipRate:     rows.map(o => toMetric(o, 'precipRate')),
        solarRadiation: rows.map(o => toPoint(o, 'solarRadiationHigh')),
      })
    } catch (_err) {
      // history is best-effort; don't pollute main error banner
    }
  }, [])

  const fetchWeather = useCallback(async () => {
    try {
      const res = await fetch(API_URL)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const obs = json.observations?.[0]
      if (!obs) throw new Error('No observations in response')
      setData(obs)
      setError(null)
      setLastUpdated(new Date())
      setCountdown(REFRESH_INTERVAL / 1000)
      const isFirst = firstLoad.current
      if (isFirst) firstLoad.current = false
      // sounds outside try/catch — never let audio errors pollute weather errors
      setTimeout(() => { isFirst ? sfxPageLoad() : sfxRefresh() }, 0)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchWeather()
    const interval = setInterval(fetchWeather, REFRESH_INTERVAL)
    return () => clearInterval(interval)
  }, [fetchWeather])

  useEffect(() => {
    fetchHistory()
    const interval = setInterval(fetchHistory, HISTORY_INTERVAL)
    return () => clearInterval(interval)
  }, [fetchHistory])

  useEffect(() => {
    if (!lastUpdated) return
    const tick = setInterval(() => {
      setCountdown(c => c <= 1 ? REFRESH_INTERVAL / 1000 : c - 1)
    }, 1000)
    return () => clearInterval(tick)
  }, [lastUpdated])

  useEffect(() => {
    const t = setInterval(() => setBlink(b => !b), 600)
    return () => clearInterval(t)
  }, [])

  // Unlock Web Audio on first user gesture
  useEffect(() => {
    const unlock = () => unlockAudio()
    window.addEventListener('click', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('click', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  const obs = data
  const m = obs?.metric

  const formatTime = (d) => d
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : ''

  const uvLabel = (uv) => {
    if (uv < 3)  return 'SO CHILL!! 😎'
    if (uv < 6)  return 'KINDA SUNNY!! ☀️'
    if (uv < 8)  return 'OMGGG HIGH!! 🔥'
    if (uv < 11) return 'VERY HIGH!! 😱'
    return 'EXTREME!! 💀'
  }

  return (
    <div className="app">
      <SparkleTrail />
      <MusicToggle />

      {/* Stars */}
      <div className="stars" aria-hidden="true">
        {Array.from({ length: 60 }).map((_, i) => (
          <div key={i} className="star" style={{
            left: `${(i * 17.3) % 100}%`,
            top: `${(i * 13.7) % 100}%`,
            animationDelay: `${(i * 0.23) % 3}s`,
            fontSize: `${(i % 3) * 4 + 6}px`,
          }}>✦</div>
        ))}
      </div>

      {/* Corner decorations */}
      <div className="corner corner-tl">🦄</div>
      <div className="corner corner-tr">🦄</div>
      <div className="corner corner-bl">🌸</div>
      <div className="corner corner-br">🌸</div>

      {/* Floating mascots from phantasmagorya.neocities.org */}
      <img src={ASSET('assets/main-float2.png')} className="float-fish" alt="DJ fish mascot" />
      <img src={ASSET('assets/main-float1.png')} className="float-girl" alt="decorative character" />

      <div className="app-inner">

        <div className="neocities-hr"><img src={ASSET('assets/updates-hr.gif')} alt="" /></div>
        <Marquee>
          🌸 WELCOME TO BRENDA'S TOTALLY OFFICIAL WEATHER PAGE!! 🌸 &nbsp;&nbsp;&nbsp;
          🌈 UPDATED EVERY 60 SECONDS OMGGGG 🌈 &nbsp;&nbsp;&nbsp;
          💖 BEST VIEWED IN NETSCAPE NAVIGATOR AT 800x600 💖 &nbsp;&nbsp;&nbsp;
          ✨ THIS PAGE IS UNDER CONSTRUCTION BUT LIKE FOREVER ✨ &nbsp;&nbsp;&nbsp;
          🦋 SIGN MY GUESTBOOK PLZZZ 🦋 &nbsp;&nbsp;&nbsp;
        </Marquee>

        <header className="site-header">
          <div className="header-decos">
            <span className="spin-flower">🌸</span>
            <span className="spin-flower" style={{ animationDelay: '0.5s' }}>🌺</span>
            <span className="spin-flower" style={{ animationDelay: '1s' }}>🌼</span>
          </div>
          <h1 className="site-title">
            {'BRENDA\'S WEATHER PAGE!!'.split('').map((ch, i) => (
              <span key={i} className="rainbow-letter" style={{ animationDelay: `${i * 0.1}s` }}>{ch}</span>
            ))}
          </h1>
          <div className="header-decos">
            <span className="spin-flower" style={{ animationDelay: '0.3s' }}>💫</span>
            <span className="spin-flower" style={{ animationDelay: '0.8s' }}>⭐</span>
            <span className="spin-flower" style={{ animationDelay: '1.3s' }}>🌟</span>
          </div>
          <div className="location-badge">
            📍 <strong>Jõgisoo, EE</strong> · Station IJGISO1
            {obs && ` · ${obs.lat.toFixed(3)}°N`}
          </div>
          <div className={`last-updated-badge ${blink ? 'blink-on' : 'blink-off'}`}>
            {loading && !data
              ? '⏳ Loading the weather omgggg...'
              : `💾 Last updated: ${formatTime(lastUpdated)} · Refreshing in ${countdown}s`}
          </div>
        </header>

        {error && <div className="error-banner">⚠️ OH NO THE WEATHER BROKE: {error} ⚠️</div>}

        {/* Hero */}
        {m && (
          <div className="hero-card">
            <div className="hero-top-decos">
              {'🦄'.repeat(3)} &nbsp; TODAY'S TEMPERATURE &nbsp; {'🦄'.repeat(3)}
            </div>
            <div className="hero-unicorn-row">
              <span className="unicorn-bounce">🦄</span>
              <WordArtTemp temp={m.temp} />
              <span className="unicorn-bounce" style={{ animationDelay: '0.4s' }}>🦄</span>
            </div>
            <div className="hero-feels">
              💕 feels like <strong>{m.heatIndex.toFixed(1)}°C</strong> &nbsp;·&nbsp;
              wind chill <strong>{m.windChill.toFixed(1)}°C</strong> 💕
            </div>
            {history && (
              <Sparkline points={history.temp} color="#FF69B4" unit="°C" format={fmt1} />
            )}
          </div>
        )}

        {/* Grid */}
        {obs && m && (
          <div className="grid">

            <div className="metric-card card-pink" onMouseEnter={sfxHover}>
              <div className="card-title">💧 HUMIDITY 💧</div>
              <div className="card-value">{obs.humidity.toFixed(0)}<span className="card-unit">%</span></div>
              <RainDrops humidity={obs.humidity} />
              <div className="card-sub">dew point: {m.dewpt.toFixed(1)}°C 🌫️</div>
              {history && (
                <Sparkline points={history.humidity} color="#FF6EC7" unit="%" format={fmt0} />
              )}
            </div>

            <div className="metric-card card-cyan" onMouseEnter={sfxHover}>
              <div className="card-title">🌀 WIND 🌀</div>
              <div className="card-value">{m.windSpeed.toFixed(1)}<span className="card-unit"> km/h</span></div>
              <div className="wind-row">
                <Pinwheel speed={m.windSpeed} />
                <div className="wind-details">
                  <div>{windDirLabel(obs.winddir)} ({obs.winddir}°)</div>
                  <div>gust: <strong>{m.windGust.toFixed(1)} km/h</strong></div>
                </div>
              </div>
              {history && (
                <Sparkline points={history.windSpeed} color="#00E5FF" unit=" km/h" format={fmt1} />
              )}
            </div>

            <div className="metric-card card-lavender" onMouseEnter={sfxHover}>
              <div className="card-title">🌡️ PRESSURE 🌡️</div>
              <div className="card-value">{m.pressure.toFixed(1)}<span className="card-unit"> hPa</span></div>
              <div className="mood-ring">
                <div className="mood-ring-inner" style={{
                  background: m.pressure > 1020
                    ? 'linear-gradient(135deg, #00BFFF, #00FF7F)'
                    : m.pressure > 1000
                    ? 'linear-gradient(135deg, #FFD700, #FF69B4)'
                    : 'linear-gradient(135deg, #9400D3, #FF1493)',
                }} />
              </div>
              <div className="card-sub">
                {m.pressure > 1020 ? '😊 HIGH PRESSURE' : m.pressure > 1000 ? '😐 NORMAL' : '😟 LOW PRESSURE'}
              </div>
              {history && (
                <Sparkline points={history.pressure} color="#C8A2FF" unit=" hPa" format={fmt0} />
              )}
            </div>

            <div
              className="metric-card card-yellow under-construction"
              onMouseEnter={() => { sfxHover(); sfxConstruct() }}
            >
              <div className="construction-banner">🚧 🔨 UNDER CONSTRUCTION 🔨 🚧</div>
              <div className="card-title">☀️ UV INDEX ☀️</div>
              <div className="card-value">{obs.uv.toFixed(1)}</div>
              <div className="card-sub" style={{ fontSize: '0.75rem' }}>{uvLabel(obs.uv)}</div>
              <div className="construction-note">
                UV INDEX STILL BEING BUILT<br/>BY WEBMASTER BRENDA<br/>check back soon!! :) :)
              </div>
            </div>

            <div className="metric-card card-gold" onMouseEnter={sfxHover}>
              <div className="card-title">🔆 SOLAR RADIATION 🔆</div>
              <div className="card-value">{obs.solarRadiation.toFixed(0)}<span className="card-unit"> W/m²</span></div>
              <div className="sun-row">
                {Array.from({ length: Math.min(Math.round(obs.solarRadiation / 100), 8) }).map((_, i) => (
                  <span key={i} className="sun-sparkle" style={{ animationDelay: `${i * 0.15}s` }}>✨</span>
                ))}
              </div>
              <div className="card-sub">
                {obs.solarRadiation > 600 ? '🕶️ WEAR SUNGLASSES OMG'
                  : obs.solarRadiation > 300 ? '😊 PRETTY SUNNY!!'
                  : obs.solarRadiation > 50  ? '⛅ PARTLY CLOUDY'
                  : '🌥️ CLOUDY DAY'}
              </div>
              {history && (
                <Sparkline points={history.solarRadiation} color="#FFD700" unit=" W/m²" format={fmt0} />
              )}
            </div>

            <div className="metric-card card-blue" onMouseEnter={sfxHover}>
              <div className="card-title">🌧️ RAIN SITUATION 🌧️</div>
              <div className="card-value">{m.precipRate.toFixed(2)}<span className="card-unit"> mm/h</span></div>
              <Umbrellas precip={m.precipRate} />
              <div className="card-sub">total today: <strong>{m.precipTotal.toFixed(2)} mm</strong> 💦</div>
              {history && (
                <Sparkline points={history.precipRate} color="#64B4FF" unit=" mm/h" format={fmt2} />
              )}
            </div>

          </div>
        )}

        <div className="neocities-hr"><img src={ASSET('assets/updates-hr.gif')} alt="" /></div>
        <VisitorCounter count={VISITOR_COUNT + (obs ? Math.round(obs.epoch % 9999) : 0)} />

        <footer className="footer">
          <div className="webring">
            <span className="webring-label">🌐 WEATHER WEBRING 🌐</span>
            <div className="webring-links">
              <a href="#" className="webring-btn" onClick={sfxHover}>« prev weather site</a>
              <a href="#" className="webring-btn" onClick={sfxHover}>random</a>
              <a href="#" className="webring-btn" onClick={sfxHover}>next weather site »</a>
            </div>
          </div>
          <div className="badges">
            <img src={ASSET('assets/button.png')} alt="pieces of wonderland" className="badge-88x31" title="pieces of wonderland — our fave neocities site!!" />
            <div className="badge badge-netscape">Netscape<br/>Navigator</div>
            <div className="badge badge-frontpage">Made with<br/>FrontPage 97</div>
            <div className="badge badge-gif">Best viewed<br/>800×600</div>
            <div className="badge badge-ie">Internet<br/>Explorer 4</div>
          </div>
          <div className="footer-note">
            © 1997–{new Date().getFullYear()} Brenda's Weather Page · All rights reserved maybe idk
            <br />
            <span style={{ fontSize: '0.7rem', opacity: 0.6 }}>
              powered by {obs?.softwareType ?? 'EasyWeather'} · station {obs?.stationID ?? 'IJGISO1'}
            </span>
          </div>
        </footer>

      </div>

      <Marquee>
        🌈 THANKS FOR VISITING BRENDA'S WEATHER PAGE!! 🌈 &nbsp;&nbsp;&nbsp;
        💖 PLZ SIGN MY GUESTBOOK BEFORE YOU LEAVE!! 💖 &nbsp;&nbsp;&nbsp;
        🌸 TELL UR FRIENDS ABOUT THIS SITE!! 🌸 &nbsp;&nbsp;&nbsp;
        ⭐ CLICK THE STAR TO ADD TO FAVORITES ⭐ &nbsp;&nbsp;&nbsp;
      </Marquee>
    </div>
  )
}
