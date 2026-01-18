#!/usr/bin/env node

// ============================================
// PULSE Discord Server - Test Script
// ============================================
// Tests your configured server
// ============================================

const API_URL = process.env.API_URL || 'http://localhost:3000';

const TESTS = {
  OWNER_ID: '1009632785679515798',
  CO_OWNER_ID: '824435453327310879'
};

console.log(`
╔════════════════════════════════════════╗
║     PULSE Server Test Suite           ║
╚════════════════════════════════════════╝

Testing server at: ${API_URL}
Discord Server: https://discord.gg/mmmRp9zb

Running tests...
`);

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    process.stdout.write(`Testing: ${name}... `);
    await fn();
    console.log('✓ PASS');
    passed++;
  } catch (error) {
    console.log('✗ FAIL');
    console.log(`  Error: ${error.message}`);
    failed++;
  }
}

async function fetchJSON(endpoint) {
  const response = await fetch(`${API_URL}${endpoint}`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }
  return response.json();
}

async function runTests() {
  // Test 1: Server is running
  await test('Server is accessible', async () => {
    const data = await fetchJSON('/');
    if (!data.service) throw new Error('Invalid response');
  });

  // Test 2: Health check
  await test('Health endpoint works', async () => {
    const data = await fetchJSON('/api/health');
    if (data.status !== 'ok') throw new Error('Server not healthy');
    if (data.tracked_users !== 2) throw new Error('Should track 2 users');
  });

  // Test 3: Get all users
  await test('Get all users endpoint', async () => {
    const data = await fetchJSON('/api/discord/users');
    if (!data.success) throw new Error('Request failed');
    if (!data.data) throw new Error('No data returned');
    
    const userIds = Object.keys(data.data);
    if (userIds.length !== 2) throw new Error('Should return 2 users');
  });

  // Test 4: Owner profile
  await test('Get Owner profile', async () => {
    const data = await fetchJSON(`/api/discord/users/${TESTS.OWNER_ID}`);
    if (!data.success) throw new Error('Request failed');
    if (!data.data) throw new Error('No data returned');
    if (data.data.role !== 'Owner') throw new Error('Incorrect role');
  });

  // Test 5: Co-Owner profile
  await test('Get Co-Owner profile', async () => {
    const data = await fetchJSON(`/api/discord/users/${TESTS.CO_OWNER_ID}`);
    if (!data.success) throw new Error('Request failed');
    if (!data.data) throw new Error('No data returned');
    if (data.data.role !== 'Co-Owner') throw new Error('Incorrect role');
  });

  // Test 6: Invalid user returns error
  await test('Invalid user returns 404', async () => {
    try {
      await fetchJSON('/api/discord/users/invalid_id');
      throw new Error('Should have returned 404');
    } catch (error) {
      if (!error.message.includes('404')) throw error;
    }
  });

  // Test 7: Check user data structure
  await test('User data has correct structure', async () => {
    const data = await fetchJSON(`/api/discord/users/${TESTS.OWNER_ID}`);
    const user = data.data;
    
    const required = ['id', 'username', 'displayName', 'avatar', 'status', 'role'];
    for (const field of required) {
      if (!(field in user)) throw new Error(`Missing field: ${field}`);
    }
  });

  // Test 8: Verify Lanyard integration
  await test('Users are in Lanyard', async () => {
    const data = await fetchJSON('/api/discord/users');
    
    const owner = data.data[TESTS.OWNER_ID];
    const coowner = data.data[TESTS.CO_OWNER_ID];
    
    if (!owner || !coowner) {
      throw new Error('Users not found - make sure they joined https://discord.gg/lanyard');
    }
  });

  // Summary
  console.log(`
╔════════════════════════════════════════╗
║          Test Results                  ║
╚════════════════════════════════════════╝

  Total:  ${passed + failed}
  Passed: ${passed} ✓
  Failed: ${failed} ✗

  Success Rate: ${Math.round((passed / (passed + failed)) * 100)}%
`);

  if (failed === 0) {
    console.log(`✓ All tests passed! Your server is ready to deploy.
`);
    
    // Show example responses
    console.log('Example API Response:');
    const data = await fetchJSON('/api/discord/users');
    console.log(JSON.stringify(data, null, 2));
    
    process.exit(0);
  } else {
    console.log(`✗ Some tests failed. Please check the errors above.

Common issues:
1. Server not running: npm start
2. Users not in Lanyard: https://discord.gg/lanyard
3. Wrong URL: Check API_URL environment variable
`);
    process.exit(1);
  }
}

// Run tests
runTests().catch(error => {
  console.error(`
✗ Fatal error running tests:
  ${error.message}

Make sure:
1. Server is running (npm start)
2. Server is accessible at ${API_URL}
3. Node.js version is 16+ (node --version)
`);
  process.exit(1);
});
