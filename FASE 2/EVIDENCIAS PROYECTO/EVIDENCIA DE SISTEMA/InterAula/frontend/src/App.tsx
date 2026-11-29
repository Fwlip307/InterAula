import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CalmModeProvider } from './context/CalmModeContext';
import AppRouter from './router/AppRouter';
import {WorkspaceAccessProvider} from './context/WorkspaceAccessContext';

export default function App() {
  return (
    <BrowserRouter>
      <CalmModeProvider>
        <AuthProvider>
          <WorkspaceAccessProvider><AppRouter /></WorkspaceAccessProvider>
        </AuthProvider>
      </CalmModeProvider>
    </BrowserRouter>
  );
}
