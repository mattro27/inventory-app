#!/usr/bin/env node

/**
 * Comprehensive API Test Script for Inventory Management System
 * 
 * Usage:
 *   node test-api.js
 * 
 * Make sure your server is running on localhost:3000 first!
 * 
 * Features:
 * - Tests all CRUD operations (GET, POST, PUT, DELETE)
 * - Tests hierarchical categories and locations
 * - Tests error handling and validation
 * - Tests asset filtering and search
 */

const baseUrl = 'http://localhost:3000';

async function testEndpoint(method, endpoint, data = null, description = '') {
  try {
    const url = `${baseUrl}${endpoint}`;
    const options = {
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };
    
    if (data) {
      options.body = JSON.stringify(data);
    }

    console.log(`\n🧪 ${description || `${method} ${endpoint}`}`);
    console.log(`📡 ${method} ${url}`);
    
    if (data && Object.keys(data).length > 0) {
      console.log(`📤 Request:`, JSON.stringify(data, null, 2));
    }

    const response = await fetch(url, options);
    const result = await response.json();
    
    const statusEmoji = response.status >= 200 && response.status < 300 ? '✅' : '❌';
    console.log(`📊 ${statusEmoji} Status: ${response.status}`);
    
    // Truncate long responses for readability
    if (JSON.stringify(result).length > 500) {
      if (result.success && result.count !== undefined) {
        console.log(`📥 Response: {success: ${result.success}, count: ${result.count}, ...}`);
      } else {
        console.log(`📥 Response: ${JSON.stringify(result, null, 2).substring(0, 300)}...`);
      }
    } else {
      console.log(`📥 Response:`, JSON.stringify(result, null, 2));
    }
    
    return { response, result };
  } catch (error) {
    console.error(`❌ Error testing ${endpoint}:`, error.message);
    return { response: null, result: null };
  }
}

async function runComprehensiveTests() {
  console.log('🚀 Starting Comprehensive API Tests');
  console.log('=' .repeat(60));

  // === BASIC HEALTH CHECK ===
  console.log('\n📋 === HEALTH CHECK ===');
  await testEndpoint('GET', '/health', null, 'Database Health Check');

  // === CATEGORIES CRUD TESTS ===
  console.log('\n📋 === CATEGORY TESTS ===');
  
  // Get all categories (hierarchical)
  await testEndpoint('GET', '/api/categories', null, 'Get All Categories (Hierarchical)');
  
  // Get categories flat list
  await testEndpoint('GET', '/api/categories?hierarchy=false', null, 'Get All Categories (Flat List)');
  
  // Get specific category
  await testEndpoint('GET', '/api/categories/1', null, 'Get Electronics Category Details');
  
  // Test category validation errors
  await testEndpoint('POST', '/api/categories', {}, 'Test Category Validation (Empty Data)');
  
  // Test duplicate category name
  await testEndpoint('POST', '/api/categories', {
    name: 'Electronics',
    description: 'This should fail - duplicate name'
  }, 'Test Duplicate Category Name');
  
  // Create new test category
  const { result: newCategory } = await testEndpoint('POST', '/api/categories', {
    name: 'Test Equipment',
    description: 'Testing and measurement equipment',
    color: '#8B5CF6',
    icon: 'beaker'
  }, 'Create New Test Category');
  
  let testCategoryId = null;
  if (newCategory && newCategory.success) {
    testCategoryId = newCategory.category.id;
    
    // Update the test category
    await testEndpoint('PUT', `/api/categories/${testCategoryId}`, {
      description: 'Updated: Testing and measurement equipment with calibration tools'
    }, 'Update Test Category');
    
    // Try to delete category (should work since no assets)
    await testEndpoint('DELETE', `/api/categories/${testCategoryId}`, null, 'Delete Test Category');
  }

  // === LOCATIONS CRUD TESTS ===
  console.log('\n📋 === LOCATION TESTS ===');
  
  // Get all locations (hierarchical)
  await testEndpoint('GET', '/api/locations', null, 'Get All Locations (Hierarchical)');
  
  // Get locations flat list
  await testEndpoint('GET', '/api/locations?hierarchy=false', null, 'Get All Locations (Flat List)');
  
  // Get specific location
  await testEndpoint('GET', '/api/locations/1', null, 'Get Main Office Location Details');
  
  // Create new test location
  const { result: newLocation } = await testEndpoint('POST', '/api/locations', {
    name: 'Test Lab',
    description: 'Quality assurance testing laboratory',
    address: 'Main Office - Basement Level'
  }, 'Create New Test Location');
  
  let testLocationId = null;
  if (newLocation && newLocation.success) {
    testLocationId = newLocation.location.id;
    
    // Update the test location
    await testEndpoint('PUT', `/api/locations/${testLocationId}`, {
      description: 'Updated: QA testing laboratory with climate control',
      coordinates: '40.7128,-74.0060'
    }, 'Update Test Location');
    
    // Delete test location
    await testEndpoint('DELETE', `/api/locations/${testLocationId}`, null, 'Delete Test Location');
  }

  // === ASSETS TESTS ===
  console.log('\n📋 === ASSET TESTS ===');
  
  // Get all assets
  await testEndpoint('GET', '/api/assets', null, 'Get All Assets');
  
  // Test asset filtering
  await testEndpoint('GET', '/api/assets?category=1', null, 'Filter Assets by Electronics Category');
  await testEndpoint('GET', '/api/assets?location=1', null, 'Filter Assets by Main Office');
  await testEndpoint('GET', '/api/assets?condition=Good', null, 'Filter Assets by Good Condition');
  await testEndpoint('GET', '/api/assets?search=laptop', null, 'Search Assets for "laptop"');
  
  // Test asset creation validation
  await testEndpoint('POST', '/api/assets', {}, 'Test Asset Validation (Empty Data)');
  
  // Test duplicate asset code
  await testEndpoint('POST', '/api/assets', {
    assetCode: 'LAPTOP001',
    name: 'Duplicate Test',
    description: 'This should fail'
  }, 'Test Duplicate Asset Code');
  
  // Create test asset with subcategory
  await testEndpoint('POST', '/api/assets', {
    assetCode: 'TEST001',
    name: 'Test iPad',
    description: 'iPad for testing mobile apps',
    categoryId: 5, // Mobile Devices subcategory
    locationId: 4, // Reception sublocation
    purchasePrice: 599.99,
    currentValue: 450.00,
    purchaseDate: '2023-10-01',
    condition: 'Excellent',
    manufacturer: 'Apple',
    model: 'iPad Air',
    notes: 'Used for mobile app testing'
  }, 'Create Test Asset with Subcategory and Sublocation');

  // === ERROR HANDLING TESTS ===
  console.log('\n📋 === ERROR HANDLING TESTS ===');
  
  // Test invalid IDs
  await testEndpoint('GET', '/api/categories/999', null, 'Test Invalid Category ID');
  await testEndpoint('GET', '/api/locations/abc', null, 'Test Invalid Location ID Format');
  await testEndpoint('PUT', '/api/categories/999', { name: 'Test' }, 'Test Update Non-existent Category');
  await testEndpoint('DELETE', '/api/locations/999', null, 'Test Delete Non-existent Location');
  
  // Test invalid parent references
  await testEndpoint('POST', '/api/categories', {
    name: 'Invalid Parent Test',
    parentId: 999
  }, 'Test Invalid Parent Category');
  
  await testEndpoint('POST', '/api/locations', {
    name: 'Invalid Parent Test',
    parentId: 999
  }, 'Test Invalid Parent Location');

  // === HIERARCHY DEMONSTRATION ===
  console.log('\n📋 === HIERARCHY DEMONSTRATION ===');
  
  console.log('\n🌳 Category Hierarchy:');
  console.log('Electronics (1)');
  console.log('  ├── Computers (4)');
  console.log('  └── Mobile Devices (5)');
  console.log('Furniture (2)');
  console.log('  └── Office (6)');
  console.log('Tools (3)');
  console.log('  └── Hand Tools (7)');
  
  console.log('\n🏢 Location Hierarchy:');
  console.log('Main Office (1)');
  console.log('  ├── Reception (4)');
  console.log('  └── Conference Room A (5)');
  console.log('Warehouse (2)');
  console.log('  └── Section A (6)');
  console.log('Storage Room (3)');

  // === FINAL SUMMARY ===
  console.log('\n📋 === FINAL VERIFICATION ===');
  const { result: finalCategories } = await testEndpoint('GET', '/api/categories', null, 'Final Category Count');
  const { result: finalLocations } = await testEndpoint('GET', '/api/locations', null, 'Final Location Count');
  const { result: finalAssets } = await testEndpoint('GET', '/api/assets', null, 'Final Asset Count');

  console.log('\n✅ === TEST SUMMARY ===');
  console.log(`📂 Total Categories: ${finalCategories?.count || 'Unknown'}`);
  console.log(`📍 Total Locations: ${finalLocations?.count || 'Unknown'}`);
  console.log(`📦 Total Assets: ${finalAssets?.count || 'Unknown'}`);
  console.log('\n🎉 Comprehensive API Testing Complete!');
  console.log('=' .repeat(60));
}

// === CURL EXAMPLES ===
function printCurlExamples() {
  console.log('\n📝 === CURL COMMAND EXAMPLES ===');
  console.log('\n# Categories');
  console.log('curl http://localhost:3000/api/categories');
  console.log('curl http://localhost:3000/api/categories/1');
  console.log('curl -X POST http://localhost:3000/api/categories -H "Content-Type: application/json" \\');
  console.log('  -d \'{"name": "New Category", "description": "Test category"}\'');
  console.log('curl -X PUT http://localhost:3000/api/categories/1 -H "Content-Type: application/json" \\');
  console.log('  -d \'{"description": "Updated description"}\'');
  console.log('curl -X DELETE http://localhost:3000/api/categories/1');
  
  console.log('\n# Locations');
  console.log('curl http://localhost:3000/api/locations');
  console.log('curl -X POST http://localhost:3000/api/locations -H "Content-Type: application/json" \\');
  console.log('  -d \'{"name": "New Location", "address": "123 Main St"}\'');
  
  console.log('\n# Assets');
  console.log('curl http://localhost:3000/api/assets');
  console.log('curl "http://localhost:3000/api/assets?search=laptop"');
  console.log('curl "http://localhost:3000/api/assets?category=1&location=2"');
  console.log('curl -X POST http://localhost:3000/api/assets -H "Content-Type: application/json" \\');
  console.log('  -d \'{"assetCode": "NEW001", "name": "New Asset", "categoryId": 1, "locationId": 1}\'');
}

// Check command line arguments
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('Inventory Management System API Test Script');
  console.log('\nUsage: node test-api.js [options]');
  console.log('\nOptions:');
  console.log('  --curl, -c    Show curl examples instead of running tests');
  console.log('  --help, -h    Show this help message');
  process.exit(0);
}

if (args.includes('--curl') || args.includes('-c')) {
  printCurlExamples();
  process.exit(0);
}

// Check if fetch is available (Node.js 18+)
if (typeof fetch === 'undefined') {
  console.error('❌ This script requires Node.js 18+ for fetch support');
  console.log('💡 For older Node.js versions, use: node test-api.js --curl');
  process.exit(1);
}

runComprehensiveTests();