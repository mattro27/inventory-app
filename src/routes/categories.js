const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { validateCategory } = require('../middleware/validation');

const router = express.Router();
const prisma = new PrismaClient();

// Helper function to build category hierarchy
function buildHierarchy(categories, parentId = null) {
  return categories
    .filter(cat => cat.parentId === parentId)
    .map(cat => ({
      ...cat,
      children: buildHierarchy(categories, cat.id)
    }));
}

// GET /api/categories - Get all categories with hierarchy
router.get('/', async (req, res) => {
  try {
    const { hierarchy = 'true' } = req.query;
    
    const categories = await prisma.category.findMany({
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
      result = buildHierarchy(categories);
    } else {
      // Return flat list
      result = categories;
    }

    res.json({
      success: true,
      count: categories.length,
      categories: result
    });
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch categories',
      message: error.message 
    });
  }
});

// POST /api/categories - Create new category
router.post('/', validateCategory, async (req, res) => {
  try {
    const { name, description, parentId, color, icon } = req.body;

    if (!name) {
      return res.status(400).json({ 
        success: false,
        error: 'Category name is required' 
      });
    }

    // Validate parent category exists if parentId provided
    if (parentId) {
      const parentCategory = await prisma.category.findUnique({
        where: { id: parseInt(parentId) }
      });
      
      if (!parentCategory) {
        return res.status(400).json({
          success: false,
          error: 'Parent category not found'
        });
      }
    }

    // Check for duplicate name at the same level
    const existingCategory = await prisma.category.findFirst({
      where: {
        name,
        parentId: parentId ? parseInt(parentId) : null
      }
    });

    if (existingCategory) {
      return res.status(400).json({
        success: false,
        error: 'Category name already exists at this level'
      });
    }

    const category = await prisma.category.create({
      data: {
        name,
        description,
        parentId: parentId ? parseInt(parentId) : null,
        color,
        icon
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
      category
    });
  } catch (error) {
    console.error('Error creating category:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to create category',
      message: error.message
    });
  }
});

// GET /api/categories/:id - Get category by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    if (isNaN(parseInt(id))) {
      return res.status(400).json({
        success: false,
        error: 'Invalid category ID'
      });
    }

    const category = await prisma.category.findUnique({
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
            location: true
          }
        },
        _count: {
          select: { assets: true }
        }
      }
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        error: 'Category not found'
      });
    }

    res.json({
      success: true,
      category
    });
  } catch (error) {
    console.error('Error fetching category:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch category',
      message: error.message
    });
  }
});

// PUT /api/categories/:id - Update category
router.put('/:id', validateCategory, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, parentId, color, icon } = req.body;

    if (isNaN(parseInt(id))) {
      return res.status(400).json({
        success: false,
        error: 'Invalid category ID'
      });
    }

    // Check if category exists
    const existingCategory = await prisma.category.findUnique({
      where: { id: parseInt(id) }
    });

    if (!existingCategory) {
      return res.status(404).json({
        success: false,
        error: 'Category not found'
      });
    }

    // Validate parent category exists if parentId provided
    if (parentId && parentId !== id) {
      const parentCategory = await prisma.category.findUnique({
        where: { id: parseInt(parentId) }
      });
      
      if (!parentCategory) {
        return res.status(400).json({
          success: false,
          error: 'Parent category not found'
        });
      }

      // Prevent circular references
      if (parseInt(parentId) === parseInt(id)) {
        return res.status(400).json({
          success: false,
          error: 'Category cannot be its own parent'
        });
      }
    }

    // Check for duplicate name at the same level (excluding current category)
    if (name) {
      const duplicateCategory = await prisma.category.findFirst({
        where: {
          name,
          parentId: parentId ? parseInt(parentId) : null,
          NOT: { id: parseInt(id) }
        }
      });

      if (duplicateCategory) {
        return res.status(400).json({
          success: false,
          error: 'Category name already exists at this level'
        });
      }
    }

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (parentId !== undefined) updateData.parentId = parentId ? parseInt(parentId) : null;
    if (color !== undefined) updateData.color = color;
    if (icon !== undefined) updateData.icon = icon;

    const category = await prisma.category.update({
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
      category
    });
  } catch (error) {
    console.error('Error updating category:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to update category',
      message: error.message
    });
  }
});

// DELETE /api/categories/:id - Delete category
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { force = 'false' } = req.query;

    if (isNaN(parseInt(id))) {
      return res.status(400).json({
        success: false,
        error: 'Invalid category ID'
      });
    }

    // Check if category exists
    const category = await prisma.category.findUnique({
      where: { id: parseInt(id) },
      include: {
        assets: true,
        children: true
      }
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        error: 'Category not found'
      });
    }

    // Check if category has assets
    if (category.assets.length > 0 && force !== 'true') {
      return res.status(400).json({
        success: false,
        error: 'Cannot delete category with assigned assets',
        assetCount: category.assets.length,
        hint: 'Use ?force=true to reassign assets to parent category'
      });
    }

    // Check if category has children
    if (category.children.length > 0 && force !== 'true') {
      return res.status(400).json({
        success: false,
        error: 'Cannot delete category with subcategories',
        childCount: category.children.length,
        hint: 'Use ?force=true to move subcategories to parent level'
      });
    }

    // Handle forced deletion
    if (force === 'true') {
      // Move assets to parent category or null
      if (category.assets.length > 0) {
        await prisma.asset.updateMany({
          where: { categoryId: parseInt(id) },
          data: { categoryId: category.parentId }
        });
      }

      // Move child categories to parent level
      if (category.children.length > 0) {
        await prisma.category.updateMany({
          where: { parentId: parseInt(id) },
          data: { parentId: category.parentId }
        });
      }
    }

    // Delete the category
    await prisma.category.delete({
      where: { id: parseInt(id) }
    });

    res.json({
      success: true,
      message: 'Category deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting category:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to delete category',
      message: error.message
    });
  }
});

module.exports = router;