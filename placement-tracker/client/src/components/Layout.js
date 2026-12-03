

import React, { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationProvider';
import NotificationBell from './NotificationBell';
import NAACReportModal from './NAACReportModal';
import { API_BASE_URL } from '../utils/runtimeConfig';

const getAvatarUrl = (img) => {
  if (!img) return null;
  if (img.startsWith('http://') || img.startsWith('https://') || img.startsWith('data:')) return img;
  const base = API_BASE_URL || '';
  return `${base}${img.startsWith('/') ? '' : '/'}${img}`;
};

const mainNav = [
  { to: '/', icon: 'bi-speedometer2', label: 'Dashboard', end: true },
  { to: '/drives', icon: 'bi-clipboard-check-fill', label: 'Campus Drives' },
  { to: '/copilot', icon: 'bi-cpu-fill', label: 'AI Placement Copilot' },
  { to: '/prep', icon: 'bi-journal-code', label: 'Company Prep Hub' },
  { to: '/students', icon: 'bi-people-fill', label: 'Students' },
  { to: '/companies', icon: 'bi-building-fill', label: 'Companies' },
  { to: '/placements', icon: 'bi-briefcase-fill', label: 'Placements' },
  { to: '/analytics', icon: 'bi-bar-chart-fill', label: 'Analytics' },
  { to: '/interviews', icon: 'bi-chat-quote-fill', label: 'Experiences' },
  { to: '/calendar', icon: 'bi-calendar-event-fill', label: 'Drive Calendar' },
  { to: '/contact', icon: 'bi-telephone-fill', label: 'Contact & Info' },
];

const adminNav = [
  { to: '/students/add', icon: 'bi-person-plus-fill', label: 'Add Student' },
  { to: '/companies/add', icon: 'bi-building-add', label: 'Add Company' },
  { to: '/placements/add', icon: 'bi-award-fill', label: 'Add Placement' },
];

export default function Layout() {
  const { user, logout, isAdmin } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { latestShortlistAlert, dismissShortlistAlert } = useNotifications() || {};
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showNAACModal, setShowNAACModal] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const initials = user?.name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U';

  useEffect(() => {
    setAvatarError(false);
  }, [user?.profileImage]);

  // Automatically close mobile menu when path changes
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="layout-root">
      {/* Mobile Topbar */}
      <header className="mobile-topbar">
        <button
          type="button"
          className="mobile-toggle-btn"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle navigation"
        >
          <i className="bi bi-list"></i>
        </button>

        <div className="mobile-brand-wrap" onClick={() => navigate('/')}>
          <img src="/Sayhadri-Logo-02.jpg" alt="Sahyadri logo" className="mobile-brand-logo" />
          <div className="mobile-brand-title">PlaceTrack</div>
        </div>

        <div className="mobile-top-actions">
          <NotificationBell />
          <div
            className="user-avatar"
            title="My Profile"
            onClick={() => navigate('/profile')}
            style={{ width: 34, height: 34, fontSize: '0.8rem', cursor: 'pointer' }}
          >
            {(user?.profileImage && !avatarError) ? (
              <img
                src={getAvatarUrl(user.profileImage)}
                alt="Profile"
                style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
                onError={() => setAvatarError(true)}
              />
            ) : initials}
          </div>
        </div>
      </header>

      {/* Mobile Backdrop Overlay */}
      {mobileOpen && (
        <div
          className="mobile-sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>

        {/* Brand */}
        <div className="sidebar-brand">
          <div className="logo-wrap">
            <div
              className="logo-icon"
              onClick={() => setCollapsed(!collapsed)} // ← toggle on logo click
              style={{ cursor: 'pointer', flexShrink: 0 }}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <img src="/Sayhadri-Logo-02.jpg" alt="Sahyadri College logo" style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 8, background: '#fff', padding: 2 }} />
            </div>
            {!collapsed && (
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="brand-name">PlaceTrack</div>
                <div className="brand-sub">Placement Portal</div>
              </div>
            )}
            <button
              type="button"
              className="mobile-close-sidebar-btn"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
            >
              <i className="bi bi-x-lg"></i>
            </button>
          </div>
        </div>

        {/* Nav */}
        <nav className="sidebar-nav">
          {!collapsed && <div className="nav-section-label">Main Menu</div>}
          {mainNav.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={item.label}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `nav-item-custom ${isActive ? 'active' : ''}`}
            >
              <i className={`bi ${item.icon} nav-icon`}></i>
              {!collapsed && <span>{item.label}</span>}
            </NavLink>
          ))}

          {isAdmin && (
            <>
              {!collapsed && <div className="nav-section-label" style={{ marginTop: '0.5rem' }}>Admin</div>}
              {adminNav.map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) => `nav-item-custom ${isActive ? 'active' : ''}`}
                >
                  <i className={`bi ${item.icon} nav-icon`}></i>
                  {!collapsed && <span>{item.label}</span>}
                </NavLink>
              ))}
            </>
          )}

          {!collapsed && (
            <div style={{ padding: '0.6rem 1.25rem 0.2rem' }}>
              <button
                type="button"
                className="btn btn-sm w-100 d-flex align-items-center justify-content-center gap-2"
                style={{
                  background: 'rgba(159, 230, 190, 0.15)',
                  color: '#9fe6be',
                  border: '1px solid rgba(159, 230, 190, 0.25)',
                  fontSize: '0.8rem',
                  borderRadius: 8,
                  padding: '6px 10px',
                }}
                onClick={() => { setShowNAACModal(true); setMobileOpen(false); }}
              >
                <i className="bi bi-file-earmark-check-fill"></i>
                <span>NAAC Audit PDF</span>
              </button>
            </div>
          )}

          {!collapsed && <div className="nav-section-label" style={{ marginTop: '0.5rem' }}>Account</div>}
          <NavLink
            to="/profile"
            title="My Profile"
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) => `nav-item-custom ${isActive ? 'active' : ''}`}
          >
            <i className="bi bi-person-circle nav-icon"></i>
            {!collapsed && <span>My Profile</span>}
          </NavLink>
        </nav>

        {/* Footer */}
        <div className="sidebar-footer">

          {/* Dark mode toggle — hide label when collapsed */}
          <button
            onClick={toggleTheme}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            style={{
              width: '100%',
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 8,
              padding: '8px 12px',
              color: '#94a3b8',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'flex-start',
              gap: 8,
              fontSize: '0.82rem',
              fontWeight: 600,
              marginBottom: 10,
              transition: 'all 0.2s',
            }}
            onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
            onMouseOut={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
          >
            {isDark ? (
              <Sun size={17} strokeWidth={2} style={{ color: '#fbbf24', flexShrink: 0 }} />
            ) : (
              <Moon size={17} strokeWidth={2} style={{ color: '#94a3b8', flexShrink: 0 }} />
            )}
            {!collapsed && (
              <>
                <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                <div style={{
                  marginLeft: 'auto', width: 36, height: 20,
                  borderRadius: 10, background: isDark ? '#1a56db' : '#334155',
                  position: 'relative', transition: 'background 0.3s', flexShrink: 0,
                }}>
                  <div style={{
                    position: 'absolute', top: 3,
                    left: isDark ? 18 : 3,
                    width: 14, height: 14, borderRadius: '50%',
                    background: '#fff', transition: 'left 0.3s',
                  }} />
                </div>
              </>
            )}
          </button>

          {/* User chip */}
          <div className="user-chip">
            <div
              className="user-avatar"
              title="View Profile"
              onClick={() => { setMobileOpen(false); navigate('/profile'); }}
              style={{ cursor: 'pointer' }}
            >
              {(user?.profileImage && !avatarError) ? (
                <img
                  src={getAvatarUrl(user.profileImage)}
                  alt="Profile"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
                  onError={() => setAvatarError(true)}
                />
              ) : initials}
            </div>

            {!collapsed && (
              <div style={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
                <div className="user-role" style={{ textTransform: 'capitalize', fontWeight: 700 }}>
                  {user?.isStudent ? 'Student' : user?.role}
                </div>
              </div>
            )}

            {!collapsed && <NotificationBell />}

            <button
              className="logout-btn"
              title="Logout"
              onClick={() => { setMobileOpen(false); logout(); navigate('/login'); }}
            >
              <i className="bi bi-box-arrow-right"></i>
            </button>
          </div>
        </div>
      </aside>

      <main className={`main-content ${collapsed ? 'collapsed' : ''}`}>
        {latestShortlistAlert && (
          <div
            className="mb-3 p-3 rounded-3 d-flex flex-wrap align-items-center justify-content-between gap-2 shadow-sm"
            style={{
              background: 'linear-gradient(135deg, #153f28 0%, #1f5c3a 100%)',
              color: '#fff',
              border: '1px solid rgba(159, 230, 190, 0.4)',
            }}
          >
            <div className="d-flex align-items-center gap-3">
              <div style={{
                width: 38, height: 38, borderRadius: 10, background: 'rgba(159, 230, 190, 0.2)',
                color: '#9fe6be', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem', flexShrink: 0,
              }}>
                <i className="bi bi-broadcast"></i>
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#9fe6be' }}>
                  LIVE SHORTLIST PUSH — {latestShortlistAlert.companyName}
                </div>
                <div style={{ fontSize: '0.84rem' }}>
                  {latestShortlistAlert.message}
                </div>
              </div>
            </div>
            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                className="btn btn-sm btn-light fw-semibold"
                onClick={() => {
                  navigate('/drives');
                  dismissShortlistAlert();
                }}
              >
                View Drives
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-light"
                onClick={dismissShortlistAlert}
                aria-label="Dismiss shortlist alert"
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>
          </div>
        )}
        <Outlet />
      </main>

      <NAACReportModal
        show={showNAACModal}
        onClose={() => setShowNAACModal(false)}
      />
    </div>
  );
}