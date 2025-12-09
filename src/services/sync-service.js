const cron = require('node-cron');
const GitHubApiClient = require('./github-api-client');
const AuditLogRepository = require('../database/audit-log-repository');
const { SyncHistoryRepository, SettingsRepository } = require('../database/repositories');

/**
 * Sync Service - Handles scheduled and manual synchronization of audit logs
 */
class SyncService {
  constructor(db, dbManager) {
    this.db = db;
    this.dbManager = dbManager;
    this.githubClient = new GitHubApiClient();
    this.auditLogRepo = new AuditLogRepository(db, dbManager);
    this.syncHistoryRepo = new SyncHistoryRepository(db, dbManager);
    this.settingsRepo = new SettingsRepository(db, dbManager);
    
    this.isSyncing = false;
    this.cronJob = null;
    this.lastSyncTime = null;
  }

  /**
   * Initialize the sync service
   */
  async initialize() {
    await this.githubClient.initialize();
    
    // Get last sync timestamp from settings
    const lastSync = this.settingsRepo.getSetting('last_sync_timestamp');
    if (lastSync) {
      this.lastSyncTime = parseInt(lastSync);
    }
    
    console.log('Sync service initialized');
  }

  /**
   * Start scheduled synchronization
   */
  startScheduledSync() {
    const cronExpression = process.env.SYNC_INTERVAL_CRON || '0 */6 * * *'; // Default: every 6 hours
    
    if (this.cronJob) {
      console.log('Scheduled sync already running');
      return;
    }

    // Validate cron expression
    if (!cron.validate(cronExpression)) {
      console.error(`Invalid cron expression: ${cronExpression}`);
      return;
    }

    this.cronJob = cron.schedule(cronExpression, async () => {
      console.log('Scheduled sync triggered');
      await this.performSync();
    });

    console.log(`Scheduled sync started with cron expression: ${cronExpression}`);
  }

  /**
   * Stop scheduled synchronization
   */
  stopScheduledSync() {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob = null;
      console.log('Scheduled sync stopped');
    }
  }

  /**
   * Perform synchronization
   */
  async performSync(options = {}) {
    if (this.isSyncing) {
      throw new Error('Sync already in progress');
    }

    this.isSyncing = true;
    const syncId = this.syncHistoryRepo.createSyncRecord();
    
    console.log(`Starting sync job #${syncId}`);

    try {
      let logsFetched = 0;
      let logsInserted = 0;

      // Fetch audit logs with progress tracking
      const logs = await this.githubClient.fetchAllAuditLogs(
        {
          include: options.include || 'all',
          order: 'desc',
          maxPages: options.maxPages
        },
        (progress) => {
          console.log(`Sync progress: Page ${progress.page}, Total logs: ${progress.logsCount}, Rate limit remaining: ${progress.rateLimit.remaining}`);
        }
      );

      logsFetched = logs.length;

      if (logs.length > 0) {
        // Filter logs newer than last sync
        const newLogs = this.lastSyncTime 
          ? logs.filter(log => (log['@timestamp'] || log.created_at) > this.lastSyncTime)
          : logs;

        if (newLogs.length > 0) {
          // Insert logs into database
          logsInserted = this.auditLogRepo.insertLogs(newLogs);
          
          // Update last sync timestamp
          const latestTimestamp = Math.max(...newLogs.map(log => log['@timestamp'] || log.created_at));
          this.lastSyncTime = latestTimestamp;
          this.settingsRepo.setSetting('last_sync_timestamp', latestTimestamp.toString());
        }
      }

      // Update sync history with success
      this.syncHistoryRepo.updateSyncRecord(syncId, {
        logsFetched,
        logsInserted,
        status: 'success'
      });

      console.log(`Sync job #${syncId} completed: ${logsFetched} fetched, ${logsInserted} inserted`);

      return {
        syncId,
        logsFetched,
        logsInserted,
        status: 'success'
      };

    } catch (error) {
      console.error(`Sync job #${syncId} failed:`, error.message);

      // Update sync history with error
      this.syncHistoryRepo.updateSyncRecord(syncId, {
        logsFetched: 0,
        logsInserted: 0,
        status: 'failed',
        errorMessage: error.message
      });

      throw error;

    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Get sync status
   */
  getSyncStatus() {
    return {
      isSyncing: this.isSyncing,
      lastSyncTime: this.lastSyncTime ? new Date(this.lastSyncTime) : null,
      cronJobActive: this.cronJob !== null,
      rateLimit: this.githubClient.getRateLimitStatus()
    };
  }

  /**
   * Get sync history
   */
  getSyncHistory(limit = 20) {
    return this.syncHistoryRepo.getRecentSyncs(limit);
  }

  /**
   * Manual sync trigger
   */
  async triggerManualSync(options = {}) {
    console.log('Manual sync triggered');
    return await this.performSync(options);
  }
}

module.exports = SyncService;
