import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import { AppearanceProvider } from '@/lib/Appearance';
import AppLayout from '@/components/AppLayout';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import Register from './pages/Register';


import DashboardBoundary from '@/components/dashboard/DashboardBoundary';
import Dashboard from './pages/Dashboard';
import Rooms from './pages/Rooms';
import Sensors from './pages/Sensors';
import BimViewer from './pages/BimViewer';
import HeatMap from './pages/HeatMap';
import Energy from './pages/Energy';
import Analysis from './pages/Analysis';
import Alerts from './pages/Alerts';
import Documents from './pages/Documents';
import Operations from './pages/Operations';
import { legacyIssuesLocation } from '@/lib/buildingScope';
import DataSettings from './pages/DataSettings';
import BuildingAssistant from './pages/BuildingAssistant';
import TeamAccess from './pages/TeamAccess';
import Teams from './pages/Teams';
import BuildingSchedules from './pages/BuildingSchedules';
import Admin from './pages/Admin';
// Add page imports here

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError?.type === 'user_not_registered') return <UserNotRegisteredError />;

  // Render the main app
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<Navigate to="/login" replace />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardBoundary label="Kommandozentrale"><Dashboard /></DashboardBoundary>} />
          <Route path="/gebaeude" element={<Rooms />} />
          <Route path="/dokumente" element={<Documents />} />
          <Route path="/betrieb/technische-anlagen" element={<Operations mode="assets" />} />
          <Route path="/betrieb/wartungen" element={<Operations mode="maintenance" />} />
          <Route path="/sensorik" element={<Sensors />} />
          <Route path="/bim-viewer" element={<BimViewer />} />
          <Route path="/heat-map" element={<HeatMap />} />
          <Route path="/energie/:medium?" element={<Energy />} />
          <Route path="/analyse" element={<Analysis />} />
          <Route path="/meldungen" element={<Alerts />} />
          <Route path="/issues" element={<LegacyIssues />} />
          <Route path="/daten" element={<DataSettings />} />
          <Route path="/assistent" element={<BuildingAssistant />} />
          <Route path="/teams" element={<Teams />} />
          <Route path="/kalender" element={<BuildingSchedules />} />
          <Route path="/zeitplanung" element={<LegacyCalendar />} />
          <Route path="/rechte" element={<TeamAccess />} />
          <Route path="/verwaltung" element={<Admin />} />
        </Route>
      </Route>

      {/* Add your page Route elements here */}
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function LegacyCalendar() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/kalender', search, hash }} replace />;
}

function LegacyIssues() {
  return <Navigate to={legacyIssuesLocation(useLocation())} replace />;
}

function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <AppearanceProvider>
          <Router>
            <ScrollToTop />
            <AuthenticatedApp />
          </Router>
          <Toaster />
        </AppearanceProvider>
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App

