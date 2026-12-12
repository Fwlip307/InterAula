import catalog from '../data/duocCatalog.json';
import {findInstitutionByName} from '../data/institutionsAndCareers';

export interface ResolvedSubject {
  id: string; name: string; areaId: string; areaName: string;
  level?: string; relevance?: string; isBoosted?: boolean; isPrimaryArea?: boolean;
  codes?: string[]; sourceUrl?: string;
}
export function normalizeCatalogText(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
const schoolNames = new Map(catalog.schools.map(school => [school.id, school.name]));
const subjects = catalog.subjects.map(subject => ({
  ...subject,
  areaId: subject.schoolIds[0],
  areaName: subject.schoolIds.length > 1 ? 'Asignatura compartida entre escuelas Duoc UC' : schoolNames.get(subject.schoolIds[0]) || 'Duoc UC',
  sourceUrl: subject.sourceUrls[0],
}));
export function getSuggestedSubjectsForCareer(careerName?: string, institutionOrLimit?: string | number, limit = 40): ResolvedSubject[] {
  const max = typeof institutionOrLimit === 'number' ? institutionOrLimit : limit;
  if (typeof institutionOrLimit === 'string' && institutionOrLimit && !findInstitutionByName(institutionOrLimit)) return [];
  const key = normalizeCatalogText(careerName || '');
  const career = catalog.careers.find(item => normalizeCatalogText(item.name) === key);
  if (!career) return getTopTroncalSubjects(max);
  return subjects.filter(subject => subject.careerIds.includes(career.id)).slice(0, max)
    .map(subject => ({...subject, isBoosted: true, isPrimaryArea: true}));
}
export function getTopTroncalSubjects(limit = 25): ResolvedSubject[] {
  return [...subjects].sort((a, b) => b.schoolIds.length - a.schoolIds.length || a.name.localeCompare(b.name, 'es')).slice(0, limit);
}
export function searchSubjectsInCatalog(query: string, maxResults = 25): ResolvedSubject[] {
  const key = normalizeCatalogText(query);
  if (!key) return [];
  return subjects.filter(subject => normalizeCatalogText(subject.name).includes(key)
    || subject.codes.some(code => normalizeCatalogText(code).includes(key)))
    .sort((a, b) => Number(normalizeCatalogText(b.name).startsWith(key)) - Number(normalizeCatalogText(a.name).startsWith(key))
      || a.name.localeCompare(b.name, 'es')).slice(0, maxResults);
}
export function getAllCatalogSubjects(): ResolvedSubject[] { return [...subjects]; }
