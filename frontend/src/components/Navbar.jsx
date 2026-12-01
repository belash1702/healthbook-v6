import React, { useState } from 'react';
import BrandLogo from './BrandLogo';

export default function Navbar({ user, activeTab, setActiveTab, onLogout }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const userTabs = [
    { id: 'dashboard', label: 'Dashboard', icon: '⊞' },
    { id: 'logger', label: 'My Health', icon: '♡' },
    { id: 'doctor-consult', label: 'Consultations', icon: '📅' },
    { id: 'ai-chat', label: 'AI Assistant', icon: '🤖' },
    { id: 'trends', label: 'Health Analytics', icon: '📊' },
    { id: 'privacy', label: 'Settings & Privacy', icon: '⚙' }
  ];

  const doctorTabs = [
    { id: 'doctor-portal', label: 'Doctor Dashboard', icon: '⊞' },
    { id: 'privacy', label: 'Account Settings', icon: '⚙' }
  ];

  const adminTabs = [
    { id: 'admin-portal', label: 'Admin Dashboard', icon: '🛡️' }
  ];

  // Guest / Landing / Auth Top Navigation Bar
  if (!user) {
    const isLightGuestPage = activeTab === 'auth';
    return (
      <header className={`navbar v6-guest-navbar ${isLightGuestPage ? 'is-light' : 'is-dark'}`}>
        <BrandLogo
          compact
          darkText={isLightGuestPage}
          onClick={() => setActiveTab('home')}
        />

        <nav className="nav-links">
          <button
            type="button"
            className={`nav-btn ${activeTab === 'home' ? 'active' : ''}`}
            onClick={() => setActiveTab('home')}
          >
            Home
          </button>

          <button
            type="button"
            className="nav-btn"
            onClick={() => {
              setActiveTab('home');
              setTimeout(() => {
                document.getElementById('features-section')?.scrollIntoView({ behavior: 'smooth' });
              }, 80);
            }}
          >
            Features
          </button>

          <button
            type="button"
            className={`nav-btn ${activeTab === 'public-chat' ? 'active' : ''}`}
            onClick={() => setActiveTab('public-chat')}
          >
            AI Assistant
          </button>
        </nav>

        <div className="v6-guest-actions">
          <button
            type="button"
            className={`v6-nav-login-btn ${activeTab === 'auth' ? 'active' : ''}`}
            onClick={() => setActiveTab('auth')}
          >
            Login
          </button>
          <button
            type="button"
            className="v6-nav-cta-btn"
            onClick={() => setActiveTab('auth')}
          >
            Get Started
          </button>
        </div>
      </header>
    );
  }

  // Logged-in Workspace: Left Deep-Navy Sidebar + Top Utility Bar
  const tabs =
    user.role === 'admin'
      ? adminTabs
      : user.role === 'doctor'
        ? doctorTabs
        : userTabs;

  const homeTab =
    user.role === 'admin'
      ? 'admin-portal'
      : user.role === 'doctor'
        ? 'doctor-portal'
        : 'dashboard';

  const initials = (user.full_name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join('');

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  const handleNavClick = (tabId) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <>
      <aside className={`v6-sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="v6-sidebar-top">
          <BrandLogo compact onClick={() => handleNavClick(homeTab)} />
          <button
            type="button"
            className="v6-sidebar-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
          >
            ✕
          </button>
        </div>

        <nav className="v6-sidebar-nav" aria-label="Workspace navigation">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`v6-sidebar-item ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => handleNavClick(tab.id)}
            >
              <span className="v6-sidebar-icon">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>

        <div className="v6-sidebar-footer">
          <div className="v6-sidebar-pro-card">
            <div className="v6-pro-badge">✦</div>
            <strong>
              {user.role === 'doctor'
                ? 'Verified Care Portal'
                : user.role === 'admin'
                  ? 'System Governance'
                  : 'HealthBook Care'}
            </strong>
            <small>
              {user.role === 'doctor'
                ? 'Manage patient consultations & payments'
                : user.role === 'admin'
                  ? 'Verify clinical credentials safely'
                  : 'Sync daily logs with AI & doctors'}
            </small>
            {user.role === 'user' && (
              <button
                type="button"
                className="v6-pro-btn"
                onClick={() => handleNavClick('doctor-consult')}
              >
                Consult a Doctor
              </button>
            )}
          </div>

          <button
            type="button"
            className="v6-sidebar-logout"
            onClick={onLogout}
          >
            <span>⎋</span> Sign Out
          </button>
        </div>
      </aside>

      {mobileMenuOpen && (
        <div
          className="v6-sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <header className="v6-topbar">
        <div className="v6-topbar-left">
          <button
            type="button"
            className="v6-hamburger"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
          >
            ☰
          </button>
          <div className="v6-topbar-breadcrumb">
            <span className="v6-topbar-pill">
              {user.role === 'doctor'
                ? 'Doctor Workspace'
                : user.role === 'admin'
                  ? 'Admin Control'
                  : 'Patient Workspace'}
            </span>
          </div>
        </div>

        <div className="v6-topbar-right">
          <span className="v6-date-chip">📅 {todayFormatted}</span>
          <div className="v6-user-chip">
            <span className="v6-avatar">{initials}</span>
            <div className="v6-user-meta">
              <strong>{user.full_name}</strong>
              <small>{user.role}</small>
            </div>
          </div>
        </div>
      </header>
    </>
  );
}
