const express = require('express');
const AuditLogRepository = require('../database/audit-log-repository');

const router = express.Router();

/**
 * GET /api/logs
 * Get audit logs with pagination and filters
 */
router.get('/', (req, res) => {
  try {
    const auditLogRepo = new AuditLogRepository(req.app.locals.db, req.app.locals.dbManager);
    
    const options = {
      page: parseInt(req.query.page) || 1,
      pageSize: Math.min(parseInt(req.query.pageSize) || 50, 500),
      action: req.query.action,
      actor: req.query.actor,
      org: req.query.org,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      search: req.query.search
    };

    const result = auditLogRepo.getLogs(options);

    res.json({
      success: true,
      data: result.logs,
      pagination: result.pagination
    });
  } catch (error) {
    console.error('Failed to fetch logs:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/logs/stats
 * Get statistics about audit logs
 */
router.get('/stats', (req, res) => {
  try {
    const auditLogRepo = new AuditLogRepository(req.app.locals.db, req.app.locals.dbManager);
    const stats = auditLogRepo.getStats();

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('Failed to fetch stats:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/logs/filters/actions
 * Get distinct actions for filter dropdown
 */
router.get('/filters/actions', (req, res) => {
  try {
    const auditLogRepo = new AuditLogRepository(req.app.locals.db, req.app.locals.dbManager);
    const actions = auditLogRepo.getDistinctActions();

    res.json({
      success: true,
      data: actions
    });
  } catch (error) {
    console.error('Failed to fetch actions:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/logs/filters/actors
 * Get distinct actors for filter dropdown
 */
router.get('/filters/actors', (req, res) => {
  try {
    const auditLogRepo = new AuditLogRepository(req.app.locals.db, req.app.locals.dbManager);
    const actors = auditLogRepo.getDistinctActors();

    res.json({
      success: true,
      data: actors
    });
  } catch (error) {
    console.error('Failed to fetch actors:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/logs/filters/orgs
 * Get distinct organizations for filter dropdown
 */
router.get('/filters/orgs', (req, res) => {
  try {
    const auditLogRepo = new AuditLogRepository(req.app.locals.db, req.app.locals.dbManager);
    const orgs = auditLogRepo.getDistinctOrgs();

    res.json({
      success: true,
      data: orgs
    });
  } catch (error) {
    console.error('Failed to fetch organizations:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/logs/:id
 * Get a single audit log by ID
 */
router.get('/:id', (req, res) => {
  try {
    const auditLogRepo = new AuditLogRepository(req.app.locals.db, req.app.locals.dbManager);
    const log = auditLogRepo.getLogById(parseInt(req.params.id));

    if (!log) {
      return res.status(404).json({
        success: false,
        error: 'Log not found'
      });
    }

    res.json({
      success: true,
      data: log
    });
  } catch (error) {
    console.error('Failed to fetch log:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
