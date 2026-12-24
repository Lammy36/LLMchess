import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type { ModelOption } from '../game/types';

interface ModelSelectorProps {
  models: ModelOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function ModelSelector({
  models,
  value,
  onChange,
  placeholder = 'Search or select a model…',
}: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const selectedOption = useMemo(
    () => models.find((m) => m.id === value) || null,
    [models, value]
  );

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return models;
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    return models.filter((m) => {
      const haystack = `${m.id} ${m.label} ${m.ownedBy || ''}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [models, query]);

  const trimmedQuery = query.trim();
  const hasExactCustom =
    trimmedQuery.length > 0 &&
    !models.some((m) => m.id.toLowerCase() === trimmedQuery.toLowerCase());

  const totalItems = filtered.length + (hasExactCustom ? 1 : 0);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const id = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutsideClick);
    return () => window.removeEventListener('mousedown', onOutsideClick);
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLButtonElement>(`[data-idx="${activeIndex}"]`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const commitSelection = (modelId: string) => {
    onChange(modelId);
    setQuery('');
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        id="model-select"
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls="model-selector-listbox"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full min-h-[40px] px-3 py-1.5 rounded-md bg-[#1e1c1a] border text-left flex items-center justify-between gap-2 transition-colors ${
          open ? 'border-[#81b64c] ring-1 ring-[#81b64c]/40' : 'border-[#403d38] hover:border-[#5a564f]'
        }`}
      >
        <div className="min-w-0 flex-1">
          {value ? (
            <div className="flex flex-col leading-tight">
              <span className="text-sm font-mono font-medium text-[#f5f5f4] truncate">
                {selectedOption?.id || value}
              </span>
              {selectedOption?.ownedBy && (
                <span className="text-[11px] text-[#9b978f] truncate">
                  {selectedOption.ownedBy}
                </span>
              )}
            </div>
          ) : (
            <span className="text-sm text-[#78746d] truncate">{placeholder}</span>
          )}
        </div>

        <ChevronDown
          className={`w-4 h-4 text-[#9e9a93] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#9fd26b]' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 rounded-lg bg-[#1d1b18] border border-[#4a4640] shadow-[0_14px_38px_rgba(0,0,0,0.65)] overflow-hidden anim-dropdown-enter">
          {/* Search input */}
          <div className="p-2 border-b border-[#34312d] flex items-center gap-2 bg-[#23211d]">
            <Search className="w-3.5 h-3.5 text-[#9c9891] shrink-0 ml-1" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActiveIndex((idx) => (totalItems > 0 ? (idx + 1) % totalItems : 0));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActiveIndex((idx) => (totalItems > 0 ? (idx - 1 + totalItems) % totalItems : 0));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (activeIndex < filtered.length) {
                    commitSelection(filtered[activeIndex].id);
                  } else if (hasExactCustom) {
                    commitSelection(trimmedQuery);
                  }
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setOpen(false);
                }
              }}
              placeholder={models.length > 0 ? `Search ${models.length} models…` : 'Type any model ID…'}
              aria-label="Search models"
              autoComplete="off"
              spellCheck={false}
              className="w-full h-7 bg-transparent text-xs font-mono text-[#f5f5f4] placeholder:text-[#7c7871] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                className="w-5 h-5 rounded text-[#9c9891] hover:text-white flex items-center justify-center shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Count line */}
          {models.length > 0 && (
            <div className="px-3 py-1.5 text-[11px] text-[#8f8b84] border-b border-[#2c2925] flex items-center justify-between">
              <span className="tabular-nums">
                {filtered.length} of {models.length} models
              </span>
              <span>↑↓ navigate · Enter select</span>
            </div>
          )}

          {/* Options list */}
          <div
            ref={listRef}
            id="model-selector-listbox"
            role="listbox"
            aria-label="Available models"
            className="max-h-[240px] overflow-y-auto chess-scroll py-1"
          >
            {filtered.map((m, idx) => {
              const isSelected = m.id === value;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="option"
                  data-idx={idx}
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => commitSelection(m.id)}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                    isActive ? 'bg-[#33302b]' : 'bg-transparent'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-mono font-medium text-[#f2f0ec] truncate">
                      {m.id}
                    </div>
                    {m.ownedBy && (
                      <div className="text-[11px] text-[#949088] truncate">
                        {m.ownedBy}
                      </div>
                    )}
                  </div>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-[#9fd26b] shrink-0" />
                  )}
                </button>
              );
            })}

            {hasExactCustom && (
              <button
                type="button"
                role="option"
                data-idx={filtered.length}
                aria-selected={value === trimmedQuery}
                onMouseEnter={() => setActiveIndex(filtered.length)}
                onClick={() => commitSelection(trimmedQuery)}
                className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 border-t border-[#2f2c28] transition-colors ${
                  activeIndex === filtered.length ? 'bg-[#33302b]' : 'bg-transparent'
                }`}
              >
                <span className="text-xs text-[#d8d5cf] truncate">
                  Use custom model: <span className="font-mono font-semibold text-[#9fd26b]">{trimmedQuery}</span>
                </span>
              </button>
            )}

            {filtered.length === 0 && !hasExactCustom && (
              <div className="px-3 py-6 text-center text-xs text-[#8f8b84]">
                {models.length === 0
                  ? 'Fetch models above or start typing a model ID.'
                  : 'No models match your search.'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
