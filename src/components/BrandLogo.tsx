interface BrandLogoProps {
  compact?: boolean;
  showSubtitle?: boolean;
}

export function BrandLogo({ compact = false, showSubtitle = true }: BrandLogoProps) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      {/* Emblem geometris terinspirasi susunan bata & atap bangunan */}
      <div
        className={`${
          compact ? 'w-8 h-8 rounded-md' : 'w-9 h-9 rounded-lg'
        } bg-[#164E32] text-white flex items-center justify-center shrink-0`}
        aria-hidden="true"
      >
        <svg
          width={compact ? 18 : 20}
          height={compact ? 18 : 20}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M3 10.5L12 4L21 10.5"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="5" y="12.5" width="6" height="3.2" rx="0.6" fill="currentColor" />
          <rect x="13" y="12.5" width="6" height="3.2" rx="0.6" fill="currentColor" opacity="0.82" />
          <rect x="5" y="17.3" width="9" height="3.2" rx="0.6" fill="currentColor" opacity="0.9" />
          <rect x="15.8" y="17.3" width="3.2" height="3.2" rx="0.6" fill="currentColor" opacity="0.65" />
        </svg>
      </div>
      <div className="min-w-0">
        <div
          className={`${
            compact ? 'text-[13px]' : 'text-[15px]'
          } font-bold tracking-tight text-[#171D19] leading-tight whitespace-nowrap truncate`}
        >
          TB. MALIK TIGA JAYA
        </div>
        {showSubtitle && (
          <div className="text-[11px] font-medium text-[#5C6660] leading-tight mt-0.5 truncate">
            Catatan Stok &amp; Pendapatan
          </div>
        )}
      </div>
    </div>
  );
}
