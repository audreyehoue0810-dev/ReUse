/**
 * Badge pour afficher le type de transaction (Vente, Don, Échange), l'état ou un statut.
 */
export default function Badge({ children, variant = 'neutral', className = '' }) {
  const variants = {
    lime: 'bg-reuse-lime text-reuse-black',
    olive: 'bg-reuse-olive text-white',
    black: 'bg-reuse-black text-white',
    neutral: 'bg-reuse-surface text-reuse-black border border-reuse-border',
    gift: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    exchange: 'bg-amber-50 text-amber-800 border border-amber-200',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tracking-tight ${variants[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
