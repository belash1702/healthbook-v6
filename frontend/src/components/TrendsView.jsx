import { useEffect, useMemo, useState } from 'react';
import api from '../api/client';

export default function TrendsView() {
  const [data, setData] = useState(null);
  const [period, setPeriod] = useState(7);
  const [metric, setMetric] = useState('sleep_hours');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTrends = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get('/health/trends');
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load health trends.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrends();
  }, []);

  const targets = data?.targets || {
    target_steps: 8000,
    target_sleep_hours: 7,
    target_water_liters: 2.5
  };

  const metricOptions = useMemo(() => ({
    sleep_hours: {
      label: 'Sleep Duration',
      unit: 'hours',
      target: Number(targets.target_sleep_hours),
      icon: '😴'
    },
    steps: {
      label: 'Daily Steps',
      unit: 'steps',
      target: Number(targets.target_steps),
      icon: '👣'
    },
    water_liters: {
      label: 'Water Intake',
      unit: 'liters',
      target: Number(targets.target_water_liters),
      icon: '💧'
    },
    weight_kg: {
      label: 'Body Weight',
      unit: 'kg',
      target: null,
      icon: '⚖️'
    },
    bmi: {
      label: 'BMI',
      unit: '',
      target: null,
      icon: '📊'
    }
  }), [targets]);

  const daily = useMemo(() => {
    return (data?.daily || []).slice(-period);
  }, [data, period]);

  const summary = data?.weekly_summary;
  const selectedMetric = metricOptions[metric];

  const targetStats = useMemo(() => {
    if (!daily.length) return null;
    const totalDays = daily.length;

    const sleepMetDays = daily.filter(
      (r) => Number(r.sleep_hours) >= Number(targets.target_sleep_hours)
    ).length;
    const stepsMetDays = daily.filter(
      (r) => Number(r.steps) >= Number(targets.target_steps)
    ).length;
    const waterMetDays = daily.filter(
      (r) => Number(r.water_liters) >= Number(targets.target_water_liters)
    ).length;

    const sleepPct = Math.round((sleepMetDays / totalDays) * 100);
    const stepsPct = Math.round((stepsMetDays / totalDays) * 100);
    const waterPct = Math.round((waterMetDays / totalDays) * 100);
    const overallPct = Math.round((sleepPct + stepsPct + waterPct) / 3);

    return {
      totalDays,
      sleepMetDays,
      stepsMetDays,
      waterMetDays,
      sleepPct,
      stepsPct,
      waterPct,
      overallPct
    };
  }, [daily, targets]);

  const average = (key) => {
    if (!daily.length) return '—';
    return (
      daily.reduce((sum, row) => sum + Number(row[key] || 0), 0) / daily.length
    ).toFixed(key === 'steps' ? 0 : 1);
  };

  const highest = daily.length
    ? Math.max(...daily.map((row) => Number(row[metric] || 0)))
    : 0;

  if (loading) {
    return <div className="hb-panel hb-loading">Loading your health analytics...</div>;
  }

  if (error) {
    return (
      <div className="hb-panel">
        <div className="hb-message hb-error">{error}</div>
        <button className="btn btn-primary" onClick={loadTrends}>Try again</button>
      </div>
    );
  }

  if (!daily.length) {
    return (
      <div className="hb-page">
        <div className="hb-page-heading">
          <div>
            <span className="hb-eyebrow">DEEP OCEAN ANALYTICS</span>
            <h2>Health Analytics</h2>
            <p>Understand your progress through your daily health records.</p>
          </div>
          <div className="hb-heading-icon">📈</div>
        </div>
        <div className="hb-empty hb-panel">
          <span>📊</span>
          <strong>Your analytics will appear here</strong>
          <p>Save some daily health records to see your Health Score ring and target fulfillment.</p>
          <button className="btn btn-primary" onClick={loadTrends}>Refresh</button>
        </div>
      </div>
    );
  }

  // Donut SVG math (Radius 54, Circumference ~339.29)
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const scorePct = targetStats ? targetStats.overallPct : 0;
  const strokeOffset = circumference - (scorePct / 100) * circumference;

  return (
    <div className="hb-page v6-analytics-page">
      <div className="hb-page-heading">
        <div>
          <span className="hb-eyebrow">DEEP OCEAN + NORDIC ANALYTICS</span>
          <h2>Health Analytics &amp; Goal Progress</h2>
          <p>Measure target fulfillment across steps, sleep, and hydration.</p>
        </div>
        <div
          className="hb-heading-icon"
          style={{
            transform: 'translateZ(28px) rotate(-5deg)',
            filter: 'drop-shadow(7px 10px 8px rgba(15, 41, 74, 0.28))',
            textShadow: '3px 5px 0 rgba(15, 41, 74, 0.14)',
            border: '1px solid rgba(255,255,255,0.8)',
            boxShadow: '8px 12px 24px rgba(15,41,74,0.22), inset 3px 3px 5px rgba(255,255,255,0.75), inset -4px -5px 8px rgba(15,41,74,0.08)'
          }}
        >📈</div>
      </div>

      {/* Top Row: Donut Health Score Card (matching reference) + Period Filter */}
      {targetStats && (
        <div className="v6-analytics-top-grid" style={{ perspective: '1200px' }}>
          <div
            className="v6-donut-card"
            style={{
              transform: 'translateZ(20px)',
              boxShadow: '14px 18px 34px rgba(15,41,74,0.18), inset 1px 1px 0 rgba(255,255,255,0.95)',
              border: '1px solid rgba(148,163,184,0.22)'
            }}
          >
            <div className="v6-donut-card-head">
              <h3>Health Score</h3>
              <div className="hb-segment">
                {[7, 14, 30].map((days) => (
                  <button
                    key={days}
                    className={period === days ? 'active' : ''}
                    onClick={() => setPeriod(days)}
                    type="button"
                  >
                    {days}D
                  </button>
                ))}
              </div>
            </div>

            <div className="v6-donut-layout">
              <div className="v6-donut-ring-wrap">
                <svg viewBox="0 0 140 140" className="v6-donut-svg">
                  <defs>
                    <linearGradient id="v6ScoreGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#0F294A" />
                      <stop offset="50%" stopColor="#0D9488" />
                      <stop offset="100%" stopColor="#34D399" />
                    </linearGradient>
                    <filter id="v6RingShadow" x="-30%" y="-30%" width="160%" height="160%">
                      <feDropShadow dx="5" dy="7" stdDeviation="5" floodColor="#0F294A" floodOpacity="0.25" />
                    </filter>
                  </defs>
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="15"
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="url(#v6ScoreGrad)"
                    strokeWidth="15"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeOffset}
                    filter="url(#v6RingShadow)"
                    transform="rotate(-90 70 70)"
                  />
                </svg>
                <div
                  className="v6-donut-center"
                  style={{
                    transform: 'translateZ(22px)',
                    boxShadow: '8px 12px 22px rgba(15,41,74,0.18), inset 3px 3px 6px rgba(255,255,255,0.95)',
                    border: '1px solid rgba(255,255,255,0.9)'
                  }}
                >
                  <strong>{scorePct}%</strong>
                  <small>Health Score</small>
                </div>
              </div>

              <div className="v6-donut-breakdown">
                <div className="v6-breakdown-row">
                  <span className="v6-dot steps" />
                  <span className="v6-breakdown-label">Activity ({Number(targets.target_steps).toLocaleString()} steps)</span>
                  <strong>{targetStats.stepsPct}%</strong>
                </div>
                <div className="v6-breakdown-row">
                  <span className="v6-dot sleep" />
                  <span className="v6-breakdown-label">Sleep ({targets.target_sleep_hours} hrs)</span>
                  <strong>{targetStats.sleepPct}%</strong>
                </div>
                <div className="v6-breakdown-row">
                  <span className="v6-dot water" />
                  <span className="v6-breakdown-label">Hydration ({targets.target_water_liters} L)</span>
                  <strong>{targetStats.waterPct}%</strong>
                </div>
                <div className="v6-donut-foot">
                  <span className={`hb-overall-badge ${scorePct >= 70 ? 'good' : scorePct >= 40 ? 'mid' : 'low'}`}>
                    {scorePct >= 70 ? '✓ Strong Consistency' : scorePct >= 40 ? '↗ Steady Progress' : '⚠ Needs Focus'}
                  </span>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={loadTrends}>
                    ↻ Refresh
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="hb-goal-cards-grid v6-stacked-goals">
            <div
              className="hb-goal-progress-card"
              style={{
                transform: 'translateZ(14px)',
                boxShadow: '9px 12px 22px rgba(15,41,74,0.16), inset 1px 1px 0 rgba(255,255,255,0.9)',
                border: '1px solid rgba(148,163,184,0.18)'
              }}
            >
              <div className="hb-goal-card-top">
                <span>😴 Sleep Target ({targets.target_sleep_hours} hrs/day)</span>
                <strong>{targetStats.sleepPct}%</strong>
              </div>
              <div className="hb-goal-bar-track">
                <div className="hb-goal-bar-fill sleep" style={{ width: `${targetStats.sleepPct}%` }} />
              </div>
              <small>
                ✓ Fulfilled on <strong>{targetStats.sleepMetDays}</strong> of <strong>{targetStats.totalDays}</strong> days
              </small>
            </div>

            <div
              className="hb-goal-progress-card"
              style={{
                transform: 'translateZ(14px)',
                boxShadow: '9px 12px 22px rgba(15,41,74,0.16), inset 1px 1px 0 rgba(255,255,255,0.9)',
                border: '1px solid rgba(148,163,184,0.18)'
              }}
            >
              <div className="hb-goal-card-top">
                <span>👣 Steps Target ({Number(targets.target_steps).toLocaleString()}/day)</span>
                <strong>{targetStats.stepsPct}%</strong>
              </div>
              <div className="hb-goal-bar-track">
                <div className="hb-goal-bar-fill steps" style={{ width: `${targetStats.stepsPct}%` }} />
              </div>
              <small>
                ✓ Fulfilled on <strong>{targetStats.stepsMetDays}</strong> of <strong>{targetStats.totalDays}</strong> days
              </small>
            </div>

            <div
              className="hb-goal-progress-card"
              style={{
                transform: 'translateZ(14px)',
                boxShadow: '9px 12px 22px rgba(15,41,74,0.16), inset 1px 1px 0 rgba(255,255,255,0.9)',
                border: '1px solid rgba(148,163,184,0.18)'
              }}
            >
              <div className="hb-goal-card-top">
                <span>💧 Water Target ({targets.target_water_liters} L/day)</span>
                <strong>{targetStats.waterPct}%</strong>
              </div>
              <div className="hb-goal-bar-track">
                <div className="hb-goal-bar-fill water" style={{ width: `${targetStats.waterPct}%` }} />
              </div>
              <small>
                ✓ Fulfilled on <strong>{targetStats.waterMetDays}</strong> of <strong>{targetStats.totalDays}</strong> days
              </small>
            </div>
          </div>
        </div>
      )}

      <div className="hb-summary-grid" style={{ perspective: '1000px' }}>
        {[
          ['⚖️', 'Average weight', `${average('weight_kg')} kg`],
          ['👣', 'Average steps', Number(average('steps')).toLocaleString()],
          ['😴', 'Average sleep', `${average('sleep_hours')} hrs`],
          ['💧', 'Average water', `${average('water_liters')} L`]
        ].map(([icon, label, value]) => (
          <div
            className="hb-summary-card"
            key={label}
            style={{
              transform: 'translateZ(12px)',
              boxShadow: '10px 14px 24px rgba(15,41,74,0.16), inset 2px 2px 5px rgba(255,255,255,0.95), inset -3px -4px 7px rgba(15,41,74,0.05)',
              border: '1px solid rgba(255,255,255,0.75)',
              background: 'linear-gradient(145deg, rgba(255,255,255,1), rgba(240,246,248,1))'
            }}
          >
            <span style={{ filter: 'drop-shadow(3px 4px 3px rgba(15,41,74,0.18))' }}>{icon}</span>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <div className="hb-panel">
        <div className="hb-panel-heading">
          <div>
            <h3>Explore a health metric</h3>
            <p>Each day shows ✓ if your target was met or ✕ if it fell short.</p>
          </div>
        </div>

        <div className="hb-metric-selector">
          {Object.entries(metricOptions).map(([key, item]) => (
            <button
              type="button"
              key={key}
              className={`hb-metric-button ${metric === key ? 'selected' : ''}`}
              onClick={() => setMetric(key)}
            >
              <span>{item.icon}</span>
              {item.label}
            </button>
          ))}
        </div>

        <div className="hb-chart-heading">
          <div>
            <h3>{selectedMetric.label}</h3>
            <p>
              Average: {average(metric)} {selectedMetric.unit}
              {selectedMetric.target ? ` · Your Target: ${selectedMetric.target} ${selectedMetric.unit}` : ''}
            </p>
          </div>
          <div className="hb-chart-highlight">
            <small>Highest recorded</small>
            <strong>{highest.toLocaleString()} {selectedMetric.unit}</strong>
          </div>
        </div>

        <div className="hb-chart">
          {daily.map((row) => {
            const value = Number(row[metric] || 0);
            const max = selectedMetric.target
              ? Math.max(selectedMetric.target * 1.25, highest * 1.1)
              : Math.max(highest * 1.2, 1);
            const width = Math.max(2, Math.min(100, (value / max) * 100));
            const hasTarget = selectedMetric.target !== null;
            const isMet = hasTarget ? value >= selectedMetric.target : null;

            return (
              <div className="hb-chart-row" key={row.log_date}>
                <span className="hb-chart-date">
                  {String(row.log_date).slice(5)}
                </span>
                <div className="hb-chart-track">
                  <div
                    className={`hb-chart-fill hb-fill-${metric} ${hasTarget ? (isMet ? 'target-met' : 'target-missed') : ''}`}
                    style={{
                      width: `${width}%`,
                      boxShadow: '5px 7px 10px rgba(15,41,74,0.22), inset 2px 2px 4px rgba(255,255,255,0.35)',
                      borderRadius: '999px'
                    }}
                  />
                </div>
                <strong className="hb-chart-value">
                  {value.toLocaleString()} {selectedMetric.unit}
                  {hasTarget && (
                    <span className={`hb-goal-mark ${isMet ? 'done' : 'missed'}`} style={{ marginLeft: '8px' }}>
                      {isMet ? '✓' : '✕'}
                    </span>
                  )}
                </strong>
              </div>
            );
          })}
        </div>

        {selectedMetric.target && (
          <div className="hb-target-note">
            <span>🎯</span>
            Your active target: <strong>{selectedMetric.target} {selectedMetric.unit}</strong>
            <small>Update your targets anytime in My Health.</small>
          </div>
        )}
      </div>

      {summary && (
        <div className="hb-panel">
          <h3>Weekly reference summary</h3>
          <div className="hb-summary-detail">
            <div>
              <small>Entries included</small>
              <strong>{summary.days_recorded}</strong>
            </div>
            <div>
              <small>Latest BMI</small>
              <strong>{summary.latest_bmi}</strong>
            </div>
            <div>
              <small>Weight change</small>
              <strong>
                {Number(summary.weight_change_kg) > 0 ? '+' : ''}
                {summary.weight_change_kg} kg
              </strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
