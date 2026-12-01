import React, { useEffect, useMemo, useState } from 'react';
import api from '../api/client';

const today = () => new Date().toLocaleDateString('en-CA');

const initialForm = {
  log_date: today(),
  weight_kg: '',
  steps: '',
  sleep_hours: '',
  water_liters: '',
  notes: ''
};

export default function HealthLogger() {
  const [form, setForm] = useState(initialForm);
  const [logs, setLogs] = useState([]);
  const [targets, setTargets] = useState({
    target_steps: 8000,
    target_sleep_hours: 7,
    target_water_liters: 2.5
  });
  const [targetForm, setTargetForm] = useState({
    target_steps: 8000,
    target_sleep_hours: 7,
    target_water_liters: 2.5
  });
  const [savingTargets, setSavingTargets] = useState(false);
  const [targetMsg, setTargetMsg] = useState({ type: '', text: '' });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState({ type: '', text: '' });
  const [search, setSearch] = useState('');

  const bmi = useMemo(() => {
    const weight = Number(form.weight_kg);
    return weight > 0 ? 'Calculated when saved' : '—';
  }, [form.weight_kg]);

  const loadAll = async () => {
    try {
      setLoading(true);
      const [logsRes, targetsRes] = await Promise.all([
        api.get('/health/logs'),
        api.get('/health/targets')
      ]);
      setLogs(Array.isArray(logsRes.data) ? logsRes.data : []);
      if (targetsRes.data) {
        setTargets(targetsRes.data);
        setTargetForm(targetsRes.data);
      }
    } catch (err) {
      setStatus({
        type: 'error',
        text: err.response?.data?.error || 'Unable to load your health records.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const updateField = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSaveTargets = async (e) => {
    e.preventDefault();
    setSavingTargets(true);
    setTargetMsg({ type: '', text: '' });
    try {
      const res = await api.put('/health/targets', {
        target_steps: Number(targetForm.target_steps),
        target_sleep_hours: Number(targetForm.target_sleep_hours),
        target_water_liters: Number(targetForm.target_water_liters)
      });
      setTargets(res.data.targets);
      setTargetForm(res.data.targets);
      setTargetMsg({ type: 'success', text: res.data.message || 'Daily targets updated!' });
    } catch (err) {
      setTargetMsg({
        type: 'error',
        text: err.response?.data?.error || 'Unable to update your daily targets.'
      });
    } finally {
      setSavingTargets(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatus({ type: '', text: '' });

    try {
      const payload = {
        ...form,
        weight_kg: Number(form.weight_kg),
        steps: Number(form.steps),
        sleep_hours: Number(form.sleep_hours),
        water_liters: Number(form.water_liters)
      };

      const res = await api.post('/health/logs', payload);

      const stepsDone = payload.steps >= Number(targets.target_steps);
      const sleepDone = payload.sleep_hours >= Number(targets.target_sleep_hours);
      const waterDone = payload.water_liters >= Number(targets.target_water_liters);
      const metCount = [stepsDone, sleepDone, waterDone].filter(Boolean).length;

      setStatus({
        type: 'success',
        text: `${res.data.message} BMI: ${res.data.calculated_bmi} · Daily Targets Met: ${metCount}/3.`
      });

      await loadAll();
    } catch (err) {
      setStatus({
        type: 'error',
        text: err.response?.data?.error || 'Could not save your health record.'
      });
    } finally {
      setSaving(false);
    }
  };

  const filteredLogs = logs.filter((log) =>
    String(log.log_date).toLowerCase().includes(search.toLowerCase())
  );

  const average = (key) => {
    if (!logs.length) return '—';
    return (
      logs.reduce((sum, log) => sum + Number(log[key] || 0), 0) / logs.length
    ).toFixed(1);
  };

  const editLog = (log) => {
    setForm({
      log_date: String(log.log_date).slice(0, 10),
      weight_kg: log.weight_kg,
      steps: log.steps,
      sleep_hours: log.sleep_hours,
      water_liters: log.water_liters,
      notes: log.notes || ''
    });
    setStatus({
      type: 'info',
      text: 'Record loaded into the form. Change the values and save to update that date.'
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderTargetMark = (actual, target) => {
    const isMet = Number(actual) >= Number(target);
    return (
      <span
        className={`hb-goal-mark ${isMet ? 'done' : 'missed'}`}
        title={isMet ? `Target reached (≥ ${target})` : `Below target (${target})`}
      >
        {isMet ? '✓' : '✕'}
      </span>
    );
  };

  const renderLiveStatus = (val, target, unit) => {
    if (val === '' || val === null || val === undefined) return null;
    const isMet = Number(val) >= Number(target);
    return (
      <small className={`hb-live-target-hint ${isMet ? 'done' : 'missed'}`}>
        {isMet
          ? `✓ Target achieved (Goal: ${target} ${unit})`
          : `✕ Below target (Goal: ${target} ${unit})`}
      </small>
    );
  };

  return (
    <div className="hb-page">
      <div className="hb-page-heading">
        <div>
          <span className="hb-eyebrow">PERSONAL HEALTH TRACKER</span>
          <h2>Daily Health Logs</h2>
          <p>Set your personal daily targets, log your habits, and track ✓ done vs ✕ missed goals.</p>
        </div>
        <div className="hb-heading-icon">📋</div>
      </div>

      {/* Personal Daily Targets Card */}
      <div className="hb-panel hb-targets-panel">
        <div className="hb-panel-heading">
          <div>
            <h3>🎯 My Daily Wellness Targets</h3>
            <p>Set your personal daily goals (for example, 7 hours of sleep per day). Every log is checked against these targets.</p>
          </div>
          <span className="hb-live-label">Auto-reflected in Logs & Trends</span>
        </div>

        {targetMsg.text && (
          <div className={`hb-message hb-${targetMsg.type}`}>
            {targetMsg.text}
          </div>
        )}

        <form onSubmit={handleSaveTargets} className="hb-targets-form">
          <div className="hb-form-grid">
            <div className="form-group">
              <label className="form-label">Daily Steps Target</label>
              <input
                className="form-input"
                type="number"
                min="500"
                max="100000"
                step="100"
                required
                value={targetForm.target_steps}
                onChange={(e) => setTargetForm({ ...targetForm, target_steps: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Daily Sleep Target (hours/day)</label>
              <input
                className="form-input"
                type="number"
                min="1"
                max="24"
                step="0.5"
                required
                value={targetForm.target_sleep_hours}
                onChange={(e) => setTargetForm({ ...targetForm, target_sleep_hours: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Daily Water Target (liters/day)</label>
              <input
                className="form-input"
                type="number"
                min="0.5"
                max="15"
                step="0.1"
                required
                value={targetForm.target_water_liters}
                onChange={(e) => setTargetForm({ ...targetForm, target_water_liters: e.target.value })}
              />
            </div>
          </div>

          <button className="btn btn-primary btn-sm" type="submit" disabled={savingTargets}>
            {savingTargets ? 'Saving targets...' : 'Save My Daily Targets'}
          </button>
        </form>
      </div>

      <div className="hb-summary-grid">
        <div className="hb-summary-card">
          <span>📅</span>
          <small>Total records</small>
          <strong>{logs.length}</strong>
        </div>
        <div className="hb-summary-card">
          <span>👣</span>
          <small>Average steps (Goal: {Number(targets.target_steps).toLocaleString()})</small>
          <strong>{average('steps')}</strong>
        </div>
        <div className="hb-summary-card">
          <span>😴</span>
          <small>Average sleep (Goal: {targets.target_sleep_hours} hrs)</small>
          <strong>{average('sleep_hours')} hrs</strong>
        </div>
        <div className="hb-summary-card">
          <span>💧</span>
          <small>Average water (Goal: {targets.target_water_liters} L)</small>
          <strong>{average('water_liters')} L</strong>
        </div>
      </div>

      <div className="hb-panel">
        <div className="hb-panel-heading">
          <div>
            <h3>Record today&apos;s health</h3>
            <p>Complete the fields below and save your daily information.</p>
          </div>
          <span className="hb-live-label">● Personal record</span>
        </div>

        {status.text && (
          <div className={`hb-message hb-${status.type}`}>
            {status.text}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="hb-form-grid">
            <div className="form-group">
              <label className="form-label">Record date</label>
              <input
                className="form-input"
                type="date"
                name="log_date"
                max={today()}
                required
                value={form.log_date}
                onChange={updateField}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Weight (kg)</label>
              <input
                className="form-input"
                type="number"
                name="weight_kg"
                min="20"
                max="350"
                step="0.1"
                placeholder="e.g. 65.5"
                required
                value={form.weight_kg}
                onChange={updateField}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Daily steps</label>
              <input
                className="form-input"
                type="number"
                name="steps"
                min="0"
                max="100000"
                step="1"
                placeholder={`Target: ${targets.target_steps}`}
                required
                value={form.steps}
                onChange={updateField}
              />
              {renderLiveStatus(form.steps, targets.target_steps, 'steps')}
            </div>

            <div className="form-group">
              <label className="form-label">Sleep duration (hours)</label>
              <input
                className="form-input"
                type="number"
                name="sleep_hours"
                min="0"
                max="24"
                step="0.5"
                placeholder={`Target: ${targets.target_sleep_hours} hrs`}
                required
                value={form.sleep_hours}
                onChange={updateField}
              />
              {renderLiveStatus(form.sleep_hours, targets.target_sleep_hours, 'hrs')}
            </div>

            <div className="form-group">
              <label className="form-label">Water intake (liters)</label>
              <input
                className="form-input"
                type="number"
                name="water_liters"
                min="0"
                max="15"
                step="0.1"
                placeholder={`Target: ${targets.target_water_liters} L`}
                required
                value={form.water_liters}
                onChange={updateField}
              />
              {renderLiveStatus(form.water_liters, targets.target_water_liters, 'L')}
            </div>

            <div className="form-group">
              <label className="form-label">BMI calculation</label>
              <div className="hb-preview-field">
                {bmi}
                <small>Calculated by the server when saved</small>
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Daily notes</label>
            <textarea
              className="form-textarea"
              name="notes"
              rows="3"
              maxLength="1000"
              placeholder="How did you feel today? Mention exercise, meals, or other observations..."
              value={form.notes}
              onChange={updateField}
            />
            <small className="hb-character-count">{form.notes.length}/1000</small>
          </div>

          <div className="hb-form-actions">
            <button className="btn btn-primary" disabled={saving} type="submit">
              {saving ? 'Saving record...' : '✓ Save health record'}
            </button>
            <button
              className="btn btn-secondary"
              type="button"
              onClick={() => {
                setForm(initialForm);
                setStatus({ type: '', text: '' });
              }}
            >
              Clear form
            </button>
          </div>
        </form>
      </div>

      <div className="hb-panel">
        <div className="hb-panel-heading">
          <div>
            <h3>Health record history</h3>
            <p>
              <span className="hb-goal-mark done">✓</span> Target achieved &nbsp;&nbsp;
              <span className="hb-goal-mark missed">✕</span> Below your daily target
            </p>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={loadAll} type="button">
            ↻ Refresh
          </button>
        </div>

        <input
          className="form-input hb-search"
          placeholder="Search records by date..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {loading ? (
          <div className="hb-empty">Loading your records...</div>
        ) : filteredLogs.length === 0 ? (
          <div className="hb-empty">
            <span>📊</span>
            <strong>No health records found</strong>
            <p>Save your first daily record to begin tracking your progress.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="hb-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Weight</th>
                  <th>BMI</th>
                  <th>Steps (Goal {Number(targets.target_steps).toLocaleString()})</th>
                  <th>Sleep (Goal {targets.target_sleep_hours}h)</th>
                  <th>Water (Goal {targets.target_water_liters}L)</th>
                  <th>Daily Score</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((log) => {
                  const sOk = Number(log.steps) >= Number(targets.target_steps);
                  const slOk = Number(log.sleep_hours) >= Number(targets.target_sleep_hours);
                  const wOk = Number(log.water_liters) >= Number(targets.target_water_liters);
                  const score = [sOk, slOk, wOk].filter(Boolean).length;

                  return (
                    <tr key={log.id}>
                      <td>{String(log.log_date).slice(0, 10)}</td>
                      <td>{log.weight_kg} kg</td>
                      <td>{log.bmi}</td>
                      <td>
                        <span className="hb-cell-with-mark">
                          {Number(log.steps).toLocaleString()}
                          {renderTargetMark(log.steps, targets.target_steps)}
                        </span>
                      </td>
                      <td>
                        <span className="hb-cell-with-mark">
                          {log.sleep_hours} hrs
                          {renderTargetMark(log.sleep_hours, targets.target_sleep_hours)}
                        </span>
                      </td>
                      <td>
                        <span className="hb-cell-with-mark">
                          {log.water_liters} L
                          {renderTargetMark(log.water_liters, targets.target_water_liters)}
                        </span>
                      </td>
                      <td>
                        <span className={`hb-score-pill ${score === 3 ? 'perfect' : score >= 2 ? 'good' : 'low'}`}>
                          {score}/3 {score === 3 ? '✓' : ''}
                        </span>
                      </td>
                      <td>
                        <button
                          className="hb-text-button"
                          type="button"
                          onClick={() => editLog(log)}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
