/**
 * Logo typographique ReUse sans icône écologique :
 * utilise la police éditoriale sculptée Fraunces (variantes SOFT & WONK)
 * aux couleurs exactes du site (#2F3A2B / #1E241C / #C5F36A).
 */
export default function ReUseWordmark({ variant = 'light', className = 'text-3xl' }) {
  const isDarkBg = variant === 'dark';

  return (
    <span
      className={`font-brand font-black tracking-[-0.04em] leading-none select-none inline-flex items-baseline ${
        isDarkBg ? 'text-white' : 'text-reuse-olive'
      } ${className}`}
      style={{
        fontVariationSettings: '"SOFT" 100, "WONK" 1, "opsz" 72',
      }}
    >
      <span>Re</span>
      <span
        className={
          isDarkBg
            ? 'text-reuse-lime'
            : 'text-reuse-black underline decoration-reuse-lime-vivid decoration-[3.5px] underline-offset-4'
        }
      >
        Use
      </span>
    </span>
  );
}
