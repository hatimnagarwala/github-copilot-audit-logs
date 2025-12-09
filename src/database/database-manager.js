const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

/**
 * Database schema initialization using sql.js (pure JavaScript, no native dependencies)
 */
class DatabaseManager {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.db = null;
    this.SQL = null;
    
    // Ensure data directory exists
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  async initialize() {
    // Initialize sql.js
    this.SQL = await initSqlJs();
    
    // Load existing database or create new one
    if (fs.existsSync(this.dbPath)) {
      const buffer = fs.readFileSync(this.dbPath);
      this.db = new this.SQL.Database(buffer);
    } else {
      this.db = new this.SQL.Database();
    }
    
    this.initSchema();
    this.saveDatabase();
  }

  initSchema() {
    // Create audit_logs table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        document_id TEXT UNIQUE NOT NULL,
        timestamp INTEGER NOT NULL,
        action TEXT NOT NULL,
        actor TEXT,
        org TEXT,
        repo TEXT,
        team TEXT,
        user TEXT,
        visibility TEXT,
        raw_json TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_timestamp ON audit_logs(timestamp)`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_action ON audit_logs(action)`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_actor ON audit_logs(actor)`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_org ON audit_logs(org)`);
    this.db.run(`CREATE INDEX IF NOT EXISTS idx_created_at ON audit_logs(created_at)`);

    // Create sync_history table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS sync_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sync_start DATETIME NOT NULL,
        sync_end DATETIME,
        logs_fetched INTEGER DEFAULT 0,
        logs_inserted INTEGER DEFAULT 0,
        status TEXT DEFAULT 'running',
        error_message TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create export_history table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS export_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        export_time DATETIME NOT NULL,
        destination TEXT NOT NULL,
        file_path TEXT,
        record_count INTEGER DEFAULT 0,
        status TEXT DEFAULT 'success',
        error_message TEXT,
        filters TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create application_settings table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS application_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('Database schema initialized successfully');
  }

  saveDatabase() {
    // Save database to file
    const data = this.db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(this.dbPath, buffer);
  }

  getDatabase() {
    return this.db;
  }

  close() {
    this.saveDatabase();
    this.db.close();
  }
}

module.exports = DatabaseManager;
