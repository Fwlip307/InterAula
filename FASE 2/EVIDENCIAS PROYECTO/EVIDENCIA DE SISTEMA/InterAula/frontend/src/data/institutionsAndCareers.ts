import catalog from './duocCatalog.json';

export const DUOC_INSTITUTION_ID = catalog.institution.id;
export const DUOC_INSTITUTION_NAME = catalog.institution.name;
export interface SedeItem { id: string; name: string; region?: string; comuna?: string }
export interface CareerDetailItem {
  id: string; name: string; area?: string; genericCareerArea?: string;
  knowledgeArea?: string; profileId?: string; nivel?: string; sedes: string[];
}
export interface InstitutionItem {
  id: string; name: string; type: 'Instituto Profesional'; active?: boolean;
  careersCount?: number; careers: string[]; careerDetails?: CareerDetailItem[];
  areas?: string[]; sedes?: SedeItem[];
}
const institution: InstitutionItem = {
  ...catalog.institution, type: 'Instituto Profesional', active: true,
  careersCount: catalog.careers.length,
  careers: catalog.careers.map(career => career.name),
  careerDetails: catalog.careers.map(career => ({id: career.id, name: career.name, area: career.school, sedes: []})),
  areas: catalog.schools.map(school => school.name),
};
// Retain the exported API for existing screens; the only institution is Duoc UC.
export const CHILEAN_INSTITUTIONS: InstitutionItem[] = [institution];
export function getAllInstitutions(): InstitutionItem[] { return [...CHILEAN_INSTITUTIONS]; }
export function findInstitutionByName(name: string): InstitutionItem | undefined {
  const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return ['duoc', 'duocuc', 'ipduocuc', DUOC_INSTITUTION_ID.replace(/_/g, '')].includes(key) ? institution : undefined;
}
export function getCareersForInstitution(name: string, _sedeIdOrName?: string): string[] {
  // The source does not assert a career/campus offering matrix: do not invent it.
  return findInstitutionByName(name) ? [...institution.careers].sort((a, b) => a.localeCompare(b, 'es')) : [];
}
export function getSedesForInstitution(name: string): SedeItem[] {
  return findInstitutionByName(name) ? [...(institution.sedes || [])] : [];
}
export function getAreasForInstitution(name: string): string[] {
  return findInstitutionByName(name) ? [...(institution.areas || [])] : [];
}
