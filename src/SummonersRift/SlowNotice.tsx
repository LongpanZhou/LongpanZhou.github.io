import { useEffect, useState, useSyncExternalStore } from 'react'
import { REST_MB, downloadAnyway, useConnection } from './connection'
import { everythingLoaded, onEverythingLoaded, restFraction } from './loading'
import './SlowNotice.css'

const howLong = (seconds: number) =>
  seconds < 90 ? `about ${Math.round(seconds / 10) * 10} seconds` : `about ${Math.round(seconds / 60)} minutes`

// Says that the full textures and the models were left out on a slow connection, and offers to download
// them after all. While they come in it shows how far they are, and then it goes away.
export default function SlowNotice() {
  const { verdict, seconds, saver } = useConnection()
  const loaded = useSyncExternalStore(onEverythingLoaded, everythingLoaded, () => false)
  const [closed, setClosed] = useState(false)
  const [percent, setPercent] = useState(0)
  const asked = verdict === 'asked'
  useEffect(() => {
    if (!asked || loaded) return
    const timer = window.setInterval(() => setPercent(Math.floor(restFraction() * 100)), 250)
    return () => window.clearInterval(timer)
  }, [asked, loaded])

  if (closed || loaded || !(verdict === 'held' || asked)) return null
  return (
    <div className="slow-notice hud-box" role="status">
      <p className="slow-notice__title">
        {asked ? 'Downloading the full map' : saver ? 'Data saver is on' : 'Your connection is slow'}
      </p>
      {asked ? (
        <>
          <p className="slow-notice__text">You can look around in the meantime.</p>
          <div className="slow-notice__progress">
            <div className="slow-notice__bar">
              <div style={{ transform: `scaleX(${percent / 100})` }} />
            </div>
            <span>{percent}%</span>
          </div>
        </>
      ) : (
        <>
          <p className="slow-notice__text">
            The sharp textures and the monsters and towers were not downloaded ({REST_MB} MB
            {seconds > 0 ? `, ${howLong(seconds)}` : ''}).
          </p>
          <div className="slow-notice__buttons">
            <button type="button" className="slow-notice__main" onClick={downloadAnyway}>
              Download anyway
            </button>
            <button type="button" onClick={() => setClosed(true)}>
              Keep the simple map
            </button>
          </div>
        </>
      )}
    </div>
  )
}
