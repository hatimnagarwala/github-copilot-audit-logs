# GitHub Enterprise Audit Logs Viewer

A Node.js web application for viewing, syncing, and exporting GitHub Enterprise audit logs. Features secure configuration with Azure Key Vault, SQLite storage, and CSV export capabilities.

## Features

- 📊 **Dashboard** - View audit log statistics and sync status
- 🔍 **Advanced Search** - Filter logs by action, actor, organization, date range
- 🔄 **Auto Sync** - Scheduled synchronization with GitHub Enterprise API
- 📥 **CSV Export** - Export filtered audit logs to CSV format
- 🔐 **Secure** - GitHub PAT stored in Azure Key Vault
- 💾 **SQLite Storage** - Local database for historical audit logs
- 🎨 **Modern UI** - Clean, responsive web interface

## Prerequisites

- Node.js 18+ 
- Azure Key Vault (for production)
- GitHub Enterprise Account with admin access
- GitHub Personal Access Token (classic) with `read:audit_log` scope

## Installation

1. **Clone the repository**
   ```bash
   cd Github-Audit-Logs
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` with your configuration:
   ```env
   PORT=3000
   NODE_ENV=development
   GITHUB_ENTERPRISE_NAME=your-enterprise-name
   AZURE_KEY_VAULT_URL=https://your-keyvault.vault.azure.net/
   DATABASE_PATH=./data/audit-logs.db
   SYNC_INTERVAL_CRON=0 */6 * * *
   ```

4. **Setup Azure Key Vault**
   
   Create a secret in Azure Key Vault for your GitHub PAT:
   ```bash
   az keyvault secret set --vault-name your-keyvault --name github-pat --value "your_github_pat_token"
   ```
   
   For local development, authenticate with Azure CLI:
   ```bash
   az login
   ```

5. **Initialize the database**
   ```bash
   npm run init-db
   ```

## Running the Application

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

The application will be available at `http://localhost:3000`

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | 3000 |
| `NODE_ENV` | Environment (development/production) | development |
| `GITHUB_ENTERPRISE_NAME` | GitHub Enterprise slug name | - |
| `GITHUB_API_VERSION` | GitHub API version | 2022-11-28 |
| `AZURE_KEY_VAULT_URL` | Azure Key Vault URL | - |
| `DATABASE_PATH` | SQLite database file path | ./data/audit-logs.db |
| `SYNC_INTERVAL_CRON` | Cron expression for sync schedule | 0 */6 * * * |
| `EXPORT_DIRECTORY` | Directory for CSV exports | ./exports |

### Sync Schedule Examples

- `0 * * * *` - Every hour
- `0 */6 * * *` - Every 6 hours (default)
- `0 0 * * *` - Daily at midnight
- `0 0 * * 0` - Weekly on Sunday

## API Endpoints

### Audit Logs
- `GET /api/logs` - Get audit logs (paginated, filterable)
- `GET /api/logs/:id` - Get single log details
- `GET /api/logs/filters/actions` - Get distinct actions
- `GET /api/logs/filters/actors` - Get distinct actors
- `GET /api/logs/filters/orgs` - Get distinct organizations
- `GET /api/logs/stats` - Get audit log statistics

### Synchronization
- `POST /api/sync/trigger` - Trigger manual sync
- `GET /api/sync/status` - Get sync status
- `GET /api/sync/history` - Get sync history
- `POST /api/sync/start-scheduler` - Start scheduled sync
- `POST /api/sync/stop-scheduler` - Stop scheduled sync

### Export
- `GET /api/export/csv` - Export logs to CSV
- `POST /api/export/csv` - Export with custom options
- `GET /api/export/history` - Get export history
- `GET /api/export/files` - List exported files
- `DELETE /api/export/files/:filename` - Delete exported file

### Configuration
- `GET /api/config` - Get application configuration
- `GET /api/config/health` - Health check

## Azure App Service Deployment

### Prerequisites
1. Azure subscription
2. Azure Key Vault with Managed Identity access
3. App Service with Node.js runtime

### Deployment Steps

1. **Create App Service**
   ```bash
   az webapp create --resource-group your-rg --plan your-plan --name your-app-name --runtime "NODE|18-lts"
   ```

2. **Enable Managed Identity**
   ```bash
   az webapp identity assign --resource-group your-rg --name your-app-name
   ```

3. **Grant Key Vault Access**
   ```bash
   az keyvault set-policy --name your-keyvault --object-id <managed-identity-object-id> --secret-permissions get list
   ```

4. **Configure App Settings**
   ```bash
   az webapp config appsettings set --resource-group your-rg --name your-app-name --settings \
     NODE_ENV=production \
     GITHUB_ENTERPRISE_NAME=your-enterprise \
     AZURE_KEY_VAULT_URL=https://your-keyvault.vault.azure.net/ \
     DATABASE_PATH=/home/data/audit-logs.db \
     SYNC_INTERVAL_CRON="0 */6 * * *"
   ```

5. **Deploy Application**
   ```bash
   # Using zip deployment
   zip -r app.zip .
   az webapp deployment source config-zip --resource-group your-rg --name your-app-name --src app.zip
   ```

6. **Initialize Database** (via Kudu console or SSH)
   ```bash
   npm run init-db
   ```

### Persistent Storage

For SQLite database persistence, mount Azure File Share:
```bash
az webapp config storage-account add --resource-group your-rg --name your-app-name \
  --custom-id data \
  --storage-type AzureFiles \
  --share-name your-share \
  --account-name your-storage \
  --access-key your-key \
  --mount-path /home/data
```

## Database Schema

### audit_logs
Stores GitHub audit log entries with indexed fields for efficient querying.

### sync_history
Tracks synchronization runs with status and metrics.

### export_history
Records export operations with filters and outcomes.

### application_settings
Stores application state like last sync timestamp.

## Security Considerations

1. **Never commit secrets** - Use Azure Key Vault or environment variables
2. **Restrict PAT scope** - Use minimal required permissions (`read:audit_log`)
3. **Enable HTTPS** - Always use HTTPS in production
4. **Managed Identity** - Use Azure Managed Identity for Key Vault access
5. **Access Control** - Implement authentication for production deployments

## Troubleshooting

### Key Vault Connection Issues
- Ensure Managed Identity is enabled
- Verify Key Vault access policies
- Check `AZURE_KEY_VAULT_URL` format

### Sync Failures
- Verify GitHub PAT has correct permissions
- Check `GITHUB_ENTERPRISE_NAME` is correct
- Monitor rate limits (1,750 requests/hour)

### Database Issues
- Ensure write permissions for database directory
- Check disk space availability
- Verify database path in App Service

## Future Enhancements

- [ ] Azure Blob Storage export integration
- [ ] Azure Event Hubs streaming
- [ ] Multi-tenant support
- [ ] Azure AD authentication
- [ ] Advanced analytics and reporting
- [ ] Email notifications for critical events
- [ ] Webhook support for real-time alerts

## License

MIT

## Support

For issues and questions, please open a GitHub issue.
