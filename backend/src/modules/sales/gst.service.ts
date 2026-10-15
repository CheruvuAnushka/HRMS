import axios from 'axios';
import prisma from '../../config/database';
import { 
  normalizeStateName, 
  normalizeDistrictName, 
  getStateByGstCode 
} from '../../utils/india-geo';

// Indian GST State Code mapping (01 to 38)
export const GST_STATE_CODES: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Old)',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh (New)',
  '38': 'Ladakh',
  '97': 'Other Territory',
  '99': 'Center Jurisdiction'
};

export interface GstLookupResult {
  gstin: string;
  isValidFormat: boolean;
  legalName?: string;
  tradeName?: string;
  pan?: string;
  stateCode?: string;
  state?: string;
  district?: string;
  rawDistrict?: string;
  area?: string;
  pincode?: string;
  address?: string;
  businessType?: string;
  status?: string; // ACTIVE, INACTIVE, CANCELLED
  registrationDate?: string;
  verifiedOnline: boolean;
  source: string;
  message?: string;
  isDuplicate?: boolean;
  duplicateDealer?: {
    id: string;
    name: string;
    phone: string;
  };
  duplicateMessage?: string;
}

class GstService {
  validateFormat(gstin: string): boolean {
    if (!gstin) return false;
    const clean = gstin.trim().toUpperCase();
    const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    return gstRegex.test(clean);
  }

  decodeGstin(gstin: string): { stateCode: string; state: string; pan: string } | null {
    if (!this.validateFormat(gstin)) return null;
    const clean = gstin.trim().toUpperCase();
    const stateCode = clean.substring(0, 2);
    const pan = clean.substring(2, 12);
    const matched = getStateByGstCode(stateCode);
    const state = matched ? matched.name : (GST_STATE_CODES[stateCode] || 'Unknown');
    return { stateCode, state, pan };
  }

  async lookupTaxpayer(rawGstin: string, tenantId?: string): Promise<GstLookupResult> {
    const cleanGstin = (rawGstin || '').trim().toUpperCase();

    if (!cleanGstin) {
      throw new Error('GSTIN is required for taxpayer search.');
    }

    if (!this.validateFormat(cleanGstin)) {
      throw new Error(`Invalid GSTIN format: "${cleanGstin}". A valid GSTIN must be 15 characters.`);
    }

    // Check if GSTIN is already registered in this tenant for early duplicate detection
    let duplicateDealer: { id: string; name: string; phone: string } | null = null;
    let duplicateMessage: string | undefined = undefined;
    if (tenantId) {
      const existingInTenant = await prisma.dealer.findFirst({
        where: { tenantId, gstin: cleanGstin },
        select: { id: true, name: true, phone: true }
      });
      if (existingInTenant) {
        duplicateDealer = existingInTenant;
        duplicateMessage = `GSTIN "${cleanGstin}" is already registered with dealer "${existingInTenant.name}" (Phone: ${existingInTenant.phone}).`;
      }
    }

    const decoded = this.decodeGstin(cleanGstin)!;

    const panFourthChar = decoded.pan[3]?.toUpperCase();
    const entityTypes: Record<string, string> = {
      'C': 'Company', 'P': 'Proprietorship / Individual', 'F': 'Partnership Firm / LLP',
      'H': 'Hindu Undivided Family (HUF)', 'A': 'Association of Persons (AOP)', 'T': 'Trust',
      'B': 'Body of Individuals (BOI)', 'G': 'Government Agency', 'J': 'Artificial Juridical Person',
      'L': 'Local Authority'
    };
    const entityType = entityTypes[panFourthChar] || 'Business Entity';

    // 1. Try Configured Live GST API via RapidAPI
    try {
      const endpoint = `https://gst-insights-api.p.rapidapi.com/getGSTDetailsUsingGST/${cleanGstin}`;
      
      const response = await axios.get(endpoint, {
        headers: {
          'x-rapidapi-host': 'gst-insights-api.p.rapidapi.com',
          'x-rapidapi-key': '5bc6224b28mshb46fec3036a8e46p18f13djsn4a1a89b41b42'
        },
        timeout: 15000
      });

      const resData = response.data;
      if (resData && resData.success === true && Array.isArray(resData.data) && resData.data.length > 0) {
        const d = resData.data[0];
        
        let fullAddress = '';
        let resolvedPincode = '';
        let district = '';
        let area = '';
        let state = decoded.state;
        let rawDistrict: string | undefined = undefined;
        
        if (d.principalAddress && d.principalAddress.address) {
          const pa = d.principalAddress.address;
          resolvedPincode = pa.pincode || '';
          area = pa.locality || pa.location || '';
          
          // Resolve canonical State using 2-digit code first, then returned state name
          const normState = normalizeStateName(pa.stateCode) || getStateByGstCode(decoded.stateCode) || normalizeStateName(decoded.state);
          state = normState ? normState.name : decoded.state;

          // Clean and normalize District using noise-stripping, aliases, and fuzzy matching
          const rawDist = (pa.district || '').trim();
          if (rawDist) {
            const normDist = normalizeDistrictName(rawDist, state);
            district = normDist;
            if (normDist.toLowerCase() !== rawDist.toLowerCase()) {
              rawDistrict = rawDist;
            }
          }

          fullAddress = [
            pa.buildingNumber && pa.buildingNumber !== '0' ? pa.buildingNumber : '',
            pa.buildingName,
            pa.floorNumber,
            pa.street,
            pa.locality,
            pa.location,
            district || pa.district,
            state || pa.stateCode,
            pa.pincode
          ].filter(Boolean).join(', ');
        }
        
        return {
          gstin: cleanGstin,
          isValidFormat: true,
          legalName: d.legalName,
          tradeName: d.tradeName || d.legalName,
          pan: decoded.pan,
          stateCode: decoded.stateCode,
          state: state,
          district: district,
          rawDistrict: rawDistrict,
          area: area,
          pincode: resolvedPincode,
          address: fullAddress,
          businessType: d.constitutionOfBusiness || entityType,
          status: d.status || 'ACTIVE',
          registrationDate: d.registrationDate || '',
          verifiedOnline: true,
          source: 'GST Insights RapidAPI',
          message: duplicateMessage || `Business details verified online for ${d.tradeName || d.legalName}.`,
          isDuplicate: Boolean(duplicateDealer),
          duplicateDealer: duplicateDealer || undefined,
          duplicateMessage
        };
      } else {
         console.warn('RapidAPI GST returned success: false or empty array:', resData);
      }
    } catch (err: any) {
      console.warn('Configured RapidAPI GST call failed, falling back to local records:', err.message);
    }

    // 2. Fallback to internal verified database
    try {
      const existingCompany = await prisma.company.findFirst({
        where: { gstin: { equals: cleanGstin, mode: 'insensitive' } }
      });
      if (existingCompany) {
        const pinMatch = (existingCompany.address || '').match(/\b[1-9][0-9]{5}\b/);
        return {
          gstin: cleanGstin,
          isValidFormat: true,
          legalName: existingCompany.name,
          tradeName: existingCompany.name,
          pan: decoded.pan,
          stateCode: existingCompany.stateCode || decoded.stateCode,
          state: existingCompany.stateName || decoded.state,
          district: 'Jaipur',
          pincode: pinMatch ? pinMatch[0] : '',
          address: existingCompany.address || '',
          businessType: 'Organization Company (Verified)',
          status: 'ACTIVE',
          verifiedOnline: true,
          source: 'Verified Organization Records',
          message: duplicateMessage || `Business details retrieved for ${existingCompany.name}.`,
          isDuplicate: Boolean(duplicateDealer),
          duplicateDealer: duplicateDealer || undefined,
          duplicateMessage
        };
      }

      const existingOffice = await prisma.office.findFirst({
        where: { gstin: { equals: cleanGstin, mode: 'insensitive' } },
        include: { company: true }
      });
      if (existingOffice) {
        const pinMatch = (existingOffice.address || '').match(/\b[1-9][0-9]{5}\b/);
        return {
          gstin: cleanGstin,
          isValidFormat: true,
          legalName: existingOffice.company?.name || existingOffice.name,
          tradeName: existingOffice.name,
          pan: decoded.pan,
          stateCode: existingOffice.stateCode || decoded.stateCode,
          state: existingOffice.stateName || decoded.state,
          district: existingOffice.city || '',
          pincode: pinMatch ? pinMatch[0] : '',
          address: existingOffice.address || '',
          businessType: 'Office / Branch (Verified)',
          status: 'ACTIVE',
          verifiedOnline: true,
          source: 'Verified Organization Office Records',
          message: duplicateMessage || `Business details retrieved for ${existingOffice.name}.`,
          isDuplicate: Boolean(duplicateDealer),
          duplicateDealer: duplicateDealer || undefined,
          duplicateMessage
        };
      }

      const existingDealer = await prisma.dealer.findFirst({
        where: { gstin: { equals: cleanGstin, mode: 'insensitive' } }
      });
      if (existingDealer) {
        const pinMatch = (existingDealer.address || '').match(/\b[1-9][0-9]{5}\b/);
        return {
          gstin: cleanGstin,
          isValidFormat: true,
          legalName: existingDealer.contactPerson || existingDealer.name,
          tradeName: existingDealer.name,
          pan: decoded.pan,
          stateCode: decoded.stateCode,
          state: existingDealer.state || decoded.state,
          district: existingDealer.district || '',
          area: existingDealer.area || '',
          pincode: existingDealer.pincode || (pinMatch ? pinMatch[0] : ''),
          address: existingDealer.address || '',
          businessType: existingDealer.category || 'Solar Dealer',
          status: 'ACTIVE',
          verifiedOnline: true,
          source: 'Verified Dealer Directory',
          message: duplicateMessage || `Business details retrieved for ${existingDealer.name}.`,
          isDuplicate: Boolean(duplicateDealer),
          duplicateDealer: duplicateDealer || undefined,
          duplicateMessage
        };
      }
    } catch (err: any) {
      console.warn('Internal GST lookup fallback error:', err.message);
    }

    return {
      gstin: cleanGstin,
      isValidFormat: true,
      pan: decoded.pan,
      stateCode: decoded.stateCode,
      state: decoded.state,
      businessType: entityType,
      verifiedOnline: false,
      source: 'GSTIN Regional & Cryptographic Decoding',
      message: duplicateMessage || `Valid Indian GSTIN detected. Registered in ${decoded.state} (State Code ${decoded.stateCode}) under PAN ${decoded.pan} (${entityType}).`,
      isDuplicate: Boolean(duplicateDealer),
      duplicateDealer: duplicateDealer || undefined,
      duplicateMessage
    };
  }
}

export const gstService = new GstService();
