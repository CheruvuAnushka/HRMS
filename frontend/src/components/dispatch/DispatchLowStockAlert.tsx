import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  AlertTriangle, 
  X, 
  ChevronDown, 
  ChevronUp, 
  ArrowRight, 
  Boxes, 
  Building2,
  BellRing
} from 'lucide-react';
import api from '../../services/api';

interface LowStockAlertItem {
  id: string;
  name: string;
  itemCode: string;
  category?: string;
  unit: string;
  currentStock: number;
  minStockLevel: number;
  isOutOfStock: boolean;
  officeId?: string | null;
  officeName: string;
  deficit: number;
}

interface LowStockAlertData {
  eligible: boolean;
  hasLowStock: boolean;
  totalLowStock: number;
  outOfStockCount: number;
  officeName: string | null;
  alerts: LowStockAlertItem[];
}

export default function DispatchLowStockAlert() {
  const location = useLocation();
  const [data, setData] = useState<LowStockAlertData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isBannerDismissed, setIsBannerDismissed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    fetchAlerts();
  }, [location.pathname]);

  const fetchAlerts = async () => {
    try {
      setLoading(true);
      const res = await api.get('/dispatch/inventory/low-stock-alerts');
      setData(res.data);
      // Check session dismissal
      const dismissed = sessionStorage.getItem('dismissed_low_stock_alert');
      if (dismissed === 'true') {
        setIsBannerDismissed(true);
      }
    } catch (err) {
      console.error('Failed to check low stock alerts:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDismiss = () => {
    setIsBannerDismissed(true);
    sessionStorage.setItem('dismissed_low_stock_alert', 'true');
  };

  const handleReopen = () => {
    setIsBannerDismissed(false);
    sessionStorage.removeItem('dismissed_low_stock_alert');
  };

  if (loading || !data || !data.eligible || !data.hasLowStock) {
    return null;
  }

  return (
    <>
      {/* 1. Header Quick Pill (Always present in Dispatch Header when stock is low) */}
      <div className="flex items-center">
        <button
          onClick={handleReopen}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
            data.outOfStockCount > 0
              ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 animate-pulse'
              : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300'
          }`}
          title="Click to view real-time low warehouse stock alerts"
        >
          <BellRing size={13} className={data.outOfStockCount > 0 ? 'text-rose-600' : 'text-amber-600'} />
          <span>
            {data.totalLowStock} Low Stock Alert{data.totalLowStock > 1 ? 's' : ''}
          </span>
          {data.outOfStockCount > 0 && (
            <span className="px-1.5 py-0.2 rounded text-[10px] font-black bg-rose-600 text-white">
              {data.outOfStockCount} OUT
            </span>
          )}
        </button>
      </div>

      {/* 2. Active Notification Toast / Banner (Triggered upon visit & login) */}
      {!isBannerDismissed && (
        <div className="fixed top-16 right-4 sm:right-6 z-40 max-w-md w-[calc(100vw-2rem)] animate-in fade-in slide-in-from-top-3 duration-300">
          <div className="bg-white/95 backdrop-blur-md rounded-2xl border-2 border-amber-300 shadow-2xl p-4 text-slate-800">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                  data.outOfStockCount > 0 ? 'bg-rose-100 text-rose-600 animate-bounce' : 'bg-amber-100 text-amber-700'
                }`}>
                  <AlertTriangle size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="text-xs font-extrabold text-slate-900">
                      Warehouse Low Stock Notification
                    </h4>
                    {data.outOfStockCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-rose-100 text-rose-800 border border-rose-300">
                        {data.outOfStockCount} Out of Stock
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1 mt-0.5">
                    <Building2 size={11} className="text-amber-600" />
                    <span>{data.officeName || 'Assigned Warehouses'}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleDismiss}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
                title="Dismiss alert for this session"
              >
                <X size={16} />
              </button>
            </div>

            {/* Description */}
            <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
              <b>{data.totalLowStock} SKU{data.totalLowStock > 1 ? 's' : ''}</b> have reached or fallen below minimum safe reorder levels. Orders fulfilled from this warehouse may be blocked if not replenished.
            </p>

            {/* Summary Preview / Expandable List */}
            <div className="mt-3 bg-slate-50 rounded-xl border border-slate-200/80 p-2.5 space-y-1.5 max-h-48 overflow-y-auto">
              {(expanded ? data.alerts : data.alerts.slice(0, 2)).map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 text-[11px] pb-1 border-b border-slate-200/60 last:border-b-0 last:pb-0">
                  <div className="truncate">
                    <span className="font-bold text-slate-800 block truncate">{a.name}</span>
                    <span className="text-[10px] text-slate-400">{a.itemCode} • {a.officeName}</span>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className={`font-black ${a.isOutOfStock ? 'text-rose-600' : 'text-amber-600'}`}>
                      {a.currentStock} / {a.minStockLevel} {a.unit}
                    </span>
                    <span className="block text-[9.5px] text-slate-400 font-medium">
                      Short by {a.deficit}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Toggle Expand if more than 2 items */}
            {data.alerts.length > 2 && (
              <button
                onClick={() => setExpanded(!expanded)}
                className="w-full text-center text-[10.5px] font-bold text-slate-500 hover:text-slate-800 mt-2 flex items-center justify-center gap-1 transition-colors"
              >
                {expanded ? (
                  <>Show Less <ChevronUp size={12} /></>
                ) : (
                  <>Show All {data.alerts.length} Items <ChevronDown size={12} /></>
                )}
              </button>
            )}

            {/* Action Bar */}
            <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                onClick={handleDismiss}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 px-2 py-1 rounded-lg"
              >
                Dismiss
              </button>

              <Link
                to="/dispatch/inventory?lowStockOnly=true"
                onClick={handleDismiss}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-all"
              >
                <Boxes size={13} />
                <span>Inward / Restock Now</span>
                <ArrowRight size={12} />
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}