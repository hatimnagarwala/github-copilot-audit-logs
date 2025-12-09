const { Parser } = require('json2csv');
const fs = require('fs');
const path = require('path');
const AuditLogRepository = require('../database/audit-log-repository');
const { ExportHistoryRepository } = require('../database/repositories');

/**
 * Export Service - Handles exporting audit logs to various formats
 */
class ExportService {
  constructor(db, dbManager) {
    this.db = db;
    this.dbManager = dbManager;
    this.auditLogRepo = new AuditLogRepository(db, dbManager);
    this.exportHistoryRepo = new ExportHistoryRepository(db, dbManager);
    this.exportDirectory = process.env.EXPORT_DIRECTORY || './exports';
    
    // Ensure export directory exists
    if (!fs.existsSync(this.exportDirectory)) {
      fs.mkdirSync(this.exportDirectory, { recursive: true });
    }
  }

  /**
   * Export audit logs to CSV
   */
  async exportToCSV(options = {}) {
    const {
      filters = {},
      columns = null,
      filename = null,
      saveToFile = true
    } = options;

    try {
      // Fetch logs based on filters
      const result = this.auditLogRepo.getLogs({
        ...filters,
        pageSize: parseInt(process.env.CSV_MAX_RECORDS) || 10000,
        page: 1
      });

      if (result.logs.length === 0) {
        throw new Error('No logs found matching the specified filters');
      }

      // Prepare data for CSV
      const csvData = result.logs.map(log => {
        const rawJson = log.raw_json;
        return {
          '@timestamp': new Date(log.timestamp).toISOString(),
          'action': log.action,
          'actor': log.actor || '',
          'org': log.org || '',
          'repo': log.repo || '',
          'team': log.team || '',
          'user': log.user || '',
          'visibility': log.visibility || '',
          'document_id': log.document_id,
          'created_at': rawJson.created_at ? new Date(rawJson.created_at).toISOString() : '',
          ...this.extractAdditionalFields(rawJson)
        };
      });

      // Define CSV fields
      const defaultColumns = [
        '@timestamp',
        'action',
        'actor',
        'org',
        'repo',
        'team',
        'user',
        'visibility',
        'document_id'
      ];

      const fields = columns || defaultColumns;

      // Convert to CSV
      const parser = new Parser({ fields });
      const csv = parser.parse(csvData);

      let filePath = null;

      if (saveToFile) {
        // Generate filename
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
        const fileName = filename || `audit-logs-${timestamp}.csv`;
        filePath = path.join(this.exportDirectory, fileName);

        // Write to file
        fs.writeFileSync(filePath, csv, 'utf8');
        console.log(`CSV exported to: ${filePath}`);
      }

      // Record export in history
      this.exportHistoryRepo.createExportRecord({
        destination: 'csv',
        filePath: filePath,
        recordCount: result.logs.length,
        status: 'success',
        filters
      });

      return {
        success: true,
        filePath,
        recordCount: result.logs.length,
        csv: saveToFile ? null : csv
      };

    } catch (error) {
      console.error('CSV export failed:', error.message);

      // Record failed export
      this.exportHistoryRepo.createExportRecord({
        destination: 'csv',
        recordCount: 0,
        status: 'failed',
        errorMessage: error.message,
        filters
      });

      throw error;
    }
  }

  /**
   * Export audit logs to Azure Blob Storage
   */
  async exportToAzureBlob(options = {}) {
    const { filters = {}, filename = null } = options;

    try {
      // First, create the CSV
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
      const fileName = filename || `audit-logs-${timestamp}.csv`;
      const localFilePath = path.join(this.exportDirectory, fileName);

      const csvResult = await this.exportToCSV({
        filters,
        filename: fileName,
        saveToFile: true
      });

      // TODO: Implement Azure Blob Storage upload
      // This would require Azure Storage SDK and connection string from Key Vault
      console.warn('Azure Blob Storage upload not yet implemented');

      return {
        success: true,
        message: 'File saved locally. Azure Blob upload pending implementation.',
        localFilePath,
        recordCount: csvResult.recordCount
      };

    } catch (error) {
      console.error('Azure Blob export failed:', error.message);
      throw error;
    }
  }

  /**
   * Get export history
   */
  getExportHistory(limit = 20) {
    return this.exportHistoryRepo.getRecentExports(limit);
  }

  /**
   * Extract additional fields from raw JSON that might be relevant
   */
  extractAdditionalFields(rawJson) {
    const additional = {};
    
    // Common additional fields
    const relevantFields = [
      'business',
      'permission',
      'issue_title',
      'pull_request_title',
      'branch_name',
      'tag_name',
      'environment',
      'workflow',
      'job',
      'conclusion'
    ];

    relevantFields.forEach(field => {
      if (rawJson[field] !== undefined) {
        additional[field] = rawJson[field];
      }
    });

    return additional;
  }

  /**
   * Get list of exported files
   */
  getExportedFiles() {
    try {
      const files = fs.readdirSync(this.exportDirectory);
      return files
        .filter(file => file.endsWith('.csv'))
        .map(file => {
          const filePath = path.join(this.exportDirectory, file);
          const stats = fs.statSync(filePath);
          return {
            filename: file,
            path: filePath,
            size: stats.size,
            created: stats.birthtime,
            modified: stats.mtime
          };
        })
        .sort((a, b) => b.modified - a.modified);
    } catch (error) {
      console.error('Failed to list exported files:', error.message);
      return [];
    }
  }

  /**
   * Delete an exported file
   */
  deleteExportedFile(filename) {
    try {
      const filePath = path.join(this.exportDirectory, filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        console.log(`Deleted exported file: ${filename}`);
        return true;
      }
      return false;
    } catch (error) {
      console.error('Failed to delete exported file:', error.message);
      throw error;
    }
  }
}

module.exports = ExportService;
