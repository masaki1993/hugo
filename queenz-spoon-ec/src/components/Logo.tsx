export function LogoMark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 60" aria-hidden="true" focusable="false">
      <path d="M8 15 11 4l5.5 6L20 2l3.5 8L29 4l3 11z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M8.5 18.5h23" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="20" cy="32" rx="9" ry="10.5" fill="currentColor" />
      <rect x="18.4" y="41" width="3.2" height="17" rx="1.6" fill="currentColor" />
    </svg>
  );
}

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <span className="whitespace-nowrap font-[family-name:var(--font-latin)] text-2xl font-semibold leading-none tracking-wide">
      Queen<span className={`italic ${light ? 'text-rose-soft' : 'text-rose'}`}>’z</span> Spoon
    </span>
  );
}
