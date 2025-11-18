const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Validation helper functions
const isValidDate = (dateString) => {
  if (!dateString) return true;
  const date = new Date(dateString);
  return date instanceof Date && !isNaN(date);
};

const isValidNumber = (value) => {
  if (value === undefined || value === null || value === '') return true;
  return !isNaN(parseFloat(value)) && isFinite(value);
};

const isValidCondition = (condition) => {
  if (!condition) return true;
  const validConditions = ['New', 'Good', 'Fair', 'Poor', 'Excellent'];
  return validConditions.includes(condition);
};

const isValidAssetCode = (assetCode) => {
  if (!assetCode) return false;
  // Asset code should be alphanumeric with optional dashes/underscores, 3-20 characters
  return /^[A-Za-z0-9_-]{3,20}$/.test(assetCode);
};

const isValidBarcode = (barcode) => {
  if (!barcode) return true;
  // Barcode should be numeric, 8-20 digits
  return /^\d{8,20}$/.test(barcode);
};

// Validation middleware for asset creation
const validateAssetCreation = async (req, res, next) => {
  const errors = [];
  const {
    assetCode,
    name,
    categoryId,
    locationId,
    purchasePrice,
    currentValue,
    purchaseDate,
    condition,
    barcode,
    serialNumber
  } = req.body;

  // Required field validations
  if (!assetCode) {
    errors.push('Asset code is required');
  } else if (!isValidAssetCode(assetCode)) {
    errors.push('Asset code must be 3-20 characters, alphanumeric with optional dashes/underscores');
  }

  if (!name || name.trim().length === 0) {
    errors.push('Asset name is required');
  } else if (name.length > 200) {
    errors.push('Asset name must be less than 200 characters');
  }

  // Optional field validations
  if (categoryId && (!Number.isInteger(parseInt(categoryId)) || parseInt(categoryId) <= 0)) {
    errors.push('Category ID must be a positive integer');
  }

  if (locationId && (!Number.isInteger(parseInt(locationId)) || parseInt(locationId) <= 0)) {
    errors.push('Location ID must be a positive integer');
  }

  if (!isValidNumber(purchasePrice)) {
    errors.push('Purchase price must be a valid number');
  } else if (purchasePrice && parseFloat(purchasePrice) < 0) {
    errors.push('Purchase price cannot be negative');
  }

  if (!isValidNumber(currentValue)) {
    errors.push('Current value must be a valid number');
  } else if (currentValue && parseFloat(currentValue) < 0) {
    errors.push('Current value cannot be negative');
  }

  if (!isValidDate(purchaseDate)) {
    errors.push('Purchase date must be a valid date');
  }

  if (!isValidCondition(condition)) {
    errors.push('Condition must be one of: New, Good, Fair, Poor, Excellent');
  }

  if (!isValidBarcode(barcode)) {
    errors.push('Barcode must be 8-20 digits');
  }

  if (serialNumber && serialNumber.length > 100) {
    errors.push('Serial number must be less than 100 characters');
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors
    });
  }

  next();
};

// Validation middleware for asset updates
const validateAssetUpdate = async (req, res, next) => {
  const errors = [];
  const {
    assetCode,
    name,
    categoryId,
    locationId,
    purchasePrice,
    currentValue,
    purchaseDate,
    condition,
    barcode,
    serialNumber
  } = req.body;

  // Validate only provided fields (partial updates allowed)
  if (assetCode !== undefined) {
    if (!isValidAssetCode(assetCode)) {
      errors.push('Asset code must be 3-20 characters, alphanumeric with optional dashes/underscores');
    }
  }

  if (name !== undefined) {
    if (!name || name.trim().length === 0) {
      errors.push('Asset name cannot be empty');
    } else if (name.length > 200) {
      errors.push('Asset name must be less than 200 characters');
    }
  }

  if (categoryId !== undefined && categoryId !== null) {
    if (!Number.isInteger(parseInt(categoryId)) || parseInt(categoryId) <= 0) {
      errors.push('Category ID must be a positive integer');
    }
  }

  if (locationId !== undefined && locationId !== null) {
    if (!Number.isInteger(parseInt(locationId)) || parseInt(locationId) <= 0) {
      errors.push('Location ID must be a positive integer');
    }
  }

  if (purchasePrice !== undefined) {
    if (!isValidNumber(purchasePrice)) {
      errors.push('Purchase price must be a valid number');
    } else if (purchasePrice && parseFloat(purchasePrice) < 0) {
      errors.push('Purchase price cannot be negative');
    }
  }

  if (currentValue !== undefined) {
    if (!isValidNumber(currentValue)) {
      errors.push('Current value must be a valid number');
    } else if (currentValue && parseFloat(currentValue) < 0) {
      errors.push('Current value cannot be negative');
    }
  }

  if (purchaseDate !== undefined && !isValidDate(purchaseDate)) {
    errors.push('Purchase date must be a valid date');
  }

  if (condition !== undefined && !isValidCondition(condition)) {
    errors.push('Condition must be one of: New, Good, Fair, Poor, Excellent');
  }

  if (barcode !== undefined && barcode !== null && !isValidBarcode(barcode)) {
    errors.push('Barcode must be 8-20 digits');
  }

  if (serialNumber !== undefined && serialNumber && serialNumber.length > 100) {
    errors.push('Serial number must be less than 100 characters');
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors
    });
  }

  next();
};

// Validation middleware for category creation/updates
const validateCategory = (req, res, next) => {
  const errors = [];
  const { name, description, parentId, color, icon } = req.body;

  // Name is required for POST, optional for PUT
  if (req.method === 'POST' && (!name || name.trim().length === 0)) {
    errors.push('Category name is required');
  }

  if (name !== undefined) {
    if (name && name.length > 100) {
      errors.push('Category name must be less than 100 characters');
    }
  }

  if (description !== undefined && description && description.length > 500) {
    errors.push('Category description must be less than 500 characters');
  }

  if (parentId !== undefined && parentId !== null) {
    if (!Number.isInteger(parseInt(parentId)) || parseInt(parentId) <= 0) {
      errors.push('Parent ID must be a positive integer');
    }
  }

  if (color !== undefined && color && !/^#[0-9A-Fa-f]{6}$/.test(color)) {
    errors.push('Color must be a valid hex color code (e.g., #FF5722)');
  }

  if (icon !== undefined && icon && icon.length > 50) {
    errors.push('Icon identifier must be less than 50 characters');
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors
    });
  }

  next();
};

// Validation middleware for location creation/updates
const validateLocation = (req, res, next) => {
  const errors = [];
  const { name, description, parentId, address, coordinates, qrCode } = req.body;

  // Name is required for POST, optional for PUT
  if (req.method === 'POST' && (!name || name.trim().length === 0)) {
    errors.push('Location name is required');
  }

  if (name !== undefined) {
    if (name && name.length > 100) {
      errors.push('Location name must be less than 100 characters');
    }
  }

  if (description !== undefined && description && description.length > 500) {
    errors.push('Location description must be less than 500 characters');
  }

  if (parentId !== undefined && parentId !== null) {
    if (!Number.isInteger(parseInt(parentId)) || parseInt(parentId) <= 0) {
      errors.push('Parent ID must be a positive integer');
    }
  }

  if (address !== undefined && address && address.length > 200) {
    errors.push('Address must be less than 200 characters');
  }

  if (coordinates !== undefined && coordinates) {
    // Basic validation for coordinates format (lat,lng)
    const coordRegex = /^-?\d+\.?\d*,-?\d+\.?\d*$/;
    if (!coordRegex.test(coordinates)) {
      errors.push('Coordinates must be in format "latitude,longitude" (e.g., "40.7128,-74.0060")');
    }
  }

  if (qrCode !== undefined && qrCode && qrCode.length > 100) {
    errors.push('QR code must be less than 100 characters');
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors
    });
  }

  next();
};

// Validation middleware for query parameters
const validateQueryParams = (req, res, next) => {
  const errors = [];
  const {
    page,
    limit,
    sortBy,
    sortOrder,
    minValue,
    maxValue,
    minPrice,
    maxPrice,
    purchaseDateFrom,
    purchaseDateTo,
    category,
    location
  } = req.query;

  // Pagination validation
  if (page !== undefined && (!Number.isInteger(parseInt(page)) || parseInt(page) < 1)) {
    errors.push('Page must be a positive integer');
  }

  if (limit !== undefined && (!Number.isInteger(parseInt(limit)) || parseInt(limit) < 1 || parseInt(limit) > 100)) {
    errors.push('Limit must be between 1 and 100');
  }

  // Sort validation
  const validSortFields = [
    'name', 'assetCode', 'purchasePrice', 'currentValue', 
    'purchaseDate', 'updatedAt', 'createdAt', 'condition', 'manufacturer'
  ];
  if (sortBy !== undefined && !validSortFields.includes(sortBy)) {
    errors.push(`Sort field must be one of: ${validSortFields.join(', ')}`);
  }

  if (sortOrder !== undefined && !['asc', 'desc'].includes(sortOrder.toLowerCase())) {
    errors.push('Sort order must be "asc" or "desc"');
  }

  // Numeric range validations
  if (minValue !== undefined && !isValidNumber(minValue)) {
    errors.push('Minimum value must be a valid number');
  }

  if (maxValue !== undefined && !isValidNumber(maxValue)) {
    errors.push('Maximum value must be a valid number');
  }

  if (minPrice !== undefined && !isValidNumber(minPrice)) {
    errors.push('Minimum price must be a valid number');
  }

  if (maxPrice !== undefined && !isValidNumber(maxPrice)) {
    errors.push('Maximum price must be a valid number');
  }

  // Date range validations
  if (purchaseDateFrom !== undefined && !isValidDate(purchaseDateFrom)) {
    errors.push('Purchase date from must be a valid date');
  }

  if (purchaseDateTo !== undefined && !isValidDate(purchaseDateTo)) {
    errors.push('Purchase date to must be a valid date');
  }

  // ID validations
  if (category !== undefined && (!Number.isInteger(parseInt(category)) || parseInt(category) < 1)) {
    errors.push('Category filter must be a positive integer');
  }

  if (location !== undefined && (!Number.isInteger(parseInt(location)) || parseInt(location) < 1)) {
    errors.push('Location filter must be a positive integer');
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: 'Invalid query parameters',
      details: errors
    });
  }

  next();
};

// Error handling middleware for validation errors
const handleValidationErrors = (error, req, res, next) => {
  if (error.name === 'ValidationError') {
    const errors = Object.values(error.errors).map(err => err.message);
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors
    });
  }

  // Handle Prisma validation errors
  if (error.code === 'P2002') {
    return res.status(409).json({
      success: false,
      error: 'Duplicate value',
      message: 'A record with this value already exists',
      field: error.meta?.target
    });
  }

  if (error.code === 'P2003') {
    return res.status(400).json({
      success: false,
      error: 'Foreign key constraint',
      message: 'Referenced record does not exist',
      field: error.meta?.field_name
    });
  }

  if (error.code === 'P2025') {
    return res.status(404).json({
      success: false,
      error: 'Record not found',
      message: 'The requested record does not exist'
    });
  }

  // Pass other errors to the next error handler
  next(error);
};

module.exports = {
  validateAssetCreation,
  validateAssetUpdate,
  validateCategory,
  validateLocation,
  validateQueryParams,
  handleValidationErrors
};