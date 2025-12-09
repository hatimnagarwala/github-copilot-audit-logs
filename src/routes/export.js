const express = require('express');
const path = require('path');
const fs = require('fs');

const router = express.Router();

/**
 * GET /api/export/csv
 * Export audit logs to CSV
 */
router.get('/csv', async (req, res) => {
  try {
    const exportService = req.app.locals.exportService;
    
    const filters = {
      action: req.query.action,
      actor: req.query.actor,
      org: req.query.org,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      search: req.query.search
    };

    // Remove undefined filters
    Object.keys(filters).forEach(key => {
      if (filters[key] === undefined) {
        delete filters[key];
      }
    });

    const result = await exportService.exportToCSV({
      filters,
      saveToFile: true
    });

    // Send file for download
    if (result.filePath && fs.existsSync(result.filePath)) {
      res.download(result.filePath, path.basename(result.filePath), (err) => {
        if (err) {
          console.error('Error sending file:', err);
        }
      });
    } else {
      res.status(500).json({
        success: false,
        error: 'Failed to generate CSV file'
      });
    }
  } catch (error) {
    console.error('CSV export failed:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/export/csv
 * Export audit logs to CSV with custom options
 */
router.post('/csv', async (req, res) => {
  try {
    const exportService = req.app.locals.exportService;
    
    const result = await exportService.exportToCSV({
      filters: req.body.filters || {},
      columns: req.body.columns,
      filename: req.body.filename,
      saveToFile: true
    });

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('CSV export failed:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/export/azure-blob
 * Export audit logs to Azure Blob Storage
 */
router.post('/azure-blob', async (req, res) => {
  try {
    const exportService = req.app.locals.exportService;
    
    const result = await exportService.exportToAzureBlob({
      filters: req.body.filters || {},
      filename: req.body.filename
    });

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Azure Blob export failed:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/export/history
 * Get export history
 */
router.get('/history', (req, res) => {
  try {
    const exportService = req.app.locals.exportService;
    const limit = parseInt(req.query.limit) || 20;
    const history = exportService.getExportHistory(limit);

    res.json({
      success: true,
      data: history
    });
  } catch (error) {
    console.error('Failed to get export history:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/export/files
 * Get list of exported files
 */
router.get('/files', (req, res) => {
  try {
    const exportService = req.app.locals.exportService;
    const files = exportService.getExportedFiles();

    res.json({
      success: true,
      data: files
    });
  } catch (error) {
    console.error('Failed to get exported files:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * DELETE /api/export/files/:filename
 * Delete an exported file
 */
router.delete('/files/:filename', (req, res) => {
  try {
    const exportService = req.app.locals.exportService;
    const success = exportService.deleteExportedFile(req.params.filename);

    if (success) {
      res.json({
        success: true,
        message: 'File deleted successfully'
      });
    } else {
      res.status(404).json({
        success: false,
        error: 'File not found'
      });
    }
  } catch (error) {
    console.error('Failed to delete file:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
