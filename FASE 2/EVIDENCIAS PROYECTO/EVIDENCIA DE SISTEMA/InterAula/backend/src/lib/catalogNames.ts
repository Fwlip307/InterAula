export const isSyntheticCatalogName=(name:string)=>/^\s*\[(?:DEMO(?:\s+\d+)?|PRUEBA)\]/i.test(name);
export const realCatalogName=(name:string)=>!isSyntheticCatalogName(name);
