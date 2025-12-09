/**
 * Repository for audit logs operations
 */
class AuditLogRepository {
  constructor(db, dbManager) {
    this.db = db;
    this.dbManager = dbManager;
  }

  /**
   * Insert a single audit log entry
   */
  insertLog(log) {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO audit_logs 
      (document_id, timestamp, action, actor, org, repo, team, user, visibility, raw_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Convert undefined to null for sql.js compatibility
    const toNull = (val) => val === undefined ? null : val;

    stmt.bind([
      toNull(log._document_id),
      toNull(log['@timestamp'] || log.created_at),
      toNull(log.action),
      toNull(log.actor),
      toNull(log.org),
      toNull(log.repo),
      toNull(log.team),
      toNull(log.user),
      toNull(log.visibility),
      JSON.stringify(log)
    ]);
    
    const result = stmt.step();
    stmt.free();
    this.dbManager.saveDatabase();
    
    return { changes: result ? 1 : 0 };
  }

  /**
   * Insert multiple audit logs in a transaction
   */
  insertLogs(logs) {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO audit_logs 
      (document_id, timestamp, action, actor, org, repo, team, user, visibility, raw_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Convert undefined to null for sql.js compatibility
    const toNull = (val) => val === undefined ? null : val;

    let inserted = 0;
    for (const log of logs) {
      stmt.bind([
        toNull(log._document_id),
        toNull(log['@timestamp'] || log.created_at),
        toNull(log.action),
        toNull(log.actor),
        toNull(log.org),
        toNull(log.repo),
        toNull(log.team),
        toNull(log.user),
        toNull(log.visibility),
        JSON.stringify(log)
      ]);
      
      if (stmt.step()) {
        inserted++;
      }
      stmt.reset();
    }
    
    stmt.free();
    this.dbManager.saveDatabase();
    return inserted;
  }

  /**
   * Get audit logs with pagination and filters
   */
  getLogs(options = {}) {
    const {
      page = 1,
      pageSize = 50,
      action,
      actor,
      org,
      startDate,
      endDate,
      search
    } = options;

    let query = 'SELECT * FROM audit_logs WHERE 1=1';
    const params = [];

    if (action) {
      query += ' AND action = ?';
      params.push(action);
    }

    if (actor) {
      query += ' AND actor = ?';
      params.push(actor);
    }

    if (org) {
      query += ' AND org = ?';
      params.push(org);
    }

    if (startDate) {
      query += ' AND timestamp >= ?';
      params.push(new Date(startDate).getTime());
    }

    if (endDate) {
      query += ' AND timestamp <= ?';
      params.push(new Date(endDate).getTime());
    }

    if (search) {
      query += ' AND (action LIKE ? OR actor LIKE ? OR org LIKE ? OR repo LIKE ?)';
      const searchPattern = `%${search}%`;
      params.push(searchPattern, searchPattern, searchPattern, searchPattern);
    }

    // Get total count
    const countQuery = query.replace('SELECT *', 'SELECT COUNT(*) as count');
    const countStmt = this.db.prepare(countQuery);
    countStmt.bind(params);
    countStmt.step();
    const countResult = countStmt.getAsObject();
    const total = countResult.count;
    countStmt.free();

    // Get paginated results
    query += ' ORDER BY timestamp DESC LIMIT ? OFFSET ?';
    params.push(pageSize, (page - 1) * pageSize);

    const stmt = this.db.prepare(query);
    stmt.bind(params);
    
    const logs = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      logs.push({
        ...row,
        raw_json: JSON.parse(row.raw_json)
      });
    }
    stmt.free();

    return {
      logs,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize)
      }
    };
  }

  /**
   * Get a single audit log by ID
   */
  getLogById(id) {
    const stmt = this.db.prepare('SELECT * FROM audit_logs WHERE id = ?');
    stmt.bind([id]);
    
    let log = null;
    if (stmt.step()) {
      log = stmt.getAsObject();
      log.raw_json = JSON.parse(log.raw_json);
    }
    stmt.free();
    
    return log;
  }

  /**
   * Get distinct values for filters
   */
  getDistinctActions() {
    const stmt = this.db.prepare('SELECT DISTINCT action FROM audit_logs ORDER BY action');
    const actions = [];
    while (stmt.step()) {
      actions.push(stmt.getAsObject());
    }
    stmt.free();
    return actions;
  }

  getDistinctActors() {
    const stmt = this.db.prepare('SELECT DISTINCT actor FROM audit_logs WHERE actor IS NOT NULL ORDER BY actor');
    const actors = [];
    while (stmt.step()) {
      actors.push(stmt.getAsObject());
    }
    stmt.free();
    return actors;
  }

  getDistinctOrgs() {
    const stmt = this.db.prepare('SELECT DISTINCT org FROM audit_logs WHERE org IS NOT NULL ORDER BY org');
    const orgs = [];
    while (stmt.step()) {
      orgs.push(stmt.getAsObject());
    }
    stmt.free();
    return orgs;
  }

  /**
   * Get statistics
   */
  getStats() {
    const stmt = this.db.prepare(`
      SELECT 
        COUNT(*) as total_logs,
        COUNT(DISTINCT action) as unique_actions,
        COUNT(DISTINCT actor) as unique_actors,
        COUNT(DISTINCT org) as unique_orgs,
        MIN(timestamp) as oldest_log,
        MAX(timestamp) as newest_log
      FROM audit_logs
    `);
    
    stmt.step();
    const stats = stmt.getAsObject();
    stmt.free();
    
    return stats;
  }
}

module.exports = AuditLogRepository;
