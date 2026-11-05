/**
 * India Geographic Reference Data & Normalization Utilities
 * Covers:
 *  - Standard 36 States & Union Territories with GST State Codes
 *  - Official District lists for the 9 Northern Indian States
 *  - Robust normalization logic for messy state inputs (e.g., "UP", "u.p", "U P", "RJ", etc.)
 */

export interface StateInfo {
  name: string;
  code: string;
  isNorthern: boolean;
}

export const INDIAN_STATES: StateInfo[] = [
  { name: 'Andaman and Nicobar Islands', code: '35', isNorthern: false },
  { name: 'Andhra Pradesh', code: '37', isNorthern: false },
  { name: 'Arunachal Pradesh', code: '12', isNorthern: false },
  { name: 'Assam', code: '18', isNorthern: false },
  { name: 'Bihar', code: '10', isNorthern: true },
  { name: 'Chandigarh', code: '04', isNorthern: true },
  { name: 'Chhattisgarh', code: '22', isNorthern: false },
  { name: 'Dadra and Nagar Haveli and Daman and Diu', code: '26', isNorthern: false },
  { name: 'Delhi', code: '07', isNorthern: true },
  { name: 'Goa', code: '30', isNorthern: false },
  { name: 'Gujarat', code: '24', isNorthern: false },
  { name: 'Haryana', code: '06', isNorthern: true },
  { name: 'Himachal Pradesh', code: '02', isNorthern: true },
  { name: 'Jammu and Kashmir', code: '01', isNorthern: true },
  { name: 'Jharkhand', code: '20', isNorthern: true },
  { name: 'Karnataka', code: '29', isNorthern: false },
  { name: 'Kerala', code: '32', isNorthern: false },
  { name: 'Ladakh', code: '38', isNorthern: true },
  { name: 'Lakshadweep', code: '31', isNorthern: false },
  { name: 'Madhya Pradesh', code: '23', isNorthern: true },
  { name: 'Maharashtra', code: '27', isNorthern: false },
  { name: 'Manipur', code: '14', isNorthern: false },
  { name: 'Meghalaya', code: '17', isNorthern: false },
  { name: 'Mizoram', code: '15', isNorthern: false },
  { name: 'Nagaland', code: '13', isNorthern: false },
  { name: 'Odisha', code: '21', isNorthern: false },
  { name: 'Puducherry', code: '34', isNorthern: false },
  { name: 'Punjab', code: '03', isNorthern: true },
  { name: 'Rajasthan', code: '08', isNorthern: true },
  { name: 'Sikkim', code: '11', isNorthern: false },
  { name: 'Tamil Nadu', code: '33', isNorthern: false },
  { name: 'Telangana', code: '36', isNorthern: false },
  { name: 'Tripura', code: '16', isNorthern: false },
  { name: 'Uttar Pradesh', code: '09', isNorthern: true },
  { name: 'Uttarakhand', code: '05', isNorthern: true },
  { name: 'West Bengal', code: '19', isNorthern: false }
];

/**
 * 9 Northern Indian States specifically identified for district selection:
 * 1. Himachal Pradesh
 * 2. Uttarakhand
 * 3. Punjab
 * 4. Rajasthan
 * 5. Haryana
 * 6. Madhya Pradesh
 * 7. Uttar Pradesh
 * 8. Bihar
 * 9. Jharkhand
 */
export const NORTHERN_STATES = [
  'Himachal Pradesh',
  'Uttarakhand',
  'Punjab',
  'Rajasthan',
  'Haryana',
  'Madhya Pradesh',
  'Uttar Pradesh',
  'Bihar',
  'Jharkhand'
] as const;

export type NorthernState = (typeof NORTHERN_STATES)[number];

export const NORTHERN_DISTRICTS: Record<NorthernState, string[]> = {
  'Rajasthan': [
    'Ajmer', 'Alwar', 'Anupgarh', 'Balotra', 'Banswara', 'Baran', 'Barmer', 'Beawar',
    'Bharatpur', 'Bhilwara', 'Bikaner', 'Bundi', 'Chittorgarh', 'Churu', 'Dausa', 'Deeg',
    'Dholpur', 'Didwana-Kuchaman', 'Dudu', 'Dungarpur', 'Gangapur City', 'Hanumangarh',
    'Jaipur', 'Jaipur Rural', 'Jaisalmer', 'Jalore', 'Jhalawar', 'Jhunjhunu', 'Jodhpur',
    'Jodhpur Rural', 'Karauli', 'Kekri', 'Khairthal-Tijara', 'Kota', 'Kotputli-Behror',
    'Nagaur', 'Neem Ka Thana', 'Pali', 'Phalodi', 'Pratapgarh', 'Rajsamand', 'Salumbar',
    'Sanchore', 'Sawai Madhopur', 'Shahpura', 'Sikar', 'Sirohi', 'Sri Ganganagar', 'Tonk', 'Udaipur'
  ],
  'Uttar Pradesh': [
    'Agra', 'Aligarh', 'Ambedkar Nagar', 'Amethi', 'Amroha', 'Auraiya', 'Ayodhya', 'Azamgarh',
    'Baghpat', 'Bahraich', 'Ballia', 'Balrampur', 'Banda', 'Barabanki', 'Bareilly', 'Basti',
    'Bhadohi', 'Bijnor', 'Budaun', 'Bulandshahr', 'Chandauli', 'Chitrakoot', 'Deoria', 'Etah',
    'Etawah', 'Farrukhabad', 'Fatehpur', 'Firozabad', 'Gautam Buddha Nagar', 'Ghaziabad',
    'Ghazipur', 'Gonda', 'Gorakhpur', 'Hamirpur', 'Hapur', 'Hardoi', 'Hathras', 'Jalaun',
    'Jaunpur', 'Jhansi', 'Kannauj', 'Kanpur Dehat', 'Kanpur Nagar', 'Kasganj', 'Kaushambi',
    'Kheri', 'Kushinagar', 'Lalitpur', 'Lucknow', 'Maharajganj', 'Mahoba', 'Mainpuri', 'Mathura',
    'Mau', 'Meerut', 'Mirzapur', 'Moradabad', 'Muzaffarnagar', 'Pilibhit', 'Pratapgarh',
    'Prayagraj', 'Raebareli', 'Rampur', 'Saharanpur', 'Sambhal', 'Sant Kabir Nagar',
    'Shahjahanpur', 'Shamli', 'Shravasti', 'Siddharthnagar', 'Sitapur', 'Sonbhadra',
    'Sultanpur', 'Unnao', 'Varanasi'
  ],
  'Haryana': [
    'Ambala', 'Bhiwani', 'Charkhi Dadri', 'Faridabad', 'Fatehabad', 'Gurugram', 'Hisar',
    'Jhajjar', 'Jind', 'Kaithal', 'Karnal', 'Kurukshetra', 'Mahendragarh', 'Nuh', 'Palwal',
    'Panchkula', 'Panipat', 'Rewari', 'Rohtak', 'Sirsa', 'Sonipat', 'Yamunanagar'
  ],
  'Punjab': [
    'Amritsar', 'Barnala', 'Bathinda', 'Faridkot', 'Fatehgarh Sahib', 'Fazilka', 'Ferozepur',
    'Gurdaspur', 'Hoshiarpur', 'Jalandhar', 'Kapurthala', 'Ludhiana', 'Malerkotla', 'Mansa',
    'Moga', 'Muktsar', 'Pathankot', 'Patiala', 'Rupnagar', 'Sahibzada Ajit Singh Nagar (Mohali)',
    'Sangrur', 'Shahid Bhagat Singh Nagar (Nawanshahr)', 'Tarn Taran'
  ],
  'Himachal Pradesh': [
    'Bilaspur', 'Chamba', 'Hamirpur', 'Kangra', 'Kinnaur', 'Kullu', 'Lahaul and Spiti',
    'Mandi', 'Shimla', 'Sirmaur', 'Solan', 'Una'
  ],
  'Uttarakhand': [
    'Almora', 'Bageshwar', 'Chamoli', 'Champawat', 'Dehradun', 'Haridwar', 'Nainital',
    'Pauri Garhwal', 'Pithoragarh', 'Rudraprayag', 'Tehri Garhwal', 'Udham Singh Nagar', 'Uttarkashi'
  ],
  'Madhya Pradesh': [
    'Agar Malwa', 'Alirajpur', 'Anuppur', 'Ashoknagar', 'Balaghat', 'Barwani', 'Betul',
    'Bhind', 'Bhopal', 'Burhanpur', 'Chhatarpur', 'Chhindwara', 'Damoh', 'Datia', 'Dewas',
    'Dhar', 'Dindori', 'Guna', 'Gwalior', 'Harda', 'Hoshangabad (Narmadapuram)', 'Indore',
    'Jabalpur', 'Jhabua', 'Katni', 'Khandwa', 'Khargone', 'Maihar', 'Mandla', 'Mandsaur',
    'Mauganj', 'Morena', 'Narsinghpur', 'Neemuch', 'Niwari', 'Pandhurna', 'Panna', 'Raisen',
    'Rajgarh', 'Ratlam', 'Rewa', 'Sagar', 'Satna', 'Sehore', 'Seoni', 'Shahdol', 'Shajapur',
    'Sheopur', 'Shivpuri', 'Sidhi', 'Singrauli', 'Tikamgarh', 'Ujjain', 'Umaria', 'Vidisha'
  ],
  'Bihar': [
    'Araria', 'Arwal', 'Aurangabad', 'Banka', 'Begusarai', 'Bhagalpur', 'Bhojpur', 'Buxar',
    'Darbhanga', 'East Champaran (Motihari)', 'Gaya', 'Gopalganj', 'Jamui', 'Jehanabad',
    'Kaimur (Bhabua)', 'Katihar', 'Khagaria', 'Kishanganj', 'Lakhisarai', 'Madhepura',
    'Madhubani', 'Munger', 'Muzaffarpur', 'Nalanda', 'Nawada', 'Patna', 'Purnia', 'Rohtas',
    'Saharsa', 'Samastipur', 'Saran', 'Sheikhpura', 'Sheohar', 'Sitamarhi', 'Siwan',
    'Supaul', 'Vaishali', 'West Champaran (Bettiah)'
  ],
  'Jharkhand': [
    'Bokaro', 'Chatra', 'Deoghar', 'Dhanbad', 'Dumka', 'East Singhbhum (Jamshedpur)',
    'Garhwa', 'Giridih', 'Godda', 'Gumla', 'Hazaribagh', 'Jamtara', 'Khunti', 'Koderma',
    'Latehar', 'Lohardaga', 'Pakur', 'Palamu', 'Ramgarh', 'Ranchi', 'Sahibganj',
    'Saraikela Kharsawan', 'Simdega', 'West Singhbhum (Chaibasa)'
  ]
};

// Aliases mapping common messy variations (punctuation stripped, lowercased, spaces removed)
const STATE_ALIAS_MAP: Record<string, string> = {
  // Uttar Pradesh
  'up': 'Uttar Pradesh',
  'u.p': 'Uttar Pradesh',
  'u.p.': 'Uttar Pradesh',
  'uttarpradesh': 'Uttar Pradesh',
  'uttarprades': 'Uttar Pradesh',
  'uttarprdesh': 'Uttar Pradesh',
  'uttarprdes': 'Uttar Pradesh',
  'upnorth': 'Uttar Pradesh',

  // Rajasthan
  'rj': 'Rajasthan',
  'raj': 'Rajasthan',
  'rajasthan': 'Rajasthan',
  'rajesthan': 'Rajasthan',
  'rajsthan': 'Rajasthan',

  // Madhya Pradesh
  'mp': 'Madhya Pradesh',
  'm.p': 'Madhya Pradesh',
  'm.p.': 'Madhya Pradesh',
  'madhyapradesh': 'Madhya Pradesh',
  'madhyaprades': 'Madhya Pradesh',

  // Haryana
  'hr': 'Haryana',
  'haryana': 'Haryana',
  'hariyana': 'Haryana',

  // Punjab
  'pb': 'Punjab',
  'punjab': 'Punjab',
  'panjab': 'Punjab',

  // Himachal Pradesh
  'hp': 'Himachal Pradesh',
  'h.p': 'Himachal Pradesh',
  'h.p.': 'Himachal Pradesh',
  'himachal': 'Himachal Pradesh',
  'himachalpradesh': 'Himachal Pradesh',

  // Uttarakhand
  'uk': 'Uttarakhand',
  'u.k': 'Uttarakhand',
  'ua': 'Uttarakhand',
  'uttarakhand': 'Uttarakhand',
  'uthrakhand': 'Uttarakhand',
  'uttrakhand': 'Uttarakhand',
  'uttaranchal': 'Uttarakhand',

  // Bihar
  'br': 'Bihar',
  'bihar': 'Bihar',

  // Jharkhand
  'jh': 'Jharkhand',
  'jharkhand': 'Jharkhand',
  'jharkand': 'Jharkhand',

  // Delhi & NCR
  'dl': 'Delhi',
  'd.l': 'Delhi',
  'delhi': 'Delhi',
  'newdelhi': 'Delhi',
  'ncr': 'Delhi',

  // Chandigarh
  'ch': 'Chandigarh',
  'chandigarh': 'Chandigarh',

  // Jammu & Kashmir
  'jk': 'Jammu and Kashmir',
  'j&k': 'Jammu and Kashmir',
  'jammu': 'Jammu and Kashmir',
  'kashmir': 'Jammu and Kashmir',
  'jammuandkashmir': 'Jammu and Kashmir',

  // Ladakh
  'la': 'Ladakh',
  'ladakh': 'Ladakh',

  // Gujarat
  'gj': 'Gujarat',
  'guj': 'Gujarat',
  'gujarat': 'Gujarat',

  // Maharashtra
  'mh': 'Maharashtra',
  'maha': 'Maharashtra',
  'maharashtra': 'Maharashtra',

  // Karnataka
  'ka': 'Karnataka',
  'karnatak': 'Karnataka',
  'karnataka': 'Karnataka',

  // Tamil Nadu
  'tn': 'Tamil Nadu',
  'tamilnadu': 'Tamil Nadu',

  // Kerala
  'kl': 'Kerala',
  'kerala': 'Kerala',

  // Telangana
  'ts': 'Telangana',
  'tg': 'Telangana',
  'telangana': 'Telangana',

  // Andhra Pradesh
  'ap': 'Andhra Pradesh',
  'andhra': 'Andhra Pradesh',
  'andhrapradesh': 'Andhra Pradesh',

  // West Bengal
  'wb': 'West Bengal',
  'westbengal': 'West Bengal',
  'bengal': 'West Bengal',

  // Odisha
  'od': 'Odisha',
  'or': 'Odisha',
  'odisha': 'Odisha',
  'orissa': 'Odisha',

  // Chhattisgarh
  'cg': 'Chhattisgarh',
  'chhattisgarh': 'Chhattisgarh',
  'chattisgarh': 'Chhattisgarh',

  // Assam
  'as': 'Assam',
  'assam': 'Assam',

  // Goa
  'ga': 'Goa',
  'goa': 'Goa'
};

/**
 * Check if a given state name belongs to the 9 Northern States
 */
export function isNorthernState(stateName?: string | null): boolean {
  if (!stateName) return false;
  const normalized = normalizeStateName(stateName);
  if (!normalized) return false;
  return (NORTHERN_STATES as readonly string[]).includes(normalized.name);
}

/**
 * Get districts for any state. If it is one of the 9 Northern states, returns
 * its complete list of official districts. Otherwise returns empty array.
 */
export function getDistrictsForState(stateName?: string | null): string[] {
  if (!stateName) return [];
  const normalized = normalizeStateName(stateName);
  if (!normalized) return [];
  if (normalized.name in NORTHERN_DISTRICTS) {
    return NORTHERN_DISTRICTS[normalized.name as NorthernState];
  }
  return [];
}

/**
 * Normalize an arbitrary state string into a canonical StateInfo object
 * Handles cases like: "UP", "up", "U P", "u.p.", "Uttar Pradesh", "RAJ", "08", etc.
 */
export function normalizeStateName(raw?: string | null): StateInfo | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Direct match on code
  const byCode = INDIAN_STATES.find((s) => s.code === trimmed || s.code === trimmed.padStart(2, '0'));
  if (byCode) return byCode;

  // 2. Direct exact name match (case-insensitive)
  const byName = INDIAN_STATES.find((s) => s.name.toLowerCase() === trimmed.toLowerCase());
  if (byName) return byName;

  // 3. Normalized key match (strip dots, dashes, spaces, lowercase)
  const key = trimmed.toLowerCase().replace(/[\.\s\-_]/g, '');
  if (STATE_ALIAS_MAP[key]) {
    const canonicalName = STATE_ALIAS_MAP[key];
    const match = INDIAN_STATES.find((s) => s.name === canonicalName);
    if (match) return match;
  }

  // 4. Fallback search inside INDIAN_STATES
  const foundPartial = INDIAN_STATES.find((s) => {
    const sKey = s.name.toLowerCase().replace(/[\.\s\-_]/g, '');
    return sKey === key || sKey.includes(key) || key.includes(sKey);
  });

  return foundPartial || null;
}

/**
 * Clean common noise, prefixes, and punctuation from raw GST district strings
 * (e.g. "DISTT. JAIPUR (RAJASTHAN)" -> "JAIPUR", "Sikar - 332001" -> "Sikar")
 */
function cleanDistrictString(raw: string): string {
  return raw
    .replace(/\(.*?\)/g, ' ')               // Remove parenthetical notes e.g. "(RAJASTHAN)"
    .replace(/\b[1-9][0-9]{5}\b/g, ' ')     // Remove 6-digit pin codes
    .replace(/\b(distt|district|dist|city|tehsil|mandal|sub-district|subdistrict|taluka)\b[\.:\s]*/gi, ' ') // Strip administrative prefixes
    .replace(/[,/\\_\-]+/g, ' ')             // Strip punctuation
    .replace(/\s+/g, ' ')                   // Collapse multiple spaces
    .trim();
}

/**
 * Compute Levenshtein distance for fuzzy typo correction (e.g. "Gorakpur" -> "Gorakhpur")
 */
function computeLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const row = Array.from({ length: n + 1 }, (_, i) => i);

  for (let i = 1; i <= m; i++) {
    let prev = i;
    for (let j = 1; j <= n; j++) {
      const val = a[i - 1] === b[j - 1] ? row[j - 1] : Math.min(row[j - 1], row[j], prev) + 1;
      row[j - 1] = prev;
      prev = val;
    }
    row[n] = prev;
  }
  return row[n];
}

const DISTRICT_ALIASES: Record<string, string> = {
  // UP
  'allahabad': 'Prayagraj',
  'faizabad': 'Ayodhya',
  'noida': 'Gautam Buddha Nagar',
  'greaternoida': 'Gautam Buddha Nagar',
  'kanpur': 'Kanpur Nagar',
  'kanpurcity': 'Kanpur Nagar',
  'kanpurnagar': 'Kanpur Nagar',
  'kanpurdehat': 'Kanpur Dehat',
  'badayun': 'Budaun',
  'sharanpur': 'Saharanpur',
  'banaras': 'Varanasi',
  'kashi': 'Varanasi',
  'lucknowrural': 'Lucknow',
  'lucknowcity': 'Lucknow',
  'lko': 'Lucknow',
  // Haryana
  'gurgaon': 'Gurugram',
  'hissar': 'Hisar',
  'mewat': 'Nuh',
  // Punjab
  'mohali': 'Sahibzada Ajit Singh Nagar (Mohali)',
  'sasnagar': 'Sahibzada Ajit Singh Nagar (Mohali)',
  'nawanshahr': 'Shahid Bhagat Singh Nagar (Nawanshahr)',
  'sbsnagar': 'Shahid Bhagat Singh Nagar (Nawanshahr)',
  'firozpur': 'Ferozepur',
  'ferozepore': 'Ferozepur',
  'ropar': 'Rupnagar',
  'muktsar': 'Sri Muktsar Sahib',
  // MP
  'hoshangabad': 'Hoshangabad (Narmadapuram)',
  'narmadapuram': 'Hoshangabad (Narmadapuram)',
  // Rajasthan
  'jaipurcity': 'Jaipur',
  'jaipurrural': 'Jaipur',
  'jodhpurcity': 'Jodhpur',
  'jodhpurrural': 'Jodhpur',
  // Uttarakhand
  'hardwar': 'Haridwar',
  'udhamsinghnagar': 'Udham Singh Nagar',
  'usnagar': 'Udham Singh Nagar',
  'dehradoon': 'Dehradun',
  // Himachal
  'lahaul': 'Lahaul and Spiti',
  'spiti': 'Lahaul and Spiti',
  'dharamshala': 'Kangra',
  // Bihar
  'patnacity': 'Patna',
  // Jharkhand
  'dhanbadcity': 'Dhanbad',
  'ranchicity': 'Ranchi',
  'jamshedpur': 'East Singhbhum'
};

/**
 * Get state info directly from the 2-digit GST state code
 */
export function getStateByGstCode(code?: string | null): StateInfo | null {
  if (!code) return null;
  const clean = code.trim().padStart(2, '0');
  return INDIAN_STATES.find(s => s.code === clean) || null;
}

/**
 * Normalize district string if state is one of the 9 Northern States.
 * Case-insensitively resolves to official district spelling using noise-cleaning,
 * alias mapping, word-containment matching, and fuzzy edit-distance comparison.
 */
export function normalizeDistrictName(rawDistrict?: string | null, stateName?: string | null): string {
  if (!rawDistrict) return '';
  const trimmed = rawDistrict.trim();
  if (!trimmed) return '';

  const districts = getDistrictsForState(stateName);
  if (districts.length === 0) return trimmed;

  const cleaned = cleanDistrictString(trimmed);
  const targetKey = (cleaned || trimmed).toLowerCase().replace(/[\.\s\-_]/g, '');

  // 1. Check known aliases
  if (DISTRICT_ALIASES[targetKey]) {
    const aliasTarget = DISTRICT_ALIASES[targetKey];
    if (districts.includes(aliasTarget)) return aliasTarget;
  }

  // 2. Exact match against official districts (case-insensitive & stripped)
  for (const d of districts) {
    const dKey = d.toLowerCase().replace(/[\.\s\-_]/g, '');
    if (dKey === targetKey) {
      return d;
    }
  }

  // 3. Substring / Word-level match (e.g. "Jaipur North" contains "Jaipur")
  const words = cleaned.toLowerCase().split(/\s+/).filter(w => w.length >= 3);
  for (const word of words) {
    for (const d of districts) {
      const dKey = d.toLowerCase().replace(/[\.\s\-_]/g, '');
      if (dKey === word) {
        return d;
      }
    }
  }

  // 4. Fuzzy Levenshtein match for typos (e.g. "Gorakpur" -> "Gorakhpur", "Muzafarpur" -> "Muzaffarpur")
  let bestMatch: string | null = null;
  let minDistance = 999;

  for (const d of districts) {
    const dKey = d.toLowerCase().replace(/[\.\s\-_]/g, '');
    const dist = computeLevenshtein(targetKey, dKey);

    // Allow 1 edit for words length 4-7, up to 2 edits for words length >= 8
    const maxAllowedEdits = dKey.length >= 8 ? 2 : (dKey.length >= 4 ? 1 : 0);
    if (dist <= maxAllowedEdits && dist < minDistance) {
      minDistance = dist;
      bestMatch = d;
    }
  }

  if (bestMatch) {
    return bestMatch;
  }

  return cleaned || trimmed;
}

/**
 * Resolves the applicable Per KM travel rate for an employee dynamically.
 * Policy:
 * - If employee has a customized rate (> 0 and != 4 for UP branches), use it.
 * - If employee belongs to Uttar Pradesh (Agra, Lucknow, Varanasi, etc.) or Haryana/Indore and has default 4.0 or 0, rate is 3.5.
 * - Otherwise default is 4.0 (Rajasthan / HQ).
 */
export function resolveEmployeePerKmRate(emp?: {
  perKmRate?: number | string | null;
  office?: { name?: string | null; company?: { name?: string | null } | null } | null;
} | null): number {
  if (!emp) return 4.0;

  const officeStr = `${emp.office?.name || ''} ${emp.office?.company?.name || ''}`.toLowerCase();
  const isUp = officeStr.includes('u.p') || officeStr.includes('up') || officeStr.includes('lucknow') || officeStr.includes('agra') || officeStr.includes('varanasi');
  const isCentral = officeStr.includes('haryana') || officeStr.includes('indore');

  const rawRate = emp.perKmRate != null ? parseFloat(emp.perKmRate.toString()) : 0;

  if (isUp || isCentral) {
    // For UP / Central branches, if unconfigured (0/null) or set to default 4.0, adopt regional rate 3.5
    if (!rawRate || rawRate === 0 || rawRate === 4.0) {
      return 3.5;
    }
    return rawRate;
  }

  if (!rawRate || rawRate === 0) {
    return 4.0;
  }

  return rawRate;
}
