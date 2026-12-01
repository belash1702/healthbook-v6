import React, { useState } from 'react';
import BrandLogo from './BrandLogo';

export default function HomePage({ setActiveTab }) {
  const [activeTeleTab, setActiveTeleTab] = useState('steps');

  const telemetryViews = {
    steps: {
      topBadge: '7.5 hrs',
      topLabel: 'Sleep Avg',
      mainIcon: '👟',
      mainValue: '8,450',
      mainLabel: 'Daily Steps',
      statusText: 'Your Health is on track!'
    },
    hydration: {
      topBadge: '2.6 L',
      topLabel: 'Water Intake',
      mainIcon: '💧',
      mainValue: '104%',
      mainLabel: 'Hydration Goal',
      statusText: 'Hydration target achieved!'
    },
    bmi: {
      topBadge: '22.4',
      topLabel: 'Healthy BMI',
      mainIcon: '⚖️',
      mainValue: 'Optimal',
      mainLabel: 'Weight Balance',
      statusText: 'Steady weekly progress!'
    }
  };

  const activeData = telemetryViews[activeTeleTab];

  const heroPillars = [
    {
      icon: '✦',
      title: 'AI Health Insights',
      subtitle: 'Real-time streaming wellness guidance'
    },
    {
      icon: '🩺',
      title: 'Doctor Consultation',
      subtitle: 'Verified specialists with 1-to-1 chat'
    },
    {
      icon: '📋',
      title: 'Personalized Plans',
      subtitle: 'Daily steps, sleep & hydration targets'
    },
    {
      icon: '🛡️',
      title: 'Secure & Private',
      subtitle: 'Explicit consent & data ownership'
    }
  ];

  return (
    <div className="v6-landing">
      {/* HERO SECTION (Midnight Slate + Glowing Telemetry Cards) */}
      <section className="v6-hero">
        <div className="v6-hero-glow-orb orb-teal" aria-hidden="true" />
        <div className="v6-hero-glow-orb orb-navy" aria-hidden="true" />
        <div className="v6-hero-grid-overlay" aria-hidden="true" />

        <div className="v6-hero-container">
          <div className="v6-hero-left">
            <div className="v6-hero-pill">
              <span className="v6-pulse-dot" />
              Monitor. Analyze. Improve.
            </div>

            <h1 className="v6-hero-title">
              Your Health,
              <span>Our Priority</span>
            </h1>

            <p className="v6-hero-subtitle">
              HealthBook helps you track your health logs, get personalized AI wellness
              recommendations, and connect with verified doctors — all in one place.
            </p>

            <div className="v6-hero-cta-row">
              <button
                type="button"
                className="v6-btn-gradient"
                onClick={() => setActiveTab('auth')}
              >
                Get Started <span>→</span>
              </button>

              <button
                type="button"
                className="v6-btn-glass"
                onClick={() => setActiveTab('public-chat')}
              >
                <span className="v6-play-circle">▶</span>
                Try AI Assistant
              </button>
            </div>

            <div className="v6-trust-row">
              <div className="v6-avatar-stack" aria-hidden="true">
                <span>👤</span>
                <span>🩺</span>
                <span>✨</span>
              </div>
              <p>
                <strong>Built for preventive care</strong> — your personal health records stay strictly under your consent.
              </p>
            </div>
          </div>

          {/* Right Interactive Glass Telemetry Showcase */}
          <div className="v6-hero-right">
            <div className="v6-telemetry-stage">
              <div className="v6-energy-ring" aria-hidden="true" />

              {/* Floating Top Card: Sleep / Metric Waveform */}
              <div className="v6-glass-widget widget-top">
                <div className="v6-widget-row">
                  <span className="v6-widget-icon mint">♡</span>
                  <div>
                    <strong>{activeData.topBadge}</strong>
                    <small>{activeData.topLabel}</small>
                  </div>
                </div>
                <svg className="v6-sparkline" viewBox="0 0 140 34" preserveAspectRatio="none">
                  <path
                    d="M2,24 Q20,10 38,20 T74,14 T110,18 T138,8"
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              {/* Floating Middle-Left Card: Bar Chart Telemetry */}
              <div className="v6-glass-widget widget-mid">
                <div className="v6-widget-row">
                  <span className="v6-widget-icon cyan">{activeData.mainIcon}</span>
                  <div>
                    <strong>{activeData.mainValue}</strong>
                    <small>{activeData.mainLabel}</small>
                  </div>
                </div>
                <div className="v6-mini-bars" aria-hidden="true">
                  <span style={{ height: '42%' }} />
                  <span style={{ height: '65%' }} />
                  <span style={{ height: '55%' }} />
                  <span style={{ height: '82%' }} />
                  <span style={{ height: '74%' }} />
                  <span style={{ height: '96%' }} className="active" />
                  <span style={{ height: '88%' }} className="active" />
                </div>
              </div>

              {/* Floating Right Status Pill */}
              <div className="v6-glass-widget widget-status">
                <div>
                  <strong>{activeData.statusText}</strong>
                  <small>Daily targets synced with HealthBook</small>
                </div>
                <span className="v6-check-badge">✓</span>
              </div>

              {/* Interactive Switcher Bar inside Telemetry Stage */}
              <div className="v6-telemetry-switcher">
                <button
                  type="button"
                  className={activeTeleTab === 'steps' ? 'active' : ''}
                  onClick={() => setActiveTeleTab('steps')}
                >
                  👟 Steps
                </button>
                <button
                  type="button"
                  className={activeTeleTab === 'hydration' ? 'active' : ''}
                  onClick={() => setActiveTeleTab('hydration')}
                >
                  💧 Hydration
                </button>
                <button
                  type="button"
                  className={activeTeleTab === 'bmi' ? 'active' : ''}
                  onClick={() => setActiveTeleTab('bmi')}
                >
                  ⚖️ BMI & Weight
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom 4-Column Frosted Pillar Dock */}
        <div className="v6-hero-pillars" id="features-section">
          {heroPillars.map((pillar) => (
            <div className="v6-pillar-item" key={pillar.title}>
              <div className="v6-pillar-icon">{pillar.icon}</div>
              <div>
                <strong>{pillar.title}</strong>
                <small>{pillar.subtitle}</small>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* TAKE CONTROL OF YOUR HEALTH TODAY BANNER (Matching bottom-right showcase card) */}
      <section className="v6-cta-banner-wrap">
        <div className="v6-cta-banner">
          <div className="v6-cta-banner-content">
            <h2>Take Control of Your Health Today</h2>
            <p>
              Create your free HealthBook account to track daily wellness logs,
              measure target fulfillment, and consult verified doctors.
            </p>
            <button
              type="button"
              className="v6-btn-gradient"
              onClick={() => setActiveTab('auth')}
            >
              Get Started <span>→</span>
            </button>
          </div>

          <div className="v6-cta-banner-visual" aria-hidden="true">
            <svg viewBox="0 0 360 160" className="v6-ekg-wave">
              <defs>
                <linearGradient id="ekgGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0D9488" stopOpacity="0.1" />
                  <stop offset="50%" stopColor="#34D399" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.2" />
                </linearGradient>
              </defs>
              <path
                d="M0,95 L70,95 L90,95 L108,45 L126,135 L146,25 L166,118 L184,82 L202,95 L360,95"
                fill="none"
                stroke="url(#ekgGlow)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div className="v6-cta-badge-float">
              <span>✚</span> Clinical Wellness & AI Care
            </div>
          </div>
        </div>
      </section>

      {/* DARK SLEEK FOOTER */}
      <footer className="v6-footer">
        <div className="v6-footer-inner">
          <BrandLogo compact onClick={() => setActiveTab('home')} />

          <div className="v6-footer-links">
            <button type="button" onClick={() => setActiveTab('home')}>Home</button>
            <button type="button" onClick={() => setActiveTab('public-chat')}>AI Assistant</button>
            <button type="button" onClick={() => setActiveTab('auth')}>Sign In</button>
            <button type="button" onClick={() => setActiveTab('auth')}>Create Account</button>
          </div>

          <span className="v6-footer-tagline">Better Health. Brighter Life.</span>
        </div>
      </footer>
    </div>
  );
}
