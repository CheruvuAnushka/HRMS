import * as XLSX from 'xlsx';

export function exportToCSV(data: any[], filename: string) {
  if (data.length === 0) return;

  // Extract headers
  const headers = Object.keys(data[0]);
  
  // Format rows
  const csvRows = [
    headers.join(','),
    ...data.map(row => 
      headers.map(header => {
        let cell = row[header];
        if (cell === null || cell === undefined) cell = '';
        if (typeof cell === 'object') cell = JSON.stringify(cell);
        
        // Escape quotes and wrap in quotes to handle commas inside the string
        let cellStr = String(cell).replace(/"/g, '""');
        return `"${cellStr}"`;
      }).join(',')
    )
  ];

  const csvString = csvRows.join('\n');
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  link.style.visibility = 'hidden';
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export interface FilterHeaderMetadata {
  title: string;
  generatedAt?: string;
  filters: Record<string, string | number | boolean | undefined | null>;
}

/**
 * Exports data to an Excel (.xlsx) spreadsheet with executive filter metadata
 * in the top header rows to clearly document the filters active when exported.
 */
export function exportToExcelWithFilterHeader(
  data: any[],
  filename: string,
  metadata: FilterHeaderMetadata,
  sheetName: string = 'Report'
) {
  if (!data || data.length === 0) return;

  const wb = XLSX.utils.book_new();

  // Build top metadata rows
  const metaRows: any[][] = [
    [metadata.title.toUpperCase()],
    [`Generated On: ${metadata.generatedAt || new Date().toLocaleString('en-IN')}`]
  ];

  // Active filters summary
  const activeFilterEntries = Object.entries(metadata.filters).filter(
    ([_, val]) => val !== undefined && val !== null && String(val).trim() !== '' && val !== 'all'
  );

  if (activeFilterEntries.length > 0) {
    const filterSummary = activeFilterEntries
      .map(([key, val]) => `${key}: ${val}`)
      .join('  |  ');
    metaRows.push([`Active Filters Applied: ${filterSummary}`]);
  } else {
    metaRows.push(['Active Filters Applied: None (All Records)']);
  }

  metaRows.push([]); // blank spacer row

  // Create worksheet with the meta rows
  const ws = XLSX.utils.aoa_to_sheet(metaRows);

  // Append data table starting after the meta rows
  XLSX.utils.sheet_add_json(ws, data, {
    origin: -1,
    skipHeader: false
  });

  // Calculate auto column widths
  const headers = Object.keys(data[0] || {});
  const colWidths = headers.map((header) => {
    let maxLen = header.length;
    for (let r = 0; r < Math.min(data.length, 100); r++) {
      const val = String(data[r][header] || '');
      if (val.length > maxLen) maxLen = Math.min(val.length, 45);
    }
    return { wch: Math.max(maxLen + 3, 12) };
  });
  ws['!cols'] = colWidths;

  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${filename}.xlsx`);
}
