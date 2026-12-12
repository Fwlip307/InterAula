import catalog from './duocCatalog.json' with {type: 'json'};
export const normalizeDuocSubject=(name:string)=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const subjects=new Map(catalog.subjects.map(subject=>[normalizeDuocSubject(subject.name),subject]));
export function withDuocMetadata<T extends {name:string}>(subject:T){
 const source=subjects.get(normalizeDuocSubject(subject.name));
 return source?{...subject,duoc_codes:source.codes,duoc_career_ids:source.careerIds,duoc_school_ids:source.schoolIds,duoc_source_url:source.sourceUrls[0]}:subject;
}
