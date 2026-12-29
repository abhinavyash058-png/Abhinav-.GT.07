export function BmwEmblem({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex flex-col items-start select-none" aria-label="Bayern GP '92">
      <div className="flex items-center gap-3 mb-2">
        <svg
          width={compact ? 34 : 44}
          height={compact ? 22 : 28}
          viewBox="0 0 44 28"
          fill="none"
          aria-hidden="true"
        >
          <polygon points="8,0 19,0 11,28 0,28" fill="#0093d0" />
          <polygon points="20,0 31,0 23,28 12,28" fill="#1d3c8c" />
          <polygon points="32,0 44,0 36,28 24,28" fill="#d9252a" />
        </svg>
        <span
          className="font-pixel text-[#f4f1ea] tracking-widest hud-text-shadow"
          style={{ fontSize: compact ? '10px' : '12px' }}
        >
          BMW ONLY EDITION
        </span>
      </div>
      <div className="flex items-baseline gap-3">
        <h1
          className="font-display italic tracking-tight text-[#f4f1ea] hud-text-shadow leading-none"
          style={{
            fontSize: compact ? 'clamp(1.75rem, 3vw, 2.5rem)' : 'clamp(2.6rem, 5.5vw, 4.4rem)',
            textWrap: 'balance',
          }}
        >
          BAYERN GP
        </h1>
        <span
          className="font-pixel text-[#f59e0b] hud-text-shadow leading-none"
          style={{ fontSize: compact ? '1.1rem' : 'clamp(1.4rem, 2.8vw, 2.2rem)' }}
        >
          &apos;92
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full max-w-[360px] m-stripe-bar" aria-hidden="true" />
    </div>
  );
}
