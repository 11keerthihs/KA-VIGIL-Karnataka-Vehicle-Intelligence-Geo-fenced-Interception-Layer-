import React from 'react';

interface PlateBadgeProps {
  plate: string;
  plateStyle?: 'WHITE_PRIVATE' | 'YELLOW_COMMERCIAL' | 'GREEN_EV' | 'BLACK_RENTAL' | 'OTHER';
  size?: 'sm' | 'md' | 'lg';
}

export const PlateBadge: React.FC<PlateBadgeProps> = ({
  plate,
  plateStyle = 'WHITE_PRIVATE',
  size = 'md',
}) => {
  const surfaceClass =
    plateStyle === 'YELLOW_COMMERCIAL'
      ? 'bg-amber-300 text-slate-950 border-slate-800'
      : plateStyle === 'GREEN_EV'
      ? 'bg-emerald-600 text-white border-emerald-900'
      : plateStyle === 'BLACK_RENTAL'
      ? 'bg-slate-900 text-amber-300 border-slate-700'
      : 'bg-white text-slate-950 border-slate-800';

  const sizeClass =
    size === 'lg'
      ? 'text-xl px-3.5 py-1.5 tracking-widest'
      : size === 'sm'
      ? 'text-xs px-2 py-0.5 tracking-wider'
      : 'text-sm px-2.5 py-1 tracking-wider';

  return (
    <span
      className={`inline-flex items-center border-2 rounded font-mono font-bold whitespace-nowrap select-all ${surfaceClass} ${sizeClass}`}
    >
      <span className="text-[10px] font-sans font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-1 rounded-xs mr-2 tracking-normal">
        IND
      </span>
      {plate}
    </span>
  );
};
