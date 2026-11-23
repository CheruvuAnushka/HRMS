import { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronDown, Check, X } from 'lucide-react';

interface Option {
  value: string;
  label: string;
}

interface SearchableDropdownProps {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  className?: string;
  buttonClassName?: string;
  allowClear?: boolean;
  disabled?: boolean;
}

export default function SearchableDropdown({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  error,
  className,
  buttonClassName,
  allowClear = false,
  disabled = false,
}: SearchableDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && wrapperRef.current.contains(event.target as Node)) {
        return;
      }
      if (menuRef.current && menuRef.current.contains(event.target as Node)) {
        return;
      }
      setIsOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen && wrapperRef.current) {
      setRect(wrapperRef.current.getBoundingClientRect());
      
      const handleScroll = (e: Event) => {
        if (menuRef.current && menuRef.current.contains(e.target as Node)) {
          return;
        }
        setIsOpen(false);
      };
      
      window.addEventListener('scroll', handleScroll, true);
      window.addEventListener('resize', handleScroll);
      return () => {
        window.removeEventListener('scroll', handleScroll, true);
        window.removeEventListener('resize', handleScroll);
      };
    }
  }, [isOpen]);

  const menuStyle = useMemo(() => {
    if (!rect) return {};
    const menuWidth = Math.max(rect.width, 180);
    let left = rect.left;
    if (left + menuWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - menuWidth - 8);
    }
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpwards = spaceBelow < 280 && rect.top > spaceBelow;
    const top = openUpwards ? Math.max(8, rect.top - Math.min(280, rect.top - 8) - 4) : rect.bottom + 4;
    return {
      top,
      left,
      width: menuWidth,
      maxHeight: 280
    };
  }, [rect]);

  const filteredOptions = options.filter((opt) =>
    opt.label.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className={`relative ${className || ''}`} ref={wrapperRef}>
      <div
        className={
          buttonClassName ||
          `w-full px-3 py-2 bg-surface border rounded-lg text-sm flex items-center justify-between cursor-pointer focus-within:ring-2 focus-within:ring-primary-500 ${
            error ? 'border-danger-500' : 'border-border'
          } ${disabled ? 'opacity-60 cursor-not-allowed pointer-events-none' : ''}`
        }
        onClick={() => {
          if (disabled) return;
          setIsOpen(!isOpen);
          if (!isOpen && wrapperRef.current) {
            setRect(wrapperRef.current.getBoundingClientRect());
          }
        }}
      >
        <span className={selectedOption ? 'text-text-primary truncate' : 'text-text-secondary truncate'}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <div className="flex items-center gap-1 shrink-0 ml-1.5">
          {allowClear && Boolean(value) && (
            <span
              role="button"
              tabIndex={0}
              className="p-0.5 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-600 cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
                setSearch('');
              }}
              title="Clear selection"
            >
              <X size={12} />
            </span>
          )}
          <ChevronDown size={14} className="text-text-muted shrink-0" />
        </div>
      </div>

      {isOpen && rect && createPortal(
        <div 
          ref={menuRef}
          className="fixed z-[9999] bg-surface-light border border-border rounded-lg shadow-xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-100"
          style={menuStyle}
        >
          <div className="p-2 border-b border-border relative">
            <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              autoFocus
              className="w-full pl-8 pr-3 py-1.5 bg-surface border border-border rounded-md text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-primary-500"
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <div className="max-h-60 overflow-y-auto p-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-3 text-sm text-text-muted text-center">No options found</div>
            ) : (
              filteredOptions.map((opt) => (
                <div
                  key={opt.value}
                  className={`px-3 py-2 text-sm rounded-md cursor-pointer flex items-center justify-between ${
                    opt.value === value
                      ? 'bg-primary-50 text-primary-700 font-medium'
                      : 'text-text-primary hover:bg-surface-hover'
                  }`}
                  onClick={() => {
                    onChange(opt.value);
                    setIsOpen(false);
                    setSearch('');
                  }}
                >
                  <span className="truncate pr-2">{opt.label}</span>
                  {opt.value === value && <Check size={14} className="shrink-0 ml-2" />}
                </div>
              ))
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
