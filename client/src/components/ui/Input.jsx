/**
 * Champ de saisie stylisé avec label et message d'erreur optionnel.
 */
export default function Input({ label, error, icon: Icon, className = '', ...props }) {
  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label className="text-sm font-medium text-reuse-black">{label}</label>
      )}
      <div className="relative">
        {Icon && (
          <Icon className="w-4 h-4 text-reuse-gray absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
        <input
          className={`w-full rounded-xl border bg-white px-4 py-2.5 text-sm text-reuse-black placeholder:text-reuse-gray/70 transition-colors focus:outline-none focus:border-reuse-black ${
            Icon ? 'pl-10' : ''
          } ${error ? 'border-red-500' : 'border-reuse-border'} ${className}`}
          {...props}
        />
      </div>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
