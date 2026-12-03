import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './components/Toast';
import { DashboardLayout } from './components/DashboardLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { UploadDocumentsPage } from './pages/UploadDocumentsPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { DepartmentsPage } from './pages/DepartmentsPage';
import { AcademicYearsPage } from './pages/AcademicYearsPage';
import { SemestersPage } from './pages/SemestersPage';
import { SubjectsPage } from './pages/SubjectsPage';
import { DocumentCategoriesPage } from './pages/DocumentCategoriesPage';
import { TelegramChannelPage } from './pages/TelegramChannelPage';
import { StudentActivityPage } from './pages/StudentActivityPage';
import { DownloadStatsPage } from './pages/DownloadStatsPage';
import { SettingsPage } from './pages/SettingsPage';
import { MessagesPage } from './pages/MessagesPage';
import { ConversionToolsPage } from './pages/ConversionToolsPage';

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { admin, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-600">Verifying administrator session...</p>
        </div>
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/"
                element={
                  <RequireAdmin>
                    <DashboardLayout />
                  </RequireAdmin>
                }
              >
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="upload" element={<UploadDocumentsPage />} />
                <Route path="documents" element={<DocumentsPage />} />
                <Route path="categories" element={<DocumentCategoriesPage />} />
                <Route path="tools" element={<ConversionToolsPage />} />
                <Route path="departments" element={<DepartmentsPage />} />
                <Route path="academic-years" element={<AcademicYearsPage />} />
                <Route path="semesters" element={<SemestersPage />} />
                <Route path="subjects" element={<SubjectsPage />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="telegram-channel" element={<TelegramChannelPage />} />
                <Route path="student-activity" element={<StudentActivityPage />} />
                <Route path="download-stats" element={<DownloadStatsPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
