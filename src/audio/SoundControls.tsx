import {useMix} from './mix'
import './sound.css'

export function SoundControls(){
  const mix=useMix()
  return <>
    <button popoverTarget="sound-panel" aria-label="Sound settings" onClick={e=>e.currentTarget.blur()}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M3 9h4l5-5v16l-5-5H3z"/>
        <path d={mix.enabled && mix.master ? 'M15 8q4 4 0 8m3-11q7 7 0 14' : 'M16 9l6 6m0-6-6 6'}/>
      </svg>
      {mix.enabled?'Sound':'Enable sound'}
    </button>
    <div id="sound-panel" popover="auto" onKeyDown={event=>{
      event.stopPropagation()
      if(event.key==='Escape'){
        event.preventDefault()
        event.currentTarget.hidePopover()
        if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
      }
    }}>
      <div className="sound-title">Island audio<button popoverTarget="sound-panel" popoverTargetAction="hide" aria-label="Close sound settings">×</button></div>
      {(['master','ambience'] as const).map(key=>
        <label key={key}>{key==='master'?'Master':'Ambience'}<output>{mix[key]}%</output>
          <input type="range" aria-label={key==='master'?'Master':'Ambience'} min="0" max="100" value={mix[key]}
            onChange={e=>useMix.setState({[key]:e.target.valueAsNumber})}/>
        </label>)}
    </div>
  </>
}
