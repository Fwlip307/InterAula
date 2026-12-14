import {useEffect, useRef, useState} from 'react';
import {Link, Outlet, useLocation, useSearchParams} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';
import {useCalmMode} from '../../context/CalmModeContext';
import {adminDestinations} from '../../navigation/adminNavigation';
import {professorDestinations} from '../../navigation/professorNavigation';
import {profileService} from '../../services/profile.service';
import {BookOpenIcon, ClockIcon, CompassIcon, LogOutIcon, SettingsIcon, ShieldCheckIcon, UsersIcon} from '../common/Icons';
import interaulaLogo from '../../assets/branding/interaula-logo.png';
import ThemeModeMenu from './ThemeModeMenu';
import '../../styles/administration.css';

const icons = {overview: CompassIcon, forum:BookOpenIcon,users: UsersIcon, subjects: BookOpenIcon, catalog:BookOpenIcon,notes:BookOpenIcon,workshops:UsersIcon, topics: BookOpenIcon, validators: UsersIcon, incidents: ShieldCheckIcon, 'word-rules': ShieldCheckIcon, applications: ShieldCheckIcon, tutors: UsersIcon, suspensions: ShieldCheckIcon, inclusion: ShieldCheckIcon, history: ClockIcon};
export default function AdminLayout({workspace = 'admin'}: {workspace?: 'admin' | 'professor'}) {
  const {user, signOut} = useAuth();
  const {access} = useWorkspaceAccess();
  const {isCalmMode} = useCalmMode();
  const location = useLocation();
  const [params] = useSearchParams();
  const main = useRef<HTMLElement>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [profileName,setProfileName]=useState<{owner:string;name:string}|null>(null);
  useEffect(()=>{if(!user?.id)return;let active=true;profileService.getMyProfile().then(profile=>{if(active)setProfileName({owner:user.id,name:profile?.display_name||[profile?.first_name,profile?.last_name].filter(Boolean).join(' ')});}).catch(()=>{});return()=>{active=false;};},[user?.id]);
  useEffect(() => { main.current?.focus({preventScroll: true}); window.scrollTo(0, 0); }, [location.pathname, location.search]);
  if (!access) return null;
  const academic = workspace === 'professor';
  const home = academic ? '/profesor' : '/admin';
  const destinations = academic ? professorDestinations : adminDestinations(access);
  const current = destinations.find(item => item.section === (params.get('section') || 'overview'));
  const name = (profileName?.owner===user?.id?profileName?.name:'') || user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Mi cuenta';
  return <div className={'ia-admin-shell' + (academic ? ' ia-professor-shell' : '') + (isCalmMode ? ' ia-calm-mode' : '')}>
    <a className="ia-skip-link" href="#admin-content">Saltar al contenido {academic ? 'académico' : 'de administración'}</a>
    <aside className="ia-admin-sidebar">
      <Link to={home} className="ia-admin-brand"><img src={interaulaLogo} alt=""/><span>InterAula<small>{academic ? 'Panel de profesor' : 'Administración'}</small></span></Link>
      <p className="ia-admin-sidebar-label">{academic ? 'Tu espacio académico' : 'Gestión de la plataforma'}</p>
      <nav aria-label={academic ? 'Panel de profesor' : 'Administración'}>{destinations.map(item => {const Icon = icons[item.section]; const active = current?.section === item.section; return <Link key={item.section} to={item.href} aria-current={active ? 'page' : undefined} className={'ia-admin-nav-link' + (active ? ' active' : '')}><Icon size={19} aria-hidden="true"/><span>{item.label}</span></Link>;})}</nav>
      <div className="ia-admin-sidebar-note"><ShieldCheckIcon size={20}/><p>{academic ? 'Acompaña la práctica, reconoce avances y orienta el siguiente paso de cada tutor.' : 'Mantén el catálogo, las cuentas y la convivencia. Designa a los responsables académicos.'}</p></div>
    </aside>
    <div className="ia-admin-body">
      <header className="ia-admin-topbar"><div><span className="ia-admin-eyebrow">{academic ? 'PROFESOR / REVISIÓN ACADÉMICA' : 'ADMINISTRADOR / GESTIÓN GENERAL'}</span><p>{current?.label || 'Mi panel'}</p></div><div className="ia-admin-topbar-actions"><ThemeModeMenu showSettingsLink={false}/><div className="ia-admin-account"><span className="ia-admin-avatar" aria-hidden="true">{String(name).slice(0, 1).toUpperCase()}</span><span>{String(name)}<small>{academic ? 'Profesor · validador académico' : 'Administrador'}</small></span></div><button className="ia-btn-secondary" type="button" disabled={signingOut} onClick={async () => {setSigningOut(true); await signOut();}}><LogOutIcon size={16}/>{signingOut ? 'Saliendo…' : 'Cerrar sesión'}</button></div></header>
      <main id="admin-content" className="ia-admin-content" tabIndex={-1} ref={main}><Outlet/></main>
      <footer className="ia-admin-footer"><SettingsIcon size={15}/> InterAula · {academic ? 'Acreditaciones, talleres y crecimiento de tutores' : 'Usuarios, responsables y convivencia'}</footer>
    </div>
  </div>;
}
