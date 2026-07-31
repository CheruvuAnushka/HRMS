const xlsx = require('xlsx');
const files = [
    '../SALARY SHEET- 2026-27-NEW- Shree Kalyan Solar Energy Pvt. Ltd..xlsx',
    '../SALARY SHEET- June - 2026 - NEW- Shree Kalyan Solar Energy Pvt. Ltd. 2.xlsx',
    '../SALARY SHEET- June - 2026 - NEW- Shree Kalyan Solar Energy Pvt. Ltd..xlsx'
];
files.forEach(f => {
    console.log(`\n--- Reading ${f} ---`);
    try {
        const wb = xlsx.readFile(f);
        wb.SheetNames.forEach(sheetName => {
            console.log(`Sheet: ${sheetName}`);
            const sheet = wb.Sheets[sheetName];
            const json = xlsx.utils.sheet_to_json(sheet, { header: 1 });
            console.log(`Rows: ${json.length}`);
            if (json.length > 0) {
                // Find the first row that looks like a header (has multiple strings)
                let headerIndex = 0;
                for (let i = 0; i < Math.min(10, json.length); i++) {
                    const row = json[i];
                    const numStrings = row.filter(cell => typeof cell === 'string').length;
                    if (numStrings > 3) {
                        headerIndex = i;
                        break;
                    }
                }
                console.log(`Headers (row ${headerIndex}):`, json[headerIndex]);
                console.log(`Data row (row ${headerIndex + 1}):`, json[headerIndex + 1]);
            }
        });
    } catch (e) {
        console.error(`Error reading ${f}:`, e.message);
    }
});
