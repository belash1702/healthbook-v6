import React, { useState } from 'react';
import api from '../api/client';
import BrandLogo from './BrandLogo';

export default function AuthForm({ onAuthSuccess, setActiveTab }) {
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('user');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    age: 25,
    sex: 'Male',
    height_cm: 170,
    wellness_goal: 'Improve daily steps and sleep consistency',
    specialty: '',
    license_number: '',
    bio: '',
    billing_model: 'both',
    hourly_rate_bdt: 800,
    monthly_rate_bdt: 3000,
    bkash_number: '',
    nagad_number: ''
  });

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const passwordStrength = (password) => {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';

      const payload = mode === 'login'
        ? {
            email: form.email.trim(),
            password: form.password
          }
        : {
            ...form,
            email: form.email.trim(),
            role
          };

      const res = await api.post(endpoint, payload);

      localStorage.setItem('wellness_token', res.data.token);
      onAuthSuccess(res.data.user);
    } catch (err) {
      setError(
        err.response?.data?.error ||
        'Unable to connect. Please check your credentials or server connection.'
      );
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (newMode) => {
    setMode(newMode);
    setError('');
    setShowPassword(false);
  };

  const strength = passwordStrength(form.password);

  return (
    <section className="v6-auth-shell">
      <div className="v6-auth-orb orb-one" aria-hidden="true" />
      <div className="v6-auth-orb orb-two" aria-hidden="true" />

      <div className="v6-auth-container">
        {/* Left Airy Clinical Value Column */}
        <div className="v6-auth-left">
          <div className="v6-auth-brand-header">
            <BrandLogo darkText onClick={() => setActiveTab?.('home')} />
          </div>

          <ul className="v6-auth-checklist">
            <li>
              <span className="v6-check-circle">📊</span>
              <span>Track your daily health metrics</span>
            </li>
            <li>
              <span className="v6-check-circle">✦</span>
              <span>Get personalized AI wellness recommendations</span>
            </li>
            <li>
              <span className="v6-check-circle">🩺</span>
              <span>Consult verified specialist doctors</span>
            </li>
            <li>
              <span className="v6-check-circle">🛡️</span>
              <span>Manage your consent & health privacy</span>
            </li>
          </ul>

          {/* Clean Decorative Clinical Pulse Graphic */}
          <div className="v6-auth-illustration">
            <div className="v6-auth-pulse-card">
              <div className="v6-pulse-heart">♡</div>
              <div>
                <strong>Encrypted Health Vault</strong>
                <small>JWT authentication & role-verified care</small>
              </div>
            </div>

            {setActiveTab && (
              <button
                type="button"
                className="v6-guest-ai-pill"
                onClick={() => setActiveTab('public-chat')}
              >
                ✦ Try AI Wellness Assistant without signing in →
              </button>
            )}
          </div>
        </div>

        {/* Right Crisp White Floating Auth Card */}
        <div className="v6-auth-card">
          <div className="v6-auth-card-head">
            <h2>{mode === 'login' ? 'Welcome Back 👋' : 'Create Account ✨'}</h2>
            <p>
              {mode === 'login'
                ? 'Sign in to your HealthBook account'
                : 'Register as a patient or clinician to get started'}
            </p>
          </div>

          <div className="v6-auth-tabs">
            <button
              type="button"
              className={mode === 'login' ? 'active' : ''}
              onClick={() => switchMode('login')}
            >
              Sign In
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'active' : ''}
              onClick={() => switchMode('register')}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="auth-error">
              <span>⚠</span> {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="v6-auth-form">
            {mode === 'register' && (
              <>
                <div className="form-group">
                  <label className="form-label">I want to register as</label>
                  <div className="auth-role-options">
                    <button
                      type="button"
                      className={role === 'user' ? 'active' : ''}
                      onClick={() => setRole('user')}
                    >
                      <span>👤</span>
                      <strong>Patient</strong>
                      <small>Track my health</small>
                    </button>

                    <button
                      type="button"
                      className={role === 'doctor' ? 'active' : ''}
                      onClick={() => setRole('doctor')}
                    >
                      <span>🩺</span>
                      <strong>Doctor</strong>
                      <small>Provide care</small>
                    </button>
                  </div>
                  {role === 'doctor' && (
                    <p className="auth-helper">
                      Doctor accounts require administrator credential verification before clinical features unlock.
                    </p>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Full name</label>
                  <input
                    className="form-input"
                    name="full_name"
                    required
                    value={form.full_name}
                    onChange={handleChange}
                    placeholder="Enter your full name"
                  />
                </div>
              </>
            )}

            <div className="form-group">
              <label className="form-label">Email address</label>
              <input
                className="form-input"
                type="email"
                name="email"
                required
                value={form.email}
                onChange={handleChange}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <div className="auth-password-wrap">
                <input
                  className="form-input"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Enter your password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>

              {mode === 'register' && form.password && (
                <div className="password-strength">
                  <div className="password-strength-bars">
                    {[1, 2, 3, 4].map((n) => (
                      <span
                        key={n}
                        className={strength >= n ? `strength-${strength}` : ''}
                      />
                    ))}
                  </div>
                  <small>
                    {strength <= 1 ? 'Weak password' :
                     strength === 2 ? 'Fair password' :
                     strength === 3 ? 'Good password' : 'Strong password'}
                  </small>
                </div>
              )}
            </div>

            {mode === 'register' && role === 'user' && (
              <>
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Age</label>
                    <input
                      className="form-input"
                      type="number"
                      min="1"
                      max="120"
                      name="age"
                      value={form.age}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Height (cm)</label>
                    <input
                      className="form-input"
                      type="number"
                      min="1"
                      name="height_cm"
                      required
                      value={form.height_cm}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Wellness goal</label>
                  <input
                    className="form-input"
                    name="wellness_goal"
                    value={form.wellness_goal}
                    onChange={handleChange}
                    placeholder="Your primary wellness goal"
                  />
                </div>
              </>
            )}

            {mode === 'register' && role === 'doctor' && (
              <>
                <div className="form-group">
                  <label className="form-label">Medical specialty</label>
                  <input
                    className="form-input"
                    name="specialty"
                    required
                    value={form.specialty}
                    onChange={handleChange}
                    placeholder="e.g. Internal Medicine & Lifestyle"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Medical license / BMDC registration number</label>
                  <input
                    className="form-input"
                    name="license_number"
                    required
                    value={form.license_number}
                    onChange={handleChange}
                    placeholder="Enter your registration number"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Consultation billing model</label>
                  <select
                    className="form-select"
                    name="billing_model"
                    value={form.billing_model}
                    onChange={handleChange}
                  >
                    <option value="both">Hourly and Monthly</option>
                    <option value="hourly">Hourly only</option>
                    <option value="monthly">Monthly only</option>
                  </select>
                </div>

                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">Hourly fee (BDT)</label>
                    <input
                      className="form-input"
                      type="number"
                      name="hourly_rate_bdt"
                      value={form.hourly_rate_bdt}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Monthly fee (BDT)</label>
                    <input
                      className="form-input"
                      type="number"
                      name="monthly_rate_bdt"
                      value={form.monthly_rate_bdt}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">bKash Number (for payments)</label>
                    <input
                      className="form-input"
                      type="text"
                      name="bkash_number"
                      value={form.bkash_number}
                      onChange={handleChange}
                      placeholder="e.g. 017XXXXXXXX"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Nagad Number (for payments)</label>
                    <input
                      className="form-input"
                      type="text"
                      name="nagad_number"
                      value={form.nagad_number}
                      onChange={handleChange}
                      placeholder="e.g. 018XXXXXXXX"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Short professional bio</label>
                  <textarea
                    className="form-textarea"
                    rows="3"
                    name="bio"
                    value={form.bio}
                    onChange={handleChange}
                    placeholder="Briefly describe your clinical experience..."
                  />
                </div>
              </>
            )}

            <button
              className="v6-btn-gradient v6-auth-submit"
              type="submit"
              disabled={loading}
            >
              {loading
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign In →'
                  : 'Create Account →'}
            </button>
          </form>

          <div className="v6-auth-switch-foot">
            {mode === 'login' ? (
              <>
                Don&apos;t have an account?{' '}
                <button type="button" onClick={() => switchMode('register')}>
                  Create Account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button type="button" onClick={() => switchMode('login')}>
                  Sign In
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
