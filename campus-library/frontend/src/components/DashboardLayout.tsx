import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  FileText,
  FolderKanban,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Settings,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ConfirmDialog } from './ConfirmDialog';
import { ThemeToggle } from './ThemeToggle';
import { useToast } from './Toast';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    title: 'Overview',
    items: [{ label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Documents',
    items: [
      { label: 'Upload Documents', to: '/upload', icon: Upload },
      { label: 'All Documents', to: '/documents', icon: FileText },
      { label: 'Document Categories', to: '/categories', icon: FolderKanban },
      { label: 'Conversion Tools', to: '/tools', icon: Wrench },
    ],
  },
  {
    title: 'Academic Structure',
    items: [
      { label: 'Departments', to: '/departments', icon: Building2 },
      { label: 'Academic Years', to: '/academic-years', icon: CalendarDays },
      { label: 'Semesters', to: '/semesters', icon: Layers },
      { label: 'Subjects', to: '/subjects', icon: BookOpen },
    ],
  },
  {
    title: 'Telegram & Analytics',
    items: [
      { label: 'Message Box', to: '/messages', icon: Mail },
      { label: 'Channel Management', to: '/telegram-channel', icon: Send },
      { label: 'Student Activity', to: '/student-activity', icon: Activity },
      { label: 'Download Statistics', to: '/download-stats', icon: BarChart3 },
    ],
  },
  {
    title: 'System',
    items: [{ label: 'Settings', to: '/settings', icon: Settings }],
  },
];

const routeTitles: Record<string, string> = {
  '/dashboard': 'Dashboard Overview',
  '/upload': 'Upload Documents',
  '/documents': 'All Documents',
  '/categories': 'Document Categories',
  '/tools': 'Conversion Tools (SmoothConvert)',
  '/departments': 'Departments',
  '/academic-years': 'Academic Years',
  '/semesters': 'Semesters',
  '/subjects': 'Subjects',
  '/messages': 'Admin Message Box',
  '/telegram-channel': 'Telegram Channel Management',
  '/student-activity': 'Student Activity',
  '/download-stats': 'Download Statistics',
  '/settings': 'Settings',
};

export function DashboardLayout() {
  const { admin, signOut } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const pageTitle = routeTitles[location.pathname] || 'Campus Library Admin';

  const handleSignOut = async () => {
    setConfirmSignOut(false);
    await signOut();
    showToast('Signed out from Campus Library Admin.', 'info');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-slate-900">Campus Library</p>
            <p className="text-[11px] font-medium text-slate-500">Admin Portal</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 lg:hidden"
          aria-label="Close sidebar"
          title="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setDesktopSidebarOpen(false)}
          className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          aria-label="Close sidebar"
          title="Close sidebar"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.title}>
            <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-blue-50 text-blue-700'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="mb-3 rounded-xl bg-slate-50 px-3 py-2.5 border border-slate-200/70">
          <p className="text-xs font-semibold text-slate-900 truncate">
            {admin?.fullName || 'Administrator'}
          </p>
          <p className="text-[11px] text-slate-500 truncate">{admin?.email}</p>
          <span className="mt-1.5 inline-block rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700">
            {admin?.role?.replace('_', ' ') || 'admin'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setConfirmSignOut(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-red-600 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block lg:shrink-0 lg:sticky lg:top-0 lg:h-screen transition-all duration-200 overflow-hidden ${
          desktopSidebarOpen ? 'lg:w-64' : 'lg:w-0'
        }`}
      >
        <div className="w-64 h-full">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-[85vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 sm:px-6 backdrop-blur-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open sidebar"
              title="Open sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
            {!desktopSidebarOpen && (
              <button
                type="button"
                onClick={() => setDesktopSidebarOpen(true)}
                className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-2xs transition-colors"
                aria-label="Open sidebar"
                title="Open sidebar"
              >
                <PanelLeftOpen className="h-4 w-4 text-blue-600" />
                <span>Open Menu</span>
              </button>
            )}
            <h1 className="text-lg font-semibold text-slate-900 truncate">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
              Academic Repository
            </span>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <ConfirmDialog
        open={confirmSignOut}
        title="Sign out of Admin Portal?"
        description="You will need to authenticate again with your Supabase administrator credentials to access Campus Library."
        confirmLabel="Sign Out"
        variant="danger"
        onConfirm={handleSignOut}
        onCancel={() => setConfirmSignOut(false)}
      />
    </div>
  );
}
