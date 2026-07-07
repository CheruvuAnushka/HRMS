import axios from 'axios';

const API_URL = 'http://localhost:4000/api';

async function run() {
  try {
    const res = await axios.post(`${API_URL}/auth/login`, { email: 'admin@shreekalyansolar.com', password: 'password123' });
    const token = res.data.data.accessToken;

    const api = axios.create({ baseURL: API_URL });
    api.interceptors.request.use(config => {
      config.headers.Authorization = `Bearer ${token}`;
      return config;
    });

    const slips = await api.get('/payroll/slips');
    const data = slips.data.data;
    console.log(`Found ${data.length} slips.`);
    
    for (const slip of data) {
      console.log(`\nSlip for ${slip.employee?.firstName} ${slip.employee?.lastName} - ${slip.month}`);
      console.log(`Gross: ${slip.grossSalary}, Net: ${slip.netSalary}, Deductions: ${slip.totalDeductions}`);
      const meta = typeof slip.metadata === 'string' ? JSON.parse(slip.metadata || '{}') : (slip.metadata || {});
      console.log(`Metadata: LOP ${meta.lopDays || 0}, Working ${meta.workingDays || 0}/${meta.totalDays || 0}, Absent ${meta.absentDays || 0}`);
      
      console.log(`  Earnings:`);
      for (const [key, val] of Object.entries(slip.earnings || {})) {
        console.log(`    - ${key}: ${val}`);
      }
      console.log(`  Deductions:`);
      for (const [key, val] of Object.entries(slip.deductions || {})) {
        console.log(`    - ${key}: ${val}`);
      }
    }
  } catch (err: any) {
    console.error('❌ Error:', err.response?.data || err.message);
  }
}

run();
