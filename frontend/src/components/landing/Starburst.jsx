export default function Starburst({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 80 80" aria-hidden="true" fill="#ffd700">
      <polygon points="40,2 44,28 62,10 50,32 78,30 56,44 72,66 46,52 44,78 40,54 36,78 34,52 8,66 24,44 2,30 30,32 18,10 36,28" />
    </svg>
  );
}
