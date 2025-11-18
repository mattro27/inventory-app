const express = require('express');
const { PrismaClient } = require('@prisma/client');

const router = express.Router();
const prisma = new PrismaClient();

// GET /api/stats - Get comprehensive statistics
router.get('/', async (req, res) => {
  try {
    console.log('GET /api/stats called');

    // Run all statistics queries in parallel for better performance
    const [
      totalAssets,
      assetsByCategory,
      assetsByLocation,
      assetsByCondition,
      valueByCategory,
      valueByLocation,
      maintenanceAssets,
      recentAssets,
      valueStats,
      ageStats
    ] = await Promise.all([
      // Total asset count
      prisma.asset.count(),

      // Asset count by category (including parent categories)
      prisma.asset.groupBy({
        by: ['categoryId'],
        _count: true,
        where: { categoryId: { not: null } }
      }),

      // Asset count by location (including parent locations)
      prisma.asset.groupBy({
        by: ['locationId'],
        _count: true,
        where: { locationId: { not: null } }
      }),

      // Asset count by condition
      prisma.asset.groupBy({
        by: ['condition'],
        _count: true,
        where: { condition: { not: null } }
      }),

      // Total value by category
      prisma.asset.groupBy({
        by: ['categoryId'],
        _sum: { currentValue: true, purchasePrice: true },
        _count: true,
        where: { categoryId: { not: null } }
      }),

      // Total value by location
      prisma.asset.groupBy({
        by: ['locationId'],
        _sum: { currentValue: true, purchasePrice: true },
        _count: true,
        where: { locationId: { not: null } }
      }),

      // Assets requiring maintenance (Poor condition or old assets)
      prisma.asset.findMany({
        where: {
          OR: [
            { condition: 'Poor' },
            { condition: 'Fair' },
            {
              purchaseDate: {
                lte: new Date(Date.now() - 5 * 365 * 24 * 60 * 60 * 1000) // 5 years ago
              }
            }
          ]
        },
        include: {
          category: true,
          location: true
        },
        orderBy: { purchaseDate: 'asc' }
      }),

      // Recent assets (last 30 days)
      prisma.asset.count({
        where: {
          createdAt: {
            gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
          }
        }
      }),

      // Value statistics
      prisma.asset.aggregate({
        _sum: { currentValue: true, purchasePrice: true },
        _avg: { currentValue: true, purchasePrice: true },
        _max: { currentValue: true, purchasePrice: true },
        _min: { currentValue: true, purchasePrice: true },
        where: { 
          OR: [
            { currentValue: { not: null } },
            { purchasePrice: { not: null } }
          ]
        }
      }),

      // Age statistics (assets with purchase dates)
      prisma.asset.findMany({
        select: { purchaseDate: true },
        where: { purchaseDate: { not: null } }
      })
    ]);

    // Get category and location details for the grouped data
    const [categories, locations] = await Promise.all([
      prisma.category.findMany({
        include: { parent: true }
      }),
      prisma.location.findMany({
        include: { parent: true }
      })
    ]);

    // Process category statistics
    const categoryStats = assetsByCategory.map(item => {
      const category = categories.find(c => c.id === item.categoryId);
      const valueData = valueByCategory.find(v => v.categoryId === item.categoryId);
      
      return {
        id: item.categoryId,
        name: category ? category.name : 'Unknown',
        parent: category?.parent?.name || null,
        assetCount: item._count,
        totalCurrentValue: valueData?._sum?.currentValue || 0,
        totalPurchasePrice: valueData?._sum?.purchasePrice || 0,
        averageCurrentValue: valueData?._sum?.currentValue ? 
          (valueData._sum.currentValue / valueData._count) : 0,
        averagePurchasePrice: valueData?._sum?.purchasePrice ? 
          (valueData._sum.purchasePrice / valueData._count) : 0
      };
    });

    // Process location statistics  
    const locationStats = assetsByLocation.map(item => {
      const location = locations.find(l => l.id === item.locationId);
      const valueData = valueByLocation.find(v => v.locationId === item.locationId);
      
      return {
        id: item.locationId,
        name: location ? location.name : 'Unknown',
        parent: location?.parent?.name || null,
        assetCount: item._count,
        totalCurrentValue: valueData?._sum?.currentValue || 0,
        totalPurchasePrice: valueData?._sum?.purchasePrice || 0,
        averageCurrentValue: valueData?._sum?.currentValue ? 
          (valueData._sum.currentValue / valueData._count) : 0,
        averagePurchasePrice: valueData?._sum?.purchasePrice ? 
          (valueData._sum.purchasePrice / valueData._count) : 0
      };
    });

    // Process condition statistics
    const conditionStats = assetsByCondition.map(item => ({
      condition: item.condition || 'Unknown',
      assetCount: item._count,
      percentage: totalAssets > 0 ? ((item._count / totalAssets) * 100).toFixed(1) : 0
    }));

    // Calculate age statistics
    const currentDate = new Date();
    const ageData = ageStats
      .filter(asset => asset.purchaseDate)
      .map(asset => {
        const ageInYears = (currentDate - new Date(asset.purchaseDate)) / (365 * 24 * 60 * 60 * 1000);
        return ageInYears;
      });

    const averageAge = ageData.length > 0 ? 
      ageData.reduce((sum, age) => sum + age, 0) / ageData.length : 0;

    // Calculate depreciation (assuming 20% annual depreciation)
    const estimatedDepreciation = valueStats._sum.purchasePrice && valueStats._sum.currentValue ? 
      valueStats._sum.purchasePrice - valueStats._sum.currentValue : 0;

    const depreciationPercentage = valueStats._sum.purchasePrice > 0 ? 
      ((estimatedDepreciation / valueStats._sum.purchasePrice) * 100) : 0;

    const stats = {
      success: true,
      data: {
        overview: {
          totalAssets,
          recentAssets,
          maintenanceRequired: maintenanceAssets.length,
          averageAgeYears: Number(averageAge.toFixed(1)),
          totalCurrentValue: valueStats._sum.currentValue || 0,
          totalPurchasePrice: valueStats._sum.purchasePrice || 0,
          estimatedDepreciation,
          depreciationPercentage: Number(depreciationPercentage.toFixed(1))
        },
        
        categories: {
          total: categories.length,
          withAssets: categoryStats.length,
          stats: categoryStats.sort((a, b) => b.assetCount - a.assetCount)
        },
        
        locations: {
          total: locations.length,
          withAssets: locationStats.length,
          stats: locationStats.sort((a, b) => b.assetCount - a.assetCount)
        },
        
        conditions: {
          stats: conditionStats.sort((a, b) => b.assetCount - a.assetCount),
          needsAttention: conditionStats
            .filter(c => ['Poor', 'Fair'].includes(c.condition))
            .reduce((sum, c) => sum + c.assetCount, 0)
        },
        
        values: {
          total: {
            currentValue: valueStats._sum.currentValue || 0,
            purchasePrice: valueStats._sum.purchasePrice || 0
          },
          average: {
            currentValue: Number((valueStats._avg.currentValue || 0).toFixed(2)),
            purchasePrice: Number((valueStats._avg.purchasePrice || 0).toFixed(2))
          },
          range: {
            minCurrentValue: valueStats._min.currentValue || 0,
            maxCurrentValue: valueStats._max.currentValue || 0,
            minPurchasePrice: valueStats._min.purchasePrice || 0,
            maxPurchasePrice: valueStats._max.purchasePrice || 0
          }
        },
        
        maintenance: {
          totalRequiring: maintenanceAssets.length,
          byReason: {
            poorCondition: maintenanceAssets.filter(a => a.condition === 'Poor').length,
            fairCondition: maintenanceAssets.filter(a => a.condition === 'Fair').length,
            oldAssets: maintenanceAssets.filter(a => {
              const fiveYearsAgo = new Date(Date.now() - 5 * 365 * 24 * 60 * 60 * 1000);
              return a.purchaseDate && new Date(a.purchaseDate) <= fiveYearsAgo;
            }).length
          },
          assets: maintenanceAssets.slice(0, 10) // Return first 10 for preview
        },
        
        trends: {
          assetsAddedLast30Days: recentAssets,
          averageAssetAge: Number(averageAge.toFixed(1)),
          depreciationRate: Number(depreciationPercentage.toFixed(1))
        }
      },
      generatedAt: new Date().toISOString()
    };

    res.json(stats);
  } catch (error) {
    console.error('Error generating statistics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate statistics',
      message: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// GET /api/stats/summary - Get quick summary statistics
router.get('/summary', async (req, res) => {
  try {
    const [totalAssets, totalCategories, totalLocations, maintenanceCount] = await Promise.all([
      prisma.asset.count(),
      prisma.category.count(),
      prisma.location.count(),
      prisma.asset.count({
        where: {
          OR: [
            { condition: 'Poor' },
            { condition: 'Fair' }
          ]
        }
      })
    ]);

    res.json({
      success: true,
      data: {
        assets: totalAssets,
        categories: totalCategories,
        locations: totalLocations,
        needsMaintenance: maintenanceCount
      }
    });
  } catch (error) {
    console.error('Error generating summary statistics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate summary statistics',
      message: error.message
    });
  }
});

module.exports = router;