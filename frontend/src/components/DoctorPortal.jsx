import React, { useEffect, useMemo, useState } from 'react';
import api from '../api/client';
import ConsultationChatBox from './ConsultationChatBox';

export default function DoctorPortal() {
  const [profile, setProfile] = useState(null);
  const [consultations, setConsultations] = useState([]);
  const [pricingForm, setPricingForm] = useState({
    specialty: '',
    bio: '',
    billing_model: 'both',
    hourly_rate_bdt: 800,
    monthly_rate_bdt: 3000,
    bkash_number: '',
    nagad_number: ''
  });
  const [replyDrafts, setReplyDrafts] = useState({});
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState({});
  const [saving, setSaving] = useState(false);
  const [verifyingId, setVerifyingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      setError('');
      const [meRes, conRes] = await Promise.all([
        api.get('/auth/me'),
        api.get('/doctors/consultations')
      ]);

      setProfile(meRes.data);
      setConsultations(conRes.data);

      const dp = meRes.data.doctor_profile;
      if (dp) {
        setPricingForm({
          specialty: dp.specialty || '',
          bio: dp.bio || '',
          billing_model: dp.billing_model || 'both',
          hourly_rate_bdt: dp.hourly_rate_bdt ?? 800,
          monthly_rate_bdt: dp.monthly_rate_bdt ?? 3000,
          bkash_number: dp.bkash_number || '',
          nagad_number: dp.nagad_number || ''
        });
      }
    } catch {
      setError('Unable to load your doctor workspace. Please refresh.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const isVerified = Boolean(profile?.doctor_profile?.is_verified);
  const unverifiedPaymentCount = consultations.filter((c) => c.payment_status === 'pending_verification').length;
  const pendingReplyCount = consultations.filter((c) => c.payment_status === 'paid' && c.status !== 'answered').length;
  const answeredCount = consultations.filter((c) => c.status === 'answered').length;

  const visibleConsultations = useMemo(() => {
    return consultations.filter((c) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'verify' && c.payment_status === 'pending_verification') ||
        (filter === 'pending' && c.payment_status === 'paid' && c.status !== 'answered') ||
        (filter === 'answered' && c.status === 'answered');
      const matchesSearch =
        `${c.patient_name || ''} ${c.patient_question || ''} ${c.transaction_ref || ''} ${c.sender_number || ''}`
          .toLowerCase().includes(search.toLowerCase());
      return matchesFilter && matchesSearch;
    });
  }, [consultations, filter, search]);

  const handleSavePricing = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setError('');
    try {
      const res = await api.put('/doctors/pricing', {
        ...pricingForm,
        hourly_rate_bdt: Number(pricingForm.hourly_rate_bdt),
        monthly_rate_bdt: Number(pricingForm.monthly_rate_bdt),
        bkash_number: pricingForm.bkash_number.trim(),
        nagad_number: pricingForm.nagad_number.trim()
      });
      setMsg(res.data.message || 'Profile & payment numbers updated successfully.');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not update your profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyPayment = async (consultation, action) => {
    const label = action === 'approve' ? 'verify and approve' : 'reject';
    if (!window.confirm(
      `Are you sure you want to ${label} ${(consultation.payment_method || 'bkash').toUpperCase()} payment TrxID ${consultation.transaction_ref} (৳${Number(consultation.amount_paid_bdt).toLocaleString()}) from ${consultation.patient_name}?`
    )) {
      return;
    }

    setVerifyingId(consultation.id);
    setError('');
    setMsg('');

    try {
      const res = await api.put(`/doctors/consultations/${consultation.id}/verify-payment`, {
        action
      });
      setMsg(res.data.message);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not update payment status.');
    } finally {
      setVerifyingId(null);
    }
  };

  const updateDraft = (id, field, value) => {
    setReplyDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], [field]: value }
    }));
  };

  const handleSendReply = async (id) => {
    const draft = replyDrafts[id] || {};
    if (!draft.doctor_advice?.trim()) {
      setError('Please write your advice before submitting.');
      return;
    }

    setSaving(true);
    setError('');
    setMsg('');

    try {
      const res = await api.put(`/doctors/consultations/${id}/reply`, {
        doctor_advice: draft.doctor_advice,
        followup_notes: draft.followup_notes || ''
      });
      setMsg(res.data.message || 'Advice submitted successfully.');
      setReplyDrafts((prev) => ({ ...prev, [id]: {} }));
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not submit your advice.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="workspace-loading">Loading Doctor Workspace...</div>;

  if (!profile) {
    return <div className="workspace-error">{error || 'Doctor profile unavailable.'}</div>;
  }

  return (
    <section className="role-page doctor-workspace">
      <div className="role-hero doctor-hero">
        <div>
          <span className="workspace-eyebrow">HEALTHBOOK PROFESSIONAL</span>
          <h1>Doctor Workspace</h1>
          <p>Welcome, Dr. {profile.full_name}. Set your bKash/Nagad numbers, verify patient payments, and respond to consultations.</p>
          <span className={`doctor-verification ${isVerified ? 'verified' : 'pending'}`}>
            <span>{isVerified ? '✓' : '◷'}</span>
            {isVerified ? 'Verified Doctor' : 'Awaiting Admin Verification'}
          </span>
        </div>
        <div className="role-hero-symbol">🩺</div>
      </div>

      {!isVerified && (
        <div className="doctor-pending-banner">
          <strong>Verification pending</strong>
          <p>Your doctor profile is awaiting administrator approval. Patient consultation access becomes available after verification.</p>
        </div>
      )}

      {(msg || error) && (
        <div className={error ? 'workspace-error' : 'workspace-success'}>
          {error || msg}
          <button onClick={() => { setError(''); setMsg(''); }}>×</button>
        </div>
      )}

      <div className="role-stat-grid">
        <div className="role-stat-card"><span>💳</span><small>Payments to Verify</small><strong>{unverifiedPaymentCount}</strong></div>
        <div className="role-stat-card"><span>⏳</span><small>Ready for Advice</small><strong>{pendingReplyCount}</strong></div>
        <div className="role-stat-card"><span>✓</span><small>Answered</small><strong>{answeredCount}</strong></div>
      </div>

      <div className="workspace-panel doctor-profile-panel">
        <div className="workspace-panel-heading">
          <div>
            <h3>Professional Profile, Pricing & Payment Numbers</h3>
            <p>Patients will see your active bKash and Nagad numbers when booking a consultation</p>
          </div>
          <span className="profile-edit-icon">✎</span>
        </div>

        <form onSubmit={handleSavePricing}>
          <div className="doctor-form-grid">
            <div className="form-group">
              <label className="form-label">Specialty</label>
              <input className="form-input" required value={pricingForm.specialty}
                onChange={(e) => setPricingForm({ ...pricingForm, specialty: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Accepted Consultation Plans</label>
              <select className="form-select" value={pricingForm.billing_model}
                onChange={(e) => setPricingForm({ ...pricingForm, billing_model: e.target.value })}>
                <option value="both">Hourly and Monthly</option>
                <option value="hourly">Hourly only</option>
                <option value="monthly">Monthly only</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Hourly Rate (BDT)</label>
              <input className="form-input" type="number" min="0" value={pricingForm.hourly_rate_bdt}
                onChange={(e) => setPricingForm({ ...pricingForm, hourly_rate_bdt: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Monthly Rate (BDT)</label>
              <input className="form-input" type="number" min="0" value={pricingForm.monthly_rate_bdt}
                onChange={(e) => setPricingForm({ ...pricingForm, monthly_rate_bdt: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">bKash Account Number</label>
              <input className="form-input" type="text" placeholder="e.g. 017XXXXXXXX"
                value={pricingForm.bkash_number}
                onChange={(e) => setPricingForm({ ...pricingForm, bkash_number: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Nagad Account Number</label>
              <input className="form-input" type="text" placeholder="e.g. 018XXXXXXXX"
                value={pricingForm.nagad_number}
                onChange={(e) => setPricingForm({ ...pricingForm, nagad_number: e.target.value })} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Professional Bio</label>
            <textarea className="form-textarea" rows="3" value={pricingForm.bio}
              onChange={(e) => setPricingForm({ ...pricingForm, bio: e.target.value })}
              placeholder="Describe your professional experience..." />
          </div>
          <button className="workspace-primary-btn" type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save Profile & Payment Settings'}
          </button>
        </form>
      </div>

      <div className="workspace-panel">
        <div className="workspace-panel-heading doctor-consult-heading">
          <div>
            <h3>Patient Consultations & Payment Verification</h3>
            <p>Verify incoming bKash/Nagad Transaction IDs to unlock consultation responses</p>
          </div>
          <button className="workspace-outline-btn" onClick={loadData}>↻ Refresh</button>
        </div>

        <div className="doctor-tools">
          <input className="form-input" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patient, TrxID, sender number, or question..." />
          <div className="doctor-filter-tabs">
            {[
              { id: 'all', label: 'All' },
              { id: 'verify', label: `Verify Payment (${unverifiedPaymentCount})` },
              { id: 'pending', label: 'Pending Reply' },
              { id: 'answered', label: 'Answered' }
            ].map((item) => (
              <button key={item.id} className={filter === item.id ? 'active' : ''}
                onClick={() => setFilter(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {visibleConsultations.length === 0 ? (
          <div className="workspace-empty">
            <span>📋</span>
            <strong>No consultations found</strong>
            <p>New patient requests will appear here.</p>
          </div>
        ) : visibleConsultations.map((c) => {
          let sharedLogs = [];
          try {
            sharedLogs = typeof c.shared_logs_snapshot === 'string'
              ? JSON.parse(c.shared_logs_snapshot || '[]')
              : c.shared_logs_snapshot || [];
          } catch { sharedLogs = []; }

          const isPaid = c.payment_status === 'paid';
          const isRejected = c.payment_status === 'rejected';

          return (
            <article className="doctor-consult-card" key={c.id}>
              <div className="consult-card-top">
                <div className="patient-avatar">{(c.patient_name || 'P').charAt(0).toUpperCase()}</div>
                <div className="patient-info">
                  <strong>{c.patient_name || 'Patient'}</strong>
                  <span>Age: {c.patient_age || 'Not provided'} · {c.plan_type?.toUpperCase()} plan</span>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className={`hb-pay-badge ${isPaid ? 'paid' : isRejected ? 'rejected' : 'pending'}`}>
                    {isPaid ? '✓ Payment Verified' : isRejected ? '✕ Payment Rejected' : '⏳ Verify Payment'}
                  </span>
                  <span className={`consult-status ${c.status === 'answered' ? 'done' : 'waiting'}`}>
                    {c.status === 'answered' ? 'Answered' : 'Pending'}
                  </span>
                </div>
              </div>

              <div className="hb-doctor-payment-strip">
                <div>
                  <small>METHOD & AMOUNT</small>
                  <strong>{(c.payment_method || 'bkash').toUpperCase()} · ৳{Number(c.amount_paid_bdt).toLocaleString()}</strong>
                </div>
                <div>
                  <small>SENDER NUMBER</small>
                  <strong>{c.sender_number || 'Not provided'}</strong>
                </div>
                <div>
                  <small>TRANSACTION ID (TRXID)</small>
                  <strong>{c.transaction_ref}</strong>
                </div>

                {!isPaid && !isRejected && (
                  <div className="hb-verify-actions">
                    <button
                      type="button"
                      className="workspace-primary-btn"
                      disabled={verifyingId === c.id}
                      onClick={() => handleVerifyPayment(c, 'approve')}
                    >
                      {verifyingId === c.id ? 'Updating...' : '✓ Verify Payment'}
                    </button>
                    <button
                      type="button"
                      className="admin-revoke-btn"
                      disabled={verifyingId === c.id}
                      onClick={() => handleVerifyPayment(c, 'reject')}
                    >
                      ✕ Reject
                    </button>
                  </div>
                )}
              </div>

              <div className="consult-question">
                <small>PATIENT QUESTION</small>
                <p>{c.patient_question}</p>
              </div>

              <button className="workspace-text-btn" onClick={() => setExpanded((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}>
                {expanded[c.id] ? 'Hide shared records ↑' : `View shared records (${sharedLogs.length}) ↓`}
              </button>

              {expanded[c.id] && (
                <div className="shared-records">
                  {sharedLogs.length === 0 ? <p>No health records were shared.</p> :
                    sharedLogs.map((log, index) => (
                      <div key={index}>
                        <strong>{log.log_date}</strong>
                        <span>Weight {log.weight_kg} kg · BMI {log.bmi} · {log.steps} steps · Sleep {log.sleep_hours} hrs · Water {log.water_liters} L</span>
                      </div>
                    ))}
                </div>
              )}

              {c.status === 'answered' ? (
                <div className="doctor-sent-advice">
                  <strong>✓ Advice submitted</strong>
                  <p>{c.doctor_advice}</p>
                  {c.followup_notes && <small>Follow-up: {c.followup_notes}</small>}
                </div>
              ) : isRejected ? (
                <div className="doctor-payment-locked">
                  <strong>✕ Payment rejected</strong>
                  <p>This consultation request was rejected due to an unverified Transaction ID.</p>
                </div>
              ) : !isPaid ? (
                <div className="doctor-payment-locked">
                  <strong>🔒 Consultation locked until payment is verified</strong>
                  <p>Check your {(c.payment_method || 'bkash').toUpperCase()} account for <strong>৳{Number(c.amount_paid_bdt).toLocaleString()}</strong> (TrxID: <strong>{c.transaction_ref}</strong>) and click <strong>✓ Verify Payment</strong> above to unlock the reply box.</p>
                </div>
              ) : (
                <div className="doctor-reply-form">
                  <label className="form-label">Your advice</label>
                  <textarea className="form-textarea" rows="3"
                    value={replyDrafts[c.id]?.doctor_advice || ''}
                    onChange={(e) => updateDraft(c.id, 'doctor_advice', e.target.value)}
                    placeholder="Write your professional wellness guidance..." />
                  <label className="form-label">Follow-up notes (optional)</label>
                  <input className="form-input"
                    value={replyDrafts[c.id]?.followup_notes || ''}
                    onChange={(e) => updateDraft(c.id, 'followup_notes', e.target.value)}
                    placeholder="Suggested follow-up..." />
                  <button className="workspace-primary-btn" disabled={saving || !isVerified}
                    onClick={() => handleSendReply(c.id)}>
                    {saving ? 'Submitting...' : 'Submit Advice & Complete'}
                  </button>
                  {!isVerified && <small>Verification is required before responding.</small>}
                </div>
              )}

              <ConsultationChatBox
                consultationId={c.id}
                paymentStatus={c.payment_status}
                currentRole="doctor"
                otherPartyName={c.patient_name || 'Patient'}
              />
            </article>
          );
        })}
      </div>
    </section>
  );
}
