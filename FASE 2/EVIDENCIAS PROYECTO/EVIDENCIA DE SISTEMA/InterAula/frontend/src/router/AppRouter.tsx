import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';
import ProtectedRoute from '../components/routing/ProtectedRoute';
import PublicOnlyRoute from '../components/routing/PublicOnlyRoute';
import AppLayout from '../components/layout/AppLayout';
import AdminLayout from '../components/layout/AdminLayout';
import WorkspaceRoute from '../components/routing/WorkspaceRoute';
import ClassroomRoute from '../components/routing/ClassroomRoute';
import LegacyManagementRoute from '../components/routing/LegacyManagementRoute';

// Carga diferida (lazy loading) para reducir el tamaño del bundle inicial
const Home = lazy(() => import('../pages/Home'));
const ProductGuide = lazy(() => import('../pages/ProductGuide'));
const Login = lazy(() => import('../pages/auth/Login'));
const Register = lazy(() => import('../pages/auth/Register'));
const ForgotPassword = lazy(() => import('../pages/auth/ForgotPassword'));
const UpdatePassword = lazy(() => import('../pages/auth/UpdatePassword'));
const AuthCallback = lazy(() => import('../pages/auth/AuthCallback'));
const InterestOnboarding=lazy(()=>import('../components/recommendations/InterestOnboarding'));
const Dashboard = lazy(() => import('../pages/Dashboard'));
const Participate = lazy(() => import('../pages/Participate'));
const ProfileView = lazy(() => import('../pages/profile/ProfileView'));
const PublicProfile = lazy(() => import('../pages/profile/PublicProfile'));
const TutoringExplore = lazy(() => import('../pages/tutoring/TutoringExplore'));
const MyTutoring = lazy(() => import('../pages/tutoring/MyTutoring'));
const VirtualClassroom = lazy(() => import('../pages/tutoring/VirtualClassroom'));
const Resources = lazy(() => import('../pages/resources/Resources'));
const Settings = lazy(() => import('../pages/settings/Settings'));
const Forum = lazy(() => import('../pages/forum/Forum'));
const Messages = lazy(() => import('../pages/community/Messages'));
const ProjectsHub = lazy(() => import('../pages/projects/ProjectsHub'));
const AcademicCommunity = lazy(() => import('../pages/AcademicCommunity'));
const SupportCenter=lazy(()=>import('../pages/SupportCenter'));
const LearningSpace = lazy(() => import('../pages/learning/LearningSpace'));
const Administration=lazy(()=>import('../pages/admin/Administration'));
const ProfessorWorkspace=lazy(()=>import('../pages/professor/ProfessorWorkspace'));

function RouteLoadingFallback() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
        gap: '16px',
        color: '#64748b',
      }}
    >
      <div
        style={{
          width: '38px',
          height: '38px',
          border: '3px solid #e2e8f0',
          borderTopColor: '#2563eb',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }}
      />
      <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>Cargando InterAula...</span>
    </div>
  );
}

// Configuración de enrutamiento para InterAula (Sprint 1: Autenticación y Perfiles)
export default function AppRouter() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        {/* Ruta pública principal */}
        <Route path="/" element={<PublicOnlyRoute><Home /></PublicOnlyRoute>} />
        <Route path="/guide" element={<ProductGuide />} />

        {/* Rutas de autenticación dentro del AuthLayout */}
        <Route element={<AuthLayout />}>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <Login />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <Register />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <PublicOnlyRoute>
                <ForgotPassword />
              </PublicOnlyRoute>
            }
          />
          <Route path="/update-password" element={<UpdatePassword />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
        </Route>

        {/* Rutas privadas protegidas dentro de AppLayout con Navbar y Footer */}
        <Route
          element={
            <ProtectedRoute>
              <WorkspaceRoute workspace="student"><InterestOnboarding><AppLayout /></InterestOnboarding></WorkspaceRoute>
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/participate" element={<Participate />} />
          <Route path="/community" element={<AcademicCommunity />} />
          <Route path="/support" element={<SupportCenter/>}/>
          <Route path="/learning-space" element={<LearningSpace />} />
          <Route path="/learning" element={<LearningSpace />} />
          <Route path="/profile" element={<ProfileView />} />
          <Route path="/profile/edit" element={<Navigate to="/profile?edit=true" replace />} />
          <Route path="/verification" element={<Navigate to="/profile?tab=tutoring" replace />} />
          <Route path="/profile/:id" element={<PublicProfile />} />
          <Route path="/users/:id" element={<PublicProfile />} />
          <Route path="/projects" element={<ProjectsHub />} />
          <Route path="/tutoring" element={<TutoringExplore />} />
          <Route path="/my-tutoring" element={<MyTutoring />} />
          <Route path="/tutor" element={<Navigate to="/my-tutoring" replace />} />
          <Route path="/forum" element={<Forum />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/settings" element={<Settings />} />
        </Route>

        <Route path="/admin" element={<ProtectedRoute><WorkspaceRoute workspace="admin"><AdminLayout/></WorkspaceRoute></ProtectedRoute>}>
          <Route index element={<Administration/>}/>
          <Route path="*" element={<Navigate to="/admin" replace/>}/>
        </Route>

        <Route path="/profesor" element={<ProtectedRoute><WorkspaceRoute workspace="professor"><AdminLayout workspace="professor"/></WorkspaceRoute></ProtectedRoute>}>
          <Route index element={<ProfessorWorkspace/>}/>
          <Route path="*" element={<Navigate to="/profesor" replace/>}/>
        </Route>
        <Route path="/admin/:section" element={<ProtectedRoute><LegacyManagementRoute/></ProtectedRoute>}/>

        {/* Aula Virtual de Tutoría (experiencia full-screen dedicada y abierta a invitados) */}
        <Route
          path="/tutoring/room/:sessionId"
          element={<ProtectedRoute><ClassroomRoute><VirtualClassroom /></ClassroomRoute></ProtectedRoute>}
        />

        {/* Fallback para cualquier otra ruta */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
