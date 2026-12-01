import React, { useEffect, useMemo, useState } from 'react';
import api from '../api/client';
import ConsultationChatBox from './ConsultationChatBox';

export default function DoctorConsult() {
  const [doctors, setDoctors] = useState([]);
  const [logs, setLogs] = useState([]);
  const [consultations, setConsultations] = useState([]);

  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [planType, setPlanType] = useState('hourly');
  const [paymentMethod, setPaymentMethod] = useState('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [question, setQuestion] = useState('');
  const [selectedLogIds, setSelectedLogIds] = useState([]);
  const [search, setSearch] = useState('');
  const [specialty, setSpecialty] = useState('all');
  const [showBooking, setShowBooking] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadAll = async () => {
    try {
      setLoading(true);
      const [docRes, logRes, conRes] = await Promise.all([
        api.get('/doctors/verified'),
        api.get('/health/logs'),
        api.get('/doctors/consultations')
      ]);

      setDoctors(docRes.data || []);
      setLogs(logRes.data || []);
      setConsultations(conRes.data || []);

      if (docRes.data?.length && !selectedDoctorId) {
        const firstDoc = docRes.data[0];
        setSelectedDoctorId(String(firstDoc.id));
        setPaymentMethod(firstDoc.bkash_number ? 'bkash' : 'nagad');
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.error || 'Unable to load doctor information.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const specialties = useMemo(
    () => [...new Set(doctors.map((d) => d.specialty).filter(Boolean))],
    [doctors]
  );

  const filteredDoctors = doctors.filter((doc) => {
    const matchesSearch =
      `${doc.full_name} ${doc.specialty}`.toLowerCase().includes(search.toLowerCase());
    const matchesSpecialty = specialty === 'all' || doc.specialty === specialty;
    return matchesSearch && matchesSpecialty;
  });

  const activeDoctor = doctors.find(
    (d) => String(d.id) === String(selectedDoctorId)
  );

  const availablePlans = activeDoctor
    ? activeDoctor.billing_model === 'both'
      ? ['hourly', 'monthly']
      : [activeDoctor.billing_model]
    : [];

  const availablePaymentMethods = useMemo(() => {
    if (!activeDoctor) return [];
    const list = [];
    if (activeDoctor.bkash_number) {
      list.push({ id: 'bkash', label: 'bKash', number: activeDoctor.bkash_number });
    }
    if (activeDoctor.nagad_number) {
      list.push({ id: 'nagad', label: 'Nagad', number: activeDoctor.nagad_number });
    }
    return list;
  }, [activeDoctor]);

  const activePaymentAccount = availablePaymentMethods.find(
    (m) => m.id === paymentMethod
  ) || availablePaymentMethods[0] || null;

  const calculatedFee = activeDoctor
    ? Number(
        planType === 'hourly'
          ? activeDoctor.hourly_rate_bdt
          : activeDoctor.monthly_rate_bdt
      )
    : 0;

  const chooseDoctor = (doctor) => {
    setSelectedDoctorId(String(doctor.id));
    const firstPlan =
      doctor.billing_model === 'monthly' ? 'monthly' : 'hourly';
    setPlanType(firstPlan);
    setPaymentMethod(doctor.bkash_number ? 'bkash' : 'nagad');
    setSenderNumber('');
    setTransactionRef('');
    setCopiedMsg('');
    setShowBooking(true);
    setFeedback({ type: '', text: '' });
  };

  const copyAccountNumber = async (num) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedMsg('Copied!');
      setTimeout(() => setCopiedMsg(''), 2000);
    } catch {
      setCopiedMsg('Copy failed');
    }
  };

  const toggleLog = (id) => {
    setSelectedLogIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBooking = async (e) => {
    e.preventDefault();

    if (!activeDoctor) {
      setFeedback({ type: 'error', text: 'Please select a doctor first.' });
      return;
    }

    if (!activePaymentAccount) {
      setFeedback({
        type: 'error',
        text: 'This doctor has not configured a bKash or Nagad number yet.'
      });
      return;
    }

    setSubmitting(true);
    setFeedback({ type: '', text: '' });

    try {
      const res = await api.post('/doctors/consultations', {
        doctor_id: Number(selectedDoctorId),
        plan_type: planType,
        payment_method: activePaymentAccount.id,
        sender_number: senderNumber.trim(),
        transaction_ref: transactionRef.trim().toUpperCase(),
        patient_question: question,
        selected_log_ids: selectedLogIds
      });

      setFeedback({
        type: 'success',
        text: `${res.data.message} Amount: ৳${Number(res.data.amount_paid_bdt).toLocaleString()}.`
      });

      setQuestion('');
      setSenderNumber('');
      setTransactionRef('');
      setSelectedLogIds([]);
      setShowBooking(false);
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.error || 'Unable to submit consultation.'
      });
    } finally {
      setSubmitting(false);
    }
  };

  const renderPaymentBadge = (status) => {
    if (status === 'paid') {
      return <span className="hb-pay-badge paid">✓ Payment Verified</span>;
    }
    if (status === 'rejected') {
      return <span className="hb-pay-badge rejected">✕ Payment Rejected</span>;
    }
    return <span className="hb-pay-badge pending">⏳ Payment Pending Verification</span>;
  };

  if (loading) {
    return <div className="hb-panel hb-loading">Loading verified doctors...</div>;
  }

  return (
    <div className="hb-page">
      <div className="hb-page-heading">
        <div>
          <span className="hb-eyebrow">PROFESSIONAL HEALTH SUPPORT</span>
          <h2>Consult a Doctor</h2>
          <p>Pay via bKash or Nagad and request personalized guidance from a verified doctor.</p>
        </div>
        <div className="hb-heading-icon">🩺</div>
      </div>

      {feedback.text && (
        <div className={`hb-message hb-${feedback.type}`}>
          {feedback.text}
        </div>
      )}

      <div className="hb-panel">
        <div className="hb-panel-heading">
          <div>
            <h3>Find your doctor</h3>
            <p>Only doctors verified by the HealthBook administrator are listed.</p>
          </div>
          <span className="hb-live-label">✓ Verified doctors</span>
        </div>

        <div className="hb-doctor-filters">
          <input
            className="form-input"
            placeholder="Search by doctor name or specialty..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="form-select"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
          >
            <option value="all">All specialties</option>
            {specialties.map((item) => (
              <option value={item} key={item}>{item}</option>
            ))}
          </select>
        </div>

        {filteredDoctors.length === 0 ? (
          <div className="hb-empty">
            <span>🩺</span>
            <strong>No doctors found</strong>
            <p>Try another search or specialty.</p>
          </div>
        ) : (
          <div className="hb-doctor-grid">
            {filteredDoctors.map((doc) => {
              const hasPayment = Boolean(doc.bkash_number || doc.nagad_number);
              return (
                <article className="hb-doctor-card" key={doc.id}>
                  <div className="hb-doctor-avatar">
                    {doc.full_name?.charAt(0)?.toUpperCase() || 'D'}
                  </div>
                  <span className="hb-verified">✓ Verified</span>
                  <h3>{doc.full_name}</h3>
                  <p className="hb-doctor-specialty">{doc.specialty}</p>
                  <p className="hb-doctor-bio">
                    {doc.bio || 'Verified HealthBook doctor.'}
                  </p>

                  <div className="hb-doctor-methods">
                    {doc.bkash_number && <span className="hb-method-pill bkash">bKash</span>}
                    {doc.nagad_number && <span className="hb-method-pill nagad">Nagad</span>}
                    {!hasPayment && <span className="hb-muted">Payment number not set</span>}
                  </div>

                  <div className="hb-doctor-prices">
                    {(doc.billing_model === 'hourly' || doc.billing_model === 'both') && (
                      <div>
                        <small>Hourly</small>
                        <strong>৳{Number(doc.hourly_rate_bdt).toLocaleString()}</strong>
                      </div>
                    )}
                    {(doc.billing_model === 'monthly' || doc.billing_model === 'both') && (
                      <div>
                        <small>Monthly</small>
                        <strong>৳{Number(doc.monthly_rate_bdt).toLocaleString()}</strong>
                      </div>
                    )}
                  </div>

                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={!hasPayment}
                    onClick={() => chooseDoctor(doc)}
                  >
                    {hasPayment ? 'Book & Pay →' : 'Unavailable'}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {showBooking && activeDoctor && (
        <div className="hb-panel" id="hb-booking">
          <div className="hb-panel-heading">
            <div>
              <h3>Consultation Payment & Request</h3>
              <p>Complete payment to {activeDoctor.full_name} to unlock consultation access.</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowBooking(false)}
            >
              Close
            </button>
          </div>

          <form onSubmit={handleBooking}>
            <div className="hb-selected-doctor">
              <div className="hb-doctor-avatar">
                {activeDoctor.full_name?.charAt(0)?.toUpperCase()}
              </div>
              <div>
                <strong>{activeDoctor.full_name}</strong>
                <p>{activeDoctor.specialty} · Verified doctor</p>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">1. Select Consultation Plan</label>
              <select
                className="form-select"
                value={planType}
                onChange={(e) => setPlanType(e.target.value)}
              >
                {availablePlans.includes('hourly') && (
                  <option value="hourly">Hourly consultation (৳{Number(activeDoctor.hourly_rate_bdt).toLocaleString()})</option>
                )}
                {availablePlans.includes('monthly') && (
                  <option value="monthly">Monthly care plan (৳{Number(activeDoctor.monthly_rate_bdt).toLocaleString()})</option>
                )}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">2. Choose Payment Method & Send Fee</label>
              <div className="hb-payment-tabs">
                {availablePaymentMethods.map((method) => (
                  <button
                    type="button"
                    key={method.id}
                    className={`hb-payment-tab ${method.id} ${activePaymentAccount?.id === method.id ? 'active' : ''}`}
                    onClick={() => setPaymentMethod(method.id)}
                  >
                    <strong>{method.label}</strong>
                    <span>{method.number}</span>
                  </button>
                ))}
              </div>

              {activePaymentAccount && (
                <div className="hb-payment-box">
                  <div className="hb-payment-box-top">
                    <div>
                      <small>Send Money via {activePaymentAccount.label} to Doctor&apos;s Number</small>
                      <div className="hb-payment-number-row">
                        <strong className="hb-payment-number">{activePaymentAccount.number}</strong>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => copyAccountNumber(activePaymentAccount.number)}
                        >
                          {copiedMsg || 'Copy Number'}
                        </button>
                      </div>
                    </div>
                    <div className="hb-fee-pill">
                      <small>Payable Amount</small>
                      <strong>৳{calculatedFee.toLocaleString()}</strong>
                    </div>
                  </div>
                  <p className="hb-muted">
                    Send <strong>৳{calculatedFee.toLocaleString()}</strong> to the {activePaymentAccount.label} number above, then enter your sender number and Transaction ID (TrxID) below so the doctor can verify your payment.
                  </p>

                  <div className="grid-2" style={{ marginTop: '12px' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Your {activePaymentAccount.label} Sender Number</label>
                      <input
                        className="form-input"
                        type="text"
                        required
                        placeholder="e.g. 017XXXXXXXX"
                        value={senderNumber}
                        onChange={(e) => setSenderNumber(e.target.value)}
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Transaction ID (TrxID)</label>
                      <input
                        className="form-input"
                        type="text"
                        required
                        placeholder="e.g. BKH9A2X7P1"
                        value={transactionRef}
                        onChange={(e) => setTransactionRef(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">
                3. Health records to share (optional)
              </label>
              <p className="hb-muted">
                Select only the records you want to attach to this consultation.
                Your doctor-data consent must be enabled in Privacy settings.
              </p>

              <div className="hb-log-selection">
                {logs.slice(0, 7).map((log) => (
                  <label className="hb-log-option" key={log.id}>
                    <input
                      type="checkbox"
                      checked={selectedLogIds.includes(log.id)}
                      onChange={() => toggleLog(log.id)}
                    />
                    <span>
                      <strong>{String(log.log_date).slice(0, 10)}</strong>
                      <small>{log.weight_kg} kg · {log.steps} steps</small>
                    </span>
                  </label>
                ))}
                {!logs.length && <p>No health records available.</p>}
              </div>
              <small>{selectedLogIds.length} record(s) selected</small>
            </div>

            <div className="form-group">
              <label className="form-label">4. Describe your concern</label>
              <textarea
                className="form-textarea"
                rows="4"
                maxLength="2000"
                required
                placeholder="Explain your health concern and what guidance you need..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
              <small className="hb-character-count">{question.length}/2000</small>
            </div>

            <button
              className="btn btn-primary"
              type="submit"
              disabled={submitting || !question.trim() || !senderNumber.trim() || !transactionRef.trim()}
            >
              {submitting
                ? 'Submitting Payment & Request...'
                : `Submit Payment & Request · ৳${calculatedFee.toLocaleString()}`}
            </button>
          </form>
        </div>
      )}

      <div className="hb-panel">
        <div className="hb-panel-heading">
          <div>
            <h3>My consultation history</h3>
            <p>Track payment verification status and doctor responses.</p>
          </div>
          <span className="hb-count">{consultations.length} requests</span>
        </div>

        {consultations.length === 0 ? (
          <div className="hb-empty">
            <span>📨</span>
            <strong>No consultations yet</strong>
            <p>Your consultation requests will appear here.</p>
          </div>
        ) : (
          <div className="hb-consultation-list">
            {consultations.map((c) => (
              <article className="hb-consultation-card" key={c.id}>
                <div className="hb-consultation-top">
                  <div>
                    <strong>{c.doctor_name}</strong>
                    <p>{c.specialty} · {c.plan_type} plan</p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {renderPaymentBadge(c.payment_status)}
                    <span className={`hb-status ${c.status === 'answered' ? 'answered' : 'pending'}`}>
                      {c.status}
                    </span>
                  </div>
                </div>

                <p><strong>Your question:</strong> {c.patient_question}</p>
                <div className="hb-consultation-meta">
                  <span>৳{Number(c.amount_paid_bdt).toLocaleString()} via <strong>{(c.payment_method || 'bkash').toUpperCase()}</strong></span>
                  {c.sender_number && <span>Sender: {c.sender_number}</span>}
                  <span>TrxID: <strong>{c.transaction_ref}</strong></span>
                </div>

                {c.doctor_advice ? (
                  <div className="hb-doctor-reply">
                    <strong>Doctor&apos;s response</strong>
                    <p>{c.doctor_advice}</p>
                    {c.followup_notes && (
                      <>
                        <strong>Follow-up plan</strong>
                        <p>{c.followup_notes}</p>
                      </>
                    )}
                  </div>
                ) : c.payment_status === 'rejected' ? (
                  <p className="hb-muted" style={{ color: '#b91c1c' }}>
                    The doctor could not verify this Transaction ID. Please submit a new request with valid payment details.
                  </p>
                ) : c.payment_status !== 'paid' ? (
                  <p className="hb-muted">
                    Waiting for {c.doctor_name} to verify your {(c.payment_method || 'bkash').toUpperCase()} payment (TrxID: {c.transaction_ref}).
                  </p>
                ) : (
                  <p className="hb-muted">Payment verified! You can chat 1-to-1 with {c.doctor_name} below while waiting for formal advice.</p>
                )}

                <ConsultationChatBox
                  consultationId={c.id}
                  paymentStatus={c.payment_status}
                  currentRole="user"
                  otherPartyName={c.doctor_name}
                />
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
