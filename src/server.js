require('dotenv').config();
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');

const DatabaseManager = require('./database/database-manager');
const keyVaultService = require('./services/keyvault-service');
const SyncService = require('./services/sync-service');
const ExportService = require('./services/export-service');

// Import routes
const logsRoutes = require('./routes/logs');
const syncRoutes = require('./routes/sync');
const exportRoutes = require('./routes/export');
const configRoutes = require('./routes/config');
const settingsRoutes = require('./routes/settings');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet({
  contentSecurityPolicy: false // Disable for development, enable in production
}));
app.use(cors());
app.use(compression());
app.use(morgan('combined'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from public directory
app.use(express.static(path.join(__dirname, '../public')));

/**
 * Initialize application
 */
async function initialize() {
  console.log('Initializing application...');

  try {
    // Initialize database
    const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../data/audit-logs.db');
    console.log('Database path:', dbPath);
    
    const dbManager = new DatabaseManager(dbPath);
    await dbManager.initialize();
    const db = dbManager.getDatabase();
    
    // Store database and manager in app locals
    app.locals.db = db;
    app.locals.dbManager = dbManager;
    console.log('Database initialized');

    // Initialize Azure Key Vault
    const keyVaultInitialized = await keyVaultService.initialize();
    if (keyVaultInitialized) {
      console.log('Azure Key Vault initialized');
    } else {
      console.warn('Azure Key Vault not configured - using environment variables for secrets');
    }

    // Initialize Sync Service
    const syncService = new SyncService(db, dbManager);
    try {
      await syncService.initialize();
      app.locals.syncService = syncService;
      console.log('Sync service initialized');

      // Start scheduled sync if enabled
      const syncEnabled = process.env.SYNC_ENABLED !== 'false';
      if (syncEnabled) {
        syncService.startScheduledSync();
        console.log('Scheduled sync enabled');
      }
    } catch (error) {
      console.warn('Sync service initialization failed (GitHub credentials may be missing):', error.message);
      console.warn('Application will continue without sync capabilities');
    }

    // Initialize Export Service
    const exportService = new ExportService(db, dbManager);
    app.locals.exportService = exportService;
    console.log('Export service initialized');

    console.log('Application initialization complete');
    return true;
  } catch (error) {
    console.error('Initialization failed:', error);
    return false;
  }
}

// API Routes
app.use('/api/logs', logsRoutes);
app.use('/api/sync', syncRoutes);
app.use('/api/export', exportRoutes);
app.use('/api/config', configRoutes);
app.use('/api/settings', settingsRoutes);

// Root route
app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'GitHub Audit Logs API',
    version: '1.0.0',
    endpoints: {
      logs: '/api/logs',
      sync: '/api/sync',
      export: '/api/export',
      config: '/api/config'
    }
  });
});

// Serve frontend for all other routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    success: false,
    error: err.message || 'Internal server error'
  });
});

// Start server
async function startServer() {
  const initialized = await initialize();
  
  if (!initialized) {
    console.error('Failed to initialize application. Exiting...');
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log('='.repeat(50));
    console.log(`GitHub Audit Logs Server`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`API available at http://localhost:${PORT}/api`);
    console.log('='.repeat(50));
  });
}

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  if (app.locals.syncService) {
    app.locals.syncService.stopScheduledSync();
  }
  if (app.locals.dbManager) {
    app.locals.dbManager.close();
  }
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  if (app.locals.syncService) {
    app.locals.syncService.stopScheduledSync();
  }
  if (app.locals.dbManager) {
    app.locals.dbManager.close();
  }
  process.exit(0);
});

// Start the server
startServer();
