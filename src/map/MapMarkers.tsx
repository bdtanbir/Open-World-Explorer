import {useEffect,useRef,useState} from 'react'
import {discoveries} from '../island/finds'
import {clues,isNote,Sketch} from '../journal/entries'
import {entries,useProgress,type Entry as Id} from '../journal/progress'
import {project} from './coordinates'
import './markers.css'


type Entry=typeof entries[number]
function category(entry:Entry){
  return 'text' in entry?'Landmark':isNote(entry)?'Note':'Collectible'
}

function label(entry:Entry,seen:boolean){
  if(seen)return entry.name
  return 'text' in entry?'Undiscovered landmark':'Uncollected '+category(entry).toLowerCase()
}

export function MapMarkers({extent,focus,read}:{extent:number,focus?:Id,read:(id:Id)=>void}){
  const found=useProgress(s=>s.found)
  const [showHints,setShowHints]=useState(false)
  const [selected,select]=useState<Entry|undefined>(()=>entries.find(e=>e.id===focus))
  const layer=useRef<HTMLDivElement>(null)
  const visible=(entry:Entry)=>'text' in entry || found.has(entry.id) || showHints
  const seen=!!selected && found.has(selected.id)
  function closeDetails(){
    layer.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true})
    select(undefined)
  }
  useEffect(()=>{
    layer.current!.dispatchEvent(new Event('markers-change',{bubbles:true}))
  },[found,showHints])
  useEffect(()=>{
    if(!selected)return
    const panel=layer.current!.closest('dialog')!
    function dismiss(e:KeyboardEvent){
      if(e.code!=='Escape')return
      e.preventDefault()
      closeDetails()
    }
    panel.addEventListener('keydown',dismiss)
    return ()=>panel.removeEventListener('keydown',dismiss)
  },[selected])

  return <>
    <div className="chart-pins" ref={layer}>
      {entries.map(entry=>{
        const {u,v}=project(entry.x,entry.z,extent)
        const known=found.has(entry.id)
        const title=label(entry,known)
        const active=selected===entry
        return <div className="chart-anchor" key={entry.id} hidden={!visible(entry)}
          data-u={u} data-v={v} data-kind={category(entry)} data-known={known}>
          <i/>
          <button aria-label={title} aria-pressed={active} onClick={()=>select(active?undefined:entry)}>
            {known?<Sketch id={entry.id}/>:<b>?</b>}
            <span role="tooltip">{title}</span>
          </button>
        </div>
      })}
    </div>
    <div className="chart-key">
      {discoveries.some(item=>!found.has(item.id)) && <button aria-pressed={showHints} onClick={()=>{
        if(selected && !seen && !('text' in selected))select(undefined)
        setShowHints(!showHints)
      }}><span aria-hidden="true">{showHints?'✓':''}</span> Show uncollected</button>}
      {selected && <section className="chart-card" aria-live="polite" aria-label="Location details">
        <button aria-label="Close details" onClick={closeDetails}>×</button>
        <small>{category(selected)}{seen && ('text' in selected?' · Discovered':' · Collected')}</small>
        <h2>{label(selected,seen)}</h2>
        <p>{seen?('text' in selected?selected.text:selected.note):clues[selected.id]}</p>
        {seen && <button className="chart-read" onClick={()=>read(selected.id)}>Read in journal →</button>}
      </section>}
    </div>
  </>
}
