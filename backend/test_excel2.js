const xlsx = require('xlsx');
const f = '../SALARY SHEET- 2026-27-NEW- Shree Kalyan Solar Energy Pvt. Ltd..xlsx';
const wb = xlsx.readFile(f);
const sheet = wb.Sheets['APRIL-2026'];
const json = xlsx.utils.sheet_to_json(sheet, { header: 1 });
for(let i = 2; i < 8; i++) {
    console.log(`Row ${i}:`, json[i]);
}
