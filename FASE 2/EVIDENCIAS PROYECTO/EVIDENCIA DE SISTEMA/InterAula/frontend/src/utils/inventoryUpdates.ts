const EVENT='ia_inventory_changed';
const STORAGE_KEY='ia_inventory_revision';

export function announceInventoryChange(path:string):void {
  if(typeof window==='undefined'||!/^\/(?:academic\/(?:catalog|proposals|bans)|admin\/(?:catalog|validators|roles|users|restrictions|word-rules|forum)|support|notes|projects|forum|workshops|profiles|recommendations\/preferences|verification\/(?:bot-grant|requests|inclusive-accreditation))(?:\/|$)/.test(path))return;
  window.dispatchEvent(new Event(EVENT));
  try{window.localStorage.setItem(STORAGE_KEY,`${Date.now()}:${Math.random()}`);}catch{/* The current tab still receives the event. */}
}
export function subscribeInventoryChanges(refresh:()=>void):()=>void {
  let timer:ReturnType<typeof setTimeout>|undefined;
  const schedule=()=>{clearTimeout(timer);timer=setTimeout(refresh,250);};
  const visible=()=>{if(document.visibilityState==='visible')schedule();};
  const storage=(event:StorageEvent)=>{if(event.key===STORAGE_KEY)schedule();};
  const interval=setInterval(()=>{if(document.visibilityState==='visible')schedule();},60_000);
  window.addEventListener(EVENT,schedule);window.addEventListener('focus',schedule);window.addEventListener('online',visible);document.addEventListener('visibilitychange',visible);window.addEventListener('storage',storage);
  return()=>{clearTimeout(timer);clearInterval(interval);window.removeEventListener(EVENT,schedule);window.removeEventListener('focus',schedule);window.removeEventListener('online',visible);document.removeEventListener('visibilitychange',visible);window.removeEventListener('storage',storage);};
}
