import {useEffect,useRef,useState,type ReactNode} from 'react';
import {useAuth} from '../../context/AuthContext';
import {recommendationsService} from '../../services/recommendations.service';
import {profileService} from '../../services/profile.service';
import {interestWelcomeKey,needsInterestWelcome} from '../../utils/interestWelcome';
import type {InterestPreferences} from '../../types/recommendations';
import type {Profile} from '../../types/profile';
import InterestWelcome from './InterestWelcome';
import '../../styles/recommendations.css';

type WelcomeState={phase:'checking'}|{phase:'complete'}|{phase:'error'}|{phase:'ready';profile:Profile;preferences:InterestPreferences};

export default function InterestOnboarding({children}:{children:ReactNode}){
 const {user}=useAuth();
 return user?<InterestOnboardingGate key={user.id} userId={user.id}>{children}</InterestOnboardingGate>:null;
}

function InterestOnboardingGate({userId,children}:{userId:string;children:ReactNode}){
 const [state,setState]=useState<WelcomeState>(()=>{
  try{if(sessionStorage.getItem(interestWelcomeKey(userId))==='1')return {phase:'complete'};}catch{/* Continue with the server check. */}
  return {phase:'checking'};
 });
 const [retry,setRetry]=useState(0);
 const main=useRef<HTMLElement>(null);
 const dismissed=useRef(state.phase==='complete');
 useEffect(()=>{
  if(dismissed.current)return;
  let live=true;
  async function check(){
   const preferences=await recommendationsService.getPreferences();
   if(!live)return;
   if(!needsInterestWelcome(preferences)){setState({phase:'complete'});return;}
   const profile=await profileService.getMyProfile();
   if(!profile)throw Error('PROFILE_UNAVAILABLE');
   if(live)setState({phase:'ready',profile,preferences});
  }
  void check().catch(()=>{if(live)setState({phase:'error'});});
  return()=>{live=false;};
 },[userId,retry]);
 useEffect(()=>{
  if(state.phase==='complete')return;
  window.scrollTo({top:0,left:0});
  main.current?.focus({preventScroll:true});
 },[state.phase]);
 function continueToApp(){
  dismissed.current=true;
  try{sessionStorage.setItem(interestWelcomeKey(userId),'1');}catch{/* The current screen can still continue. */}
  setState({phase:'complete'});
 }
 if(state.phase==='complete')return <>{children}</>;
 return <div className="ia-interest-onboarding">
  <main ref={main} tabIndex={-1} aria-labelledby="interest-onboarding-title">
   <header className="ia-interest-onboarding-brand"><strong>InterAula</strong><span>Duoc UC</span></header>
   <h1 id="interest-onboarding-title">Antes de comenzar</h1>
   <p className="ia-interest-onboarding-intro">Preparemos tu espacio de aprendizaje.</p>
   {state.phase==='checking'&&<p role="status">Preparando tu bienvenida…</p>}
   {state.phase==='error'&&<section className="ia-interests"><div className="ia-reco-error" role="alert"><p>No pudimos preparar tu bienvenida. Puedes reintentar o elegir tus intereses después desde tu perfil.</p></div><div className="ia-interest-actions"><button type="button" className="ia-btn-primary" onClick={()=>{setState({phase:'checking'});setRetry(value=>value+1);}}>Reintentar</button><button type="button" className="ia-btn-secondary" onClick={continueToApp}>Ahora no</button></div></section>}
   {state.phase==='ready'&&<InterestWelcome profile={state.profile} preferences={state.preferences}
    onProfileSaved={profile=>setState(current=>current.phase==='ready'?{...current,profile}:current)}
    onContinue={continueToApp}/>}
  </main>
 </div>;
}
