import catalog from './duocCatalog.json' with {type: 'json'};
export interface Campus {id: string; name: string; region?: string; comuna?: string}
export interface Institution {id: string; name: string; sedes: Campus[]}
export const DUOC_INSTITUTION_ID = catalog.institution.id;
export const DUOC_INSTITUTION_NAME = catalog.institution.name;
export const communityCatalog: Institution[] = [catalog.institution];
export function isDuocInstitution(value: string): boolean {
  const key = value.toLowerCase().replace(/[^a-z0-9]/g, '');
  return ['duoc', 'duocuc', 'ipduocuc', 'ies111'].includes(key);
}
