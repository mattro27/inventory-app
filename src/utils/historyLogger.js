const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

/**
 * History Logger Utility
 * Tracks all changes to assets with detailed change information
 */

// Define trackable fields and their display names
const TRACKABLE_FIELDS = {
  assetCode: 'Asset Code',
  name: 'Name',
  description: 'Description',
  categoryId: 'Category',
  locationId: 'Location',
  purchasePrice: 'Purchase Price',
  currentValue: 'Current Value',
  purchaseDate: 'Purchase Date',
  serialNumber: 'Serial Number',
  model: 'Model',
  manufacturer: 'Manufacturer',
  condition: 'Condition',
  barcode: 'Barcode',
  qrCode: 'QR Code',
  rfidTag: 'RFID Tag',
  notes: 'Notes',
  tags: 'Tags',
  photos: 'Photos'
};

/**
 * Compare two objects and return changed fields
 * @param {Object} oldData - Original data
 * @param {Object} newData - Updated data
 * @returns {Object} Object containing changed fields
 */
function getChangedFields(oldData, newData) {
  const changes = {};
  
  Object.keys(TRACKABLE_FIELDS).forEach(field => {
    const oldValue = oldData[field];
    const newValue = newData[field];
    
    // Handle different data types
    if (field === 'purchaseDate') {
      const oldDate = oldValue ? new Date(oldValue).toISOString() : null;
      const newDate = newValue ? new Date(newValue).toISOString() : null;
      if (oldDate !== newDate) {
        changes[field] = {
          field: TRACKABLE_FIELDS[field],
          oldValue: oldValue ? new Date(oldValue).toLocaleDateString() : null,
          newValue: newValue ? new Date(newValue).toLocaleDateString() : null
        };
      }
    } else if (field === 'categoryId' || field === 'locationId') {
      // Convert to integers for comparison
      const oldId = oldValue ? parseInt(oldValue) : null;
      const newId = newValue ? parseInt(newValue) : null;
      if (oldId !== newId) {
        changes[field] = {
          field: TRACKABLE_FIELDS[field],
          oldValue: oldId,
          newValue: newId
        };
      }
    } else if (field === 'purchasePrice' || field === 'currentValue') {
      // Handle decimal values
      const oldPrice = oldValue ? parseFloat(oldValue) : null;
      const newPrice = newValue ? parseFloat(newValue) : null;
      if (oldPrice !== newPrice) {
        changes[field] = {
          field: TRACKABLE_FIELDS[field],
          oldValue: oldPrice ? `$${oldPrice.toFixed(2)}` : null,
          newValue: newPrice ? `$${newPrice.toFixed(2)}` : null
        };
      }
    } else {
      // Handle strings and other types
      if (oldValue !== newValue) {
        changes[field] = {
          field: TRACKABLE_FIELDS[field],
          oldValue: oldValue || null,
          newValue: newValue || null
        };
      }
    }
  });
  
  return changes;
}

/**
 * Create a history entry for asset changes
 * @param {number} assetId - ID of the asset
 * @param {string} action - Type of action (created, updated, moved, scanned, deleted)
 * @param {Object} oldData - Previous asset data
 * @param {Object} newData - New asset data
 * @param {number} locationId - Location ID (for location-specific actions)
 * @param {number} userId - User ID (for future user tracking)
 * @param {string} notes - Additional notes
 * @returns {Promise} History entry creation promise
 */
async function logAssetHistory(assetId, action, oldData = {}, newData = {}, locationId = null, userId = null, notes = null) {
  try {
    const changes = getChangedFields(oldData, newData);
    const changeCount = Object.keys(changes).length;
    
    // For creation, we don't need to compare changes
    if (action === 'created') {
      const creationData = {};
      Object.keys(TRACKABLE_FIELDS).forEach(field => {
        if (newData[field] !== null && newData[field] !== undefined && newData[field] !== '') {
          creationData[field] = {
            field: TRACKABLE_FIELDS[field],
            oldValue: null,
            newValue: field === 'purchaseDate' ? 
              new Date(newData[field]).toLocaleDateString() : 
              newData[field]
          };
        }
      });
      
      await prisma.assetHistory.create({
        data: {
          assetId: parseInt(assetId),
          action,
          oldValue: null,
          newValue: JSON.stringify(creationData),
          locationId: locationId ? parseInt(locationId) : newData.locationId ? parseInt(newData.locationId) : null,
          userId: userId ? parseInt(userId) : null,
          notes: notes || 'Asset created'
        }
      });
    } else if (changeCount > 0 || action === 'scanned' || action === 'moved' || action === 'deleted') {
      // Only log if there are actual changes or it's a scan/move/delete action
      await prisma.assetHistory.create({
        data: {
          assetId: parseInt(assetId),
          action,
          oldValue: Object.keys(changes).length > 0 ? JSON.stringify(changes) : null,
          newValue: action === 'scanned' ? 'Asset scanned' : 
                   action === 'moved' ? `Moved to location ${locationId || newData.locationId}` :
                   action === 'deleted' ? 'Asset deleted' :
                   JSON.stringify(changes),
          locationId: locationId ? parseInt(locationId) : newData.locationId ? parseInt(newData.locationId) : null,
          userId: userId ? parseInt(userId) : null,
          notes
        }
      });
    }
    
    console.log(`✅ History logged: ${action} for asset ${assetId} (${changeCount} changes)`);
  } catch (error) {
    console.error('❌ Failed to log asset history:', error);
    // Don't throw error to avoid breaking the main operation
  }
}

/**
 * Log location change specifically
 * @param {number} assetId - Asset ID
 * @param {number} oldLocationId - Previous location ID
 * @param {number} newLocationId - New location ID
 * @param {number} userId - User ID
 * @param {string} notes - Additional notes
 */
async function logLocationChange(assetId, oldLocationId, newLocationId, userId = null, notes = null) {
  try {
    // Get location names for better readability
    const [oldLocation, newLocation] = await Promise.all([
      oldLocationId ? prisma.location.findUnique({ where: { id: oldLocationId } }) : null,
      newLocationId ? prisma.location.findUnique({ where: { id: newLocationId } }) : null
    ]);
    
    const locationChange = {
      locationId: {
        field: 'Location',
        oldValue: oldLocation ? `${oldLocation.name} (ID: ${oldLocationId})` : 'None',
        newValue: newLocation ? `${newLocation.name} (ID: ${newLocationId})` : 'None'
      }
    };
    
    await prisma.assetHistory.create({
      data: {
        assetId: parseInt(assetId),
        action: 'moved',
        oldValue: JSON.stringify(locationChange),
        newValue: `Moved from ${oldLocation?.name || 'None'} to ${newLocation?.name || 'None'}`,
        locationId: newLocationId ? parseInt(newLocationId) : null,
        userId: userId ? parseInt(userId) : null,
        notes: notes || 'Asset location changed'
      }
    });
    
    console.log(`✅ Location change logged: Asset ${assetId} moved to ${newLocation?.name || 'None'}`);
  } catch (error) {
    console.error('❌ Failed to log location change:', error);
  }
}

/**
 * Log asset scanning
 * @param {number} assetId - Asset ID
 * @param {number} locationId - Current location ID
 * @param {number} userId - User ID
 * @param {string} method - Scanning method (barcode, qr, rfid)
 * @param {string} notes - Additional notes
 */
async function logAssetScan(assetId, locationId = null, userId = null, method = 'manual', notes = null) {
  try {
    await prisma.assetHistory.create({
      data: {
        assetId: parseInt(assetId),
        action: 'scanned',
        oldValue: null,
        newValue: `Asset scanned via ${method}`,
        locationId: locationId ? parseInt(locationId) : null,
        userId: userId ? parseInt(userId) : null,
        notes: notes || `Asset scanned using ${method}`
      }
    });
    
    // Also update the lastScanned timestamp on the asset
    await prisma.asset.update({
      where: { id: parseInt(assetId) },
      data: { lastScanned: new Date() }
    });
    
    console.log(`✅ Asset scan logged: Asset ${assetId} scanned via ${method}`);
  } catch (error) {
    console.error('❌ Failed to log asset scan:', error);
  }
}

/**
 * Get detailed history for an asset with related data
 * @param {number} assetId - Asset ID
 * @param {number} limit - Number of history entries to return
 * @returns {Promise} Array of history entries
 */
async function getAssetHistory(assetId, limit = 50) {
  try {
    const history = await prisma.assetHistory.findMany({
      where: { assetId: parseInt(assetId) },
      include: {
        location: {
          select: {
            id: true,
            name: true,
            description: true
          }
        }
      },
      orderBy: { timestamp: 'desc' },
      take: limit
    });
    
    // Parse and enhance the history data
    const enhancedHistory = history.map(entry => {
      let parsedOldValue = null;
      let parsedNewValue = null;
      
      try {
        if (entry.oldValue) {
          parsedOldValue = JSON.parse(entry.oldValue);
        }
      } catch (e) {
        parsedOldValue = entry.oldValue;
      }
      
      try {
        if (entry.newValue && entry.newValue.startsWith('{')) {
          parsedNewValue = JSON.parse(entry.newValue);
        } else {
          parsedNewValue = entry.newValue;
        }
      } catch (e) {
        parsedNewValue = entry.newValue;
      }
      
      return {
        ...entry,
        parsedOldValue,
        parsedNewValue,
        changeCount: parsedOldValue && typeof parsedOldValue === 'object' ? 
          Object.keys(parsedOldValue).length : 0
      };
    });
    
    return enhancedHistory;
  } catch (error) {
    console.error('❌ Failed to get asset history:', error);
    throw error;
  }
}

/**
 * Get recent changes across all assets
 * @param {number} limit - Number of recent changes to return
 * @param {number} days - Number of days to look back
 * @returns {Promise} Array of recent changes
 */
async function getRecentChanges(limit = 100, days = 7) {
  try {
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - days);
    
    const recentHistory = await prisma.assetHistory.findMany({
      where: {
        timestamp: {
          gte: sinceDate
        }
      },
      include: {
        asset: {
          select: {
            id: true,
            assetCode: true,
            name: true,
            category: {
              select: { name: true }
            }
          }
        },
        location: {
          select: {
            id: true,
            name: true
          }
        }
      },
      orderBy: { timestamp: 'desc' },
      take: limit
    });
    
    return recentHistory.map(entry => ({
      ...entry,
      parsedChanges: entry.oldValue ? 
        (() => {
          try {
            return JSON.parse(entry.oldValue);
          } catch (e) {
            return entry.oldValue;
          }
        })() : null
    }));
  } catch (error) {
    console.error('❌ Failed to get recent changes:', error);
    throw error;
  }
}

module.exports = {
  logAssetHistory,
  logLocationChange,
  logAssetScan,
  getAssetHistory,
  getRecentChanges,
  getChangedFields
};