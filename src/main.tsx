import { WorldMap } from './map/WorldMap'
import { SoundControls as SoundPanel } from './audio/SoundControls'
import { Journal } from './journal/Journal'
import { lazy, memo, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas } from '@react-three/fiber'
import { Range } from './Range'
import { Simulation } from './Simulation'
import { islandMode, rangeMode, dropBall, toggleStats, useInput, useRuntime } from './runtime'
import './style.css'
import { InteractionPrompt as Prompt } from './interaction/InteractionPrompt'

// The FPS and height readouts update frequently. These subscribe independently.
const InteractionPrompt = memo(Prompt)
const SoundControls = memo(SoundPanel)

function Hud() {
  const { height, statsVisible, fps, minute, locationName } = useRuntime()
  useInput()
  return (
    <>
      <header>
        <img width="42" height="42" src="/mark.svg" alt="" />
        <div>Open World Explorer<small>{islandMode ? '10.1 / Juniper Isle' : rangeMode ? '01 / Physics range' : '02 / Movement course'}</small></div>
      </header>
      <div className="links">
        {!islandMode && <a href="/">Island</a>}
        {(islandMode || rangeMode) && <a href="?course">Movement course</a>}
        {!rangeMode && <a href="?range">Physics range</a>}
      </div>
      {statsVisible && <aside>
        {islandMode && <><time>{String(Math.floor(minute/60)).padStart(2,'0')}:{String(minute%60).padStart(2,'0')}</time><span/></>}
        <b>{fps}</b> FPS <span/> <output>{height?.toFixed(2) ?? '—'}</output> M
      </aside>}
      {locationName && <div className="location-name" key={locationName} role="status">{locationName}</div>}
      {islandMode && <InteractionPrompt />}
      {islandMode && height!==null && <><Journal /><WorldMap /></>}
      <nav>
        {height === null ? islandMode ? 'Loading Juniper Isle…' : 'Initializing physics…' : <>
          {rangeMode ? <button onClick={dropBall}><kbd>Space</kbd>Drop ball</button> : <>
            <span><kbd>WASD / ↑←↓→</kbd> Move</span>
            <span><kbd>Shift</kbd> Run</span>
            <span><kbd>Space</kbd> Jump</span>
            <span>Drag to orbit · Scroll to zoom</span>
          </>}
          {islandMode && <SoundControls />}
          <button onClick={e => { toggleStats(); e.currentTarget.blur() }}><kbd>H</kbd>{statsVisible ? 'Hide' : 'Show'} stats</button>
        </>}
      </nav>
    </>
  )
}

const Studio = lazy(() => new URLSearchParams(location.search).get('model')==='deer'
  ? import('./wildlife/DeerStudio')
  : import('./player/Studio'))

function App() {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('model')) {
    return <Suspense fallback={null}><Studio /></Suspense>
  }
  return (
    <main className={islandMode ? 'island' : ''}>
      <Canvas shadows="percentage" dpr={[1, islandMode ? 1.25 : 1.5]} camera={{ near: 0.05, position: [0, 3.1, 8], rotation: [-0.21, 0, 0], fov: islandMode ? 59 : 50 }}
        fallback={<p>WebGL 2 is required to run Open World Explorer.</p>}>
        {!islandMode && <Range />}
        <Suspense fallback={null}><Simulation /></Suspense>
      </Canvas>
      {import.meta.env.DEV && new URLSearchParams(location.search).has('flight') ? null : <Hud />}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
