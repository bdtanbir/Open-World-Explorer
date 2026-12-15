import {Navigation,bindNavigation} from './Navigation'
import type {Destination} from './waypoint'
import {restoreMap} from './persistence'
import {summary,useProgress,type Entry} from '../journal/progress'
import {observePlayer} from './player'
import {MapMarkers} from './MapMarkers'
import {memo,useEffect,useRef,useState} from 'react'
import {useMapSource} from './source'
import {viewport} from './viewport'
import './map.css'

// Only deliberate movement keys pass through to the existing game controls.
const movement=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'])

export const WorldMap=memo(function WorldMap(){
  const source=useMapSource(s=>s.source)
  const destination=useRef<Destination|null>(null)
  const [focus,setFocus]=useState<Entry>()
  const found=useProgress(s=>s.found)
  const warning=useProgress(s=>s.warning||s.mapWarning)
  const navigation=useRef<HTMLDivElement>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  const canvas=useRef<HTMLCanvasElement>(null)
  const [open,setOpen]=useState(false)
  const [status,setStatus]=useState('Drawing the island…')

  useEffect(()=>{
    if(!source)return
    const progress=restoreMap(source)
    destination.current=progress.destination
    const navigate=bindNavigation(navigation.current!,destination.current)
    const stop=observePlayer((x,z,heading)=>{
      progress.visit(x,z)
      if(!dialog.current?.open)navigate(x,z,heading)
    })
    const worker=new Worker(new URL('./terrain.worker.ts',import.meta.url),{type:'module'})
    setStatus('Drawing the island…')
    worker.onmessage=({data}:MessageEvent<{bitmap:ImageBitmap,mist:ImageData}>)=>{
      const sheet=canvas.current=document.createElement('canvas')
      sheet.setAttribute('aria-label','North-up relief map of Juniper Isle')
      progress.exploration.attach(sheet,data.bitmap,data.mist)
      worker.terminate()
      setStatus('')
    }
    worker.onerror=()=>setStatus('The map could not be drawn.')
    worker.postMessage(source)
    return ()=>{stop();progress.dispose();worker.terminate();canvas.current=null}
  },[source])

  function toggle(){
    const panel=dialog.current!
    if(panel.open){
      setFocus(undefined)
      setOpen(false)
      window.dispatchEvent(new Event('map-close'))
      panel.close()
      return
    }
    if(document.querySelector('dialog[open]'))return
    window.dispatchEvent(new Event('map-open'))
    panel.showModal()
    setOpen(true)
  }
  useEffect(()=>{
    if(!source)return
    function shortcut(e:KeyboardEvent){
      if(e.code!=='KeyM'||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
      e.preventDefault()
      toggle()
    }
    function locate(event:Event){
      setFocus((event as CustomEvent<Entry>).detail)
      toggle()
    }
    window.addEventListener('map-locate',locate)
    window.addEventListener('keydown',shortcut,true)
    return ()=>{
      window.removeEventListener('map-locate',locate)
      window.removeEventListener('keydown',shortcut,true)
    }
  },[source])
  useEffect(()=>{
    if(!open || !source || status || !canvas.current)return
    const sheet=canvas.current
    dialog.current!.querySelector('.chart-surface')!.append(sheet)
    const dispose=viewport(dialog.current!,sheet,source,destination.current!,focus)
    return ()=>{dispose();sheet.remove()}
  },[open,source,status,focus])
  if(!source)return null
  return <>
    <Navigation ref={navigation}/>
    <button className="field-open chart-open" aria-label="Open map" aria-keyshortcuts="M" aria-haspopup="dialog" onClick={e=>{if(e.detail)e.currentTarget.blur();toggle()}}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M2 5 9 2l6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17"/>
      </svg>Map <kbd>M</kbd>
    </button>
    <dialog ref={dialog} className="chart" aria-labelledby="chart-title" onCancel={e=>{e.preventDefault();toggle()}} onKeyDown={e=>{if(status || !movement.has(e.code))e.stopPropagation()}}>
      <div className="chart-surface">
        {open && !status && <MapMarkers extent={source.extent} focus={focus} read={id=>{
          toggle()
          window.dispatchEvent(new CustomEvent('journal-read',{detail:id}))
        }}/>}
        <div className="chart-route" hidden/>
        <svg className="chart-flag" role="img" aria-label="Custom waypoint" viewBox="0 0 44 52">
          <ellipse cx="12" cy="44" rx="9" ry="4" fill="#122f36" stroke="#ffe4ae" strokeWidth="2"/>
          <path d="M12 44V5" stroke="#142f36" strokeWidth="6"/>
          <path d="M12 44V5" stroke="#fff0bd" strokeWidth="3"/>
          <path d="M12 6Q19 2 28 6T42 6L34 16 41 25Q35 28 27 24T12 24Z" fill="#cf4939" stroke="#ffe4ae" strokeWidth="2"/>
          <path d="m23 10 4 5-4 5-4-5Z" fill="#fff4ca"/>
        </svg>
        <svg className="chart-player" role="img" aria-label="Your position and facing direction" viewBox="-24 -24 48 48">
          <circle r="18" fill="#10383f" stroke="#fff2bf" strokeWidth="1.6"/>
          <circle r="15" fill="none" stroke="#d5ad67" strokeWidth=".8"/>
          <path d="M0-22 11 11 0 6-11 11Z" fill="#fff8d5" stroke="#092d33" strokeWidth="3" strokeLinejoin="round"/>
          <path d="M0-22 11 11 0 6Z" fill="#e6ae51"/>
          <path d="M0-22 11 11 0 6-11 11Z" fill="none" stroke="#fff4cb" strokeLinejoin="round"/>
        </svg>
      </div>
      <div className="chart-frame"/>
      <div className="chart-title">
        {warning?<span role="status" title={warning}>Saving unavailable · Check journal</span>:<div>Island chart</div>}
        <h1 id="chart-title">Juniper Isle</h1>
        <div className="chart-summary">{summary(found).text}</div>
      </div>
      <button className="chart-close" onClick={toggle} aria-label="Close map">
        <svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m5 5 14 14M5 19 19 5"/></svg>
      </button>
      {status?<span role="status">{status}</span>:<>
        <div className="chart-north">N<svg viewBox="0 0 30 48" aria-hidden="true"><path d="M15 3 3 43l12-9 12 9Z" fill="none" stroke="currentColor"/><path d="M15 3 3 43l12-9Z" fill="currentColor"/></svg></div>
        <div className="chart-scale"/>
        <div className="chart-destination">
          <span className="chart-instruction">Tap land to set a waypoint<span className="chart-help"><i>◆</i> WASD to move <i>◆</i> Drag to pan <i>◆</i> Scroll to zoom</span></span>
          <div className="chart-target" hidden>
            <span><small>Waypoint</small><strong/></span>
            <button aria-label="Clear waypoint" title="Clear waypoint">×</button>
          </div>
          <span className="chart-warning" role="alert"/>
        </div>
        <div className="chart-controls">
          <button data-out aria-label="Zoom out" title="Zoom out (−)">−</button>
          <span className="chart-level"/>
          <button data-in aria-label="Zoom in" title="Zoom in (+)">+</button>
          <button data-fit aria-label="Reset view" title="Reset view (Home)">
            <svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
        </div>
      </>}
    </dialog>
  </>
})
