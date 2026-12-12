import {LockIcon} from './Icons';
import {DUOC_INSTITUTION_NAME} from '../../data/institutionsAndCareers';

export default function FixedInstitutionField({id}:{id:string}){
 return <span style={{display:'grid',gap:6}}>
  <span style={{position:'relative',display:'block'}}>
   <input id={id} className="ia-input" value={DUOC_INSTITUTION_NAME} readOnly disabled
    aria-describedby={id+'-locked'}
    style={{paddingRight:40,cursor:'not-allowed',background:'var(--ia-bg-subtle, #eef2f6)',color:'var(--ia-text-main, #334155)',opacity:1}}/>
   <LockIcon size={17} aria-hidden="true" style={{position:'absolute',right:13,top:'50%',transform:'translateY(-50%)',color:'var(--ia-text-muted, #64748b)',pointerEvents:'none'}}/>
  </span>
  <small id={id+'-locked'} style={{color:'var(--ia-text-muted, #64748b)',fontSize:12}}>Institución fija. No se puede modificar.</small>
 </span>;
}
