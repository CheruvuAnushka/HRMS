import { useState, useEffect } from 'react';
import { X, Building2, ExternalLink, MapPin, Phone, Mail } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { Link } from 'react-router-dom';
import api from '../../services/api';

interface DealerQuickViewModalProps {
  isOpen: boolean;
  onClose: () => void;
  dealer?: any;
  dealerId?: string | null;
}

export default function DealerQuickViewModal({ isOpen, onClose, dealer: initialDealer, dealerId }: DealerQuickViewModalProps) {
  const { canAccessSalesCrm, isSuperAdmin } = useAuthStore();
  const hasCrmAccess = isSuperAdmin() || (typeof canAccessSalesCrm === 'function' ? canAccessSalesCrm() : false);

  const [dealer, setDealer] = useState<any | null>(initialDealer || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialDealer) {
      setDealer(initialDealer);
    } else if (isOpen && dealerId) {
      fetchDealer(dealerId);
    }
  }, [isOpen, dealerId, initialDealer]);

  const fetchDealer = async (id: string) => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/sales/dealers/${id}`);
      setDealer(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load dealer partner profile');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-surface-card rounded-2xl w-full max-w-lg p-6 sm:p-7 shadow-2xl my-6 border border-border" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center font-bold">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-text-primary">
                {dealer?.name || 'Dealer Partner'}
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                Authorized Dealer Profile • Dispatch Quick View
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasCrmAccess && dealer?.id && (
              <Link
                to={`/sales/dealers/${dealer.id}`}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary-50 hover:bg-primary-100 text-primary-700 dark:bg-primary-950/40 dark:text-primary-300 rounded-xl text-xs font-bold transition-all border border-primary-200 dark:border-primary-800"
                title="Open in Sales CRM"
              >
                <span>Sales Profile</span>
                <ExternalLink size={13} />
              </Link>
            )}
            <button
              onClick={onClose}
              className="p-2 text-text-muted hover:text-text-primary rounded-xl hover:bg-surface-hover transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="p-12 text-center text-text-muted text-xs">
            <div className="w-7 h-7 border-3 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            Loading dealer profile...
          </div>
        ) : error ? (
          <div className="p-6 text-center text-rose-600 text-xs">
            {error}
          </div>
        ) : !dealer ? (
          <div className="p-6 text-center text-text-muted text-xs">
            No dealer information found.
          </div>
        ) : (
          <div className="mt-5 space-y-4 text-xs">
            {/* Key Identifiers */}
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-surface border border-border">
              <div>
                <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block">GSTIN</span>
                <span className="font-extrabold text-text-primary font-mono mt-0.5 block">
                  {dealer.gstin || 'Unregistered / Not Provided'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block">Territory / District</span>
                <span className="font-bold text-text-primary mt-0.5 block">
                  {dealer.district ? `${dealer.district}, ${dealer.state || ''}` : (dealer.state || 'National')}
                </span>
              </div>
            </div>

            {/* Contact Details */}
            <div className="p-4 rounded-xl bg-surface border border-border space-y-2.5">
              <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block">
                Primary Point of Contact
              </span>
              <div className="font-bold text-sm text-text-primary">
                {dealer.contactPerson || 'Proprietor / Representative'}
              </div>

              <div className="space-y-1.5 pt-1 text-text-secondary">
                <div className="flex items-center gap-2">
                  <Phone size={14} className="text-emerald-500 flex-shrink-0" />
                  <a href={`tel:${dealer.phone}`} className="font-semibold hover:underline text-text-primary">
                    {dealer.phone}
                  </a>
                  {dealer.altPhone && (
                    <span className="text-text-muted font-normal">/ {dealer.altPhone}</span>
                  )}
                </div>

                {dealer.email && (
                  <div className="flex items-center gap-2">
                    <Mail size={14} className="text-blue-500 flex-shrink-0" />
                    <a href={`mailto:${dealer.email}`} className="hover:underline text-text-primary">
                      {dealer.email}
                    </a>
                  </div>
                )}

                <div className="flex items-start gap-2 pt-1 border-t border-border">
                  <MapPin size={14} className="text-amber-500 flex-shrink-0 mt-0.5" />
                  <span>
                    {dealer.address || 'Address on file'}
                    {dealer.city && `, ${dealer.city}`}
                    {dealer.district && ` (${dealer.district})`}
                    {dealer.state && `, ${dealer.state}`}
                  </span>
                </div>
              </div>
            </div>

            {dealer.assignedStaff && (
              <div className="p-3 bg-surface border border-border rounded-xl text-text-muted flex items-center justify-between">
                <span>Assigned Sales Rep:</span>
                <span className="font-bold text-text-primary">
                  {dealer.assignedStaff.firstName} {dealer.assignedStaff.lastName}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
          <span className="text-[11px] text-text-muted">
            Verified Partner in Sales CRM
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-surface hover:bg-surface-hover text-text-primary border border-border rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
