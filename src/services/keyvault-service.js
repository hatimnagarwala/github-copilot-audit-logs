const { DefaultAzureCredential } = require('@azure/identity');
const { SecretClient } = require('@azure/keyvault-secrets');

/**
 * Azure Key Vault Service for secure secret management
 */
class KeyVaultService {
  constructor() {
    this.vaultUrl = process.env.AZURE_KEY_VAULT_URL;
    this.secretNames = {
      githubPat: process.env.KEY_VAULT_SECRET_GITHUB_PAT || 'github-pat',
      azureStorage: process.env.KEY_VAULT_SECRET_AZURE_STORAGE || 'azure-storage-connection'
    };
    
    this.client = null;
    this.cache = new Map();
  }

  /**
   * Initialize the Key Vault client
   */
  async initialize() {
    if (!this.vaultUrl) {
      console.warn('AZURE_KEY_VAULT_URL not set. Key Vault integration disabled.');
      return false;
    }

    try {
      // Use DefaultAzureCredential which works with:
      // - Azure Managed Identity (in Azure App Service)
      // - Azure CLI (for local development)
      // - Environment variables
      const credential = new DefaultAzureCredential();
      this.client = new SecretClient(this.vaultUrl, credential);
      
      console.log('Azure Key Vault client initialized successfully');
      return true;
    } catch (error) {
      console.error('Failed to initialize Key Vault client:', error.message);
      return false;
    }
  }

  /**
   * Get a secret from Key Vault with caching
   */
  async getSecret(secretName) {
    // Return from cache if available
    if (this.cache.has(secretName)) {
      return this.cache.get(secretName);
    }

    if (!this.client) {
      throw new Error('Key Vault client not initialized');
    }

    try {
      const secret = await this.client.getSecret(secretName);
      const value = secret.value;
      
      // Cache the secret value
      this.cache.set(secretName, value);
      
      return value;
    } catch (error) {
      console.error(`Failed to retrieve secret '${secretName}':`, error.message);
      throw error;
    }
  }

  /**
   * Get GitHub Personal Access Token
   */
  async getGitHubPAT() {
    // Try Key Vault first if configured
    if (this.client) {
      try {
        return await this.getSecret(this.secretNames.githubPat);
      } catch (error) {
        console.warn('Failed to get GitHub PAT from Key Vault, trying environment variable');
      }
    }
    
    // Fall back to environment variable
    const envPat = process.env.GITHUB_PAT || process.env.GITHUB_TOKEN;
    if (envPat) {
      console.log('Using GitHub PAT from environment variable');
      return envPat;
    }
    
    throw new Error('GitHub Personal Access Token not found in Key Vault or environment variables');
  }

  /**
   * Get Azure Storage Connection String
   */
  async getAzureStorageConnection() {
    try {
      return await this.getSecret(this.secretNames.azureStorage);
    } catch (error) {
      console.warn('Azure Storage connection string not found in Key Vault');
      return null;
    }
  }

  /**
   * Set a secret in Key Vault
   */
  async setSecret(secretName, secretValue) {
    if (!this.client) {
      throw new Error('Key Vault client not initialized');
    }

    try {
      await this.client.setSecret(secretName, secretValue);
      
      // Update cache
      this.cache.set(secretName, secretValue);
      
      console.log(`Secret '${secretName}' set successfully`);
      return true;
    } catch (error) {
      console.error(`Failed to set secret '${secretName}':`, error.message);
      throw error;
    }
  }

  /**
   * Clear the secret cache
   */
  clearCache() {
    this.cache.clear();
    console.log('Secret cache cleared');
  }

  /**
   * Check if Key Vault is configured
   */
  isConfigured() {
    return this.client !== null;
  }
}

// Export singleton instance
module.exports = new KeyVaultService();
