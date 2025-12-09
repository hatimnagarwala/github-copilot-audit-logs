const express = require('express');

const router = express.Router();

/**
 * POST /api/sync/trigger
 * Trigger a manual sync
 */
router.post('/trigger', async (req, res) => {
  try {
    const syncService = req.app.locals.syncService;
    
    const options = {
      include: req.body.include || 'all',
      maxPages: req.body.maxPages
    };

    const result = await syncService.triggerManualSync(options);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Sync failed:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/sync/status
 * Get current sync status
 */
router.get('/status', (req, res) => {
  try {
    const syncService = req.app.locals.syncService;
    const status = syncService.getSyncStatus();

    res.json({
      success: true,
      data: status
    });
  } catch (error) {
    console.error('Failed to get sync status:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/sync/history
 * Get sync history
 */
router.get('/history', (req, res) => {
  try {
    const syncService = req.app.locals.syncService;
    const limit = parseInt(req.query.limit) || 20;
    const history = syncService.getSyncHistory(limit);

    res.json({
      success: true,
      data: history
    });
  } catch (error) {
    console.error('Failed to get sync history:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/sync/start-scheduler
 * Start the scheduled sync
 */
router.post('/start-scheduler', (req, res) => {
  try {
    const syncService = req.app.locals.syncService;
    syncService.startScheduledSync();

    res.json({
      success: true,
      message: 'Scheduled sync started'
    });
  } catch (error) {
    console.error('Failed to start scheduler:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/sync/stop-scheduler
 * Stop the scheduled sync
 */
router.post('/stop-scheduler', (req, res) => {
  try {
    const syncService = req.app.locals.syncService;
    syncService.stopScheduledSync();

    res.json({
      success: true,
      message: 'Scheduled sync stopped'
    });
  } catch (error) {
    console.error('Failed to stop scheduler:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
