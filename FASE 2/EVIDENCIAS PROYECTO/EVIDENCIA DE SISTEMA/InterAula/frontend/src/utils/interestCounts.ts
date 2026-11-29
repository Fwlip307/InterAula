export const MAX_TOPICS_PER_INTENT=12;
export function interestCounts(selected:readonly string[], available:readonly string[]) {
  const allSelected=new Set(selected),allAvailable=new Set(available);
  const active=[...allSelected].filter(id=>allAvailable.has(id)).length;
  return {selected:active,available:allAvailable.size,unavailable:allSelected.size-active,totalSaved:allSelected.size,limit:MAX_TOPICS_PER_INTENT};
}
