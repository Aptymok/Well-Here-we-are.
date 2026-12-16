import type { TemporalEra } from '../types';

export const MANHATTAN_TZ = 'America/New_York';
const zoneParts = (date: Date) => Object.fromEntries(new Intl.DateTimeFormat('en-US', {
  timeZone: MANHATTAN_TZ, year:'numeric', month:'2-digit', day:'2-digit',
  hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
}).formatToParts(date).map(p => [p.type, p.value]));

export function manhattanClock(date = new Date()) {
  const p = zoneParts(date);
  const minutes = Number(p.hour)*60+Number(p.minute);
  const dateKey = [p.year,p.month,p.day].join('-');
  // NOAA-style solar approximation for central Manhattan, not a weather observation.
  const day = (Date.UTC(Number(p.year),Number(p.month)-1,Number(p.day))-
    Date.UTC(Number(p.year),0,1))/86400000+1;
  const g = 2*Math.PI/365*(day-1);
  const eq = 229.18*(0.000075+0.001868*Math.cos(g)-0.032077*Math.sin(g)-0.014615*Math.cos(2*g)-0.040849*Math.sin(2*g));
  const dec=0.006918-0.399912*Math.cos(g)+0.070257*Math.sin(g)-0.006758*Math.cos(2*g)+0.000907*Math.sin(2*g)-0.002697*Math.cos(3*g)+0.00148*Math.sin(3*g);
  const latitude=40.7831*Math.PI/180;
  const angle=Math.acos(Math.max(-1,Math.min(1,(Math.cos(90.833*Math.PI/180)/(Math.cos(latitude)*Math.cos(dec)))-Math.tan(latitude)*Math.tan(dec))))*180/Math.PI;
  const represented=Date.UTC(Number(p.year),Number(p.month)-1,Number(p.day),Number(p.hour),Number(p.minute),Number(p.second));
  const offset=(represented-Math.floor(date.getTime()/1000)*1000)/60000;
  const noon=720-4*(-73.9712)-eq+offset;
  const sunrise=Math.round(noon-4*angle), sunset=Math.round(noon+4*angle);
  return { dateKey, time:p.hour+':'+p.minute, minutes, sunrise,sunset };
}
export function phaseForClock(clock: ReturnType<typeof manhattanClock>):TemporalEra {
  const {minutes,sunrise,sunset}=clock;
  if(minutes>=sunrise-35&&minutes<sunrise+40)return 'dawn';
  if(minutes>=sunset-45&&minutes<sunset+35)return 'dusk';
  if(minutes>=sunrise+40&&minutes<sunset-45)return 'day';
  return 'night';
}
export function formatMinutes(n:number) {
  return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
}
export const PHASES: Record<TemporalEra,{label:string;image:string;caption:string}> = {
  dawn:{label:'Dawn',image:'/images/Designer%20(21).png',caption:'The first light · a room facing the city'},
  day:{label:'Day',image:'/images/Designer%20(22).png',caption:'The city in motion · Manhattan from above'},
  dusk:{label:'Dusk',image:'/images/Designer%20(26).png',caption:'The golden hour · skyline'},
  night:{label:'Night',image:'/images/Designer%20(25).png',caption:'After dark · the working city'},
};
export type AirQuality = {aqi:number;pm25:number|null;at:number};
export function parseAirQuality(payload:unknown): AirQuality|null {
  if(!payload||typeof payload!=='object')return null;
  const c=(payload as {current?:{us_aqi?:unknown;pm2_5?:unknown;time?:unknown}}).current;
  if(!c||typeof c.us_aqi!=='number'||!Number.isFinite(c.us_aqi)||c.us_aqi<0||typeof c.time!=='number'||!Number.isFinite(c.time))return null;
  return {aqi:Math.round(c.us_aqi),pm25:typeof c.pm2_5==='number'&&Number.isFinite(c.pm2_5)&&c.pm2_5>=0?c.pm2_5:null,at:c.time*1000};
}
export function aqiColor(aqi:number) {
  return aqi<=50?'#77b980':aqi<=100?'#d9bc58':aqi<=150?'#e99b52':aqi<=200?'#e56d69':aqi<=300?'#bc91d6':'#d47caa';
}
