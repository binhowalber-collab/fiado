import { useState } from 'react';

interface CompanyLogoProps {
  size?: 'sm' | 'md' | 'lg';
  storeName?: string;
}

export function CompanyLogo({ size = 'md', storeName = 'GOLDBLAACK' }: CompanyLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
        ? 'h-11 w-11 text-sm'
        : 'h-9 w-9 text-xs';

  if (imgFailed) {
    return (
      <div
        className={`${dims} flex shrink-0 items-center justify-center rounded-full border border-amber-500/40 bg-slate-900 font-display font-bold text-amber-400`}
        aria-label={storeName}
      >
        {storeName.slice(0, 2).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src="/assets/aistudio/image_dc53b9d6.png"
      alt={`Logo ${storeName}`}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${dims} shrink-0 rounded-full border border-amber-500/40 bg-slate-950 object-cover`}
    />
  );
}
