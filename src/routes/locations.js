const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { validateLocation } = require('../middleware/validation');

const router = express.Router();
const prisma = new PrismaClient();

// Helper function to build location hierarchy
function buildHierarchy(locations, parentId = null) {
  return locations
    .filter(loc => loc.parentId === parentId)
    .map(loc => ({
      ...loc,
      children: buildHierarchy(locations, loc.id)
    }));
}

// GET /api/locations - Get all locations with hierarchy
router.get('/', async (req, res) => {
  try {
    const { hierarchy = 'true' } = req.query;
    
    const locations = await prisma.location.findMany({
      include: {
        parent: true,
        children: true,
        _count: {
          select: { assets: true }
        }
      },
      orderBy: { name: 'asc' }
    });

    let result;
    if (hierarchy === 'true') {
      // Return hierarchical structure
      result = buildHierarchy(locations);
    } else {
      // Return flat list
      result = locations;
    }

    res.json({
      success: true,
      count: locations.length,
      locations: result
    });
  } catch (error) {
    console.error('Error fetching locations:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch locations',
      message: error.message 
    });
  }
});

// POST /api/locations - Create new location
router.post('/', validateLocation, async (req, res) => {
  try {
    const { name, description, parentId, address, coordinates, qrCode } = req.body;

    if (!name) {
      return res.status(400).json({ 
        success: false,
        error: 'Location name is required' 
      });
    }

    // Validate parent location exists if parentId provided
    if (parentId) {
      const parentLocation = await prisma.location.findUnique({
        where: { id: parseInt(parentId) }
      });
      
      if (!parentLocation) {
        return res.status(400).json({
          success: false,
          error: 'Parent location not found'
        });
      }
    }

    // Check for duplicate name at the same level
    const existingLocation = await prisma.location.findFirst({
      where: {
        name,
        parentId: parentId ? parseInt(parentId) : null
      }
    });

    if (existingLocation) {
      return res.status(400).json({
        success: false,
        error: 'Location name already exists at this level'
      });
    }

    const location = await prisma.location.create({
      data: {
        name,
        description,
        parentId: parentId ? parseInt(parentId) : null,
        address,
        coordinates,
        qrCode
      },
      include: {
        parent: true,
        children: true,
        _count: {
          select: { assets: true }
        }
      }
    });

    res.status(201).json({
      success: true,
      location
    });
  } catch (error) {
    console.error('Error creating location:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to create location',
      message: error.message
    });
  }
});

// GET /api/locations/:id - Get location by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    if (isNaN(parseInt(id))) {
      return res.status(400).json({
        success: false,
        error: 'Invalid location ID'
      });
    }

    const location = await prisma.location.findUnique({
      where: { id: parseInt(id) },
      include: {
        parent: true,
        children: {
          include: {
            _count: {
              select: { assets: true }
            }
          }
        },
        assets: {
          include: {
            category: true
          }
        },
        _count: {
          select: { assets: true }
        }
      }
    });

    if (!location) {
      return res.status(404).json({
        success: false,
        error: 'Location not found'
      });
    }

    res.json({
      success: true,
      location
    });
  } catch (error) {
    console.error('Error fetching location:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch location',
      message: error.message
    });
  }
});

// PUT /api/locations/:id - Update location
router.put('/:id', validateLocation, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, parentId, address, coordinates, qrCode } = req.body;

    if (isNaN(parseInt(id))) {
      return res.status(400).json({
        success: false,
        error: 'Invalid location ID'
      });
    }

    // Check if location exists
    const existingLocation = await prisma.location.findUnique({
      where: { id: parseInt(id) }
    });

    if (!existingLocation) {
      return res.status(404).json({
        success: false,
        error: 'Location not found'
      });
    }

    // Validate parent location exists if parentId provided
    if (parentId && parentId !== id) {
      const parentLocation = await prisma.location.findUnique({
        where: { id: parseInt(parentId) }
      });
      
      if (!parentLocation) {
        return res.status(400).json({
          success: false,
          error: 'Parent location not found'
        });
      }

      // Prevent circular references
      if (parseInt(parentId) === parseInt(id)) {
        return res.status(400).json({
          success: false,
          error: 'Location cannot be its own parent'
        });
      }
    }

    // Check for duplicate name at the same level (excluding current location)
    if (name) {
      const duplicateLocation = await prisma.location.findFirst({
        where: {
          name,
          parentId: parentId ? parseInt(parentId) : null,
          NOT: { id: parseInt(id) }
        }
      });

      if (duplicateLocation) {
        return res.status(400).json({
          success: false,
          error: 'Location name already exists at this level'
        });
      }
    }

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (parentId !== undefined) updateData.parentId = parentId ? parseInt(parentId) : null;
    if (address !== undefined) updateData.address = address;
    if (coordinates !== undefined) updateData.coordinates = coordinates;
    if (qrCode !== undefined) updateData.qrCode = qrCode;

    const location = await prisma.location.update({
      where: { id: parseInt(id) },
      data: updateData,
      include: {
        parent: true,
        children: true,
        _count: {
          select: { assets: true }
        }
      }
    });

    res.json({
      success: true,
      location
    });
  } catch (error) {
    console.error('Error updating location:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to update location',
      message: error.message
    });
  }
});

// DELETE /api/locations/:id - Delete location
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { force = 'false' } = req.query;

    if (isNaN(parseInt(id))) {
      return res.status(400).json({
        success: false,
        error: 'Invalid location ID'
      });
    }

    // Check if location exists
    const location = await prisma.location.findUnique({
      where: { id: parseInt(id) },
      include: {
        assets: true,
        children: true
      }
    });

    if (!location) {
      return res.status(404).json({
        success: false,
        error: 'Location not found'
      });
    }

    // Check if location has assets
    if (location.assets.length > 0 && force !== 'true') {
      return res.status(400).json({
        success: false,
        error: 'Cannot delete location with assigned assets',
        assetCount: location.assets.length,
        hint: 'Use ?force=true to reassign assets to parent location'
      });
    }

    // Check if location has children
    if (location.children.length > 0 && force !== 'true') {
      return res.status(400).json({
        success: false,
        error: 'Cannot delete location with sublocations',
        childCount: location.children.length,
        hint: 'Use ?force=true to move sublocations to parent level'
      });
    }

    // Handle forced deletion
    if (force === 'true') {
      // Move assets to parent location or null
      if (location.assets.length > 0) {
        await prisma.asset.updateMany({
          where: { locationId: parseInt(id) },
          data: { locationId: location.parentId }
        });
      }

      // Move child locations to parent level
      if (location.children.length > 0) {
        await prisma.location.updateMany({
          where: { parentId: parseInt(id) },
          data: { parentId: location.parentId }
        });
      }
    }

    // Delete the location
    await prisma.location.delete({
      where: { id: parseInt(id) }
    });

    res.json({
      success: true,
      message: 'Location deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting location:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to delete location',
      message: error.message
    });
  }
});

module.exports = router;