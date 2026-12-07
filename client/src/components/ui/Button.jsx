/**
 * Bouton réutilisable du Design System ReUse (inspiré du style éditorial olive & citron).
 * Variantes :
 * - primary   : Vert olive profond (#2F3A2B) + texte blanc (CTA principal comme sur la maquette)
 * - lime      : Vert citron (#C5F36A) + texte sombre (#1E241C) pour les actions énergiques
 * - secondary : Noir/charbon (#1E241C) + texte blanc
 * - outline   : Fond blanc + bordure douce
 * - ghost     : Transparent avec léger survol
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}) {
  const baseStyles =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-full transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-reuse-olive/25 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]';

  const variants = {
    primary: 'bg-reuse-olive text-white hover:bg-reuse-olive-hover shadow-sm',
    lime: 'bg-reuse-lime text-reuse-black hover:bg-reuse-lime-hover shadow-sm',
    secondary: 'bg-reuse-black text-white hover:bg-neutral-800 shadow-sm',
    outline:
      'bg-white text-reuse-black border border-reuse-border hover:border-reuse-olive hover:bg-reuse-surface',
    ghost: 'bg-transparent text-reuse-black hover:bg-reuse-surface',
  };

  const sizes = {
    sm: 'px-4 py-2 text-xs',
    md: 'px-5 py-2.5 text-sm',
    lg: 'px-7 py-3.5 text-base',
  };

  return (
    <button
      type={type}
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
