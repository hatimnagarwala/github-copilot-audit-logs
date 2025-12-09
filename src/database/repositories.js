/**
 * Repository for sync history operations
 */
class SyncHistoryRepository {
  constructor(db, dbManager) {
    this.db = db;
    this.dbManager = dbManager;
  }

  /**
   * Create a new sync history entry
   */
  createSyncRecord() {
    const stmt = this.db.prepare(`
      INSERT INTO sync_history (sync_start, status)
      VALUES (datetime('now'), 'running')
    `);
    stmt.step();
    stmt.free();
    
    // Get last insert rowid
    const idStmt = this.db.prepare('SELECT last_insert_rowid() as id');
    idStmt.step();
    const result = idStmt.getAsObject();
    idStmt.free();
    
    this.dbManager.saveDatabase();
    return result.id;
  }

  /**
   * Update sync record with completion details
   */
  updateSyncRecord(id, data) {
    const { logsFetched, logsInserted, status, errorMessage } = data;
    
    const stmt = this.db.prepare(`
      UPDATE sync_history 
      SET sync_end = datetime('now'),
          logs_fetched = ?,
          logs_inserted = ?,
          status = ?,
          error_message = ?
      WHERE id = ?
    `);

    // Convert undefined to null for sql.js compatibility
    stmt.bind([logsFetched || 0, logsInserted || 0, status || 'unknown', errorMessage || null, id]);
    stmt.step();
    stmt.free();
    
    this.dbManager.saveDatabase();
    return { changes: 1 };
  }

  /**
   * Get recent sync history
   */
  getRecentSyncs(limit = 20) {
    const stmt = this.db.prepare(`
      SELECT * FROM sync_history 
      ORDER BY sync_start DESC 
      LIMIT ?
    `);
    stmt.bind([limit]);
    
    const syncs = [];
    while (stmt.step()) {
      syncs.push(stmt.getAsObject());
    }
    stmt.free();
    
    return syncs;
  }

  /**
   * Get last successful sync
   */
  getLastSuccessfulSync() {
    const stmt = this.db.prepare(`
      SELECT * FROM sync_history 
      WHERE status = 'success' 
      ORDER BY sync_end DESC 
      LIMIT 1
    `);
    
    let sync = null;
    if (stmt.step()) {
      sync = stmt.getAsObject();
    }
    stmt.free();
    
    return sync;
  }
}

/**
 * Repository for export history operations
 */
class ExportHistoryRepository {
  constructor(db, dbManager) {
    this.db = db;
    this.dbManager = dbManager;
  }

  /**
   * Create export history entry
   */
  createExportRecord(data) {
    const { destination, filePath, recordCount, status, errorMessage, filters } = data;
    
    const stmt = this.db.prepare(`
      INSERT INTO export_history 
      (export_time, destination, file_path, record_count, status, error_message, filters)
      VALUES (datetime('now'), ?, ?, ?, ?, ?, ?)
    `);

    // Convert undefined to null for sql.js compatibility
    stmt.bind([
      destination || null,
      filePath || null,
      recordCount || 0,
      status || 'success',
      errorMessage || null,
      filters ? JSON.stringify(filters) : null
    ]);
    stmt.step();
    stmt.free();
    
    // Get last insert rowid
    const idStmt = this.db.prepare('SELECT last_insert_rowid() as id');
    idStmt.step();
    const result = idStmt.getAsObject();
    idStmt.free();
    
    this.dbManager.saveDatabase();
    return result.id;
  }

  /**
   * Get recent exports
   */
  getRecentExports(limit = 20) {
    const stmt = this.db.prepare(`
      SELECT * FROM export_history 
      ORDER BY export_time DESC 
      LIMIT ?
    `);
    stmt.bind([limit]);
    
    const exports = [];
    while (stmt.step()) {
      const exp = stmt.getAsObject();
      exports.push({
        ...exp,
        filters: exp.filters ? JSON.parse(exp.filters) : null
      });
    }
    stmt.free();
    
    return exports;
  }
}

/**
 * Repository for application settings
 */
class SettingsRepository {
  constructor(db, dbManager) {
    this.db = db;
    this.dbManager = dbManager;
  }

  /**
   * Get a setting value
   */
  getSetting(key) {
    const stmt = this.db.prepare('SELECT value FROM application_settings WHERE key = ?');
    stmt.bind([key]);
    
    let result = null;
    if (stmt.step()) {
      result = stmt.getAsObject().value;
    }
    stmt.free();
    
    return result;
  }

  /**
   * Set a setting value
   */
  setSetting(key, value) {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO application_settings (key, value, updated_at)
      VALUES (?, ?, datetime('now'))
    `);
    stmt.bind([key, value]);
    stmt.step();
    stmt.free();
    
    this.dbManager.saveDatabase();
    return { changes: 1 };
  }

  /**
   * Get all settings
   */
  getAllSettings() {
    const stmt = this.db.prepare('SELECT key, value FROM application_settings');
    
    const settings = {};
    while (stmt.step()) {
      const row = stmt.getAsObject();
      settings[row.key] = row.value;
    }
    stmt.free();
    
    return settings;
  }
}

module.exports = {
  SyncHistoryRepository,
  ExportHistoryRepository,
  SettingsRepository
};
