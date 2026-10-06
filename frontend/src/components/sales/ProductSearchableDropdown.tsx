import { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronDown, Check, Sparkles, X, Tag } from 'lucide-react';

export interface ProductCatalogItem {
  id: string;
  name: string;
  category?: string;
  subCategory?: string;
  itemCode?: string;
  hsnSacCode?: string;
  unit?: string;
  sellingRate?: number;
  gstPercentage?: number;
  wattsPerPanel?: number | string;
  ratePerWatt?: number | string;
  [key: string]: any;
}

interface ProductSearchableDropdownProps {
  products: ProductCatalogItem[];
  configuredCategories?: Array<{ id: string; name: string } | string>;
  value: string;
  onChange: (productId: string) => void;
  placeholder?: string;
  className?: string;
  selectedCategory?: string;
  onCategoryChange?: (category: string) => void;
}

export default function ProductSearchableDropdown({
  products = [],
  configuredCategories = [],
  value,
  onChange,
  placeholder = 'Select from Catalog or Custom Item...',
  className = '',
  selectedCategory: controlledCategory,
  onCategoryChange,
}: ProductSearchableDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [internalCategory, setInternalCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  
  const selectedCategory = controlledCategory !== undefined ? controlledCategory : internalCategory;

  const handleCategoryChange = (cat: string) => {
    setInternalCategory(cat);
    if (onCategoryChange) {
      onCategoryChange(cat);
    }
  };
  const wrapperRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);

  // Find currently selected product
  const selectedProduct = useMemo(() => {
    if (!value || value === 'CUSTOM') return null;
    return products.find((p) => p.id === value) || null;
  }, [value, products]);

  // Extract all unique categories with counts
  const { categories, categoryCounts } = useMemo(() => {
    const counts: Record<string, number> = {};
    const catSet = new Set<string>();

    // From configured categories
    configuredCategories.forEach((c) => {
      const name = typeof c === 'string' ? c.trim() : c.name?.trim();
      if (name) catSet.add(name);
    });

    // From products
    products.forEach((p) => {
      const cat = p.category?.trim();
      if (cat) {
        catSet.add(cat);
        counts[cat] = (counts[cat] || 0) + 1;
      }
    });

    const sortedCats = Array.from(catSet).sort();
    return { categories: sortedCats, categoryCounts: counts };
  }, [products, configuredCategories]);

  // Handle outside click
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
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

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

  // Filter products by selected category and search text
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return products.filter((p) => {
      // Category filter
      if (selectedCategory !== 'ALL') {
        const itemCat = p.category?.trim().toLowerCase() || '';
        if (itemCat !== selectedCategory.toLowerCase()) {
          return false;
        }
      }

      // Search query filter
      if (!q) return true;

      const nameMatch = (p.name || '').toLowerCase().includes(q);
      const codeMatch = (p.itemCode || '').toLowerCase().includes(q);
      const catMatch = (p.category || '').toLowerCase().includes(q);
      const subCatMatch = (p.subCategory || '').toLowerCase().includes(q);
      const wattsMatch = p.wattsPerPanel ? `${p.wattsPerPanel}w`.toLowerCase().includes(q) : false;
      const rateMatch = p.sellingRate ? `₹${p.sellingRate}`.includes(q) : false;

      return nameMatch || codeMatch || catMatch || subCatMatch || wattsMatch || rateMatch;
    });
  }, [products, selectedCategory, searchQuery]);

  const handleSelect = (productId: string) => {
    onChange(productId);
    setIsOpen(false);
    setSearchQuery('');
  };

  return (
    <div className={`relative ${className}`} ref={wrapperRef}>
      {/* Trigger Box */}
      <button
        type="button"
        onClick={() => {
          setIsOpen(!isOpen);
          if (!isOpen && wrapperRef.current) {
            setRect(wrapperRef.current.getBoundingClientRect());
          }
        }}
        className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs flex items-center justify-between gap-2 transition-all cursor-pointer ${
          isOpen
            ? 'border-primary-500 ring-2 ring-primary-500/20 bg-surface'
            : 'border-border bg-surface hover:border-slate-400 dark:hover:border-slate-600'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {selectedProduct ? (
            <>
              {selectedProduct.category && (
                <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-primary-50 text-primary-700 dark:bg-primary-950/60 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
                  {selectedProduct.category}
                </span>
              )}
              <span className="font-medium text-text-primary truncate">
                {selectedProduct.name}
              </span>
              {selectedProduct.sellingRate ? (
                <span className="shrink-0 text-text-muted font-mono text-[11px]">
                  (₹{Number(selectedProduct.sellingRate).toLocaleString('en-IN')})
                </span>
              ) : null}
            </>
          ) : (
            <span className="text-text-muted flex items-center gap-1.5 truncate">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>{value === 'CUSTOM' ? 'Custom Line Item (Manual)' : placeholder}</span>
            </span>
          )}
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-text-muted shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Dropdown Popover */}
      {isOpen && rect && createPortal(
        <div 
          ref={menuRef}
          className="fixed z-[9999] bg-white dark:bg-slate-900 border border-border rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-100 flex flex-col"
          style={{
            top: rect.bottom + 4,
            left: rect.left,
            width: Math.max(rect.width, 360),
            maxWidth: 480,
            maxHeight: 380
          }}
        >
          {/* Search Box Header */}
          <div className="p-2 border-b border-border bg-slate-50/80 dark:bg-slate-800/50">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search items by name, SKU, wattage, rate..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8.5 pr-8 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-primary-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Category Filter Chips / Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pt-2 pb-0.5 no-scrollbar">
              <button
                type="button"
                onClick={() => handleCategoryChange('ALL')}
                className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? 'bg-primary-600 text-white shadow-2xs'
                    : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover'
                }`}
              >
                All ({products.length})
              </button>
              {categories.map((cat) => {
                const count = categoryCounts[cat] || 0;
                const isSelected = selectedCategory.toLowerCase() === cat.toLowerCase();
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryChange(cat)}
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium transition-all cursor-pointer flex items-center gap-1 ${
                      isSelected
                        ? 'bg-primary-600 text-white font-semibold shadow-2xs'
                        : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover'
                    }`}
                  >
                    <span>{cat}</span>
                    {count > 0 && (
                      <span
                        className={`text-[9px] px-1 rounded-full ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-text-muted'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Items List */}
          <div className="overflow-y-auto flex-1 p-1.5 divide-y divide-border/50 text-xs">
            {/* Custom Item Option (Always Available) */}
            <button
              type="button"
              onClick={() => handleSelect('CUSTOM')}
              className={`w-full text-left p-2 rounded-lg flex items-center justify-between transition-colors cursor-pointer mb-1 ${
                value === 'CUSTOM'
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800'
                  : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/60 text-text-primary'
              }`}
            >
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-semibold text-xs flex items-center gap-1.5">
                    <span>Custom Line Item</span>
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-normal">
                      (Manual Entry)
                    </span>
                  </div>
                  <div className="text-[11px] text-text-muted">
                    Enter custom product description, wattage & price manually
                  </div>
                </div>
              </div>
              {value === 'CUSTOM' && <Check className="w-4 h-4 text-amber-600 shrink-0 ml-2" />}
            </button>

            {/* Catalog Items */}
            {filteredProducts.length === 0 ? (
              <div className="py-6 px-3 text-center text-text-muted">
                <Tag className="w-6 h-6 mx-auto mb-1.5 text-text-muted/50" />
                <p className="font-medium text-xs">No matching products found</p>
                <p className="text-[11px] text-text-muted mt-0.5">
                  Try adjusting your search query or selecting a different category.
                </p>
                {selectedCategory !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => handleCategoryChange('ALL')}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-primary-600 hover:underline"
                  >
                    View all categories
                  </button>
                )}
              </div>
            ) : (
              filteredProducts.map((p) => {
                const isSelected = p.id === value;
                const hasSolarSpecs = Boolean(p.wattsPerPanel && p.ratePerWatt);
                const computedRate = hasSolarSpecs
                  ? Number(p.wattsPerPanel) * Number(p.ratePerWatt)
                  : p.sellingRate || 0;

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelect(p.id)}
                    className={`w-full text-left p-2 rounded-lg flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-primary-50 dark:bg-primary-950/40 text-primary-900 dark:text-primary-100 font-medium'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-text-primary'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {p.category && (
                          <span className="text-[9px] font-semibold uppercase px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {p.category}
                          </span>
                        )}
                        <span className="font-semibold text-xs text-text-primary truncate">
                          {p.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-text-muted font-mono flex-wrap">
                        {p.itemCode && <span>SKU: {p.itemCode}</span>}
                        {hasSolarSpecs && (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            {p.wattsPerPanel}W @ ₹{p.ratePerWatt}/W
                          </span>
                        )}
                        {p.unit && <span>Unit: {p.unit}</span>}
                        {p.hsnSacCode && <span>HSN: {p.hsnSacCode}</span>}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-xs text-text-primary">
                        ₹{Number(computedRate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[10px] text-text-muted">
                        GST: {p.gstPercentage || 18}%
                      </div>
                    </div>

                    {isSelected && (
                      <Check className="w-4 h-4 text-primary-600 shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
