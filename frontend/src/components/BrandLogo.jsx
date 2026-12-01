import React from 'react';

export default function BrandLogo({ onClick, compact = false, darkText = false }) {
  return (
    <button
      type="button"
      className={`brand-logo ${compact ? 'brand-logo-compact' : ''} ${darkText ? 'brand-logo-dark-text' : ''}`}
      onClick={onClick}
      aria-label="HealthBook home"
    >
      <span className="brand-icon">
        <svg viewBox="0 0 52 52" role="img" aria-label="HealthBook heart pulse logo">
          <defs>
            <linearGradient id="hbHeartGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="55%" stopColor="#0D9488" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <path
            d="M26 45 C26 45 7 33.5 7 18.8 C7 12.6 11.8 8 17.6 8 C21.2 8 24.3 9.8 26 12.6 C27.7 9.8 30.8 8 34.4 8 C40.2 8 45 12.6 45 18.8 C45 33.5 26 45 26 45 Z"
            fill="url(#hbHeartGrad)"
          />
          <path
            d="M13 24.5 H19.5 L22.5 18 L26 30.5 L29.2 21.5 L31.8 24.5 H39"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>

      <span className="brand-word">
        <strong>Health</strong><span>Book</span>
        {!compact && <small>BETTER HEALTH. BRIGHTER LIFE.</small>}
      </span>
    </button>
  );
}
