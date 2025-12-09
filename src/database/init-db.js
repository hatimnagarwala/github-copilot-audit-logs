const DatabaseManager = require('./database-manager');
const path = require('path');

/**
 * Initialize database for the first time
 */
async function initializeDatabase() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../data/audit-logs.db');

  console.log('Initializing database at:', dbPath);

  const dbManager = new DatabaseManager(dbPath);
  await dbManager.initialize();

  console.log('Database initialization complete!');
  console.log('Tables created:');
  console.log('  - audit_logs');
  console.log('  - sync_history');
  console.log('  - export_history');
  console.log('  - application_settings');

  // Insert initial settings
  const db = dbManager.getDatabase();
  
  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO application_settings (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
  `);
  
  insertSetting.bind(['last_sync_timestamp', '0']);
  insertSetting.step();
  insertSetting.reset();
  
  insertSetting.bind(['sync_enabled', 'true']);
  insertSetting.step();
  insertSetting.free();
  
  dbManager.saveDatabase();

  console.log('\nInitial settings configured.');

  dbManager.close();
  console.log('\nDatabase ready for use!');
}

// Run initialization
initializeDatabase().catch(err => {
  console.error('Database initialization failed:', err);
  process.exit(1);
});
