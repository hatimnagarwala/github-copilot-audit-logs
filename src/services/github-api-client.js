const axios = require('axios');
const keyVaultService = require('./keyvault-service');

/**
 * GitHub Enterprise API Client
 */
class GitHubApiClient {
  constructor() {
    this.baseUrl = process.env.GITHUB_BASE_URL || 'https://api.github.com';
    this.enterpriseName = process.env.GITHUB_ENTERPRISE_NAME;
    this.apiVersion = process.env.GITHUB_API_VERSION || '2022-11-28';
    this.accessToken = null;
    this.rateLimitRemaining = null;
    this.rateLimitReset = null;
  }

  /**
   * Initialize the client by fetching the access token from Key Vault
   */
  async initialize() {
    try {
      this.accessToken = await keyVaultService.getGitHubPAT();
      console.log('GitHub API client initialized with access token from Key Vault');
      return true;
    } catch (error) {
      console.error('Failed to initialize GitHub API client:', error.message);
      throw new Error('Cannot initialize GitHub API client without access token');
    }
  }

  /**
   * Get audit logs for the enterprise
   */
  async getAuditLogs(options = {}) {
    if (!this.accessToken) {
      await this.initialize();
    }

    if (!this.enterpriseName) {
      throw new Error('GITHUB_ENTERPRISE_NAME not configured');
    }

    const {
      phrase = '',
      include = 'all', // 'web', 'git', or 'all'
      after = null,
      before = null,
      order = 'desc',
      page = null,
      perPage = 100
    } = options;

    const url = `${this.baseUrl}/enterprises/${this.enterpriseName}/audit-log`;
    
    const params = {
      include,
      order,
      per_page: perPage
    };

    if (phrase) params.phrase = phrase;
    if (after) params.after = after;
    if (before) params.before = before;
    if (page) params.page = page;

    try {
      const response = await axios.get(url, {
        headers: {
          'Accept': 'application/vnd.github+json',
          'Authorization': `Bearer ${this.accessToken}`,
          'X-GitHub-Api-Version': this.apiVersion
        },
        params
      });

      // Update rate limit information
      this.rateLimitRemaining = response.headers['x-ratelimit-remaining'];
      this.rateLimitReset = response.headers['x-ratelimit-reset'];

      // Parse Link header for pagination
      const linkHeader = response.headers['link'];
      const pagination = this.parseLinkHeader(linkHeader);

      return {
        logs: response.data,
        pagination,
        rateLimit: {
          remaining: this.rateLimitRemaining,
          reset: this.rateLimitReset
        }
      };
    } catch (error) {
      this.handleApiError(error);
    }
  }

  /**
   * Fetch all audit logs using pagination
   */
  async fetchAllAuditLogs(options = {}, onProgress = null) {
    const allLogs = [];
    let after = null;
    let pageCount = 0;
    const maxPages = options.maxPages || Infinity;

    while (pageCount < maxPages) {
      const response = await this.getAuditLogs({
        ...options,
        after,
        perPage: 100
      });

      allLogs.push(...response.logs);
      pageCount++;

      if (onProgress) {
        onProgress({
          page: pageCount,
          logsCount: allLogs.length,
          rateLimit: response.rateLimit
        });
      }

      // Check if there's a next page
      if (response.pagination && response.pagination.next) {
        after = response.pagination.next;
        
        // Check rate limit and wait if necessary
        if (response.rateLimit.remaining < 10) {
          const resetTime = new Date(response.rateLimit.reset * 1000);
          const waitTime = resetTime - new Date();
          
          if (waitTime > 0) {
            console.log(`Rate limit low. Waiting ${Math.ceil(waitTime / 1000)} seconds...`);
            await this.sleep(waitTime);
          }
        }
      } else {
        // No more pages
        break;
      }

      // Small delay between requests to be respectful
      await this.sleep(100);
    }

    return allLogs;
  }

  /**
   * Parse GitHub Link header for pagination
   */
  parseLinkHeader(linkHeader) {
    if (!linkHeader) return null;

    const links = {};
    const parts = linkHeader.split(',');

    for (const part of parts) {
      const match = part.match(/<([^>]+)>;\s*rel="([^"]+)"/);
      if (match) {
        const url = new URL(match[1]);
        const rel = match[2];
        
        // Extract the 'after' or 'before' cursor from URL
        const after = url.searchParams.get('after');
        const before = url.searchParams.get('before');
        
        if (rel === 'next' && after) {
          links.next = after;
        } else if (rel === 'prev' && before) {
          links.prev = before;
        }
      }
    }

    return Object.keys(links).length > 0 ? links : null;
  }

  /**
   * Handle API errors
   */
  handleApiError(error) {
    if (error.response) {
      const status = error.response.status;
      const message = error.response.data?.message || error.message;

      switch (status) {
        case 401:
          throw new Error('Unauthorized: Invalid or expired GitHub access token');
        case 403:
          if (error.response.headers['x-ratelimit-remaining'] === '0') {
            const resetTime = new Date(error.response.headers['x-ratelimit-reset'] * 1000);
            throw new Error(`Rate limit exceeded. Resets at ${resetTime.toISOString()}`);
          }
          throw new Error(`Forbidden: ${message}`);
        case 404:
          throw new Error('Enterprise not found. Check GITHUB_ENTERPRISE_NAME configuration');
        default:
          throw new Error(`GitHub API error (${status}): ${message}`);
      }
    } else if (error.request) {
      throw new Error('Network error: Unable to reach GitHub API');
    } else {
      throw error;
    }
  }

  /**
   * Get current rate limit status
   */
  getRateLimitStatus() {
    return {
      remaining: this.rateLimitRemaining,
      reset: this.rateLimitReset ? new Date(this.rateLimitReset * 1000) : null
    };
  }

  /**
   * Sleep utility
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = GitHubApiClient;
