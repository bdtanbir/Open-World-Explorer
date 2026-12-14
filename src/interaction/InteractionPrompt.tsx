import { useEffect, useState } from 'react'
import { useDiscovery, usePrompt } from './useInteractions'
import './prompt.css'

export function InteractionPrompt(){
  const prompt=usePrompt()
  const discovery=useDiscovery()
  useEffect(()=>{
    if(!discovery.name)return
    const timer=setTimeout(()=>useDiscovery.setState({name:'',message:''}),3600)
    return ()=>clearTimeout(timer)
  },[discovery])
  const [last,setLast]=useState(prompt)
  useEffect(()=>{
    if(prompt.target){
      setLast(prompt)
      return
    }
    const timer=setTimeout(()=>setLast(prompt),150)
    return ()=>clearTimeout(timer)
  },[prompt])
  const {target,message}=prompt.target?prompt:last
  return <>
    {discovery.name && <div className="discovery" role="status" key={discovery.name}>
      <div className="interaction-label">✦ New discovery</div>
      <strong>{discovery.name}</strong>
      <div className="interaction-note">{discovery.message}</div>
    </div>}
    <div id="target-marker" aria-hidden="true" className={prompt.target?'focused':''}>
      <i key={message} />
    </div>
    <div className="interaction" role="status" aria-live="polite" aria-atomic="true"
      aria-hidden={!prompt.target} data-active={!!prompt.target}>
      {target && <div className="interaction-card" key={message || target.name}>
        <kbd>{message?'Esc':'E'}</kbd>
        <div>
          <div className="interaction-label">{message?'Dismiss':target.action}</div>
          <strong>{target.name}</strong>
          {message && <div className="interaction-note">{message}</div>}
        </div>
        <svg width="28" height="28" viewBox="0 0 32 32" fill="none" stroke="currentColor" aria-hidden="true">
          <circle cx="16" cy="16" r="12" strokeDasharray="15.8 3.05" transform="rotate(7 16 16)" />
          <path d="M16 0 18.6 13.4 32 16 18.6 18.6 16 32 13.4 18.6 0 16 13.4 13.4Z" fill="currentColor" stroke="none"/>
          <circle cx="16" cy="16" r="2" fill="#163130"/>
        </svg>
      </div>}
    </div>
  </>
}
