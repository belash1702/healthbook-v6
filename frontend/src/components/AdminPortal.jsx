
import React, { useEffect, useMemo, useState } from 'react';
import api from '../api/client';

export default function AdminPortal() {
  const [doctors, setDoctors] = useState([]);
  const [stats, setStats] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadAdminData = async () => {
    try {
      setError('');
      const [docRes, statRes] = await Promise.all([
        api.get('/admin/doctors'),
        api.get('/admin/stats')
      ]);
      setDoctors(docRes.data);
      setStats(statRes.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load admin information.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAdminData(); }, []);

  const filteredDoctors = useMemo(() => {
    return doctors.filter((doc) => {
      const verified = Boolean(doc.is_verified);
      const matchesFilter =
        filter === 'all' ||
        (filter === 'pending' && !verified) ||
        (filter === 'verified' && verified);

      const matchesSearch =
        `${doc.full_name} ${doc.email} ${doc.specialty || ''} ${doc.license_number || ''}`
          .toLowerCase().includes(search.toLowerCase());

      return matchesFilter && matchesSearch;
    });
  }, [doctors, filter, search]);

  const handleToggleVerify = async (doc, nextState) => {
    const action = nextState ? 'approve' : 'revoke verification for';
    if (!window.confirm(`Are you sure you want to ${action} ${doc.full_name}?`)) return;

    setWorkingId(doc.id);
    setError('');
    setMessage('');

    try {
      const res = await api.put(`/admin/doctors/${doc.id}/verify`, {
        is_verified: nextState
      });
      setMessage(res.data.message || 'Doctor verification updated.');
      await loadAdminData();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not update doctor verification.');
    } finally {
      setWorkingId(null);
    }
  };

  if (loading) return <div className="workspace-loading">Loading Admin Control Center...</div>;

  const statCards = [
    { label: 'Registered Patients', value: stats?.total_users ?? 0, icon: '👥', color: 'mint' },
    { label: 'Verified Doctors', value: stats?.verified_doctors ?? 0, icon: '🩺', color: 'blue' },
    { label: 'Pending Approvals', value: stats?.pending_doctors ?? 0, icon: '⏳', color: 'orange' },
    { label: 'Consultations', value: stats?.total_consultations ?? 0, icon: '📋', color: 'purple' }
  ];

  return (
    <section className="role-page admin-workspace">
      <div className="role-hero admin-hero">
        <div>
          <span className="workspace-eyebrow">HEALTHBOOK SYSTEM MANAGEMENT</span>
          <h1>Admin Control Center</h1>
          <p>Monitor platform activity and manage doctor verification.</p>
          <span className="admin-access-label">⚙ Administrator Access</span>
        </div>
        <div className="role-hero-symbol">🛡️</div>
      </div>

      {error && <div className="workspace-error">{error}</div>}
      {message && (
        <div className="workspace-success">
          {message}
          <button onClick={() => setMessage('')}>×</button>
        </div>
      )}

      <div className="workspace-section-heading">
        <div>
          <span className="workspace-eyebrow">PLATFORM OVERVIEW</span>
          <h2>System Statistics</h2>
          <p>A summary of registered users and platform activity</p>
        </div>
        <button className="workspace-outline-btn" onClick={loadAdminData}>↻ Refresh data</button>
      </div>

      <div className="role-stat-grid admin-stat-grid">
        {statCards.map((item) => (
          <div className="role-stat-card" key={item.label}>
            <span className={`admin-stat-icon ${item.color}`}>{item.icon}</span>
            <small>{item.label}</small>
            <strong>{item.value}</strong>
          </div>
        ))}
      </div>

      <div className="admin-queue-panel">
        <div className="workspace-panel-heading">
          <div>
            <span className="workspace-eyebrow">CREDENTIAL MANAGEMENT</span>
            <h3>Doctor Verification Queue</h3>
            <p>Review doctor registration details and manage verification status.</p>
          </div>
          <span className="admin-queue-count">{doctors.length} doctors</span>
        </div>

        <div className="admin-toolbar">
          <input
            className="form-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by doctor, email, specialty or license..."
          />
          <div className="doctor-filter-tabs">
            {['all', 'pending', 'verified'].map((item) => (
              <button
                key={item}
                className={filter === item ? 'active' : ''}
                onClick={() => setFilter(item)}
              >
                {item === 'all' ? 'All Doctors' : item === 'pending' ? 'Pending' : 'Verified'}
              </button>
            ))}
          </div>
        </div>

        {filteredDoctors.length === 0 ? (
          <div className="workspace-empty">
            <span>🔎</span>
            <strong>No doctors found</strong>
            <p>Try a different search or filter.</p>
          </div>
        ) : (
          <div className="admin-doctor-list">
            {filteredDoctors.map((doc) => (
              <article className="admin-doctor-card" key={doc.id}>
                <div className="admin-doctor-avatar">
                  {(doc.full_name || 'D').charAt(0).toUpperCase()}
                </div>

                <div className="admin-doctor-info">
                  <div className="admin-doctor-title">
                    <strong>{doc.full_name}</strong>
                    <span className={`consult-status ${doc.is_verified ? 'done' : 'waiting'}`}>
                      {doc.is_verified ? '✓ Verified' : '◷ Pending'}
                    </span>
                  </div>
                  <span>{doc.email}</span>
                  <div className="admin-doctor-details">
                    <span>Specialty: <strong>{doc.specialty || 'Not specified'}</strong></span>
                    <span>License: <strong>{doc.license_number || 'Not provided'}</strong></span>
                    <span>Hourly: <strong>৳{doc.hourly_rate_bdt ?? '—'}</strong></span>
                    <span>Monthly: <strong>৳{doc.monthly_rate_bdt ?? '—'}</strong></span>
                  </div>
                  {doc.bio && <p className="admin-doctor-bio">{doc.bio}</p>}
                </div>

                <div className="admin-doctor-actions">
                  {doc.is_verified ? (
                    <button
                      className="admin-revoke-btn"
                      disabled={workingId === doc.id}
                      onClick={() => handleToggleVerify(doc, false)}
                    >
                      {workingId === doc.id ? 'Updating...' : 'Revoke'}
                    </button>
                  ) : (
                    <button
                      className="workspace-primary-btn"
                      disabled={workingId === doc.id}
                      onClick={() => handleToggleVerify(doc, true)}
                    >
                      {workingId === doc.id ? 'Approving...' : '✓ Approve Doctor'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="admin-security-note">
          <span>🔐</span>
          <p><strong>Access responsibility:</strong> Doctor verification controls eligibility to appear in the patient consultation directory. This workspace does not provide unrestricted access to private patient health records.</p>
        </div>
      </div>
    </section>
  );
}
