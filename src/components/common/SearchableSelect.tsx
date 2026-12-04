import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, Star, X } from 'lucide-react';

export interface SearchableOption {
  value: string;
  label: string;
  subtitle?: string;
  isFavorite?: boolean;
  metaText?: string;
}

interface SearchableSelectProps {
  label?: string;
  value: string;
  options: SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  allowClear?: boolean;
  showFavoritesFilter?: boolean;
  onChange: (value: string) => void;
  onToggleFavorite?: (value: string) => void;
  actionLabel?: string;
  onAction?: () => void;
  ariaLabel?: string;
  className?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  label,
  value,
  options,
  placeholder = 'Select...',
  searchPlaceholder = 'Search options...',
  emptyText = 'No matching options',
  disabled = false,
  allowClear = false,
  showFavoritesFilter = false,
  onChange,
  onToggleFavorite,
  actionLabel,
  onAction,
  ariaLabel,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [onlyFavs, setOnlyFavs] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value),
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options.filter((opt) => {
      if (onlyFavs && !opt.isFavorite) return false;
      if (!q) return true;
      return (
        opt.label.toLowerCase().includes(q) ||
        (opt.subtitle?.toLowerCase().includes(q) ?? false) ||
        (opt.metaText?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [options, query, onlyFavs]);

  const hasAnyFavs = useMemo(
    () => options.some((o) => o.isFavorite),
    [options],
  );

  const handleSelect = (nextVal: string) => {
    onChange(nextVal);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel ?? label ?? placeholder}
          onClick={() => {
            if (!disabled) {
              setOpen((prev) => !prev);
              setQuery('');
            }
          }}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg border text-left transition-colors ${
            disabled
              ? 'bg-[#0A0D12]/60 border-[#1E2634] text-[#64748B] cursor-not-allowed'
              : open
              ? 'bg-[#0A0D12] border-[#3B82F6] text-[#F1F5F9] cursor-pointer'
              : 'bg-[#0A0D12] border-[#242D3D] hover:border-[#334155] text-[#F1F5F9] cursor-pointer'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0 flex-1">
            {selectedOption?.isFavorite && (
              <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B] shrink-0" />
            )}
            <span
              className={`truncate ${
                selectedOption ? 'text-[#F1F5F9]' : 'text-[#64748B]'
              }`}
            >
              {selectedOption ? selectedOption.label : placeholder}
            </span>
          </span>

          <span className="flex items-center gap-1 shrink-0">
            {allowClear && value && !disabled && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear selection"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    onChange('');
                  }
                }}
                className="p-0.5 text-[#64748B] hover:text-[#F1F5F9] rounded"
              >
                <X className="w-3.5 h-3.5" />
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 text-[#64748B] transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </span>
        </button>
      </div>

      {open && (
        <div
          role="listbox"
          className="absolute z-50 mt-1.5 w-full min-w-[240px] rounded-lg border border-[#2D3B52] bg-[#11161F] shadow-2xl overflow-hidden"
        >
          {/* Search Input Header */}
          <div className="p-2 border-b border-[#1E2634] flex items-center gap-1.5 bg-[#0D1219]">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md bg-[#0A0D12] border border-[#242D3D] text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
            {(showFavoritesFilter || hasAnyFavs) && (
              <button
                type="button"
                onClick={() => setOnlyFavs((p) => !p)}
                title={onlyFavs ? 'Show all options' : 'Filter favorites only'}
                className={`p-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                  onlyFavs
                    ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#F59E0B]'
                    : 'bg-[#0A0D12] border-[#242D3D] text-[#64748B] hover:text-[#CBD5E1]'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${onlyFavs ? 'fill-[#F59E0B]' : ''}`}
                />
              </button>
            )}
          </div>

          {/* Options List */}
          <div className="max-h-56 overflow-y-auto divide-y divide-[#1A212E]">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-[#64748B]">
                {emptyText}
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <div
                    key={opt.value}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(opt.value)}
                    className={`px-3 py-2 flex items-start justify-between gap-2 text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#1D283A] text-[#F1F5F9]'
                        : 'text-[#CBD5E1] hover:bg-[#161D2A]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
                        )}
                        <span className="font-medium truncate">{opt.label}</span>
                        {opt.metaText && (
                          <span className="text-[10px] font-mono text-[#64748B] shrink-0">
                            · {opt.metaText}
                          </span>
                        )}
                      </div>
                      {opt.subtitle && (
                        <div className="text-[11px] text-[#64748B] truncate mt-0.5">
                          {opt.subtitle}
                        </div>
                      )}
                    </div>

                    {onToggleFavorite && (
                      <button
                        type="button"
                        aria-label={`Toggle favorite for ${opt.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(opt.value);
                        }}
                        className="p-1 text-[#64748B] hover:text-[#F59E0B] shrink-0 cursor-pointer"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            opt.isFavorite
                              ? 'text-[#F59E0B] fill-[#F59E0B]'
                              : ''
                          }`}
                        />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {actionLabel && onAction && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAction();
              }}
              className="w-full px-3 py-2 border-t border-[#242D3D] bg-[#0D1219] hover:bg-[#171F2E] text-xs font-medium text-[#3B82F6] flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{actionLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
