import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function resetDB() {
  console.log('⚠️ Starting Database Reset...');
  try {
    // 1. Truncate all tables (except migrations)
    console.log('🗑️ Deleting all data (TRUNCATE CASCADE)...');
    await prisma.$executeRawUnsafe(`
      DO $$ DECLARE
        r RECORD;
      BEGIN
        FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename != '_prisma_migrations') LOOP
          EXECUTE 'ALTER TABLE ' || quote_ident(r.tablename) || ' DISABLE ROW LEVEL SECURITY';
          EXECUTE 'TRUNCATE TABLE ' || quote_ident(r.tablename) || ' CASCADE';
        END LOOP;
      END $$;
    `);

    // 2. Create Tenant
    console.log('🏢 Creating new Tenant...');
    const tenant = await prisma.tenant.create({
      data: {
        name: 'SK Solar',
        domain: 'shreekalyansolar.com',
        settings: { probationPeriodDays: 90, geofenceRadiusMeters: 500 }
      }
    });

    // 3. Create Super Admin Role
    const superAdminPermissions = [
      'asset:manage', 'attendance:approve', 'attendance:manage', 'audit:view',
      'company:create', 'company:delete', 'company:edit',
      'department:create', 'department:delete', 'department:edit',
      'designation:create', 'designation:delete', 'designation:edit',
      'document:delete',
      'employee:create', 'employee:edit', 'employee:exit', 'employee:transfer', 'employee:view',
      'expense:approve', 'expense:manage',
      'holiday:manage',
      'leave:approve', 'leave:manage',
      'office:create', 'office:delete', 'office:edit',
      'onboarding:manage',
      'payroll:manage', 'salary:manage_structure', 'salary:process', 'salary:view',
      'performance:manage',
      'recruitment:manage',
      'tenant:manage',
      'travel:approve'
    ];

    const role = await prisma.role.create({
      data: {
        tenantId: tenant.id,
        name: 'Super Admin',
        description: 'Super Admin Role',
        isSuperHR: true,
        scope: 'TENANT',
        permissions: superAdminPermissions,
        isSystem: true,
      }
    });

    const superHrPermissions = superAdminPermissions.filter(p => p !== 'tenant:manage');
    await prisma.role.create({
      data: {
        tenantId: tenant.id,
        name: 'Super HR',
        description: 'Super HR Role',
        isSuperHR: true,
        scope: 'TENANT',
        permissions: superHrPermissions,
        isSystem: true,
      }
    });

    const managerPermissions = [
      'employee:view', 'leave:approve', 'attendance:approve', 'expense:approve',
      'travel:approve', 'performance:manage', 'salary:view'
    ];
    await prisma.role.create({
      data: {
        tenantId: tenant.id,
        name: 'Manager',
        description: 'Manager Role',
        isSuperHR: false,
        scope: 'COMPANY',
        permissions: managerPermissions,
        isSystem: true,
      }
    });

    const employeePermissions = ['salary:view'];
    await prisma.role.create({
      data: {
        tenantId: tenant.id,
        name: 'Employee',
        description: 'Base Employee Role',
        isSuperHR: false,
        scope: 'OFFICE',
        permissions: employeePermissions,
        isSystem: true,
      }
    });


    // 4. Create Company
    const companyName = 'Shree Kalyan Solar';
    const company = await prisma.company.create({
      data: { tenantId: tenant.id, name: companyName, code: 'SK' }
    });

    // Create an Office
    const office = await prisma.office.create({
      data: { companyId: company.id, name: 'HQ', address: 'Jaipur Office HQ' }
    });

    // 5. Create Super Admin User
    const pwHash = await bcrypt.hash('password123', 10);
    const adminUser = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: 'admin@shreekalyansolar.com',
        passwordHash: pwHash,
        firstName: 'Super',
        lastName: 'Admin',
        isSalesUser: true
      }
    });

    // Assign Role
    await prisma.userRole.create({
      data: {
        userId: adminUser.id,
        roleId: role.id,
        companyId: company.id,
        officeId: office.id
      }
    });

    console.log('✅ Database reset and initialized successfully!');
    console.log('Tenant:', tenant.name);
    console.log('Company:', company.name);
    console.log('Admin Email: admin@shreekalyansolar.com');
    console.log('Admin Password: password123');

  } catch (error) {
    console.error('❌ Reset failed:', error);
  } finally {
    await prisma.$disconnect();
  }
}

resetDB();
