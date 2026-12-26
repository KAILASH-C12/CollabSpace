export function BrandLogo({ className = "" }) {
  return (
    <div className={`brand-logo ${className}`.trim()} aria-label="HangClub">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none" focusable="false">
          <path
            d="M5.5 8.5a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-4.8l-5.2 3.8v-3.8h-2a4 4 0 0 1-4-4z"
            fill="rgba(255,255,255,.12)"
            stroke="white"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 15.5h9a3.5 3.5 0 0 1 3.5 3.5v3a3.5 3.5 0 0 1-3.5 3.5h-2.3l-3.7 2.6v-2.6h-3a3.5 3.5 0 0 1-3.5-3.5"
            stroke="#e2d7ff"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="brand-wordmark">
        <span>Hang</span>
        <span className="brand-wordmark-accent">Club</span>
      </span>
    </div>
  );
}
