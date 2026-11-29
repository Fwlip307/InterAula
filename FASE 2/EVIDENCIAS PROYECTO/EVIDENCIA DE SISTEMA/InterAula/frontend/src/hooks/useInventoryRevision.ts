import {useEffect,useState} from 'react';
import {subscribeInventoryChanges} from '../utils/inventoryUpdates';
export function useInventoryRevision():number {
  const [revision,setRevision]=useState(0);
  useEffect(()=>subscribeInventoryChanges(()=>setRevision(value=>value+1)),[]);
  return revision;
}
