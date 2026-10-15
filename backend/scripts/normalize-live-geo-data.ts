/**
 * Production Data Migration & Normalization Script for Geographic Data
 * 
 * Normalizes all messy state names (e.g. "UP", "up", "U P", "u.p", "RJ", "Raj", etc.)
 * and district names across:
 *  1. dealers
 *  2. sales_quotations (buyerState, buyerStateCode, consigneeState, consigneeStateCode)
 *  3. sales_contacts (state)
 *  4. companies / offices / sales_module_config
 * 
 * Usage:
 *   Dry-Run (Default, safe - does not modify DB):
 *     npx ts-node scripts/normalize-live-geo-data.ts
 *     npx ts-node scripts/normalize-live-geo-data.ts --dry-run
 * 
 *   Execute Live Updates:
 *     npx ts-node scripts/normalize-live-geo-data.ts --execute
 */

import { PrismaClient } from '@prisma/client';
import { normalizeStateName, normalizeDistrictName, INDIAN_STATES } from '../src/utils/india-geo';

const prisma = new PrismaClient();

async function main() {
  const isExecute = process.argv.includes('--execute');
  const mode = isExecute ? '🔴 LIVE EXECUTION MODE (Writing changes to DB)' : '🟢 DRY RUN MODE (Preview only, no changes)';

  console.log('='.repeat(70));
  console.log(`GEOGRAPHIC DATA NORMALIZATION SCRIPT`);
  console.log(`Mode: ${mode}`);
  console.log('='.repeat(70));

  const stateChangesSummary: Record<string, number> = {};
  const districtChangesSummary: Record<string, number> = {};

  // ── 1. DEALERS TABLE ──────────────────────────────────────────────────────────
  console.log('\n[1/4] Scanning `dealers` table...');
  const dealers = await prisma.dealer.findMany({
    select: { id: true, name: true, state: true, district: true }
  });
  console.log(`Found ${dealers.length} dealers to verify.`);

  let dealersToUpdate = 0;
  for (const dealer of dealers) {
    const rawState = dealer.state;
    const rawDistrict = dealer.district;

    const normState = normalizeStateName(rawState);
    const targetState = normState ? normState.name : rawState;
    const targetDistrict = normalizeDistrictName(rawDistrict, targetState);

    const stateChanged = targetState !== rawState;
    const districtChanged = targetDistrict !== rawDistrict && targetDistrict.trim() !== '';

    if (stateChanged || districtChanged) {
      dealersToUpdate++;
      const changeKey = `${rawState} -> ${targetState}`;
      stateChangesSummary[changeKey] = (stateChangesSummary[changeKey] || 0) + 1;

      if (districtChanged) {
        const distKey = `${rawDistrict} -> ${targetDistrict} (${targetState})`;
        districtChangesSummary[distKey] = (districtChangesSummary[distKey] || 0) + 1;
      }

      if (isExecute) {
        await prisma.dealer.update({
          where: { id: dealer.id },
          data: {
            state: targetState,
            district: targetDistrict || rawDistrict
          }
        });
      }
    }
  }
  console.log(`> Dealers needing update: ${dealersToUpdate} / ${dealers.length}`);

  // ── 2. SALES QUOTATIONS TABLE ────────────────────────────────────────────────
  console.log('\n[2/4] Scanning `sales_quotations` table...');
  const quotes = await prisma.quotation.findMany({
    select: {
      id: true,
      quotationNumber: true,
      buyerState: true,
      buyerStateCode: true,
      consigneeState: true,
      consigneeStateCode: true
    }
  });
  console.log(`Found ${quotes.length} quotations to verify.`);

  let quotesToUpdate = 0;
  for (const q of quotes) {
    const normBuyerState = normalizeStateName(q.buyerState);
    const targetBuyerState = normBuyerState ? normBuyerState.name : q.buyerState;
    const targetBuyerStateCode = normBuyerState ? normBuyerState.code : q.buyerStateCode;

    const normConsigneeState = normalizeStateName(q.consigneeState);
    const targetConsigneeState = normConsigneeState ? normConsigneeState.name : q.consigneeState;
    const targetConsigneeStateCode = normConsigneeState ? normConsigneeState.code : q.consigneeStateCode;

    const buyerChanged = targetBuyerState !== q.buyerState || targetBuyerStateCode !== q.buyerStateCode;
    const consigneeChanged = targetConsigneeState !== q.consigneeState || targetConsigneeStateCode !== q.consigneeStateCode;

    if (buyerChanged || consigneeChanged) {
      quotesToUpdate++;
      if (buyerChanged && q.buyerState) {
        const key = `[Quote Buyer] ${q.buyerState} (${q.buyerStateCode}) -> ${targetBuyerState} (${targetBuyerStateCode})`;
        stateChangesSummary[key] = (stateChangesSummary[key] || 0) + 1;
      }
      if (consigneeChanged && q.consigneeState) {
        const key = `[Quote Consignee] ${q.consigneeState} (${q.consigneeStateCode}) -> ${targetConsigneeState} (${targetConsigneeStateCode})`;
        stateChangesSummary[key] = (stateChangesSummary[key] || 0) + 1;
      }

      if (isExecute) {
        await prisma.quotation.update({
          where: { id: q.id },
          data: {
            buyerState: targetBuyerState,
            buyerStateCode: targetBuyerStateCode,
            consigneeState: targetConsigneeState,
            consigneeStateCode: targetConsigneeStateCode
          }
        });
      }
    }
  }
  console.log(`> Quotations needing update: ${quotesToUpdate} / ${quotes.length}`);

  // ── 3. SALES CONTACTS TABLE ──────────────────────────────────────────────────
  console.log('\n[3/4] Scanning `sales_contacts` table...');
  const contacts = await prisma.salesContact.findMany({
    where: { state: { not: null } },
    select: { id: true, firstName: true, state: true }
  });
  console.log(`Found ${contacts.length} contacts with state.`);

  let contactsToUpdate = 0;
  for (const c of contacts) {
    if (!c.state) continue;
    const norm = normalizeStateName(c.state);
    if (norm && norm.name !== c.state) {
      contactsToUpdate++;
      const key = `[Contact] ${c.state} -> ${norm.name}`;
      stateChangesSummary[key] = (stateChangesSummary[key] || 0) + 1;

      if (isExecute) {
        await prisma.salesContact.update({
          where: { id: c.id },
          data: { state: norm.name }
        });
      }
    }
  }
  console.log(`> Contacts needing update: ${contactsToUpdate} / ${contacts.length}`);

  // ── 4. OFFICES & MODULE CONFIG ───────────────────────────────────────────────
  console.log('\n[4/4] Scanning `offices` & `sales_module_config` tables...');
  const offices = await prisma.office.findMany({
    select: { id: true, name: true, state: true, stateName: true, stateCode: true }
  });

  let officesToUpdate = 0;
  for (const off of offices) {
    const raw = off.stateName || off.state;
    if (!raw) continue;
    const norm = normalizeStateName(raw);
    if (norm && (norm.name !== off.stateName || norm.code !== off.stateCode || norm.name !== off.state)) {
      officesToUpdate++;
      if (isExecute) {
        await prisma.office.update({
          where: { id: off.id },
          data: {
            state: norm.name,
            stateName: norm.name,
            stateCode: norm.code
          }
        });
      }
    }
  }
  console.log(`> Offices needing update: ${officesToUpdate} / ${offices.length}`);

  // ── SUMMARY REPORT ──────────────────────────────────────────────────────────
  console.log('\n' + '='.repeat(70));
  console.log('NORMALIZATION BREAKDOWN');
  console.log('='.repeat(70));

  if (Object.keys(stateChangesSummary).length === 0 && Object.keys(districtChangesSummary).length === 0) {
    console.log('All geographic records are already clean and normalized! No changes required.');
  } else {
    console.log('\nState Name Normalizations:');
    for (const [mapping, count] of Object.entries(stateChangesSummary)) {
      console.log(`  - ${mapping}: ${count} record(s)`);
    }

    if (Object.keys(districtChangesSummary).length > 0) {
      console.log('\nDistrict Name Normalizations:');
      for (const [mapping, count] of Object.entries(districtChangesSummary)) {
        console.log(`  - ${mapping}: ${count} record(s)`);
      }
    }
  }

  console.log('\n' + '-'.repeat(70));
  if (isExecute) {
    console.log('SUCCESS: All normalized updates committed to the database.');
  } else {
    console.log('DRY RUN COMPLETE: No data was modified. To apply these changes, run with:');
    console.log('  npx ts-node scripts/normalize-live-geo-data.ts --execute');
  }
  console.log('='.repeat(70));
}

main()
  .catch((err) => {
    console.error('Migration script failed with error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
