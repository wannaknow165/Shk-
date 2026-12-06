import { UploadCloud } from 'lucide-react';
import { SpatialLayoutMode } from '../gallery/types';

interface TopBarProps {
  layoutMode: SpatialLayoutMode;
  onChangeLayout: (mode: SpatialLayoutMode) => void;
  onResetOverview: () => void;
  onOpenDashboard: () => void;
}

export function TopBar({
  layoutMode,
  onChangeLayout,
  onResetOverview,
  onOpenDashboard,
}: TopBarProps) {
  return (
    <header className="fixed top-0 inset-x-0 z-20 flex items-center justify-between gap-8 px-6 py-3.5 bg-[#0B0E15]/92 border-b border-white/10">
      {/* Zone 1: Single text element wordmark */}
      <button
        type="button"
        onClick={onResetOverview}
        className="font-display text-lg font-bold tracking-tight text-white hover:text-[#E5A93C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        Grokbots Gallery
      </button>

      {/* Zone 2: 4 clean single-line navigation links */}
      <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300" aria-label="תצוגות גלריה">
        <button
          type="button"
          onClick={onResetOverview}
          className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          סקירה חופשית
        </button>
        <button
          type="button"
          onClick={() => onChangeLayout('constellation')}
          className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            layoutMode === 'constellation' ? 'text-[#E5A93C]' : 'hover:text-white'
          }`}
        >
          כנפי נושאים
        </button>
        <button
          type="button"
          onClick={() => onChangeLayout('helix')}
          className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            layoutMode === 'helix' ? 'text-[#E5A93C]' : 'hover:text-white'
          }`}
        >
          ספירלת 3D
        </button>
        <button
          type="button"
          onClick={() => onChangeLayout('typeRings')}
          className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            layoutMode === 'typeRings' ? 'text-[#E5A93C]' : 'hover:text-white'
          }`}
        >
          טבעות לפי סוג
        </button>
      </nav>

      {/* Zone 3: 1 primary action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenDashboard}
          data-testid="open-drive-dashboard-btn"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#090B10] bg-[#E5A93C] hover:bg-[#eeb955] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UploadCloud className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>העלאה ו-Drive</span>
        </button>
      </div>
    </header>
  );
}
