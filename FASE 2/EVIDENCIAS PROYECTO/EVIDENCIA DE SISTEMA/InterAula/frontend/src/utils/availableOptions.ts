/** Values come from the visible inventory, never from an unrelated static catalog. */
export function availableValues<T>(rows:readonly T[], read:(row:T)=>string|null|undefined):string[] {
  return [...new Set(rows.map(read).filter((value):value is string=>typeof value==='string'&&value.trim().length>0))]
    .sort((a,b)=>a.localeCompare(b,'es'));
}
export function availableSelection(value:string, options:readonly string[], fallback='all'):string {
  return value===fallback||options.includes(value)?value:fallback;
}
