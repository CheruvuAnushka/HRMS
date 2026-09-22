import { PrismaClient, DealerMeetingStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function seedDealers() {
  console.log('🌱 Seeding sample dealers and field visits for testing...');

  const tenant = await prisma.tenant.findFirst();
  if (!tenant) {
    console.error('❌ No tenant found in database.');
    return;
  }

  // Find users in the tenant to assign dealers & meetings
  const users = await prisma.user.findMany({
    where: { tenantId: tenant.id },
    take: 5
  });

  const defaultUser = users[0];
  const salesRep = users[1] || defaultUser;

  const sampleDealers = [
    // --- JAIPUR ---
    {
      name: 'Surya Enterprises',
      contactPerson: 'Mukesh Sharma',
      phone: '9829012345',
      altPhone: '9414012345',
      email: 'surya.jaipur@gmail.com',
      gstin: '08FHMPK7005P1ZO',
      address: 'Plot 45, RIICO Industrial Area, Sitapura',
      state: 'Rajasthan',
      district: 'Jaipur',
      area: 'Sitapura',
      pincode: '302022',
      category: 'Solar Dealer',
      notes: 'Leading distributor of solar inverters and panels in Sitapura belt.'
    },
    {
      name: 'Kalyan Solar Tech Solutions',
      contactPerson: 'Radheshyam Verma',
      phone: '9828123456',
      email: 'kalyan.solartech@yahoo.com',
      gstin: '08ABNCS8715P1ZC',
      address: 'Shop 12, Shree Vinayak Complex, Mansarovar',
      state: 'Rajasthan',
      district: 'Jaipur',
      area: 'Mansarovar',
      pincode: '302020',
      category: 'EPC Partner',
      notes: 'Focuses on rooftop solar installations for residential villas.'
    },
    {
      name: 'Marwar Sun Energy Systems',
      contactPerson: 'Dinesh Choudhary',
      phone: '9414234567',
      gstin: '08AAACM1234A1Z1',
      address: '88, Queens Road, Vaishali Nagar',
      state: 'Rajasthan',
      district: 'Jaipur',
      area: 'Vaishali Nagar',
      pincode: '302021',
      category: 'Distributor',
      notes: 'Has 4 retail outlets across Jaipur west.'
    },
    {
      name: 'Sinwar Renewable Powers',
      contactPerson: 'Mahesh Sinwar',
      phone: '9829345678',
      gstin: '08BAPPM9876C1Z4',
      address: 'Near Patwar Halka, Post Bindayaka',
      state: 'Rajasthan',
      district: 'Jaipur',
      area: 'Bindayaka',
      pincode: '302012',
      category: 'Solar Dealer',
      notes: 'High demand for solar water pumps in rural outskirts.'
    },
    {
      name: 'Shree Ram Electricals & Solar',
      contactPerson: 'Gopal Saini',
      phone: '9828456789',
      address: 'Road No. 9, VKI Area',
      state: 'Rajasthan',
      district: 'Jaipur',
      area: 'VKI Area',
      pincode: '302013',
      category: 'Electrical Contractor',
      notes: 'Industrial rooftop contractor.'
    },
    {
      name: 'Pink City Green Energy',
      contactPerson: 'Sunita Meena',
      phone: '9783567890',
      email: 'pinkcity.solar@outlook.com',
      address: 'Calgiri Marg, Malviya Nagar',
      state: 'Rajasthan',
      district: 'Jaipur',
      area: 'Malviya Nagar',
      pincode: '302017',
      category: 'Retailer',
      notes: 'Solar batteries and hybrid system specialist.'
    },

    // --- SIKAR ---
    {
      name: 'Shekhawati Solar Traders',
      contactPerson: 'Bhanwar Lal Jhajharia',
      phone: '9414678901',
      gstin: '08AAMPJ5432B1Z2',
      address: 'Opp. Govt College, Nawalgarh Road',
      state: 'Rajasthan',
      district: 'Sikar',
      area: 'Nawalgarh Road',
      pincode: '332001',
      category: 'Solar Dealer',
      notes: 'Very high volume dealer for PM-KUSUM agricultural pumps.'
    },
    {
      name: 'Fatehpur Green Tech',
      contactPerson: 'Mohd. Imran Khan',
      phone: '9829789012',
      address: 'Main Bazaar, Near Mandawa Circle',
      state: 'Rajasthan',
      district: 'Sikar',
      area: 'Fatehpur',
      pincode: '332301',
      category: 'Solar Dealer',
      notes: 'Inquired about 5kW to 10kW commercial systems.'
    },
    {
      name: 'Khatu Shyamji Solar Hub',
      contactPerson: 'Suresh Agarwal',
      phone: '9414890123',
      address: 'Ringas Road, Ringas Junction',
      state: 'Rajasthan',
      district: 'Sikar',
      area: 'Ringas',
      pincode: '332404',
      category: 'Distributor',
      notes: 'Key distributor connecting Ringas and Chomu.'
    },

    // --- JODHPUR ---
    {
      name: 'Thar Solar Dynamics',
      contactPerson: 'Surendra Singh Rathore',
      phone: '9829901234',
      gstin: '08ACUPR7654D1Z8',
      address: 'Plot 18, Mandore Industrial Area',
      state: 'Rajasthan',
      district: 'Jodhpur',
      area: 'Mandore',
      pincode: '342007',
      category: 'Distributor',
      notes: 'Interested in mono-PERC 550W bifacial modules.'
    },
    {
      name: 'Sun City Rooftop Solutions',
      contactPerson: 'Pooja Bhati',
      phone: '9414012399',
      address: 'C-Road, Shastri Nagar',
      state: 'Rajasthan',
      district: 'Jodhpur',
      area: 'Shastri Nagar',
      pincode: '342003',
      category: 'EPC Partner',
      notes: 'High net-worth residential and hospital rooftop projects.'
    },
    {
      name: 'Basni Solar Electricals',
      contactPerson: 'Vikram Gehlot',
      phone: '9828112233',
      address: 'Phase 2, Basni Industrial Area',
      state: 'Rajasthan',
      district: 'Jodhpur',
      area: 'Basni',
      pincode: '342005',
      category: 'Electrical Contractor',
      notes: 'Commercial rooftop installations in steel re-rolling mills.'
    },

    // --- KOTA ---
    {
      name: 'Chambal Sun Power Systems',
      contactPerson: 'Hemant Mittal',
      phone: '9829223344',
      gstin: '08ADFPM4321E1Z3',
      address: 'Road No. 1, Indraprastha Industrial Area',
      state: 'Rajasthan',
      district: 'Kota',
      area: 'Indraprastha',
      pincode: '324005',
      category: 'Distributor',
      notes: 'Supplies to coaching institutes, student hostels, and factories.'
    },
    {
      name: 'Hadoti Solar Care',
      contactPerson: 'Ashok Nagar',
      phone: '9414334455',
      address: 'Sector B, Vigyan Nagar',
      state: 'Rajasthan',
      district: 'Kota',
      area: 'Vigyan Nagar',
      pincode: '324007',
      category: 'Solar Dealer',
      notes: 'Specializes in residential on-grid systems.'
    },

    // --- AJMER ---
    {
      name: 'Marble City Solar Mart',
      contactPerson: 'Pawan Patni',
      phone: '9829445566',
      gstin: '08AECPP3210F1Z6',
      address: 'Madanganj Industrial Zone, Kishangarh',
      state: 'Rajasthan',
      district: 'Ajmer',
      area: 'Kishangarh',
      pincode: '305801',
      category: 'EPC Partner',
      notes: 'High potential for 100kW+ systems on marble cutting sheds.'
    },
    {
      name: 'Pushkar Green Valley Energy',
      contactPerson: 'Govind Rawat',
      phone: '9414556677',
      address: 'Civil Lines Road',
      state: 'Rajasthan',
      district: 'Ajmer',
      area: 'Civil Lines',
      pincode: '305001',
      category: 'Solar Dealer',
      notes: 'Resort and hotel solar water heating + PV combos.'
    },

    // --- ALWAR ---
    {
      name: 'Matsya Solar Engineering',
      contactPerson: 'Yogesh Yadav',
      phone: '9829667788',
      gstin: '08AFBPM2109G1Z9',
      address: 'Old Industrial Area, Matsya',
      state: 'Rajasthan',
      district: 'Alwar',
      area: 'Matsya Area',
      pincode: '301030',
      category: 'Distributor',
      notes: 'Direct connection to Delhi-NCR manufacturing corridor.'
    },
    {
      name: 'Bhiwadi Industrial Solar',
      contactPerson: 'Satish Singhal',
      phone: '9414778899',
      address: 'RIICO Industrial Area, Bhiwadi',
      state: 'Rajasthan',
      district: 'Alwar',
      area: 'Bhiwadi',
      pincode: '301019',
      category: 'EPC Partner',
      notes: 'Large warehouse rooftops.'
    },

    // --- GUJARAT ---
    {
      name: 'Gujarat Sun Power Corporation',
      contactPerson: 'Kirit Patel',
      phone: '9898012345',
      gstin: '24AAACG1234A1Z5',
      address: 'GIDC Industrial Estate, Sanand',
      state: 'Gujarat',
      district: 'Ahmedabad',
      area: 'Sanand',
      pincode: '382110',
      category: 'Distributor',
      notes: 'Auto ancillaries solar rooftop specialist.'
    },

    // --- HARYANA ---
    {
      name: 'Gurugram Clean Energy Co.',
      contactPerson: 'Arun Malhotra',
      phone: '9811012345',
      gstin: '06AABCG5678B1Z7',
      address: 'Phase 4, Udyog Vihar',
      state: 'Haryana',
      district: 'Gurugram',
      area: 'Udyog Vihar',
      pincode: '122016',
      category: 'EPC Partner',
      notes: 'Commercial offices and IT park installations.'
    }
  ];

  console.log(`Creating ${sampleDealers.length} dealers...`);

  const createdDealers = [];
  for (const dealerData of sampleDealers) {
    // Check if dealer with same phone already exists
    const existing = await prisma.dealer.findFirst({
      where: { tenantId: tenant.id, phone: dealerData.phone }
    });

    if (existing) {
      createdDealers.push(existing);
      continue;
    }

    const created = await prisma.dealer.create({
      data: {
        tenantId: tenant.id,
        name: dealerData.name,
        contactPerson: dealerData.contactPerson,
        phone: dealerData.phone,
        altPhone: dealerData.altPhone,
        email: dealerData.email,
        gstin: dealerData.gstin,
        address: dealerData.address,
        state: dealerData.state,
        district: dealerData.district,
        area: dealerData.area,
        pincode: dealerData.pincode,
        category: dealerData.category,
        notes: dealerData.notes,
        createdById: defaultUser?.id,
        assignedToId: salesRep?.id
      }
    });
    createdDealers.push(created);
  }

  console.log(`✅ ${createdDealers.length} dealers verified / created.`);

  // Create a few sample meetings for today and upcoming
  const today = new Date();
  const todayDateObj = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));

  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const tomorrowDateObj = new Date(Date.UTC(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate()));

  // Meeting 1: Completed Today with GPS
  if (createdDealers[0] && defaultUser) {
    const existingMeeting = await prisma.dealerMeeting.findFirst({
      where: { tenantId: tenant.id, dealerId: createdDealers[0].id }
    });

    if (!existingMeeting) {
      await prisma.dealerMeeting.create({
        data: {
          tenantId: tenant.id,
          dealerId: createdDealers[0].id,
          assignedToId: defaultUser.id,
          scheduledById: defaultUser.id,
          scheduledDate: todayDateObj,
          scheduledTime: '10:00 AM',
          agenda: 'Product demonstration of new 550W bifacial panels and credit terms discussion',
          remarks: 'Key Sitapura client; prioritized route stop',
          status: DealerMeetingStatus.COMPLETED,
          completedAt: new Date(),
          completionLatitude: 26.7725,
          completionLongitude: 75.8458,
          completionAccuracy: 12.5,
          googleMapsLink: 'https://maps.google.com/?q=26.7725,75.8458',
          meetingNotes: 'Met with Mukesh Sharma. Extremely satisfied with sample panels. Requested immediate proforma quotation for 50 kW shipment.',
          outcome: 'QUOTATION_REQUESTED'
        }
      });
      console.log('✅ Created completed sample meeting for Surya Enterprises with GPS check-in.');
    }
  }

  // Meeting 2: Scheduled for Today (Remaining)
  if (createdDealers[1] && defaultUser) {
    const existingMeeting = await prisma.dealerMeeting.findFirst({
      where: { tenantId: tenant.id, dealerId: createdDealers[1].id }
    });

    if (!existingMeeting) {
      await prisma.dealerMeeting.create({
        data: {
          tenantId: tenant.id,
          dealerId: createdDealers[1].id,
          assignedToId: defaultUser.id,
          scheduledById: defaultUser.id,
          scheduledDate: todayDateObj,
          scheduledTime: '11:30 AM',
          agenda: 'Review Mansarovar residential project requirements & dealer margins',
          remarks: 'Follow up on previous catalog delivery',
          status: DealerMeetingStatus.SCHEDULED
        }
      });
      console.log('✅ Created scheduled meeting for today (Kalyan Solar Tech Solutions).');
    }
  }

  // Meeting 3: Scheduled for Today with Follow-up (Remaining)
  if (createdDealers[2] && defaultUser) {
    const existingMeeting = await prisma.dealerMeeting.findFirst({
      where: { tenantId: tenant.id, dealerId: createdDealers[2].id }
    });

    if (!existingMeeting) {
      const followDate = new Date(today);
      followDate.setDate(today.getDate() + 3);

      await prisma.dealerMeeting.create({
        data: {
          tenantId: tenant.id,
          dealerId: createdDealers[2].id,
          assignedToId: defaultUser.id,
          scheduledById: defaultUser.id,
          scheduledDate: todayDateObj,
          scheduledTime: '01:00 PM',
          agenda: 'Negotiate quarterly distributor volume discount',
          remarks: 'Check inventory levels for hybrid inverters',
          status: DealerMeetingStatus.SCHEDULED,
          followUpDate: followDate,
          followUpNotes: 'Call back to finalize distributorship agreement for Vaishali Nagar',
          followUpCompleted: false
        }
      });
      console.log('✅ Created scheduled meeting with follow-up for Marwar Sun Energy Systems.');
    }
  }

  // Meeting 4: Scheduled for Tomorrow
  if (createdDealers[6] && defaultUser) {
    const existingMeeting = await prisma.dealerMeeting.findFirst({
      where: { tenantId: tenant.id, dealerId: createdDealers[6].id }
    });

    if (!existingMeeting) {
      await prisma.dealerMeeting.create({
        data: {
          tenantId: tenant.id,
          dealerId: createdDealers[6].id,
          assignedToId: defaultUser.id,
          scheduledById: defaultUser.id,
          scheduledDate: tomorrowDateObj,
          scheduledTime: '11:00 AM',
          agenda: 'Agricultural pump tender collaboration for Sikar district',
          remarks: 'Meet Bhanwar Lal in Nawalgarh Road showroom',
          status: DealerMeetingStatus.SCHEDULED
        }
      });
      console.log('✅ Created scheduled meeting for tomorrow in Sikar.');
    }
  }

  console.log('🎉 Seeding completed successfully!');
}

seedDealers()
  .catch((e) => {
    console.error('Error seeding dealers:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
