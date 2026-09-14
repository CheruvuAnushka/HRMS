import { PrismaClient, WorkflowStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function seedTravelLogs() {
  console.log('🚗 Seeding sample travel logs for active employees...');

  const tenant = await prisma.tenant.findFirst();
  if (!tenant) {
    console.error('❌ No tenant found in the database.');
    return;
  }

  const employees = await prisma.employee.findMany({
    where: { tenantId: tenant.id, status: 'ACTIVE' },
    select: { id: true, firstName: true, lastName: true, employeeCode: true, perKmRate: true }
  });

  if (employees.length === 0) {
    console.error('❌ No active employees found to attach travel logs to.');
    return;
  }

  console.log(`Found ${employees.length} employees. Generating travel logs...`);

  // Locations around Jaipur / Solar Sites
  const sampleTrips = [
    { from: 'Office HQ - Vaishali Nagar', to: 'Site A - Mansarovar 50kW Plant', distance: 28, purpose: 'Initial Site Survey & Rooftop Inspection' },
    { from: 'Site A - Mansarovar', to: 'DISCOM Office - Vidhyut Bhawan', distance: 16, purpose: 'Net Metering Application Submission' },
    { from: 'Office HQ - Vaishali Nagar', to: 'Site B - Sitapura Industrial Area', distance: 34, purpose: 'Structure Installation Quality Audit' },
    { from: 'Site B - Sitapura', to: 'Warehouse - VKIA Road 9', distance: 42, purpose: 'Inverter & Cable Material Dispatch' },
    { from: 'Office HQ - Vaishali Nagar', to: 'Site C - Ajmer Road Commercial Hub', distance: 22, purpose: 'Inverter Commissioning & Final Testing' },
    { from: 'Site C - Ajmer Road', to: 'Client Office - C-Scheme', distance: 18, purpose: 'Handover & Client Sign-off Meeting' },
  ];

  const now = new Date();
  let createdCount = 0;

  for (let i = 0; i < employees.length; i++) {
    const emp = employees[i];
    let baseOdometer = 12450 + i * 500;

    // Create 4-6 trips across this month and last month for each employee
    for (let dayOffset = 1; dayOffset <= 12; dayOffset += 2) {
      const tripDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOffset);
      const trip = sampleTrips[(i + dayOffset) % sampleTrips.length];
      const startKm = baseOdometer;
      const endKm = startKm + trip.distance;
      baseOdometer = endKm + Math.floor(Math.random() * 5); // small offset

      const checkInTime = new Date(tripDate);
      checkInTime.setHours(9, 30, 0, 0);
      const checkOutTime = new Date(tripDate);
      checkOutTime.setHours(12, 45, 0, 0);

      // Workflow status: mostly COMPLETED (approved), some SUBMITTED
      const workflowStatus = dayOffset <= 2 ? WorkflowStatus.SUBMITTED : WorkflowStatus.COMPLETED;

      await prisma.travelLog.create({
        data: {
          tenantId: tenant.id,
          employeeId: emp.id,
          date: tripDate,
          fromLocation: trip.from,
          toLocation: trip.to,
          startKm,
          endKm,
          totalKm: trip.distance,
          purpose: trip.purpose,
          logStatus: 'COMPLETED',
          workflowStatus,
          checkInTime,
          checkOutTime,
          startLat: 26.9124,
          startLng: 75.7873,
          endLat: 26.8530,
          endLng: 75.8050,
          approvedAt: workflowStatus === WorkflowStatus.COMPLETED ? new Date(tripDate.getTime() + 86400000) : null,
          startPhotoUrl: 'https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=300',
          endPhotoUrl: 'https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=300',
        }
      });
      createdCount++;
    }
  }

  console.log(`✅ Successfully seeded ${createdCount} travel logs across ${employees.length} employees!`);
  await prisma.$disconnect();
}

seedTravelLogs().catch((err) => {
  console.error('Failed to seed travel logs:', err);
  prisma.$disconnect();
  process.exit(1);
});
