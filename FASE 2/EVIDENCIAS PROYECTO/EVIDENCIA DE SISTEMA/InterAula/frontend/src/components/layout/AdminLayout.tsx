import {useEffect, useRef, useState} from 'react';
import {Link, NavLink, Outlet, useLocation} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';
import {useCalmMode} from '../../context/CalmModeContext';
import {adminDestinations} from '../../navigation/adminNavigation';
import {BookOpenIcon, ClockIcon, CompassIcon, LogOutIcon, SettingsIcon, ShieldCheckIcon, UsersIcon} from '../common/Icons';
import interaulaLogo from '../../assets/branding/interaula-logo.png';
import ThemeModeMenu from './ThemeModeMenu';
import '../../styles/administration.css';

const icons = {overview: CompassIcon, subjects: BookOpenIcon, topics: BookOpenIcon, validators: UsersIcon, reviews: ShieldCheckIcon, inclusion: ShieldCheckIcon, history: ClockIcon};
export default function AdminLayout() {
  const {user, signOut} = useAuth();
  const {access} = useWorkspaceAccess();
  const {isCalmMode} = useCalmMode();
  const location = useLocation();
  const main = useRef<HTMLElement>(null);
  const [signingOut, setSigningOut] = useState(false);
  useEffect(() => { main.current?.focus({preventScroll: true}); window.scrollTo(0, 0); }, [location.pathname]);
  if (!access) return null;
  const destinations = adminDestinations(access);
  const current = destinations.find(item => item.href === location.pathname);
  const name = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Mi cuenta';
  return <div className={'ia-admin-shell' + (isCalmMode ? ' ia-calm-mode' : '')}>
    <a className="ia-skip-link" href="#admin-content">Saltar al contenido de administración</a>
    <aside className="ia-admin-sidebar">
      <Link to="/admin" className="ia-admin-brand"><img src={interaulaLogo} alt=""/><span>InterAula<small>Panel de gestión</small></span></Link>
      <p className="ia-admin-sidebar-label">{access.canManageCatalog ? 'Administración' : 'Revisión académica'}</p>
      <nav aria-label="Administración">{destinations.map(item => {const Icon = icons[item.section]; return <NavLink key={item.section} to={item.href} end className={({isActive}) => 'ia-admin-nav-link' + (isActive ? ' active' : '')}><Icon size={19} aria-hidden="true"/><span>{item.label}</span></NavLink>;})}</nav>
      <div className="ia-admin-sidebar-note"><ShieldCheckIcon size={20}/><p>Los cambios del catálogo y los dictámenes quedan registrados.</p></div>
      {!access.canManageCatalog && <Link className="ia-admin-nav-link" to="/dashboard">Volver al portal de estudiantes</Link>}
    </aside>
    <div className="ia-admin-body">
      <header className="ia-admin-topbar"><div><span className="ia-admin-eyebrow">ESPACIO DE GESTIÓN</span><p>{current?.label || 'Administración'}</p></div><div className="ia-admin-topbar-actions"><ThemeModeMenu showSettingsLink={false}/><div className="ia-admin-account"><span className="ia-admin-avatar" aria-hidden="true">{String(name).slice(0, 1).toUpperCase()}</span><span>{String(name)}<small>{access.canManageCatalog ? 'Administrador del catálogo' : 'Validador académico'}</small></span></div><button className="ia-btn-secondary" type="button" disabled={signingOut} onClick={async () => {setSigningOut(true); await signOut();}}><LogOutIcon size={16}/>{signingOut ? 'Saliendo…' : 'Cerrar sesión'}</button></div></header>
      <main id="admin-content" className="ia-admin-content" tabIndex={-1} ref={main}><Outlet/></main>
      <footer className="ia-admin-footer"><SettingsIcon size={15}/> InterAula · Administración y revisión independiente</footer>
    </div>
  </div>;
}
