import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:4000/api',
  validateStatus: () => true
});

async function runTests() {
  console.log('====================================================');
  console.log('STARTING UI <-> BACKEND DELETION & REACTIVATION TEST');
  console.log('====================================================\n');

  // 1. Log in
  console.log('1. Logging in as super admin...');
  const loginRes = await api.post('/auth/login', { email: 'admin@shreekalyansolar.com', password: 'password123' });
  if (loginRes.status !== 200) {
    throw new Error(`Login failed with status ${loginRes.status}: ${JSON.stringify(loginRes.data)}`);
  }
  const token = loginRes.data?.data?.accessToken;
  const tenantId = loginRes.data?.data?.user?.tenantId;
  api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  console.log('✓ Logged in successfully. TenantId:', tenantId);

  // Clean up any left over test user if existed
  const existingUsersRes = await api.get('/users?pageSize=1000');
  for (const u of existingUsersRes.data?.data || []) {
    if (u.email.includes('test.ui.user@example.com') || u.firstName === 'TestUIUser') {
      await api.delete(`/users/${u.id}?permanent=true`);
    }
  }

  // 2. Create User
  console.log('\n2. Creating a new User (test.ui.user@example.com)...');
  const createUserRes = await api.post('/users', {
    firstName: 'TestUIUser',
    lastName: 'Automation',
    email: 'test.ui.user@example.com',
    password: 'Password@123',
    phone: '9876543210'
  });
  if (createUserRes.status !== 201 && createUserRes.status !== 200) {
    throw new Error(`Create user failed (${createUserRes.status}): ${JSON.stringify(createUserRes.data)}`);
  }
  const userId = createUserRes.data?.data?.id;
  console.log('✓ User created successfully with ID:', userId);

  // 3. Create Employee linked to User
  console.log('\n3. Creating Employee record (code: EMP-UI-01) linked to User...');
  const createEmpRes = await api.post('/employees', {
    firstName: 'TestUIUser',
    lastName: 'Automation',
    email: 'test.ui.user@example.com',
    phone: '9876543210',
    employeeCode: 'EMP-UI-01',
    userId: userId,
    joiningDate: '2026-01-01'
  });
  if (createEmpRes.status !== 201 && createEmpRes.status !== 200) {
    throw new Error(`Create employee failed (${createEmpRes.status}): ${JSON.stringify(createEmpRes.data)}`);
  }
  const empId = createEmpRes.data?.data?.id;
  console.log('✓ Employee created successfully with ID:', empId);

  // 4. Test Deletion / Exit with Credential Archiving
  console.log('\n4. Deactivating & Archiving Employee via DELETE /api/employees/:id...');
  const delEmpRes = await api.delete(`/employees/${empId}`);
  if (delEmpRes.status !== 200) {
    throw new Error(`Delete/Archive employee failed (${delEmpRes.status}): ${JSON.stringify(delEmpRes.data)}`);
  }
  console.log('✓ Employee deactivated & archived:', delEmpRes.data?.message);

  // Verify DB state of Employee & User after archive
  const getEmpRes = await api.get(`/employees/${empId}`);
  const empData = getEmpRes.data?.data;
  console.log('  -> Employee status:', empData.status);
  console.log('  -> Employee code:', empData.employeeCode);
  console.log('  -> Employee email:', empData.email);
  if (!empData.employeeCode.includes('#archived#') || !empData.email.includes('#archived#')) {
    throw new Error('Employee credentials were not suffixed with #archived# !');
  }

  const getUsersRes = await api.get('/users?pageSize=1000');
  const userData = getUsersRes.data?.data?.find((u: any) => u.id === userId);
  console.log('  -> Linked User isActive:', userData.isActive);
  console.log('  -> Linked User email:', userData.email);
  if (!userData.email.includes('#archived#') || userData.isActive !== false) {
    throw new Error('Linked User email was not archived or isActive is not false!');
  }
  console.log('✓ Verified: Both Employee and User credentials properly suffixed with #archived# timestamp!');

  // 5. Test Re-creating Another User & Employee with identical credentials
  console.log('\n5. Testing Re-creating NEW User & Employee with IDENTICAL credentials (test.ui.user@example.com / EMP-UI-01)...');
  const createSecondUserRes = await api.post('/users', {
    firstName: 'TestUIUser',
    lastName: 'SecondAccount',
    email: 'test.ui.user@example.com',
    password: 'Password@123',
    phone: '9876543210'
  });
  if (createSecondUserRes.status !== 201 && createSecondUserRes.status !== 200) {
    throw new Error(`Second user creation failed despite archiving! Status ${createSecondUserRes.status}: ${JSON.stringify(createSecondUserRes.data)}`);
  }
  const secondUserId = createSecondUserRes.data?.data?.id;
  console.log('✓ Second User with identical email created successfully! ID:', secondUserId);

  const createSecondEmpRes = await api.post('/employees', {
    firstName: 'TestUIUser',
    lastName: 'SecondAccount',
    email: 'test.ui.user@example.com',
    phone: '9876543210',
    employeeCode: 'EMP-UI-01',
    userId: secondUserId,
    joiningDate: '2026-06-01'
  });
  if (createSecondEmpRes.status !== 201 && createSecondEmpRes.status !== 200) {
    throw new Error(`Second employee creation failed despite archiving! Status ${createSecondEmpRes.status}: ${JSON.stringify(createSecondEmpRes.data)}`);
  }
  const secondEmpId = createSecondEmpRes.data?.data?.id;
  console.log('✓ Second Employee with identical code EMP-UI-01 created successfully! ID:', secondEmpId);

  // 6. Test Permanent Deletion on the second account
  console.log('\n6. Testing Permanent Deletion on the second employee record (DELETE /api/employees/:id?permanent=true)...');
  const permDelRes = await api.delete(`/employees/${secondEmpId}?permanent=true`);
  if (permDelRes.status !== 200) {
    throw new Error(`Permanent delete failed (${permDelRes.status}): ${JSON.stringify(permDelRes.data)}`);
  }
  console.log('✓ Permanent deletion succeeded:', permDelRes.data?.message);

  await api.delete(`/users/${secondUserId}?permanent=true`);
  console.log('✓ Second user also permanently deleted.');

  // 7. Test Synchronized Reactivation on the first archived account
  console.log('\n7. Testing Synchronized Reactivation on the first archived account (POST /api/employees/:id/reactivate)...');
  const reactivateRes = await api.post(`/employees/${empId}/reactivate`);
  if (reactivateRes.status !== 200) {
    throw new Error(`Reactivation failed (${reactivateRes.status}): ${JSON.stringify(reactivateRes.data)}`);
  }
  console.log('✓ Reactivation API responded:', reactivateRes.data?.message);

  // Verify status restored
  const getRestoredEmpRes = await api.get(`/employees/${empId}`);
  const restoredEmpData = getRestoredEmpRes.data?.data;
  console.log('  -> Restored Employee status:', restoredEmpData.status);
  console.log('  -> Restored Employee code:', restoredEmpData.employeeCode);
  console.log('  -> Restored Employee email:', restoredEmpData.email);
  if (restoredEmpData.status !== 'ACTIVE' || restoredEmpData.employeeCode !== 'EMP-UI-01' || restoredEmpData.email !== 'test.ui.user@example.com') {
    throw new Error('Employee fields not properly restored upon reactivation!');
  }

  const getRestoredUsersRes = await api.get('/users?pageSize=1000');
  const restoredUserData = getRestoredUsersRes.data?.data?.find((u: any) => u.id === userId);
  console.log('  -> Restored Linked User isActive:', restoredUserData.isActive);
  console.log('  -> Restored Linked User email:', restoredUserData.email);
  if (restoredUserData.isActive !== true || restoredUserData.email !== 'test.ui.user@example.com') {
    throw new Error('Linked User email or status not properly restored upon reactivation!');
  }
  console.log('✓ Verified: Reactivation cleanly restored all original credentials and synchronized status to ACTIVE across User & Employee!');

  // 8. Clean up
  console.log('\n8. Cleaning up test record cleanly...');
  await api.delete(`/employees/${empId}?permanent=true`);
  await api.delete(`/users/${userId}?permanent=true`);
  console.log('✓ Clean up complete.');

  console.log('\n====================================================');
  console.log('ALL 8 UI/BACKEND API & DATABASE TESTS PASSED 100%!');
  console.log('====================================================');
  process.exit(0);
}

runTests().catch(err => {
  console.error('\n❌ TEST FAILED:', err);
  process.exit(1);
});
