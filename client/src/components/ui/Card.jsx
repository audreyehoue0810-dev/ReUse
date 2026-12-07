/**
 * Conteneur carte blanc pur épuré posé sur le fond sauge clair, avec coins généreux.
 */
export default function Card({ children, hoverable = false, className = '' }) {
  return (
    <div
      className={`bg-white/95 backdrop-blur-sm border border-reuse-border rounded-3xl shadow-card ${
        hoverable
          ? 'transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover'
          : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}
