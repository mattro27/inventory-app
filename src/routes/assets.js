const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { 
  validateAssetCreation, 
  validateAssetUpdate, 
  validateQueryParams 
} = require('../middleware/validation');
const { 
  logAssetHistory, 
  logLocationChange, 
  logAssetScan, 
  getAssetHistory, 
  getRecentChanges 
} = require('../utils/historyLogger');

const router = express.Router();
const prisma = new PrismaClient();

// GET /api/assets - Get all assets with advanced filtering, sorting, and pagination
router.get('/', validateQueryParams, async (req, res) => {
  try {
    console.log('GET /api/assets called with query:', req.query);
    
    const {
      // Filtering
      category,
      location, 
      condition,
      search,
      minValue,
      maxValue,
      minPrice,
      maxPrice,
      purchaseDateFrom,
      purchaseDateTo,
      
      // Sorting
      sortBy = 'updatedAt',
      sortOrder = 'desc',
      
      // Pagination
      page = 1,
      limit = 50
    } = req.query;

    // Validate pagination parameters
    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 50)); // Cap at 100 items per page
    const skip = (pageNum - 1) * limitNum;

    // Validate sort parameters
    const validSortFields = [
      'name', 'assetCode', 'purchasePrice', 'currentValue', 
      'purchaseDate', 'updatedAt', 'createdAt', 'condition', 'manufacturer'
    ];
    const validSortOrders = ['asc', 'desc'];
    
    const safeSortBy = validSortFields.includes(sortBy) ? sortBy : 'updatedAt';
    const safeSortOrder = validSortOrders.includes(sortOrder.toLowerCase()) ? sortOrder.toLowerCase() : 'desc';

    // Build where clause for filtering
    const where = {};
    
    // Category and location filters
    if (category) where.categoryId = parseInt(category);
    if (location) where.locationId = parseInt(location);
    
    // Condition filter
    if (condition) {
      const validConditions = ['New', 'Good', 'Fair', 'Poor', 'Excellent'];
      if (validConditions.includes(condition)) {
        where.condition = condition;
      }
    }
    
    // Value range filters
    if (minValue || maxValue) {
      where.currentValue = {};
      if (minValue) where.currentValue.gte = parseFloat(minValue);
      if (maxValue) where.currentValue.lte = parseFloat(maxValue);
    }
    
    // Price range filters  
    if (minPrice || maxPrice) {
      where.purchasePrice = {};
      if (minPrice) where.purchasePrice.gte = parseFloat(minPrice);
      if (maxPrice) where.purchasePrice.lte = parseFloat(maxPrice);
    }
    
    // Purchase date range filters
    if (purchaseDateFrom || purchaseDateTo) {
      where.purchaseDate = {};
      if (purchaseDateFrom) where.purchaseDate.gte = new Date(purchaseDateFrom);
      if (purchaseDateTo) where.purchaseDate.lte = new Date(purchaseDateTo);
    }
    
    // Advanced search across multiple fields
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { assetCode: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { serialNumber: { contains: search, mode: 'insensitive' } },
        { manufacturer: { contains: search, mode: 'insensitive' } },
        { model: { contains: search, mode: 'insensitive' } },
        { barcode: { contains: search, mode: 'insensitive' } },
        { notes: { contains: search, mode: 'insensitive' } }
      ];
    }

    // Get total count for pagination
    const totalCount = await prisma.asset.count({ where });
    const totalPages = Math.ceil(totalCount / limitNum);
    
    // Fetch assets with all filters, sorting, and pagination
    const assets = await prisma.asset.findMany({
      where,
      include: {
        category: {
          include: {
            parent: true
          }
        },
        location: {
          include: {
            parent: true
          }
        }
      },
      orderBy: { [safeSortBy]: safeSortOrder },
      skip,
      take: limitNum
    });

    res.json({
      success: true,
      data: {
        assets,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: totalCount,
          pages: totalPages,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        },
        filters: {
          category: category ? parseInt(category) : null,
          location: location ? parseInt(location) : null,
          condition: condition || null,
          search: search || null,
          minValue: minValue ? parseFloat(minValue) : null,
          maxValue: maxValue ? parseFloat(maxValue) : null,
          minPrice: minPrice ? parseFloat(minPrice) : null,
          maxPrice: maxPrice ? parseFloat(maxPrice) : null,
          purchaseDateFrom: purchaseDateFrom || null,
          purchaseDateTo: purchaseDateTo || null
        },
        sort: {
          by: safeSortBy,
          order: safeSortOrder
        }
      },
      // Backward compatibility
      count: assets.length,
      assets
    });
  } catch (error) {
    console.error('Error fetching assets:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch assets',
      message: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// POST /api/assets - Create new asset
router.post('/', validateAssetCreation, async (req, res) => {
  try {
    console.log('POST /api/assets called with body:', req.body);
    
    const {
      assetCode,
      name,
      description,
      categoryId,
      locationId,
      purchasePrice,
      currentValue,
      purchaseDate,
      serialNumber,
      model,
      manufacturer,
      condition,
      barcode,
      notes,
      tags
    } = req.body;

    // Validate required fields
    if (!assetCode || !name) {
      return res.status(400).json({ 
        success: false,
        error: 'Asset code and name are required' 
      });
    }

    // Check for duplicate asset code
    const existingAsset = await prisma.asset.findUnique({
      where: { assetCode }
    });

    if (existingAsset) {
      return res.status(400).json({
        success: false,
        error: 'Asset code already exists'
      });
    }

    // Check for duplicate barcode if provided
    if (barcode) {
      const existingBarcode = await prisma.asset.findUnique({
        where: { barcode }
      });

      if (existingBarcode) {
        return res.status(400).json({
          success: false,
          error: 'Barcode already exists'
        });
      }
    }

    // Validate category exists if provided
    if (categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: parseInt(categoryId) }
      });

      if (!category) {
        return res.status(400).json({
          success: false,
          error: 'Category not found'
        });
      }
    }

    // Validate location exists if provided
    if (locationId) {
      const location = await prisma.location.findUnique({
        where: { id: parseInt(locationId) }
      });

      if (!location) {
        return res.status(400).json({
          success: false,
          error: 'Location not found'
        });
      }
    }

    // Additional validation for system-wide uniqueness
    const duplicateAssetCode = await prisma.asset.findUnique({
      where: { assetCode }
    });

    if (duplicateAssetCode) {
      return res.status(409).json({
        success: false,
        error: 'Asset code already exists',
        field: 'assetCode',
        existingAssetId: duplicateAssetCode.id
      });
    }

    if (barcode) {
      const duplicateBarcode = await prisma.asset.findUnique({
        where: { barcode }
      });

      if (duplicateBarcode) {
        return res.status(409).json({
          success: false,
          error: 'Barcode already exists',
          field: 'barcode',
          existingAssetId: duplicateBarcode.id
        });
      }
    }

    // Create the asset
    const assetData = {
      assetCode,
      name,
      description,
      categoryId: categoryId ? parseInt(categoryId) : null,
      locationId: locationId ? parseInt(locationId) : null,
      purchasePrice: purchasePrice ? parseFloat(purchasePrice) : null,
      currentValue: currentValue ? parseFloat(currentValue) : null,
      purchaseDate: purchaseDate ? new Date(purchaseDate) : null,
      serialNumber,
      model,
      manufacturer,
      condition,
      barcode,
      notes,
      tags: tags ? JSON.stringify(Array.isArray(tags) ? tags : [tags]) : null
    };

    const asset = await prisma.asset.create({
      data: assetData,
      include: {
        category: {
          include: {
            parent: true
          }
        },
        location: {
          include: {
            parent: true
          }
        }
      }
    });

    // Log asset creation
    await logAssetHistory(
      asset.id,
      'created',
      {},
      assetData,
      asset.locationId,
      null, // userId - can be added when user system is implemented
      'Asset created'
    );

    res.status(201).json({
      success: true,
      asset
    });
  } catch (error) {
    console.error('Error creating asset:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to create asset',
      message: error.message
    });
  }
});

// GET /api/assets/recent-changes - Get recent changes across all assets
router.get('/recent-changes', async (req, res) => {
  try {
    const { limit = 100, days = 7 } = req.query;

    const recentChanges = await getRecentChanges(parseInt(limit), parseInt(days));

    res.json({
      success: true,
      data: {
        changes: recentChanges,
        count: recentChanges.length,
        period: `Last ${days} days`
      }
    });
  } catch (error) {
    console.error('Error fetching recent changes:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch recent changes',
      message: error.message
    });
  }
});

// POST /api/assets/bulk-update - Bulk update multiple assets
router.post('/bulk-update', async (req, res) => {
  try {
    const { updates, userId = null } = req.body;

    if (!Array.isArray(updates) || updates.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Updates array is required and must not be empty'
      });
    }

    if (updates.length > 100) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 100 assets can be updated at once'
      });
    }

    const results = [];
    const errors = [];

    for (const update of updates) {
      try {
        const { id, ...updateData } = update;

        if (!id) {
          errors.push({ id: null, error: 'Asset ID is required' });
          continue;
        }

        // Get current asset data for history logging
        const currentAsset = await prisma.asset.findUnique({
          where: { id: parseInt(id) }
        });

        if (!currentAsset) {
          errors.push({ id, error: 'Asset not found' });
          continue;
        }

        // Update the asset
        const updatedAsset = await prisma.asset.update({
          where: { id: parseInt(id) },
          data: updateData,
          include: {
            category: true,
            location: true
          }
        });

        // Log the changes
        await logAssetHistory(
          parseInt(id),
          'updated',
          currentAsset,
          updatedAsset,
          updateData.locationId || currentAsset.locationId,
          userId,
          'Bulk update operation'
        );

        // Log location change if location was updated
        if (updateData.locationId && updateData.locationId !== currentAsset.locationId) {
          await logLocationChange(
            parseInt(id),
            currentAsset.locationId,
            parseInt(updateData.locationId),
            userId,
            'Asset moved via bulk update'
          );
        }

        results.push({
          id: parseInt(id),
          success: true,
          asset: updatedAsset
        });
      } catch (error) {
        errors.push({
          id: update.id,
          error: error.message
        });
      }
    }

    res.json({
      success: true,
      data: {
        updated: results.length,
        failed: errors.length,
        results,
        errors
      }
    });
  } catch (error) {
    console.error('Error in bulk update:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to perform bulk update',
      message: error.message
    });
  }
});

// POST /api/assets/bulk-move - Bulk move multiple assets to new location
router.post('/bulk-move', async (req, res) => {
  try {
    const { assetIds, locationId, userId = null, notes = null } = req.body;

    if (!Array.isArray(assetIds) || assetIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Asset IDs array is required and must not be empty'
      });
    }

    if (!locationId) {
      return res.status(400).json({
        success: false,
        error: 'Destination location ID is required'
      });
    }

    if (assetIds.length > 100) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 100 assets can be moved at once'
      });
    }

    // Validate location exists
    const targetLocation = await prisma.location.findUnique({
      where: { id: parseInt(locationId) }
    });

    if (!targetLocation) {
      return res.status(400).json({
        success: false,
        error: 'Target location not found'
      });
    }

    const results = [];
    const errors = [];

    for (const assetId of assetIds) {
      try {
        // Get current asset data
        const currentAsset = await prisma.asset.findUnique({
          where: { id: parseInt(assetId) }
        });

        if (!currentAsset) {
          errors.push({ id: assetId, error: 'Asset not found' });
          continue;
        }

        // Update asset location
        const updatedAsset = await prisma.asset.update({
          where: { id: parseInt(assetId) },
          data: { locationId: parseInt(locationId) },
          include: {
            category: true,
            location: true
          }
        });

        // Log the location change
        await logLocationChange(
          parseInt(assetId),
          currentAsset.locationId,
          parseInt(locationId),
          userId,
          notes || 'Asset moved via bulk move operation'
        );

        results.push({
          id: parseInt(assetId),
          success: true,
          asset: updatedAsset,
          previousLocationId: currentAsset.locationId
        });
      } catch (error) {
        errors.push({
          id: assetId,
          error: error.message
        });
      }
    }

    res.json({
      success: true,
      data: {
        moved: results.length,
        failed: errors.length,
        targetLocation: targetLocation,
        results,
        errors
      }
    });
  } catch (error) {
    console.error('Error in bulk move:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to perform bulk move',
      message: error.message
    });
  }
});

// POST /api/assets/:id/scan - Record asset scanning
router.post('/:id/scan', async (req, res) => {
  try {
    const { id } = req.params;
    const { method = 'manual', userId = null, notes = null } = req.body;

    if (isNaN(parseInt(id))) {
      return res.status(400).json({
        success: false,
        error: 'Invalid asset ID'
      });
    }

    // Check if asset exists
    const asset = await prisma.asset.findUnique({
      where: { id: parseInt(id) },
      include: {
        category: true,
        location: true
      }
    });

    if (!asset) {
      return res.status(404).json({
        success: false,
        error: 'Asset not found'
      });
    }

    // Log the scan
    await logAssetScan(
      parseInt(id),
      asset.locationId,
      userId,
      method,
      notes
    );

    res.json({
      success: true,
      data: {
        asset,
        scanTime: new Date().toISOString(),
        method,
        message: 'Asset scan recorded successfully'
      }
    });
  } catch (error) {
    console.error('Error recording asset scan:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to record asset scan',
      message: error.message
    });
  }
});

// GET /api/assets/:id/history - Get asset history
router.get('/:id/history', async (req, res) => {
  try {
    const { id } = req.params;
    const { limit = 50 } = req.query;

    if (isNaN(parseInt(id))) {
      return res.status(400).json({
        success: false,
        error: 'Invalid asset ID'
      });
    }

    // Check if asset exists
    const asset = await prisma.asset.findUnique({
      where: { id: parseInt(id) },
      select: { id: true, assetCode: true, name: true }
    });

    if (!asset) {
      return res.status(404).json({
        success: false,
        error: 'Asset not found'
      });
    }

    const history = await getAssetHistory(parseInt(id), parseInt(limit));

    res.json({
      success: true,
      data: {
        asset,
        history,
        count: history.length
      }
    });
  } catch (error) {
    console.error('Error fetching asset history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch asset history',
      message: error.message
    });
  }
});

// PUT /api/assets/:id - Update an existing asset
router.put('/:id', validateAssetUpdate, async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    if (isNaN(parseInt(id))) {
      return res.status(400).json({
        success: false,
        error: 'Invalid asset ID'
      });
    }

    // Get current asset data for history logging
    const currentAsset = await prisma.asset.findUnique({
      where: { id: parseInt(id) },
      include: {
        category: true,
        location: true
      }
    });

    if (!currentAsset) {
      return res.status(404).json({
        success: false,
        error: 'Asset not found'
      });
    }

    // Check for duplicate asset code if being updated
    if (updateData.assetCode && updateData.assetCode !== currentAsset.assetCode) {
      const existingByCode = await prisma.asset.findFirst({
        where: { 
          assetCode: updateData.assetCode,
          NOT: { id: parseInt(id) }
        }
      });

      if (existingByCode) {
        return res.status(409).json({
          success: false,
          error: 'Asset code already exists',
          details: [`Asset code '${updateData.assetCode}' is already in use by asset ID ${existingByCode.id}`]
        });
      }
    }

    // Check for duplicate barcode if being updated
    if (updateData.barcode && updateData.barcode !== currentAsset.barcode) {
      const existingByBarcode = await prisma.asset.findFirst({
        where: { 
          barcode: updateData.barcode,
          NOT: { id: parseInt(id) }
        }
      });

      if (existingByBarcode) {
        return res.status(409).json({
          success: false,
          error: 'Barcode already exists',
          details: [`Barcode '${updateData.barcode}' is already in use by asset ID ${existingByBarcode.id}`]
        });
      }
    }

    // Verify category exists if being updated
    if (updateData.categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: parseInt(updateData.categoryId) }
      });
      if (!category) {
        return res.status(400).json({
          success: false,
          error: 'Category not found',
          details: [`Category with ID ${updateData.categoryId} does not exist`]
        });
      }
    }

    // Verify location exists if being updated
    if (updateData.locationId) {
      const location = await prisma.location.findUnique({
        where: { id: parseInt(updateData.locationId) }
      });
      if (!location) {
        return res.status(400).json({
          success: false,
          error: 'Location not found',
          details: [`Location with ID ${updateData.locationId} does not exist`]
        });
      }
    }

    // Update the asset
    const updatedAsset = await prisma.asset.update({
      where: { id: parseInt(id) },
      data: updateData,
      include: {
        category: true,
        location: true
      }
    });

    // Log asset update history
    await logAssetHistory(
      parseInt(id),
      'updated',
      currentAsset,
      updatedAsset,
      updatedAsset.locationId,
      null, // userId - can be added when user system is implemented
      'Asset updated'
    );

    // Log location change if location was updated
    if (updateData.locationId && parseInt(updateData.locationId) !== currentAsset.locationId) {
      await logLocationChange(
        parseInt(id),
        currentAsset.locationId,
        parseInt(updateData.locationId),
        null, // userId
        'Asset moved via update'
      );
    }

    res.json({
      success: true,
      data: updatedAsset,
      message: 'Asset updated successfully'
    });

    console.log(`✅ Asset ${id} updated successfully`);
  } catch (error) {
    console.error('Error updating asset:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update asset',
      message: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Simple test route
router.get('/test', (req, res) => {
  res.json({ 
    message: 'Assets API is working!',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;