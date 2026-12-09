import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { notificationService } from '../../services/notificationService';
import { NotificationItem } from '../../types/models';
import { BrandLogo } from '../ui/BrandLogo';
import { formatRelativeTime } from '../../utils/itemLogic';
import { FloatingAIAssistant } from '../ai/FloatingAIAssistant';
import { AmbientHorizonCanvas } from '../three/AmbientHorizonCanvas';

interface AppShellProps {
  children: React.ReactNode;
  pageTitle?: string;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const { user, isDemo, logout, loginWithProvider } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const isStaffOrAdmin = user?.role === 'staff' || user?.role === 'admin';

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileOpen(false);
    setNotifOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!user && !isDemo) {
      setNotifications([]);
      return;
    }
    let active = true;
    notificationService.listNotifications().then((list) => {
      if (active) setNotifications(list);
    });
    return () => {
      active = false;
    };
  }, [location.pathname, user?.id, isDemo, user]);

  useEffect(() => {
    const handler = () => setAiOpen(true);
    window.addEventListener('open-campus-ai', handler);
    return () => window.removeEventListener('open-campus-ai', handler);
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    navigate(q ? `/browse?q=${encodeURIComponent(q)}` : '/browse');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/auth');
  };

  const handleSwitchDemoRole = async (role: 'student' | 'staff' | 'admin') => {
    await loginWithProvider('college', role);
    setProfileOpen(false);
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/browse', label: 'Browse Items', icon: Search },
    { to: '/report', label: 'Report Item', icon: PlusCircle },
    { to: '/claims', label: 'My Claims', icon: ClipboardCheck },
    { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
  ];

  const secondaryItems = [
    ...(isStaffOrAdmin ? [{ to: '/admin', label: 'Admin Panel', icon: ShieldCheck }] : []),
    { to: '/settings', label: 'Settings', icon: Settings },
    { to: '/settings?tab=help', label: 'Help & Support', icon: HelpCircle },
  ];

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#0A0F1C] via-[#0D1323] to-[#12182D] border-r border-white/8 text-slate-100 relative overflow-hidden">
      {/* Logo Header + Collapse Toggle */}
      <div
        className={`px-4 pt-5 pb-4 border-b border-white/8 flex items-center ${
          collapsed ? 'justify-center flex-col gap-3' : 'justify-between gap-2'
        }`}
      >
        <Link to="/dashboard" className="block focus:outline-none min-w-0">
          <BrandLogo variant={collapsed ? 'compact-rail' : 'light-header'} showTagline={!collapsed} />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarCollapsed((prev) => !prev)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 border border-transparent hover:border-white/10 transition-colors shrink-0 cursor-pointer"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              title={collapsed ? item.label : undefined}
              className={`group relative flex items-center ${
                collapsed ? 'justify-center px-2.5' : 'justify-between px-3.5'
              } gap-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                active ? 'text-white' : 'text-slate-400 hover:text-white hover:bg-white/6'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active-indicator"
                  transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600/85 to-violet-700/75 border border-[#E2C792]/30 shadow-[0_8px_22px_-8px_rgba(79,70,229,0.65)]"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10 flex items-center gap-3">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                    active ? 'text-[#E2C792]' : ''
                  }`}
                  aria-hidden="true"
                />
                {!collapsed && <span>{item.label}</span>}
              </span>
              {!collapsed && typeof item.badge === 'number' && item.badge > 0 && (
                <span className="relative z-10 px-2 py-0.5 text-xs font-semibold rounded-full bg-white/12 border border-white/15 text-[#E2C792] tabular-nums">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}

        <div className="my-4 border-t border-white/8" />

        {secondaryItems.map((item) => {
          const Icon = item.icon;
          const isHelpTab =
            item.to.includes('tab=help') &&
            location.pathname === '/settings' &&
            location.search.includes('tab=help');
          const isSettingsMain =
            item.to === '/settings' &&
            location.pathname === '/settings' &&
            !location.search.includes('tab=help');
          const active = item.to.startsWith('/settings')
            ? item.to.includes('tab=help')
              ? isHelpTab
              : isSettingsMain
            : location.pathname === item.to;

          return (
            <NavLink
              key={item.to}
              to={item.to}
              title={collapsed ? item.label : undefined}
              className={`group relative flex items-center ${
                collapsed ? 'justify-center px-2.5' : 'px-3.5'
              } gap-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                active ? 'text-white' : 'text-slate-400 hover:text-white hover:bg-white/6'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active-indicator"
                  transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600/85 to-violet-700/75 border border-[#E2C792]/30 shadow-[0_8px_22px_-8px_rgba(79,70,229,0.65)]"
                  aria-hidden="true"
                />
              )}
              <Icon
                className={`relative z-10 w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                  active ? 'text-[#E2C792]' : ''
                }`}
                aria-hidden="true"
              />
              {!collapsed && <span className="relative z-10">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Campus Wireframe Footer */}
      {!collapsed && (
        <div className="px-4 py-4 border-t border-white/8 bg-gradient-to-t from-indigo-950/35 to-transparent">
          <div className="rounded-xl bg-white/[0.03] border border-white/8 p-3 text-center">
            <svg
              viewBox="0 0 180 48"
              className="w-full h-9 mx-auto mb-1.5 opacity-85"
              aria-hidden="true"
            >
              <path
                d="M10 44H170M28 44V26H52V44M52 44V18L90 8L128 18V44M128 44V26H152V44"
                stroke="#818CF8"
                strokeWidth="1.5"
                fill="none"
              />
              <rect
                x="82"
                y="28"
                width="16"
                height="16"
                rx="8"
                stroke="#E2C792"
                strokeWidth="1.5"
                fill="none"
              />
            </svg>
            <p className="text-[11px] font-medium text-slate-300 leading-snug">
              Together for a Connected Campus
            </p>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#07090F] obsidian-grid-bg text-slate-100 flex relative">
      {/* Ambient subtle space particles backdrop */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <AmbientHorizonCanvas density={34} className="opacity-65" />
      </div>

      {/* Desktop Collapsible Sidebar */}
      <motion.aside
        animate={{ width: sidebarCollapsed ? 76 : 260 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="hidden lg:block shrink-0 sticky top-0 h-screen z-30 shadow-[12px_0_40px_-15px_rgba(0,0,0,0.75)]"
      >
        {renderSidebarContent(sidebarCollapsed)}
      </motion.aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 340, damping: 34 }}
              className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="absolute top-4 right-4 z-20 p-2 rounded-lg bg-white/10 text-white hover:bg-white/20"
              >
                <X className="w-5 h-5" />
              </button>
              {renderSidebarContent(false)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-[#080B13]/85 backdrop-blur-xl border-b border-white/8 px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex items-center justify-between gap-4 max-w-7xl mx-auto">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-xl bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10"
              >
                <Menu className="w-5 h-5" />
              </button>

              <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md group">
                <label htmlFor="topbar-search" className="sr-only">
                  Search for lost or found items
                </label>
                <Search
                  className="w-4 h-4 text-slate-400 group-focus-within:text-[#E2C792] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="topbar-search"
                  type="search"
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  placeholder="Search for lost or found items..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl input-obsidian text-sm"
                />
              </form>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              {isDemo && (
                <span
                  className="hidden md:inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-[#E2C792]/12 text-[#E2C792] border border-[#E2C792]/25 whitespace-nowrap"
                  title="Data is stored locally in your browser for demonstration"
                >
                  Demo Mode
                </span>
              )}

              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((prev) => !prev);
                    setProfileOpen(false);
                  }}
                  aria-label={`Notifications (${unreadCount} unread)`}
                  aria-expanded={notifOpen}
                  className="relative p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-200 hover:border-[#E2C792]/40 hover:bg-white/8 transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center tabular-nums shadow-sm">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.16 }}
                      className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl glass-obsidian border border-white/12 shadow-2xl p-4 z-40"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="font-display font-semibold text-sm text-white">
                          Notifications
                        </h3>
                        <Link
                          to="/notifications"
                          className="text-xs font-semibold text-[#E2C792] hover:underline"
                        >
                          View all
                        </Link>
                      </div>
                      {notifications.length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 text-center">
                          No notifications right now.
                        </p>
                      ) : (
                        <ul className="space-y-2 max-h-72 overflow-y-auto">
                          {notifications.slice(0, 4).map((n) => (
                            <li key={n.id}>
                              <Link
                                to={
                                  n.related_item_id ? `/items/${n.related_item_id}` : '/notifications'
                                }
                                onClick={async () => {
                                  if (!n.is_read) await notificationService.markAsRead(n.id);
                                }}
                                className={`block p-2.5 rounded-xl border text-left transition-colors ${
                                  n.is_read
                                    ? 'bg-white/[0.02] border-white/6 hover:bg-white/5'
                                    : 'bg-indigo-500/12 border-indigo-400/25 hover:bg-indigo-500/18'
                                }`}
                              >
                                <div className="text-xs font-semibold text-white">{n.title}</div>
                                <div className="text-xs text-slate-300 mt-0.5 line-clamp-2">
                                  {n.message}
                                </div>
                                <div className="text-[11px] text-slate-400 mt-1">
                                  {formatRelativeTime(n.created_at)}
                                </div>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* User Profile Dropdown or Sign In */}
              {!user ? (
                <Link
                  to="/auth"
                  className="btn-futuristic-primary text-white px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Sign In
                </Link>
              ) : (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen((prev) => !prev);
                      setNotifOpen(false);
                    }}
                    aria-expanded={profileOpen}
                    aria-label="User account menu"
                    className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl bg-white/5 border border-white/10 hover:border-[#E2C792]/40 hover:bg-white/8 transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-700 border border-[#E2C792]/35 text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                      {user?.full_name
                        ? user.full_name
                            .split(' ')
                            .map((p) => p[0])
                            .slice(0, 2)
                            .join('')
                        : 'CL'}
                    </div>
                    <div className="hidden sm:block text-left leading-tight">
                      <div className="text-xs font-semibold text-white max-w-[130px] truncate">
                        {user?.full_name || 'Guest User'}
                      </div>
                      <div className="text-[11px] text-slate-400 capitalize">
                        {user?.role || 'Student'}
                      </div>
                    </div>
                    <ChevronDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  </button>

                  <AnimatePresence>
                    {profileOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.96 }}
                        transition={{ duration: 0.16 }}
                        className="absolute right-0 mt-2 w-64 rounded-2xl glass-obsidian border border-white/12 shadow-2xl p-2 z-40"
                      >
                        <div className="px-3 py-2 border-b border-white/8">
                          <div className="text-xs font-semibold text-white">{user?.full_name}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {user?.department} · Role: {user?.role}
                          </div>
                        </div>

                        <div className="py-1.5">
                          <Link
                            to="/settings"
                            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/8 hover:text-white"
                          >
                            <UserIcon className="w-4 h-4 text-indigo-300" />
                            Profile &amp; Settings
                          </Link>
                          {isStaffOrAdmin && (
                            <Link
                              to="/admin"
                              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/8 hover:text-white"
                            >
                              <ShieldCheck className="w-4 h-4 text-[#E2C792]" />
                              Help-Desk Admin Panel
                            </Link>
                          )}
                        </div>

                        {isDemo && (
                          <div className="px-3 py-2 border-t border-white/8">
                            <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                              Switch Demo Role
                            </div>
                            <div className="grid grid-cols-3 gap-1">
                              {(['student', 'staff', 'admin'] as const).map((role) => (
                                <button
                                  key={role}
                                  type="button"
                                  onClick={() => handleSwitchDemoRole(role)}
                                  className={`px-2 py-1 rounded-md text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                                    user?.role === role
                                      ? 'bg-indigo-600 text-white border border-[#E2C792]/30'
                                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                                  }`}
                                >
                                  {role}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="pt-1 border-t border-white/8">
                          <button
                            type="button"
                            onClick={handleLogout}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <LogOut className="w-4 h-4" />
                            Log out
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Floating AI Assistant Trigger (hidden on /dashboard where dedicated AI card is shown) */}
      {location.pathname !== '/dashboard' && (
        <button
          type="button"
          onClick={() => setAiOpen(true)}
          aria-label="Open Campus AI Assistant"
          className="fixed bottom-5 right-5 z-40 btn-futuristic-primary text-white px-4 py-3 rounded-full flex items-center gap-2 font-display font-semibold text-sm shadow-2xl cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[#E2C792]" aria-hidden="true" />
          <span className="hidden sm:inline">Ask AI Assistant</span>
        </button>
      )}

      <FloatingAIAssistant open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
};
