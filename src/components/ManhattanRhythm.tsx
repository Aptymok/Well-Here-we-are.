import { useEffect, useState } from 'react';
import { Sunrise, Sun, Sunset, Moon, Clock3, Wind } from 'lucide-react';
import type { TemporalEra } from '../types';
import { manhattanClock, phaseForClock, formatMinutes, parseAirQuality, aqiColor, PHASES, MANHATTAN_TZ } from '../lib/manhattanRhythm';
import type { AirQuality } from '../lib/manhattanRhythm';

const icons={dawn:Sunrise,day:Sun,dusk:Sunset,night:Moon};

export function useManhattanRhythm() {
  const [clock,setClock]=useState(()=>manhattanClock());
  const [air,setAir]=useState<AirQuality|null>(null);
  const [airStatus,setAirStatus]=useState<'loading'|'available'|'unavailable'>('loading');
  useEffect(()=>{
    const id=setInterval(()=>setClock(manhattanClock()),15000);
    return ()=>clearInterval(id);
  },[]);
  useEffect(()=>{
    let stopped=false;
    let controller:AbortController|undefined;
    async function refresh(){
      if(stopped)return;
      controller?.abort();
      const current=new AbortController();
      controller=current;
      const timeout=setTimeout(()=>current.abort(),10000);
      try{
        // Fixed public city coordinates only; no reader geolocation, authentication or private records.
        const res=await fetch('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=40.7831&longitude=-73.9712&current=us_aqi,pm2_5&timeformat=unixtime&timezone=America%2FNew_York',{signal:current.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!res.ok)throw Error('Air quality unavailable');
        const value=parseAirQuality(await res.json());
        if(!value||Math.abs(Date.now()-value.at)>3*3600000)throw Error('Stale or missing model data');
        if(!stopped){setAir(value);setAirStatus('available');}
      }catch{if(!stopped){setAir(null);setAirStatus('unavailable');}}
      finally{clearTimeout(timeout);}
    }
    void refresh();
    const id=setInterval(()=>{void refresh();},30*60000);
    return ()=>{stopped=true;controller?.abort();clearInterval(id);};
  },[]);
  return {clock,liveEra:phaseForClock(clock),air,airStatus};
}
export type RhythmState=ReturnType<typeof useManhattanRhythm>;
export function ManhattanRhythm({rhythm,era,autoEra,onSelect,onAuto}:{rhythm:RhythmState;era:TemporalEra;autoEra:boolean;onSelect:(phase:TemporalEra)=>void;onAuto:()=>void}) {
  const {clock,liveEra,air,airStatus}=rhythm;
  const ActiveIcon=icons[era];
  return <section className="well-rhythm" aria-label="Manhattan time and atmosphere">
    <div className="well-rhythm-clock"><ActiveIcon size={24} aria-hidden="true"/><div><span className="well-meta">Manhattan · New York</span><strong>{clock.time} <small>{clock.dateKey}</small></strong><span className="well-rhythm-source">Sunrise ~{formatMinutes(clock.sunrise)} · Sunset ~{formatMinutes(clock.sunset)} · solar estimate</span></div></div>
    <div className="well-rhythm-controls" role="group" aria-label="Manhattan atmosphere">
      {(Object.keys(PHASES) as TemporalEra[]).map(phase=>{const Icon=icons[phase];return <button key={phase} type="button" aria-pressed={era===phase&&!autoEra} className={era===phase?'selected':''} onClick={()=>onSelect(phase)}><Icon size={16} aria-hidden="true"/>{PHASES[phase].label}{phase===liveEra&&<span className="well-now-dot" aria-label="Current phase"/>}</button>})}
      <button type="button" aria-pressed={autoEra} className={autoEra?'selected':''} onClick={onAuto}><Clock3 size={16} aria-hidden="true"/>Follow NYC</button>
      <span className="well-rhythm-mode">{autoEra?'Local solar rhythm':'Preview · real phase: '+PHASES[liveEra].label}</span>
    </div>
    <div className="well-air"><Wind size={19} aria-hidden="true"/><div><span className="well-meta">Air quality · model</span><strong style={{color:air?aqiColor(air.aqi):undefined}}>{air?'US AQI '+air.aqi:airStatus==='loading'?'Loading…':'Unavailable'}</strong><span className="well-rhythm-source">{air?(air.pm25===null?'': 'PM₂.₅ '+air.pm25.toFixed(1)+' µg/m³ · ')+new Intl.DateTimeFormat('en-US',{timeZone:MANHATTAN_TZ,hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(air.at))+' NYC':'No measured reading claimed'}</span><a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noreferrer">Open-Meteo / CAMS · regional estimate</a></div></div>
  </section>;
}
