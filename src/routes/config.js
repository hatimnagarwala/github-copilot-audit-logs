const express = require('express');
const config = require('../../config.json');

const router = express.Router();

/**
 * GET /api/config
 * Get application configuration (non-sensitive data only)
 */
router.get('/', (req, res) => {
  try {
    const safeConfig = {
      app: config.app,
      github: {
        enterpriseName: process.env.GITHUB_ENTERPRISE_NAME || 'Not configured',
        apiVersion: config.github.apiVersion,
        rateLimit: config.github.rateLimit
      },
      sync: config.sync,
      export: config.export,
      ui: config.ui
    };

    res.json({
      success: true,
      data: safeConfig
    });
  } catch (error) {
    console.error('Failed to get config:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/config/health
 * Health check endpoint
 */
router.get('/health', (req, res) => {
  try {
    const keyVaultService = require('../services/keyvault-service');
    
    res.json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        database: req.app.locals.db ? 'connected' : 'disconnected',
        keyVault: keyVaultService.isConfigured() ? 'configured' : 'not configured',
        environment: process.env.NODE_ENV || 'development'
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
