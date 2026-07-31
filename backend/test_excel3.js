const xlsx = require('xlsx');
const f = '../SALARY SHEET- June - 2026 - NEW- Shree Kalyan Solar Energy Pvt. Ltd. 2.xlsx';
const wb = xlsx.readFile(f);
const sheet = wb.Sheets['JUNE-2026'];
const json = xlsx.utils.sheet_to_json(sheet, { header: 1 });
for(let i = 2; i < 8; i++) {
    console.log(`Row ${i}:`, json[i]);
}
