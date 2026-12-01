import React, { useEffect, useState } from 'react';
import api from '../api/client';

export default function PrivacyControls({ user, onLogout }) {
  const [consent, setConsent] = useState({
    allow_ai_data: true,
    allow_doctor_data: true
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    let active = true;

    const loadConsent = async () => {
      if (user?.role !== 'user') {
        setLoading(false);
        return;
      }

      try {
        const res = await api.get('/consent');
        if (active) {
          setConsent({
            allow_ai_data: Boolean(res.data.allow_ai_data),
            allow_doctor_data: Boolean(res.data.allow_doctor_data)
          });
        }
      } catch (err) {
        if (active) {
          setMessage({
            type: 'error',
            text: err.response?.data?.error || 'Could not load privacy settings.'
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadConsent();

    return () => {
      active = false;
    };
  }, [user?.role]);

  const updateConsent = (key, value) => {
    setConsent((prev) => ({ ...prev, [key]: value }));
    setMessage({ type: '', text: '' });
  };

  const saveConsent = async () => {
    setSaving(true);
    setMessage({ type: '', text: '' });

    try {
      const res = await api.put('/consent', consent);
      setConsent({
        allow_ai_data: Boolean(res.data.allow_ai_data),
        allow_doctor_data: Boolean(res.data.allow_doctor_data)
      });
      setMessage({ type: 'success', text: res.data.message });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.error || 'Could not save your preferences.'
      });
    } finally {
      setSaving(false);
    }
  };

  const exportData = async () => {
    setExporting(true);
    setMessage({ type: '', text: '' });

    try {
      const res = await api.get('/auth/export');
      const blob = new Blob([JSON.stringify(res.data, null, 2)], {
        type: 'application/json'
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `healthbook-records-${user.id}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setMessage({
        type: 'success',
        text: 'Your health records have been exported successfully.'
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.error || 'Unable to export your records.'
      });
    } finally {
      setExporting(false);
    }
  };

  const deleteAccount = async () => {
    const confirmation = window.prompt(
      'This action permanently deletes your account. Type DELETE to confirm.'
    );

    if (confirmation !== 'DELETE') {
      setMessage({
        type: 'info',
        text: 'Account deletion cancelled.'
      });
      return;
    }

    try {
      await api.delete('/auth/delete-account');
      onLogout();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.error || 'Unable to delete your account.'
      });
    }
  };

  if (loading) {
    return <div className="hb-panel hb-loading">Loading privacy settings...</div>;
  }

  return (
    <div className="hb-page">
      <div className="hb-page-heading">
        <div>
          <span className="hb-eyebrow">YOUR DATA, YOUR CHOICE</span>
          <h2>Privacy & Security</h2>
          <p>Manage how your personal health information is used and shared.</p>
        </div>
        <div className="hb-heading-icon">🔐</div>
      </div>

      {message.text && (
        <div className={`hb-message hb-${message.type}`}>
          {message.text}
        </div>
      )}

      {user?.role === 'user' && (
        <div className="hb-panel">
          <div className="hb-panel-heading">
            <div>
              <h3>Health data permissions</h3>
              <p>Choose whether HealthBook can use your records for these features.</p>
            </div>
            <span className="hb-live-label">● Consent controls</span>
          </div>

          <div className="hb-permission-card">
            <div className="hb-permission-icon">🤖</div>
            <div className="hb-permission-content">
              <strong>AI Wellness Assistant</strong>
              <p>
                Allow the AI assistant to use your profile and recent health records
                to personalize its wellness responses.
              </p>
              <small>
                {consent.allow_ai_data
                  ? 'Personalized AI access is enabled.'
                  : 'AI can provide general advice without your personal health records.'}
              </small>
            </div>
            <label className="hb-switch">
              <input
                type="checkbox"
                checked={consent.allow_ai_data}
                onChange={(e) => updateConsent('allow_ai_data', e.target.checked)}
              />
              <span className="hb-switch-slider" />
            </label>
          </div>

          <div className="hb-permission-card">
            <div className="hb-permission-icon">🩺</div>
            <div className="hb-permission-content">
              <strong>Doctor Consultation Sharing</strong>
              <p>
                Allow selected health records to be attached when you submit
                a consultation request to a verified doctor.
              </p>
              <small>
                {consent.allow_doctor_data
                  ? 'You can attach selected records to consultation requests.'
                  : 'Your selected records will not be shared with doctors.'}
              </small>
            </div>
            <label className="hb-switch">
              <input
                type="checkbox"
                checked={consent.allow_doctor_data}
                onChange={(e) => updateConsent('allow_doctor_data', e.target.checked)}
              />
              <span className="hb-switch-slider" />
            </label>
          </div>

          <div className="hb-message hb-info">
            Changing these switches only changes your selections on this page.
            Press Save preferences to update your saved consent settings.
          </div>

          <button
            className="btn btn-primary"
            type="button"
            disabled={saving}
            onClick={saveConsent}
          >
            {saving ? 'Saving preferences...' : '✓ Save preferences'}
          </button>
        </div>
      )}

      <div className="hb-panel">
        <div className="hb-panel-heading">
          <div>
            <h3>Data ownership</h3>
            <p>Your personal records belong to you. You can download a copy.</p>
          </div>
          <div className="hb-heading-icon small">📁</div>
        </div>

        <div className="hb-data-action">
          <div>
            <strong>Export my HealthBook data</strong>
            <p>Download the information available through your account export endpoint.</p>
          </div>
          <button
            className="btn btn-secondary"
            type="button"
            disabled={exporting}
            onClick={exportData}
          >
            {exporting ? 'Preparing...' : '↓ Download JSON'}
          </button>
        </div>
      </div>

      <div className="hb-panel hb-danger-panel">
        <div className="hb-panel-heading">
          <div>
            <h3>Delete account</h3>
            <p>Use this only if you no longer want to use your HealthBook account.</p>
          </div>
          <div className="hb-heading-icon small">⚠️</div>
        </div>

        <div className="hb-danger-content">
          <strong>Permanently delete your account</strong>
          <p>
            This action cannot be undone. Your account and associated records
            will be deleted according to the backend deletion process.
          </p>
          <button
            className="btn btn-danger"
            type="button"
            onClick={deleteAccount}
          >
            Delete my account
          </button>
        </div>
      </div>

      <div className="hb-privacy-note">
        <span>🛡️</span>
        <div>
          <strong>Privacy reminder</strong>
          <p>
            Do not share your password or login credentials with anyone.
            Only share health records when you understand why they are needed.
          </p>
        </div>
      </div>
    </div>
  );
}