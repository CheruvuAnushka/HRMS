import { useMemo, useEffect } from 'react';
import SearchableDropdown from './SearchableDropdown';
import { 
  INDIAN_STATES, 
  isNorthernState, 
  getDistrictsForState, 
  normalizeStateName,
  normalizeDistrictName 
} from '../../utils/indiaGeo';

interface StateDistrictSelectorProps {
  state: string;
  district: string;
  onStateChange: (stateName: string, stateCode: string) => void;
  onDistrictChange: (districtName: string) => void;
  stateLabel?: string;
  districtLabel?: string;
  stateRequired?: boolean;
  districtRequired?: boolean;
  statePlaceholder?: string;
  districtPlaceholder?: string;
  layout?: 'grid2' | 'stacked' | 'grid4_sub';
  disabled?: boolean;
}

export default function StateDistrictSelector({
  state,
  district,
  onStateChange,
  onDistrictChange,
  stateLabel = 'State *',
  districtLabel = 'District *',
  stateRequired = true,
  districtRequired = true,
  statePlaceholder = 'Select State...',
  districtPlaceholder = 'Select / Enter District...',
  layout = 'grid2',
  disabled = false
}: StateDistrictSelectorProps) {
  // 1. Prepare State Options from all 36 Indian States & UTs
  const stateOptions = useMemo(() => {
    return INDIAN_STATES.map((s) => ({
      value: s.name,
      label: `${s.name} (${s.code})`
    }));
  }, []);

  // 2. Identify if selected state is in the 9 Northern States
  const hasNorthernDistricts = useMemo(() => {
    return isNorthernState(state);
  }, [state]);

  // 3. Official districts for Northern States
  const availableDistricts = useMemo(() => {
    return getDistrictsForState(state);
  }, [state]);

  // Check if current district matches an official district
  const isExactOfficialDistrict = useMemo(() => {
    if (!hasNorthernDistricts || !district) return true;
    return availableDistricts.some((d) => d.toLowerCase() === district.toLowerCase());
  }, [hasNorthernDistricts, district, availableDistricts]);

  // Auto-resolve slightly errored strings from GST (e.g. "DISTT. JAIPUR", "Allahabad", "Gorakpur")
  useEffect(() => {
    if (hasNorthernDistricts && district && availableDistricts.length > 0 && !isExactOfficialDistrict) {
      const resolved = normalizeDistrictName(district, state);
      if (resolved && availableDistricts.includes(resolved) && resolved.toLowerCase() !== district.toLowerCase()) {
        onDistrictChange(resolved);
      }
    }
  }, [hasNorthernDistricts, district, state, availableDistricts, isExactOfficialDistrict, onDistrictChange]);

  const districtOptions = useMemo(() => {
    const opts = availableDistricts.map((d) => ({
      value: d,
      label: d
    }));

    // If GST returned an unrecognized string that couldn't be auto-corrected, keep it visible with a warning badge
    if (hasNorthernDistricts && district && !isExactOfficialDistrict) {
      opts.unshift({
        value: district,
        label: `⚠️ ${district} (GST text - Please select official district)`
      });
    }

    return opts;
  }, [availableDistricts, hasNorthernDistricts, district, isExactOfficialDistrict]);

  // Handle State Selection
  const handleStateSelect = (selectedStateName: string) => {
    const normalized = normalizeStateName(selectedStateName);
    const finalState = normalized ? normalized.name : selectedStateName;
    const finalCode = normalized ? normalized.code : '08';

    onStateChange(finalState, finalCode);

    // If changing to a northern state, check if current district exists in that state
    const newDistricts = getDistrictsForState(finalState);
    if (newDistricts.length > 0) {
      if (!newDistricts.some((d) => d.toLowerCase() === district.toLowerCase())) {
        const resolved = normalizeDistrictName(district, finalState);
        onDistrictChange(newDistricts.includes(resolved) ? resolved : (newDistricts[0] || ''));
      }
    }
  };

  const containerClasses = {
    grid2: 'grid grid-cols-1 sm:grid-cols-2 gap-3',
    stacked: 'space-y-3',
    grid4_sub: 'contents'
  }[layout];

  return (
    <div className={containerClasses}>
      {/* State Field */}
      <div>
        <label className="block text-xs font-semibold text-text-secondary mb-1">
          {stateLabel}
          {stateRequired && !stateLabel.includes('*') && <span className="text-red-500 ml-0.5">*</span>}
        </label>
        <SearchableDropdown
          options={stateOptions}
          value={state}
          onChange={handleStateSelect}
          placeholder={statePlaceholder}
        />
      </div>

      {/* District Field */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs font-semibold text-text-secondary">
            {districtLabel}
            {districtRequired && !districtLabel.includes('*') && <span className="text-red-500 ml-0.5">*</span>}
          </label>
          {hasNorthernDistricts && (
            <div className="flex items-center gap-1.5">
              {!isExactOfficialDistrict && district && (
                <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-800">
                  Select Official District
                </span>
              )}
              <span className="text-[10px] font-semibold text-primary-600 bg-primary-50 dark:bg-primary-950/40 px-1.5 py-0.5 rounded border border-primary-200 dark:border-primary-800">
                {availableDistricts.length} Districts
              </span>
            </div>
          )}
        </div>

        {hasNorthernDistricts ? (
          <div>
            <SearchableDropdown
              options={districtOptions}
              value={district}
              onChange={(selectedDist) => onDistrictChange(selectedDist)}
              placeholder={districtPlaceholder || 'Select District...'}
            />
            {!isExactOfficialDistrict && district && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1">
                <span>⚠️ GST returned "{district}". Please select the closest official district above.</span>
              </p>
            )}
          </div>
        ) : (
          <input
            type="text"
            required={districtRequired}
            disabled={disabled}
            value={district}
            onChange={(e) => onDistrictChange(e.target.value)}
            placeholder={districtPlaceholder || 'e.g. City / District name'}
            className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none transition-colors"
          />
        )}
      </div>
    </div>
  );
}
