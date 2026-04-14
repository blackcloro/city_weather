import { useState, useEffect, useCallback } from 'react'
import './App.css'

const API_URL =
  'https://api.weather.com/v2/pws/observations/current?apiKey=e1f10a1e78da46f5b10a1e78da96f525&stationId=IJGISO1&numericPrecision=decimal&format=json&units=m'

const REFRESH_INTERVAL = 60_000

function windDirLabel(deg) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
  return dirs[Math.round(deg / 22.5) % 16]
}

function getWeatherGradient(obs) {
  if (!obs) return 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)'
  const { uv, solarRadiation } = obs
  const { temp, precipRate } = obs.metric

  if (precipRate > 0) return 'linear-gradient(160deg, #2c3e50 0%, #4a6080 50%, #2c3e50 100%)'
  if (solarRadiation > 600 || uv > 7) return 'linear-gradient(160deg, #1a6b9a 0%, #f7971e 60%, #ffd200 100%)'
  if (solarRadiation > 200) return 'linear-gradient(160deg, #1565c0 0%, #42a5f5 50%, #7ec8e3 100%)'
  if (temp < 0) return 'linear-gradient(160deg, #1a1a2e 0%, #2d6a8a 50%, #a8d8ea 100%)'
  return 'linear-gradient(160deg, #0f3460 0%, #533483 50%, #1a1a2e 100%)'
}

function MetricCard({ label, value, unit, icon, sub }) {
  return (
    <div className="metric-card">
      <div className="metric-icon">{icon}</div>
      <div className="metric-body">
        <div className="metric-label">{label}</div>
        <div className="metric-value">
          {value !== null && value !== undefined ? (
            <>
              <span className="metric-number">{value}</span>
              {unit && <span className="metric-unit">{unit}</span>}
            </>
          ) : (
            <span className="metric-na">—</span>
          )}
        </div>
        {sub && <div className="metric-sub">{sub}</div>}
      </div>
    </div>
  )
}

function WindCard({ speed, gust, dir }) {
  const label = windDirLabel(dir)
  const deg = dir

  return (
    <div className="metric-card wind-card">
      <div className="metric-icon">💨</div>
      <div className="metric-body">
        <div className="metric-label">Wind</div>
        <div className="metric-value">
          <span className="metric-number">{speed}</span>
          <span className="metric-unit"> km/h</span>
        </div>
        <div className="metric-sub">
          <span
            className="wind-arrow"
            style={{ transform: `rotate(${deg}deg)` }}
            title={`${deg}°`}
          >
            ↑
          </span>
          {label} · Gust {gust} km/h
        </div>
      </div>
    </div>
  )
}

function PressureTrend({ pressure }) {
  return (
    <div className="metric-card">
      <div className="metric-icon">🌡️</div>
      <div className="metric-body">
        <div className="metric-label">Pressure</div>
        <div className="metric-value">
          <span className="metric-number">{pressure}</span>
          <span className="metric-unit"> hPa</span>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [loading, setLoading] = useState(true)
  const [countdown, setCountdown] = useState(REFRESH_INTERVAL / 1000)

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
    if (!lastUpdated) return
    const tick = setInterval(() => {
      setCountdown((c) => (c <= 1 ? REFRESH_INTERVAL / 1000 : c - 1))
    }, 1000)
    return () => clearInterval(tick)
  }, [lastUpdated])

  const gradient = getWeatherGradient(data)
  const obs = data
  const m = obs?.metric

  const formatTime = (d) => {
    if (!d) return ''
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  }

  const localTime = obs?.obsTimeLocal
    ? new Date(obs.obsTimeLocal.replace(' ', 'T')).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null

  return (
    <div className="app" style={{ background: gradient }}>
      <div className="app-inner">
        {/* Header */}
        <header className="header">
          <div className="location">
            <span className="location-icon">📍</span>
            <div>
              <div className="location-name">{obs?.neighborhood ?? 'Jõgisoo'}</div>
              <div className="location-sub">
                {obs?.country ?? 'EE'} · Station {obs?.stationID ?? 'IJGISO1'}
                {obs && ` · ${obs.lat.toFixed(4)}°N, ${obs.lon.toFixed(4)}°E · ${m?.elev}m elev.`}
              </div>
            </div>
          </div>
          <div className="header-right">
            {localTime && <div className="obs-time">Obs. {localTime}</div>}
            <div className="refresh-info">
              {loading && !data ? (
                <span className="loading-dot">Loading...</span>
              ) : (
                <>
                  <span className="last-updated">Updated {formatTime(lastUpdated)}</span>
                  <span className="countdown">Next in {countdown}s</span>
                </>
              )}
            </div>
          </div>
        </header>

        {error && (
          <div className="error-banner">
            ⚠️ Failed to load: {error}
          </div>
        )}

        {/* Hero temperature */}
        {m && (
          <div className="hero">
            <div className="hero-temp">{m.temp.toFixed(1)}°C</div>
            <div className="hero-meta">
              Feels like {m.heatIndex.toFixed(1)}°C · Wind chill {m.windChill.toFixed(1)}°C
            </div>
          </div>
        )}

        {/* Grid */}
        {obs && m && (
          <div className="grid">
            <MetricCard
              label="Humidity"
              value={obs.humidity.toFixed(0)}
              unit="%"
              icon="💧"
              sub={`Dew point ${m.dewpt.toFixed(1)}°C`}
            />

            <WindCard
              speed={m.windSpeed.toFixed(1)}
              gust={m.windGust.toFixed(1)}
              dir={obs.winddir}
            />

            <PressureTrend pressure={m.pressure.toFixed(2)} />

            <MetricCard
              label="UV Index"
              value={obs.uv.toFixed(1)}
              unit=""
              icon="☀️"
              sub={
                obs.uv < 3 ? 'Low' :
                obs.uv < 6 ? 'Moderate' :
                obs.uv < 8 ? 'High' :
                obs.uv < 11 ? 'Very High' : 'Extreme'
              }
            />

            <MetricCard
              label="Solar Radiation"
              value={obs.solarRadiation.toFixed(0)}
              unit=" W/m²"
              icon="🔆"
            />

            <MetricCard
              label="Precip Rate"
              value={m.precipRate.toFixed(2)}
              unit=" mm/h"
              icon="🌧️"
              sub={`Total today: ${m.precipTotal.toFixed(2)} mm`}
            />
          </div>
        )}

        {/* Footer */}
        <footer className="footer">
          Weather Underground Personal Weather Station · {obs?.softwareType ?? ''}
        </footer>
      </div>
    </div>
  )
}
