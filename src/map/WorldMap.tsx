import {memo,useEffect,useRef,useState} from 'react'
import {useMapSource} from './source'
import {viewport} from './viewport'
import './map.css'

export const WorldMap=memo(function WorldMap(){
  const source=useMapSource(s=>s.source)
  const dialog=useRef<HTMLDialogElement>(null)
  const canvas=useRef<HTMLCanvasElement>(null)
  const [open,setOpen]=useState(false)
  const [status,setStatus]=useState('Drawing the island…')

  useEffect(()=>{
    if(!source)return
    const worker=new Worker(new URL('./terrain.worker.ts',import.meta.url),{type:'module'})
    setStatus('Drawing the island…')
    worker.onmessage=({data}:MessageEvent<ImageBitmap>)=>{
      const sheet=canvas.current=document.createElement('canvas')
      sheet.setAttribute('aria-label','North-up relief map of Juniper Isle')
      sheet.width=data.width;sheet.height=data.height
      sheet.getContext('2d')!.drawImage(data,0,0)
      data.close()
      worker.terminate()
      setStatus('')
    }
    worker.onerror=()=>setStatus('The map could not be drawn.')
    worker.postMessage(source)
    return ()=>{worker.terminate();canvas.current=null}
  },[source])

  function toggle(){
    const panel=dialog.current!
    if(panel.open){
      setOpen(false)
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
    window.addEventListener('keydown',shortcut,true)
    return ()=>window.removeEventListener('keydown',shortcut,true)
  },[source])
  useEffect(()=>{
    if(!open || !source || status || !canvas.current)return
    const sheet=canvas.current
    dialog.current!.querySelector('.chart-surface')!.append(sheet)
    const dispose=viewport(dialog.current!,sheet,source.extent)
    return ()=>{dispose();sheet.remove()}
  },[open,source,status])
  if(!source)return null
  return <>
    <button className="field-open chart-open" aria-label="Open map" aria-keyshortcuts="M" aria-haspopup="dialog" onClick={e=>{if(e.detail)e.currentTarget.blur();toggle()}}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M2 5 9 2l6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17"/>
      </svg>Map <kbd>M</kbd>
    </button>
    <dialog ref={dialog} className="chart" aria-labelledby="chart-title" onCancel={e=>{e.preventDefault();toggle()}} onKeyDown={e=>e.stopPropagation()}>
      <div className="chart-surface"/>
      <div className="chart-frame"/>
      <div className="chart-title">
        <div>Island chart</div>
        <h1 id="chart-title">Juniper Isle</h1>
        <svg viewBox="0 0 180 12" aria-hidden="true"><path d="M0 6h78m24 0h78M84 6l6-4 6 4-6 4Z" stroke="currentColor" fill="none"/></svg>
      </div>
      <button className="chart-close" onClick={toggle} aria-label="Close map">
        <svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m5 5 14 14M5 19 19 5"/></svg>
      </button>
      {status?<span role="status">{status}</span>:<>
        <div className="chart-north">N<svg viewBox="0 0 30 48" aria-hidden="true"><path d="M15 3 3 43l12-9 12 9Z" fill="none" stroke="currentColor"/><path d="M15 3 3 43l12-9Z" fill="currentColor"/></svg></div>
        <div className="chart-scale"/>
        <div className="chart-help">Drag to pan <i>◆</i> Scroll to zoom <i>◆</i> Esc to close</div>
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
