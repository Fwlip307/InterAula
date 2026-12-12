/** Institution is fixed by the tenant, so only the saved career is required here. */
export function hasRequiredAcademicProfile(profile:{career?:string|null}|null|undefined):boolean{
 return Boolean(profile?.career?.trim());
}
