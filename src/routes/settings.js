const express = require('express');
const fs = require('fs');
const path = require('path');
const keyVaultService = require('../services/keyvault-service');

const router = express.Router();

/**
 * GET /api/settings
 * Get current application settings (non-sensitive)
 */
router.get('/', (req, res) => {
  try {
    const settings = {
      enterpriseName: process.env.GITHUB_ENTERPRISE_NAME || '',
      syncEnabled: process.env.SYNC_ENABLED !== 'false',
      syncInterval: process.env.SYNC_INTERVAL_CRON || '0 */6 * * *',
      exportDirectory: process.env.EXPORT_DIRECTORY || './exports',
      csvMaxRecords: parseInt(process.env.CSV_MAX_RECORDS) || 10000,
      keyVaultConfigured: keyVaultService.isConfigured(),
      githubPatConfigured: !!(process.env.GITHUB_PAT || process.env.GITHUB_TOKEN)
    };

    res.json({
      success: true,
      data: settings
    });
  } catch (error) {
    console.error('Failed to get settings:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * PUT /api/settings
 * Update application settings
 */
router.put('/', async (req, res) => {
  try {
    const { enterpriseName, githubPat, syncEnabled, syncInterval } = req.body;
    
    // Read current .env file
    const envPath = path.join(__dirname, '../../.env');
    let envContent = '';
    
    if (fs.existsSync(envPath)) {
      envContent = fs.readFileSync(envPath, 'utf8');
    }

    // Update environment variables
    const updates = {};
    
    if (enterpriseName !== undefined) {
      updates.GITHUB_ENTERPRISE_NAME = enterpriseName;
      envContent = updateEnvVariable(envContent, 'GITHUB_ENTERPRISE_NAME', enterpriseName);
    }
    
    if (githubPat !== undefined && githubPat.trim() !== '') {
      updates.GITHUB_PAT = githubPat;
      envContent = updateEnvVariable(envContent, 'GITHUB_PAT', githubPat);
    }
    
    if (syncEnabled !== undefined) {
      updates.SYNC_ENABLED = syncEnabled.toString();
      envContent = updateEnvVariable(envContent, 'SYNC_ENABLED', syncEnabled.toString());
    }
    
    if (syncInterval !== undefined) {
      updates.SYNC_INTERVAL_CRON = syncInterval;
      envContent = updateEnvVariable(envContent, 'SYNC_INTERVAL_CRON', syncInterval);
    }

    // Write updated .env file
    fs.writeFileSync(envPath, envContent, 'utf8');
    
    // Update process.env for current session
    Object.keys(updates).forEach(key => {
      process.env[key] = updates[key];
    });

    res.json({
      success: true,
      message: 'Settings updated successfully. Please restart the application for all changes to take effect.',
      data: {
        updated: Object.keys(updates)
      }
    });
  } catch (error) {
    console.error('Failed to update settings:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/settings/test-connection
 * Test GitHub connection with current settings
 */
router.post('/test-connection', async (req, res) => {
  try {
    const GitHubApiClient = require('../services/github-api-client');
    const githubClient = new GitHubApiClient();
    
    await githubClient.initialize();
    
    // Try to fetch a small amount of data to test connection
    const result = await githubClient.getAuditLogs({
      perPage: 1,
      page: 1
    });

    res.json({
      success: true,
      message: 'GitHub connection successful',
      data: {
        logsAvailable: result.logs.length > 0,
        rateLimit: result.rateLimit
      }
    });
  } catch (error) {
    console.error('Connection test failed:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Helper function to update or add environment variable in .env content
 */
function updateEnvVariable(content, key, value) {
  const lines = content.split('\n');
  let found = false;
  
  const updatedLines = lines.map(line => {
    if (line.startsWith(`${key}=`)) {
      found = true;
      return `${key}=${value}`;
    }
    return line;
  });
  
  // If not found, add it
  if (!found) {
    updatedLines.push(`${key}=${value}`);
  }
  
  return updatedLines.join('\n');
}

module.exports = router;
