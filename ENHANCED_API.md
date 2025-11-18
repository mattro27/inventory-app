# Enhanced Inventory Management API Documentation

## 🚀 New Enhanced Features

### 1. Advanced Asset Filtering & Search

**Endpoint:** `GET /api/assets`

#### Query Parameters:

**Basic Filters:**
- `category` - Filter by category ID
- `location` - Filter by location ID
- `condition` - Filter by condition (New, Good, Fair, Poor, Excellent)
- `search` - Search across name, description, serial number, barcode, manufacturer, model, and notes

**Value Range Filters:**
- `minValue` - Minimum current value
- `maxValue` - Maximum current value
- `minPrice` - Minimum purchase price
- `maxPrice` - Maximum purchase price

**Date Filters:**
- `purchaseDateFrom` - Filter assets purchased after this date (YYYY-MM-DD)
- `purchaseDateTo` - Filter assets purchased before this date (YYYY-MM-DD)

**Sorting:**
- `sortBy` - Sort field: name, assetCode, purchasePrice, currentValue, purchaseDate, updatedAt, createdAt, condition, manufacturer
- `sortOrder` - Sort direction: asc, desc (default: desc)

**Pagination:**
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 50, max: 100)

#### Enhanced Response Format:

```json
{
  "success": true,
  "data": {
    "assets": [...],
    "pagination": {
      "page": 1,
      "limit": 50,
      "total": 150,
      "pages": 3,
      "hasNext": true,
      "hasPrev": false
    },
    "filters": {
      "category": null,
      "location": 1,
      "condition": "Good",
      "search": "laptop",
      "minValue": null,
      "maxValue": 1000,
      "minPrice": null,
      "maxPrice": null,
      "purchaseDateFrom": null,
      "purchaseDateTo": null
    },
    "sort": {
      "by": "updatedAt",
      "order": "desc"
    }
  },
  "count": 25,
  "assets": [...] // Backward compatibility
}
```

#### Example Requests:

```bash
# Search for laptops
curl "http://localhost:3000/api/assets?search=laptop"

# Filter by category and location
curl "http://localhost:3000/api/assets?category=1&location=2"

# Filter by value range
curl "http://localhost:3000/api/assets?minValue=500&maxValue=2000"

# Filter by condition
curl "http://localhost:3000/api/assets?condition=Good"

# Filter by purchase date range
curl "http://localhost:3000/api/assets?purchaseDateFrom=2023-01-01&purchaseDateTo=2023-12-31"

# Sort by value, ascending
curl "http://localhost:3000/api/assets?sortBy=currentValue&sortOrder=asc"

# Pagination with custom page size
curl "http://localhost:3000/api/assets?page=2&limit=25"

# Combined advanced search
curl "http://localhost:3000/api/assets?search=computer&category=1&condition=Good&minValue=600&sortBy=purchaseDate&sortOrder=desc&page=1&limit=10"
```

### 2. Statistics Dashboard API

**Main Endpoint:** `GET /api/stats`

Returns comprehensive statistics including:

```json
{
  "success": true,
  "data": {
    "overview": {
      "totalAssets": 150,
      "recentAssets": 12,
      "maintenanceRequired": 8,
      "averageAgeYears": 2.3,
      "totalCurrentValue": 125000.50,
      "totalPurchasePrice": 180000.75,
      "estimatedDepreciation": 54999.25,
      "depreciationPercentage": 30.6
    },
    "categories": {
      "total": 7,
      "withAssets": 5,
      "stats": [
        {
          "id": 1,
          "name": "Electronics",
          "parent": null,
          "assetCount": 45,
          "totalCurrentValue": 67500.00,
          "totalPurchasePrice": 89500.00,
          "averageCurrentValue": 1500.00,
          "averagePurchasePrice": 1988.89
        }
      ]
    },
    "locations": {
      "total": 6,
      "withAssets": 4,
      "stats": [...]
    },
    "conditions": {
      "stats": [
        {
          "condition": "Good",
          "assetCount": 89,
          "percentage": "59.3"
        }
      ],
      "needsAttention": 15
    },
    "values": {
      "total": {
        "currentValue": 125000.50,
        "purchasePrice": 180000.75
      },
      "average": {
        "currentValue": 833.34,
        "purchasePrice": 1200.01
      },
      "range": {
        "minCurrentValue": 25.00,
        "maxCurrentValue": 5500.00,
        "minPurchasePrice": 50.00,
        "maxPurchasePrice": 7500.00
      }
    },
    "maintenance": {
      "totalRequiring": 8,
      "byReason": {
        "poorCondition": 2,
        "fairCondition": 4,
        "oldAssets": 2
      },
      "assets": [...] // First 10 assets needing attention
    },
    "trends": {
      "assetsAddedLast30Days": 12,
      "averageAssetAge": 2.3,
      "depreciationRate": 30.6
    }
  },
  "generatedAt": "2023-10-15T14:30:00.000Z"
}
```

**Quick Summary Endpoint:** `GET /api/stats/summary`

Returns essential counts:

```json
{
  "success": true,
  "data": {
    "assets": 150,
    "categories": 7,
    "locations": 6,
    "needsMaintenance": 8
  }
}
```

### 3. Enhanced Input Validation

All endpoints now include comprehensive validation:

#### Asset Validation:
- `assetCode`: Required, 3-20 alphanumeric characters with optional dashes/underscores
- `name`: Required, max 200 characters
- `barcode`: Optional, 8-20 digits if provided
- `condition`: Must be one of: New, Good, Fair, Poor, Excellent
- `purchasePrice`/`currentValue`: Must be valid positive numbers
- `purchaseDate`: Must be valid ISO date format
- `categoryId`/`locationId`: Must be valid existing IDs

#### Category/Location Validation:
- `name`: Required for creation, max 100 characters
- `description`: Optional, max 500 characters
- `color`: Must be valid hex color (e.g., #FF5722)
- `parentId`: Must reference existing category/location
- Prevents circular references

#### Query Parameter Validation:
- `page`: Must be positive integer
- `limit`: Must be 1-100
- `sortBy`: Must be valid field name
- `sortOrder`: Must be 'asc' or 'desc'
- Date ranges: Must be valid ISO dates
- Value ranges: Must be valid numbers

#### Error Response Format:

```json
{
  "success": false,
  "error": "Validation failed",
  "details": [
    "Asset code must be 3-20 characters, alphanumeric with optional dashes/underscores",
    "Purchase price cannot be negative"
  ]
}
```

### 4. Enhanced Error Handling

**Prisma Error Mapping:**
- `P2002` - Duplicate key constraint → 409 Conflict
- `P2003` - Foreign key constraint → 400 Bad Request  
- `P2025` - Record not found → 404 Not Found

**Development vs Production:**
- Development: Includes stack traces
- Production: Clean error messages only

## 🔧 Usage Examples

### Advanced Asset Search Examples:

```bash
# Find all electronics in good condition worth over $500
curl "http://localhost:3000/api/assets?category=1&condition=Good&minValue=500"

# Search for assets needing maintenance (Fair or Poor condition)
curl "http://localhost:3000/api/assets?condition=Fair"
curl "http://localhost:3000/api/assets?condition=Poor"

# Find recently purchased assets (last 6 months)
curl "http://localhost:3000/api/assets?purchaseDateFrom=2023-04-01"

# Get most expensive assets first
curl "http://localhost:3000/api/assets?sortBy=currentValue&sortOrder=desc&limit=10"

# Search across all text fields for "Dell"
curl "http://localhost:3000/api/assets?search=Dell"

# Complex query: Electronics in Main Office, good condition, sorted by name
curl "http://localhost:3000/api/assets?category=1&location=1&condition=Good&sortBy=name&sortOrder=asc"
```

### Statistics Usage:

```bash
# Get comprehensive dashboard stats
curl http://localhost:3000/api/stats

# Quick overview for widgets
curl http://localhost:3000/api/stats/summary

# Use in frontend dashboards for:
# - Asset distribution charts (by category/location/condition)
# - Value tracking and depreciation analysis
# - Maintenance scheduling (assets needing attention)
# - Inventory trends over time
```

### Validation Testing:

```bash
# Test invalid asset code
curl -X POST http://localhost:3000/api/assets \
  -H "Content-Type: application/json" \
  -d '{"assetCode": "AB", "name": "Test"}'

# Test invalid date range
curl "http://localhost:3000/api/assets?purchaseDateFrom=invalid-date"

# Test invalid pagination
curl "http://localhost:3000/api/assets?page=-1&limit=200"
```

## 🛠️ Testing the Enhanced API

Run the comprehensive test script:

```bash
# Full test suite
node test-api.js

# Show curl examples only
node test-api.js --curl

# Help
node test-api.js --help
```

## 🚀 Performance Considerations

1. **Pagination**: Default limit of 50, max 100 to prevent large data transfers
2. **Database Indexes**: Consider adding indexes on frequently filtered fields
3. **Statistics Caching**: Statistics endpoint runs multiple queries - consider caching for high-traffic applications
4. **Search Performance**: Text search across multiple fields - consider full-text search for large datasets

## 🔒 Security Features

1. **Input Sanitization**: All inputs validated and sanitized
2. **SQL Injection Prevention**: Prisma ORM provides built-in protection
3. **Parameter Validation**: Strict validation prevents malformed queries
4. **Error Information**: Stack traces only shown in development mode

## 📱 Frontend Integration

The enhanced API is designed for modern frontend frameworks:

```javascript
// React/Vue/Angular example
const fetchAssets = async (filters = {}) => {
  const params = new URLSearchParams({
    page: filters.page || 1,
    limit: filters.limit || 25,
    ...filters
  });
  
  const response = await fetch(`/api/assets?${params}`);
  const data = await response.json();
  
  return {
    assets: data.data.assets,
    pagination: data.data.pagination,
    filters: data.data.filters
  };
};

// Statistics dashboard
const fetchStats = async () => {
  const response = await fetch('/api/stats');
  return response.json();
};
```

Your enhanced inventory management API is now production-ready with comprehensive filtering, pagination, statistics, and validation! 🎉