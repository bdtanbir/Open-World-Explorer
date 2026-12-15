import {clues,isNote,Sketch} from './entries'
import {memo,useEffect,useRef,useState} from 'react'
import {sites} from '../landmarks/sites'
import {discoveries} from '../island/finds'
import {resetProgress,useProgress,summary,type Entry} from './progress'
import './journal.css'

const notes=discoveries.filter(isNote)
const sections={Landmarks:sites,Collectibles:discoveries,Notes:notes}
type Section=keyof typeof sections

export const Journal=memo(function Journal(){
  const dialog=useRef<HTMLDialogElement>(null)
  const [section,setSection]=useState<Section>('Landmarks')
  const found=useProgress(s=>s.found)
  const warning=useProgress(s=>s.warning||s.mapWarning)
  const count=(key:Section)=>sections[key].filter(entry=>found.has(entry.id)).length
  const {done,total,text}=summary(found)
  function toggle(){
    const panel=dialog.current!
    if(panel.open)return panel.close()
    window.dispatchEvent(new Event('journal-open'))
    window.dispatchEvent(new Event('journal-page'))
    panel.showModal()
    panel.scrollTop=0
  }
  useEffect(()=>{
    function shortcut(event:KeyboardEvent){
      if(event.code!=='KeyJ'||event.repeat||event.metaKey||event.ctrlKey||event.altKey||event.isComposing)return
      if(!dialog.current?.open && document.querySelector('dialog[open]'))return
      event.preventDefault()
      toggle()
    }
    function read(event:Event){
      const id=(event as CustomEvent<Entry>).detail
      setSection(sites.some(s=>s.id===id)?'Landmarks':'Collectibles')
      toggle()
      requestAnimationFrame(()=>dialog.current?.querySelector<HTMLButtonElement>('[data-location="'+id+'"]')?.focus())
    }
    window.addEventListener('journal-read',read)
    window.addEventListener('keydown',shortcut,true)
    return ()=>{
      window.removeEventListener('journal-read',read)
      window.removeEventListener('keydown',shortcut,true)
    }
  },[])

  return <>
    <button className="field-open" onClick={e=>{if(e.detail)e.currentTarget.blur();toggle()}} aria-haspopup="dialog"><Sketch id="book"/> Journal <kbd>J</kbd></button>
    <dialog ref={dialog} className="field" aria-labelledby="field-title" onKeyDown={e=>e.stopPropagation()}>
      <div className="field-banner">
        <div>
          <div className="field-kicker">Juniper Isle</div>
          <h1 id="field-title">Exploration Journal</h1>
          <div className="field-progress" aria-live="polite"><b>{text}</b></div>
          <progress value={done} max={total} aria-label="Island exploration"/>
        </div>
        <button className="field-close" aria-label="Close journal" onClick={toggle}>×</button>
      </div>
      <div className="field-body">
        <div className="field-sections" role="group" aria-label="Journal sections">
          {(Object.keys(sections) as Section[]).map(key=>
            <button key={key} aria-pressed={section===key} onClick={()=>{
              if(section!==key)window.dispatchEvent(new Event('journal-page'))
              setSection(key)
            }}>
              {key} <span>{count(key)} / {sections[key].length}</span>
            </button>)}
        </div>
        <ul className={section==='Notes' ? 'field-notes' : undefined}>
          {sections[section].map(entry=>{
            const seen=found.has(entry.id)
            const place='text' in entry
            const status=place ? seen?'Discovered':'Undiscovered' : seen?'Collected':'Uncollected'
            return <li key={entry.id} data-seen={seen}>
              <div className="field-stamp"><Sketch id={entry.id}/></div>
              <div>
                <div className="field-status">{seen?'✓ ':''}{status}</div>
                <h2>{entry.name}</h2>
                <p>{seen ? place?entry.text:entry.note : clues[entry.id]}</p>
                {seen && <button className="field-locate" data-location={entry.id} onClick={()=>{
                  toggle()
                  window.dispatchEvent(new CustomEvent('map-locate',{detail:entry.id}))
                }}>Show on map →</button>}
              </div>
            </li>
          })}
        </ul>
        <div className="field-bottom">
          <span>Notes count toward collectibles.</span>
          {warning && <span role="status">{warning}</span>}
          <button onClick={()=>{
            if(window.confirm('Reset all exploration progress on this device? All discoveries, collectibles, notes, map coverage and waypoint will be cleared. This cannot be undone.'))resetProgress()
          }}>Reset progress</button>
          <button onClick={toggle}>Return to island <kbd>Esc</kbd></button>
        </div>
      </div>
    </dialog>
  </>
})
