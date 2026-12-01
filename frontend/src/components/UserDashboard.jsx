import React, { useEffect, useMemo, useState } from 'react';
import api from '../api/client';

export default function UserDashboard({ user, setActiveTab }) {
  const [trends, setTrends] = useState(null);
  const [chartWindow, setChartWindow] = useState(7);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    api.get('/health/trends')
      .then((res) => {
        if (active) setTrends(res.data);
      })
      .catch(() => {
        if (active) setError('Could not load your health summary. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const summary = trends?.weekly_summary;
  const targets = trends?.targets || {
    target_steps: 8000,
    target_sleep_hours: 7,
    target_water_liters: 2.5
  };
  const daily = Array.isArray(trends?.daily) ? trends.daily : [];
  const windowDays = useMemo(() => daily.slice(-chartWindow), [daily, chartWindow]);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good Morning' :
    hour < 17 ? 'Good Afternoon' : 'Good Evening';

  const formatNumber = (value, digits = 1) => {
    const number = Number(value);
    return Number.isFinite(number) ? number.toFixed(digits) : '—';
  };

  const handle3DTilt = (event) => {
    const card = event.currentTarget;
    const rect = card.getBoundingRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `translateY(-5px) perspective(900px) rotateX(${-y * 5}deg) rotateY(${x * 5}deg)`;
  };

  const reset3DTilt = (event) => {
    event.currentTarget.style.transform = 'translateY(-2px) perspective(900px) rotateX(0deg) rotateY(0deg)';
  };

  const kpi3DStyle = {
    transform: 'translateY(-2px)',
    border: '1px solid rgba(148, 163, 184, 0.18)',
    boxShadow: '0 14px 28px rgba(15, 23, 42, 0.10), 0 3px 8px rgba(15, 23, 42, 0.06)',
    transition: 'transform 180ms ease, box-shadow 180ms ease'
  };

  // Compute weekly goal completion percentage for the Mint Trophy Card
  const goalCompletionPct = useMemo(() => {
    const recent = daily.slice(-7);
    if (!recent.length) return 0;
    let met = 0;
    let total = recent.length * 3;
    recent.forEach((d) => {
      if (Number(d.steps) >= Number(targets.target_steps)) met++;
      if (Number(d.sleep_hours) >= Number(targets.target_sleep_hours)) met++;
      if (Number(d.water_liters) >= Number(targets.target_water_liters)) met++;
    });
    return Math.round((met / total) * 100);
  }, [daily, targets]);

  const metrics = [
    {
      icon: '⚖️',
      label: 'Latest BMI',
      value: summary ? formatNumber(summary.latest_bmi) : '—',
      unit: 'kg/m²',
      badge: summary ? `Avg ${formatNumber(summary.avg_weight_kg)} kg` : 'No logs yet',
      badgeTone: 'neutral',
      color: 'coral'
    },
    {
      icon: '👟',
      label: 'Average Steps',
      value: summary ? Number(summary.avg_steps || 0).toLocaleString() : '—',
      unit: 'steps',
      badge: summary && Number(summary.avg_steps) >= Number(targets.target_steps) ? '↑ Target Met' : `Goal ${Number(targets.target_steps).toLocaleString()}`,
      badgeTone: summary && Number(summary.avg_steps) >= Number(targets.target_steps) ? 'positive' : 'teal',
      color: 'cyan'
    },
    {
      icon: '🌙',
      label: 'Average Sleep',
      value: summary ? `${formatNumber(summary.avg_sleep_hours)}h` : '—',
      unit: 'sleep',
      badge: summary && Number(summary.avg_sleep_hours) >= Number(targets.target_sleep_hours) ? '↑ On Track' : `Goal ${targets.target_sleep_hours}h`,
      badgeTone: summary && Number(summary.avg_sleep_hours) >= Number(targets.target_sleep_hours) ? 'positive' : 'indigo',
      color: 'indigo'
    },
    {
      icon: '💧',
      label: 'Average Water',
      value: summary ? `${formatNumber(summary.avg_water_liters)} L` : '—',
      unit: '/ day',
      badge: summary && Number(summary.avg_water_liters) >= Number(targets.target_water_liters) ? '↑ Hydrated' : `Goal ${targets.target_water_liters}L`,
      badgeTone: summary && Number(summary.avg_water_liters) >= Number(targets.target_water_liters) ? 'positive' : 'teal',
      color: 'teal'
    }
  ];

  // Build smooth SVG curve coordinates for Steps (normalized %) & Sleep (normalized %)
  const chartGeometry = useMemo(() => {
    if (!windowDays.length) return null;
    const width = 560;
    const height = 165;
    const padX = 24;
    const padY = 20;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;

    const maxSteps = Math.max(Number(targets.target_steps) * 1.25, ...windowDays.map((d) => Number(d.steps || 0)), 1);
    const maxSleep = Math.max(Number(targets.target_sleep_hours) * 1.35, ...windowDays.map((d) => Number(d.sleep_hours || 0)), 1);

    const stepPts = windowDays.map((d, i) => {
      const x = windowDays.length === 1 ? width / 2 : padX + (i / (windowDays.length - 1)) * usableW;
      const ratio = Math.min(1, Math.max(0, (Number(d.steps) || 0) / maxSteps));
      const y = height - padY - ratio * usableH;
      return { x, y, val: Number(d.steps || 0), date: String(d.log_date || '').slice(5) };
    });

    const sleepPts = windowDays.map((d, i) => {
      const x = windowDays.length === 1 ? width / 2 : padX + (i / (windowDays.length - 1)) * usableW;
      const ratio = Math.min(1, Math.max(0, (Number(d.sleep_hours) || 0) / maxSleep));
      const y = height - padY - ratio * usableH;
      return { x, y, val: Number(d.sleep_hours || 0), date: String(d.log_date || '').slice(5) };
    });

    const toSmoothPath = (pts) => {
      if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
      return pts.reduce((acc, pt, idx, arr) => {
        if (idx === 0) return `M ${pt.x} ${pt.y}`;
        const prev = arr[idx - 1];
        const cx = (prev.x + pt.x) / 2;
        return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
      }, '');
    };

    const stepsPath = toSmoothPath(stepPts);
    const sleepPath = toSmoothPath(sleepPts);
    const stepsArea = `${stepsPath} L ${stepPts[stepPts.length - 1].x} ${height - padY} L ${stepPts[0].x} ${height - padY} Z`;

    return { width, height, padY, stepPts, sleepPts, stepsPath, sleepPath, stepsArea };
  }, [windowDays, targets]);

  const quickActions = [
    {
      icon: '✚',
      title: 'Log Daily Health',
      description: 'Record weight, steps, sleep & water',
      tab: 'logger',
      color: 'teal'
    },
    {
      icon: '📊',
      title: 'Health Analytics',
      description: 'Inspect target fulfillment rings',
      tab: 'trends',
      color: 'cyan'
    },
    {
      icon: '🤖',
      title: 'Ask AI Assistant',
      description: 'Real-time wellness recommendations',
      tab: 'ai-chat',
      color: 'indigo'
    },
    {
      icon: '🩺',
      title: 'Consult a Doctor',
      description: 'Book verified specialists & 1-to-1 chat',
      tab: 'doctor-consult',
      color: 'mint'
    }
  ];

  if (loading) {
    return (
      <div className="user-dashboard-loading">
        <div className="dashboard-spinner" />
        <h3>Preparing your HealthBook...</h3>
        <p>Loading your wellness summary.</p>
      </div>
    );
  }

  return (
    <div className="v6-dashboard">
      {/* Greeting Banner */}
      <div className="v6-dash-header">
        <div>
          <h1>
            {greeting}, {user?.full_name?.split(' ')[0] || 'there'}! <span>👋</span>
          </h1>
          <p>
            Let&apos;s take a look at your health today · Goal:{' '}
            <strong>{user?.wellness_goal || 'Balanced daily habits'}</strong>
          </p>
        </div>

        <button
          type="button"
          className="v6-btn-gradient v6-dash-log-btn"
          onClick={() => setActiveTab('logger')}
        >
          + Log Today&apos;s Health
        </button>
      </div>

      {error && (
        <div className="alert alert-error dashboard-alert">
          {error}
        </div>
      )}

      {/* 4 KPI Summary Cards (Matching Reference Screenshot Top Row) */}
      <div className="v6-kpi-grid">
        {metrics.map((metric) => (
          <article
            className="v6-kpi-card"
            key={metric.label}
            style={kpi3DStyle}
            onMouseMove={handle3DTilt}
            onMouseLeave={reset3DTilt}
          >
            <div className={`v6-kpi-icon ${metric.color}`}>
              {metric.icon}
            </div>
            <div className="v6-kpi-body">
              <div className="v6-kpi-value-row">
                <strong>{metric.value}</strong>
                <small>{metric.unit}</small>
              </div>
              <div className="v6-kpi-meta-row">
                <span>{metric.label}</span>
                <em className={`v6-kpi-pill ${metric.badgeTone}`}>{metric.badge}</em>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Main Analytical Row: Smooth Dual-Line Chart + Mint Trophy Achievement Card */}
      <div className="v6-dash-main-grid">
        <article
          className="v6-card v6-overview-card"
          style={{
            border: '1px solid rgba(148, 163, 184, 0.16)',
            boxShadow: '0 18px 38px rgba(15, 23, 42, 0.11), 0 5px 12px rgba(15, 23, 42, 0.05)',
            transform: 'translateY(-2px)',
            transition: 'transform 180ms ease, box-shadow 180ms ease'
          }}
          onMouseMove={handle3DTilt}
          onMouseLeave={reset3DTilt}
        >
          <div className="v6-card-head">
            <div>
              <h3>Your Health Overview</h3>
              <small>Steps &amp; sleep rhythm across your recent logs</small>
            </div>
            <div className="v6-range-pills">
              {[
                { days: 7, label: '1W' },
                { days: 14, label: '2W' },
                { days: 30, label: '1M' }
              ].map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  className={chartWindow === opt.days ? 'active' : ''}
                  onClick={() => setChartWindow(opt.days)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {chartGeometry ? (
            <>
              <div className="v6-svg-chart-wrap">
                <svg
                  viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                  className="v6-overview-svg"
                  role="img"
                  aria-label="Steps and sleep trend chart"
                >
                  <defs>
                    <linearGradient id="v6StepsFill" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {[0.25, 0.5, 0.75].map((lvl) => (
                    <line
                      key={lvl}
                      x1="20"
                      x2={chartGeometry.width - 20}
                      y1={chartGeometry.height * lvl}
                      y2={chartGeometry.height * lvl}
                      stroke="#E2E8F0"
                      strokeDasharray="4 4"
                    />
                  ))}

                  <path d={chartGeometry.stepsArea} fill="url(#v6StepsFill)" />
                  <path
                    d={chartGeometry.stepsPath}
                    fill="none"
                    stroke="#06B6D4"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <path
                    d={chartGeometry.sleepPath}
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />

                  {chartGeometry.stepPts.map((pt, idx) => (
                    <circle
                      key={`s-${idx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r="4"
                      fill="#FFFFFF"
                      stroke="#06B6D4"
                      strokeWidth="2.5"
                    >
                      <title>{`${pt.date}: ${pt.val.toLocaleString()} steps`}</title>
                    </circle>
                  ))}

                  {chartGeometry.sleepPts.map((pt, idx) => (
                    <circle
                      key={`sl-${idx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r="4"
                      fill="#FFFFFF"
                      stroke="#34D399"
                      strokeWidth="2.5"
                    >
                      <title>{`${pt.date}: ${pt.val} hrs sleep`}</title>
                    </circle>
                  ))}
                </svg>
              </div>

              <div className="v6-chart-legend">
                <span><i className="dot-cyan" /> Daily Steps</span>
                <span><i className="dot-mint" /> Sleep Duration</span>
                <button
                  type="button"
                  className="v6-link-btn"
                  onClick={() => setActiveTab('trends')}
                >
                  Open full analytics →
                </button>
              </div>
            </>
          ) : (
            <div className="dashboard-empty">
              <span>📊</span>
              <h3>Your health curve will appear here</h3>
              <p>Save your first daily health record to visualize your progress.</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setActiveTab('logger')}
              >
                Add first record
              </button>
            </div>
          )}
        </article>

        {/* Mint Gradient Achievement Card (Matching Reference "Well Done!" Card) */}
        <article
          className="v6-achievement-card"
          style={{
            boxShadow: '0 22px 42px rgba(16, 185, 129, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.8)',
            border: '1px solid rgba(255, 255, 255, 0.55)',
            transform: 'translateY(-3px)',
            transition: 'transform 180ms ease, box-shadow 180ms ease'
          }}
          onMouseMove={handle3DTilt}
          onMouseLeave={reset3DTilt}
        >
          <div className="v6-trophy-circle">🏆</div>
          <h3>{goalCompletionPct >= 60 ? 'Well Done!' : 'Keep Going!'}</h3>
          <p>
            {daily.length > 0 ? (
              <>
                You met <strong>{goalCompletionPct}%</strong> of your daily wellness
                targets over your recent logs.
              </>
            ) : (
              <>
                Start logging your daily steps, sleep, and water to unlock weekly
                target milestones.
              </>
            )}
          </p>
          <button
            type="button"
            className="v6-achievement-btn"
            onClick={() => setActiveTab('trends')}
          >
            View Goal Breakdown →
          </button>
        </article>
      </div>

      {/* Quick Action Cards */}
      <div className="dashboard-action-grid">
        {quickActions.map((action) => (
          <button
            type="button"
            className="dashboard-action-card"
            key={action.tab}
            onClick={() => setActiveTab(action.tab)}
            style={{
              border: '1px solid rgba(148, 163, 184, 0.16)',
              boxShadow: '0 12px 24px rgba(15, 23, 42, 0.09), 0 2px 6px rgba(15, 23, 42, 0.05)',
              transform: 'translateY(-2px)',
              transition: 'transform 180ms ease, box-shadow 180ms ease'
            }}
            onMouseMove={handle3DTilt}
            onMouseLeave={reset3DTilt}
          >
            <span className={`action-icon ${action.color}`}>
              {action.icon}
            </span>
            <span className="action-card-text">
              <strong>{action.title}</strong>
              <small>{action.description}</small>
            </span>
            <span className="action-arrow">↗</span>
          </button>
        ))}
      </div>
    </div>
  );
}
