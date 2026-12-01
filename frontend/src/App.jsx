import React, { useEffect, useState } from 'react';
import api from './api/client';

import Navbar from './components/Navbar';
import HomePage from './components/HomePage';
import AuthForm from './components/AuthForm';
import UserDashboard from './components/UserDashboard';
import HealthLogger from './components/HealthLogger';
import TrendsView from './components/TrendsView';
import AiChatbot from './components/AiChatbot';
import DoctorConsult from './components/DoctorConsult';
import DoctorPortal from './components/DoctorPortal';
import AdminPortal from './components/AdminPortal';
import PrivacyControls from './components/PrivacyControls';

export default function App() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('home');
  const [checkingSession, setCheckingSession] = useState(true);

  const defaultTabForRole = (role) => {
    if (role === 'admin') return 'admin-portal';
    if (role === 'doctor') return 'doctor-portal';
    return 'dashboard';
  };

  useEffect(() => {
    const token = localStorage.getItem('wellness_token');

    if (!token) {
      setCheckingSession(false);
      return;
    }

    api
      .get('/auth/me')
      .then((res) => {
        setUser(res.data);
        setActiveTab(defaultTabForRole(res.data.role));
      })
      .catch(() => {
        localStorage.removeItem('wellness_token');
      })
      .finally(() => setCheckingSession(false));
  }, []);

  const handleAuthSuccess = (loggedInUser) => {
    setUser(loggedInUser);
    setActiveTab(defaultTabForRole(loggedInUser.role));
  };

  const handleLogout = () => {
    localStorage.removeItem('wellness_token');
    setUser(null);
    setActiveTab('home');
  };

  if (checkingSession) {
    return (
      <div className="loading-screen">
        <div className="loading-logo">♡</div>
        <h2>HealthBook</h2>
        <p>Preparing your wellness workspace...</p>
      </div>
    );
  }

  const getSectionTheme = () => {
    if (!user && activeTab === 'home') return 'theme-midnight-slate';
    if (!user && activeTab === 'auth') return 'theme-navy-mint';
    if (activeTab === 'ai-chat' || activeTab === 'public-chat') return 'theme-deep-ocean';
    if (activeTab === 'trends') return 'theme-ocean-nordic';
    return 'theme-nordic-light';
  };

  return (
    <div className={`app-container ${user ? 'v6-workspace-shell' : 'v6-public-shell'} ${getSectionTheme()}`}>
      <Navbar
        user={user}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLogout={handleLogout}
      />

      <main className={user ? 'v6-workspace-main' : 'v6-public-main'}>
        {!user && activeTab === 'home' && (
          <HomePage setActiveTab={setActiveTab} />
        )}

        {!user && activeTab === 'public-chat' && (
          <AiChatbot user={null} setActiveTab={setActiveTab} />
        )}

        {!user && activeTab === 'auth' && (
          <AuthForm
            onAuthSuccess={handleAuthSuccess}
            setActiveTab={setActiveTab}
          />
        )}

        {user && activeTab === 'dashboard' && (
          <UserDashboard user={user} setActiveTab={setActiveTab} />
        )}

        {user && activeTab === 'logger' && <HealthLogger />}

        {user && activeTab === 'trends' && <TrendsView />}

        {user && activeTab === 'ai-chat' && (
          <AiChatbot user={user} setActiveTab={setActiveTab} />
        )}

        {user && activeTab === 'doctor-consult' && <DoctorConsult />}

        {user && activeTab === 'doctor-portal' && <DoctorPortal />}

        {user && activeTab === 'admin-portal' && <AdminPortal />}

        {user && activeTab === 'privacy' && (
          <PrivacyControls user={user} onLogout={handleLogout} />
        )}
      </main>
    </div>
  );
}
