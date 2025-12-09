# Deployment Guide - Azure App Service

## Prerequisites

- Azure CLI installed and configured
- GitHub Enterprise account with admin access
- GitHub Personal Access Token (classic) with `read:audit_log` scope
- Azure subscription with permissions to create resources

## Step-by-Step Deployment

### 1. Create Azure Resources

```bash
# Set variables
RESOURCE_GROUP="github-audit-logs-rg"
LOCATION="eastus"
APP_SERVICE_PLAN="github-audit-logs-plan"
WEB_APP_NAME="github-audit-logs-app"
KEY_VAULT_NAME="github-audit-kv"
STORAGE_ACCOUNT="githubauditlogsdata"

# Create resource group
az group create --name $RESOURCE_GROUP --location $LOCATION

# Create App Service Plan (Linux, Basic tier)
az appservice plan create \
  --name $APP_SERVICE_PLAN \
  --resource-group $RESOURCE_GROUP \
  --is-linux \
  --sku B1

# Create Web App
az webapp create \
  --resource-group $RESOURCE_GROUP \
  --plan $APP_SERVICE_PLAN \
  --name $WEB_APP_NAME \
  --runtime "NODE:18-lts"

# Create Key Vault
az keyvault create \
  --name $KEY_VAULT_NAME \
  --resource-group $RESOURCE_GROUP \
  --location $LOCATION

# Create Storage Account for persistent data
az storage account create \
  --name $STORAGE_ACCOUNT \
  --resource-group $RESOURCE_GROUP \
  --location $LOCATION \
  --sku Standard_LRS

# Create file share for database
az storage share create \
  --name auditlogs-data \
  --account-name $STORAGE_ACCOUNT
```

### 2. Configure Managed Identity

```bash
# Enable system-assigned managed identity
az webapp identity assign \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME

# Get the principal ID
PRINCIPAL_ID=$(az webapp identity show \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --query principalId \
  --output tsv)

# Grant Key Vault access to managed identity
az keyvault set-policy \
  --name $KEY_VAULT_NAME \
  --object-id $PRINCIPAL_ID \
  --secret-permissions get list
```

### 3. Store Secrets in Key Vault

```bash
# Store GitHub PAT
az keyvault secret set \
  --vault-name $KEY_VAULT_NAME \
  --name github-pat \
  --value "your_github_personal_access_token_here"

# (Optional) Store Azure Storage connection string
STORAGE_CONNECTION=$(az storage account show-connection-string \
  --name $STORAGE_ACCOUNT \
  --resource-group $RESOURCE_GROUP \
  --output tsv)

az keyvault secret set \
  --vault-name $KEY_VAULT_NAME \
  --name azure-storage-connection \
  --value "$STORAGE_CONNECTION"
```

### 4. Mount Azure File Share

```bash
# Get storage account key
STORAGE_KEY=$(az storage account keys list \
  --resource-group $RESOURCE_GROUP \
  --account-name $STORAGE_ACCOUNT \
  --query '[0].value' \
  --output tsv)

# Mount file share to /home/data
az webapp config storage-account add \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --custom-id auditlogsdata \
  --storage-type AzureFiles \
  --share-name auditlogs-data \
  --account-name $STORAGE_ACCOUNT \
  --access-key "$STORAGE_KEY" \
  --mount-path /home/data
```

### 5. Configure App Settings

```bash
az webapp config appsettings set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --settings \
    NODE_ENV=production \
    GITHUB_ENTERPRISE_NAME="your-enterprise-slug" \
    GITHUB_API_VERSION="2022-11-28" \
    AZURE_KEY_VAULT_URL="https://${KEY_VAULT_NAME}.vault.azure.net/" \
    KEY_VAULT_SECRET_GITHUB_PAT="github-pat" \
    KEY_VAULT_SECRET_AZURE_STORAGE="azure-storage-connection" \
    DATABASE_PATH="/home/data/audit-logs.db" \
    SYNC_INTERVAL_CRON="0 */6 * * *" \
    EXPORT_DIRECTORY="/home/data/exports" \
    CSV_MAX_RECORDS="10000" \
    SYNC_ENABLED="true"
```

### 6. Deploy Application

```bash
# Build and deploy using ZIP deployment
cd /path/to/Github-Audit-Logs

# Install production dependencies only
npm install --production

# Create deployment package (exclude dev files)
zip -r deploy.zip . \
  -x "*.git*" \
  -x "node_modules/*" \
  -x "data/*" \
  -x "exports/*" \
  -x ".env*"

# Deploy
az webapp deployment source config-zip \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --src deploy.zip

# Wait for deployment to complete
az webapp log tail --resource-group $RESOURCE_GROUP --name $WEB_APP_NAME
```

### 7. Initialize Database

```bash
# SSH into the App Service
az webapp ssh --resource-group $RESOURCE_GROUP --name $WEB_APP_NAME

# Once connected, run:
cd /home/site/wwwroot
npm install
npm run init-db
exit
```

### 8. Restart App Service

```bash
az webapp restart --resource-group $RESOURCE_GROUP --name $WEB_APP_NAME
```

### 9. Verify Deployment

```bash
# Get the app URL
APP_URL=$(az webapp show \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --query defaultHostName \
  --output tsv)

echo "Application URL: https://$APP_URL"

# Test health endpoint
curl https://$APP_URL/api/config/health
```

## Post-Deployment Configuration

### Enable HTTPS Only
```bash
az webapp update \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --https-only true
```

### Configure Custom Domain (Optional)
```bash
az webapp config hostname add \
  --resource-group $RESOURCE_GROUP \
  --webapp-name $WEB_APP_NAME \
  --hostname "audit-logs.yourdomain.com"
```

### Enable Application Insights (Optional)
```bash
az monitor app-insights component create \
  --app $WEB_APP_NAME \
  --location $LOCATION \
  --resource-group $RESOURCE_GROUP

INSTRUMENTATION_KEY=$(az monitor app-insights component show \
  --app $WEB_APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --query instrumentationKey \
  --output tsv)

az webapp config appsettings set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --settings APPINSIGHTS_INSTRUMENTATIONKEY=$INSTRUMENTATION_KEY
```

### Configure Backup (Optional)
```bash
az webapp config backup create \
  --resource-group $RESOURCE_GROUP \
  --webapp-name $WEB_APP_NAME \
  --container-url "https://$STORAGE_ACCOUNT.blob.core.windows.net/backups?<SAS-token>" \
  --backup-name "initial-backup"
```

## Monitoring and Logs

### View Application Logs
```bash
# Stream logs
az webapp log tail --resource-group $RESOURCE_GROUP --name $WEB_APP_NAME

# Download logs
az webapp log download --resource-group $RESOURCE_GROUP --name $WEB_APP_NAME
```

### Enable Diagnostic Logging
```bash
az webapp log config \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --application-logging filesystem \
  --detailed-error-messages true \
  --failed-request-tracing true \
  --web-server-logging filesystem
```

## Scaling

### Scale Up (Vertical)
```bash
az appservice plan update \
  --name $APP_SERVICE_PLAN \
  --resource-group $RESOURCE_GROUP \
  --sku S1
```

### Scale Out (Horizontal)
```bash
az appservice plan update \
  --name $APP_SERVICE_PLAN \
  --resource-group $RESOURCE_GROUP \
  --number-of-workers 2
```

## Troubleshooting

### Check Application Status
```bash
az webapp show \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --query state
```

### View Environment Variables
```bash
az webapp config appsettings list \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --output table
```

### Restart Application
```bash
az webapp restart \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME
```

## Cleanup (Remove All Resources)

```bash
az group delete --name $RESOURCE_GROUP --yes --no-wait
```

## Security Checklist

- ✅ Managed Identity enabled for Key Vault access
- ✅ HTTPS only enabled
- ✅ Secrets stored in Key Vault (not environment variables)
- ✅ GitHub PAT has minimal required permissions
- ✅ Network restrictions configured (if needed)
- ✅ Application Insights enabled for monitoring
- ✅ Diagnostic logging enabled
- ✅ Regular backups scheduled
- ✅ Custom domain with SSL certificate (if applicable)

## Cost Estimation

- **App Service Plan (B1)**: ~$13/month
- **Key Vault**: ~$0.03/10,000 operations
- **Storage Account**: ~$0.05/GB/month
- **Total Estimated**: ~$15-20/month

For production workloads, consider upgrading to Standard tier or Premium tier for better performance and SLA.
