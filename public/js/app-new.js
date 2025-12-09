// API Base URL
const API_BASE = '/api';

// State
let currentPage = 1;
let currentFilters = {};
let logsData = [];

// Utility Functions
function showNotification(message, type = 'info') {
    const notification = document.getElementById('notification');
    notification.textContent = message;
    notification.className = `notification show ${type}`;
    
    setTimeout(() => {
        notification.classList.remove('show');
    }, 5000);
}

function formatDate(timestamp) {
    const date = new Date(parseInt(timestamp));
    return date.toLocaleString();
}

function formatDateFromISO(isoString) {
    const date = new Date(isoString);
    return date.toLocaleString();
}

// API Calls
async function fetchStats() {
    try {
        const response = await fetch(`${API_BASE}/logs/stats`);
        const data = await response.json();
        
        if (data.success) {
            document.getElementById('stat-total-logs').textContent = data.data.total_logs || 0;
            document.getElementById('stat-unique-actions').textContent = data.data.unique_actions || 0;
            document.getElementById('stat-unique-actors').textContent = data.data.unique_actors || 0;
            document.getElementById('stat-unique-orgs').textContent = data.data.unique_orgs || 0;
        }
    } catch (error) {
        console.error('Failed to fetch stats:', error);
    }
}

async function fetchSyncStatus() {
    try {
        const response = await fetch(`${API_BASE}/sync/status`);
        const data = await response.json();
        
        if (data.success) {
            const status = data.data;
            
            // Update header status badge
            const statusBadge = document.getElementById('sync-status');
            if (status.isSyncing) {
                statusBadge.textContent = 'Syncing...';
                statusBadge.className = 'status-badge syncing';
            } else {
                statusBadge.textContent = 'Ready';
                statusBadge.className = 'status-badge';
            }
            
            // Update dashboard
            document.getElementById('last-sync-time').textContent = 
                status.lastSyncTime ? formatDateFromISO(status.lastSyncTime) : 'Never';
            document.getElementById('sync-active').textContent = 
                status.cronJobActive ? 'Yes' : 'No';
            document.getElementById('rate-limit').textContent = 
                status.rateLimit.remaining || '-';
        }
    } catch (error) {
        console.error('Failed to fetch sync status:', error);
    }
}

async function fetchSyncHistory(limit = 10) {
    try {
        const response = await fetch(`${API_BASE}/sync/history?limit=${limit}`);
        const data = await response.json();
        
        if (data.success) {
            displaySyncHistory(data.data, 'sync-history-list');
            displaySyncHistory(data.data, 'full-sync-history');
        }
    } catch (error) {
        console.error('Failed to fetch sync history:', error);
    }
}

function displaySyncHistory(history, elementId) {
    const container = document.getElementById(elementId);
    
    if (!history || history.length === 0) {
        container.innerHTML = '<p class="loading">No sync history available</p>';
        return;
    }
    
    container.innerHTML = history.map(sync => `
        <div class="history-item">
            <p><strong>Sync ID:</strong> ${sync.id}</p>
            <p><strong>Started:</strong> ${formatDateFromISO(sync.sync_start)}</p>
            <p><strong>Status:</strong> <span class="status ${sync.status}">${sync.status}</span></p>
            <p><strong>Logs Fetched:</strong> ${sync.logs_fetched || 0} | <strong>Inserted:</strong> ${sync.logs_inserted || 0}</p>
            ${sync.error_message ? `<p><strong>Error:</strong> ${sync.error_message}</p>` : ''}
        </div>
    `).join('');
}

async function fetchLogs(page = 1, filters = {}) {
    try {
        const params = new URLSearchParams({
            page,
            pageSize: 50,
            ...filters
        });
        
        const response = await fetch(`${API_BASE}/logs?${params}`);
        const data = await response.json();
        
        if (data.success) {
            logsData = data.data;
            displayLogs(data.data);
            updatePagination(data.pagination);
        }
    } catch (error) {
        console.error('Failed to fetch logs:', error);
        showNotification('Failed to fetch logs', 'error');
    }
}

function displayLogs(logs) {
    const tbody = document.getElementById('logs-tbody');
    
    if (!logs || logs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="loading">No logs found</td></tr>';
        return;
    }
    
    tbody.innerHTML = logs.map(log => `
        <tr>
            <td>${formatDate(log.timestamp)}</td>
            <td><strong>${log.action}</strong></td>
            <td>${log.actor || '-'}</td>
            <td>${log.org || '-'}</td>
            <td>${log.repo || '-'}</td>
            <td>
                <button class="btn btn-primary" onclick="viewLogDetails(${log.id})">View</button>
            </td>
        </tr>
    `).join('');
}

function updatePagination(pagination) {
    currentPage = pagination.page;
    
    document.getElementById('page-info').textContent = 
        `Page ${pagination.page} of ${pagination.totalPages} (${pagination.total} total)`;
    
    document.getElementById('prev-page-btn').disabled = pagination.page <= 1;
    document.getElementById('next-page-btn').disabled = pagination.page >= pagination.totalPages;
}

async function viewLogDetails(logId) {
    try {
        const response = await fetch(`${API_BASE}/logs/${logId}`);
        const data = await response.json();
        
        if (data.success) {
            const modal = document.getElementById('log-detail-modal');
            const content = document.getElementById('log-detail-json');
            content.textContent = JSON.stringify(data.data.raw_json, null, 2);
            modal.classList.add('active');
        }
    } catch (error) {
        console.error('Failed to fetch log details:', error);
        showNotification('Failed to load log details', 'error');
    }
}

async function loadFilterOptions() {
    try {
        // Load actions
        const actionsResponse = await fetch(`${API_BASE}/logs/filters/actions`);
        const actionsData = await actionsResponse.json();
        if (actionsData.success) {
            populateSelect('action-filter', actionsData.data, 'action');
            populateSelect('export-action-filter', actionsData.data, 'action');
        }
        
        // Load actors
        const actorsResponse = await fetch(`${API_BASE}/logs/filters/actors`);
        const actorsData = await actorsResponse.json();
        if (actorsData.success) {
            populateSelect('actor-filter', actorsData.data, 'actor');
        }
        
        // Load orgs
        const orgsResponse = await fetch(`${API_BASE}/logs/filters/orgs`);
        const orgsData = await orgsResponse.json();
        if (orgsData.success) {
            populateSelect('org-filter', orgsData.data, 'org');
            populateSelect('export-org-filter', orgsData.data, 'org');
        }
    } catch (error) {
        console.error('Failed to load filter options:', error);
    }
}

function populateSelect(selectId, data, key) {
    const select = document.getElementById(selectId);
    const currentValue = select.value;
    
    // Keep the "All" option
    const options = data.map(item => 
        `<option value="${item[key]}">${item[key]}</option>`
    ).join('');
    
    select.innerHTML = select.querySelector('option').outerHTML + options;
    select.value = currentValue;
}

async function triggerManualSync() {
    const btn = document.getElementById('manual-sync-btn');
    btn.disabled = true;
    btn.textContent = 'Syncing...';
    
    try {
        const response = await fetch(`${API_BASE}/sync/trigger`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotification(`Sync completed: ${data.data.logsInserted} new logs inserted`, 'success');
            await refreshData();
        } else {
            showNotification(`Sync failed: ${data.error}`, 'error');
        }
    } catch (error) {
        console.error('Sync failed:', error);
        showNotification('Sync failed: ' + error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<span class="icon">⚡</span> Run Manual Sync';
    }
}

async function exportToCSV() {
    const btn = document.getElementById('export-csv-btn');
    btn.disabled = true;
    btn.textContent = 'Exporting...';
    
    try {
        const filters = {};
        
        const startDate = document.getElementById('export-start-date').value;
        const endDate = document.getElementById('export-end-date').value;
        const action = document.getElementById('export-action-filter').value;
        const org = document.getElementById('export-org-filter').value;
        
        if (startDate) filters.startDate = startDate;
        if (endDate) filters.endDate = endDate;
        if (action) filters.action = action;
        if (org) filters.org = org;
        
        const params = new URLSearchParams(filters);
        const response = await fetch(`${API_BASE}/export/csv?${params}`);
        
        if (response.ok) {
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.csv`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            
            showNotification('CSV exported successfully', 'success');
            await loadExportHistory();
        } else {
            showNotification('Export failed', 'error');
        }
    } catch (error) {
        console.error('Export failed:', error);
        showNotification('Export failed: ' + error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<span class="icon">📥</span> Export to CSV';
    }
}

async function loadExportHistory() {
    try {
        const response = await fetch(`${API_BASE}/export/history?limit=10`);
        const data = await response.json();
        
        if (data.success) {
            displayExportHistory(data.data);
        }
    } catch (error) {
        console.error('Failed to load export history:', error);
    }
}

function displayExportHistory(history) {
    const container = document.getElementById('export-history-list');
    
    if (!history || history.length === 0) {
        container.innerHTML = '<p class="loading">No export history available</p>';
        return;
    }
    
    container.innerHTML = history.map(exp => `
        <div class="history-item">
            <p><strong>Export Time:</strong> ${formatDateFromISO(exp.export_time)}</p>
            <p><strong>Destination:</strong> ${exp.destination}</p>
            <p><strong>Records:</strong> ${exp.record_count}</p>
            <p><strong>Status:</strong> <span class="status ${exp.status}">${exp.status}</span></p>
            ${exp.file_path ? `<p><strong>File:</strong> ${exp.file_path}</p>` : ''}
        </div>
    `).join('');
}

async function loadSettings() {
    try {
        const response = await fetch(`${API_BASE}/settings`);
        const data = await response.json();
        
        if (data.success) {
            const settings = data.data;
            
            // Update form
            document.getElementById('enterprise-name').value = settings.enterpriseName || '';
            document.getElementById('sync-enabled').checked = settings.syncEnabled;
            document.getElementById('sync-interval').value = settings.syncInterval || '';
            
            // Update current settings display
            document.getElementById('current-enterprise').textContent = settings.enterpriseName || 'Not set';
            document.getElementById('current-pat-status').textContent = settings.githubPatConfigured ? 'Configured ✓' : 'Not configured';
            document.getElementById('current-sync-enabled').textContent = settings.syncEnabled ? 'Yes' : 'No';
            document.getElementById('current-sync-interval').textContent = settings.syncInterval || '-';
            document.getElementById('current-keyvault-status').textContent = settings.keyVaultConfigured ? 'Configured ✓' : 'Not configured';
        }
    } catch (error) {
        console.error('Failed to load settings:', error);
    }
}

async function saveSettings(formData) {
    const btn = document.querySelector('#settings-form button[type="submit"]');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Saving...';
    
    try {
        const response = await fetch(`${API_BASE}/settings`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(formData)
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotification('Settings saved successfully! Restart application for changes to take effect.', 'success');
            await loadSettings();
            
            // Clear PAT field after saving
            document.getElementById('github-pat').value = '';
        } else {
            showNotification(`Failed to save settings: ${data.error}`, 'error');
        }
    } catch (error) {
        console.error('Failed to save settings:', error);
        showNotification('Failed to save settings: ' + error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

async function testConnection() {
    const btn = document.getElementById('test-connection-btn');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Testing...';
    
    try {
        const response = await fetch(`${API_BASE}/settings/test-connection`, {
            method: 'POST'
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotification(`Connection successful! Rate limit: ${data.data.rateLimit.remaining}`, 'success');
        } else {
            showNotification(`Connection failed: ${data.error}`, 'error');
        }
    } catch (error) {
        console.error('Connection test failed:', error);
        showNotification('Connection test failed: ' + error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

async function refreshData() {
    await Promise.all([
        fetchStats(),
        fetchSyncStatus(),
        fetchSyncHistory(),
        fetchLogs(currentPage, currentFilters),
        loadFilterOptions()
    ]);
}

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
    // Tab navigation
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tabName = btn.dataset.tab;
            
            // Update active tab button
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            // Update active tab content
            document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
            document.getElementById(`${tabName}-tab`).classList.add('active');
        });
    });
    
    // Refresh button
    document.getElementById('refresh-btn').addEventListener('click', refreshData);
    
    // Manual sync button
    document.getElementById('manual-sync-btn').addEventListener('click', triggerManualSync);
    document.getElementById('trigger-sync-btn').addEventListener('click', triggerManualSync);
    
    // Filter buttons
    document.getElementById('apply-filters-btn').addEventListener('click', () => {
        currentFilters = {
            search: document.getElementById('search-input').value,
            action: document.getElementById('action-filter').value,
            actor: document.getElementById('actor-filter').value,
            org: document.getElementById('org-filter').value,
            startDate: document.getElementById('start-date').value,
            endDate: document.getElementById('end-date').value
        };
        
        // Remove empty filters
        Object.keys(currentFilters).forEach(key => {
            if (!currentFilters[key]) delete currentFilters[key];
        });
        
        fetchLogs(1, currentFilters);
    });
    
    document.getElementById('clear-filters-btn').addEventListener('click', () => {
        document.getElementById('search-input').value = '';
        document.getElementById('action-filter').value = '';
        document.getElementById('actor-filter').value = '';
        document.getElementById('org-filter').value = '';
        document.getElementById('start-date').value = '';
        document.getElementById('end-date').value = '';
        currentFilters = {};
        fetchLogs(1, {});
    });
    
    // Pagination
    document.getElementById('prev-page-btn').addEventListener('click', () => {
        if (currentPage > 1) {
            fetchLogs(currentPage - 1, currentFilters);
        }
    });
    
    document.getElementById('next-page-btn').addEventListener('click', () => {
        fetchLogs(currentPage + 1, currentFilters);
    });
    
    // Export button
    document.getElementById('export-csv-btn').addEventListener('click', exportToCSV);
    
    // Settings form
    document.getElementById('settings-form').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const formData = {
            enterpriseName: document.getElementById('enterprise-name').value,
            githubPat: document.getElementById('github-pat').value,
            syncEnabled: document.getElementById('sync-enabled').checked,
            syncInterval: document.getElementById('sync-interval').value
        };
        
        saveSettings(formData);
    });
    
    document.getElementById('test-connection-btn').addEventListener('click', testConnection);
    
    // Modal close
    document.querySelector('.modal-close').addEventListener('click', () => {
        document.getElementById('log-detail-modal').classList.remove('active');
    });
    
    window.addEventListener('click', (e) => {
        const modal = document.getElementById('log-detail-modal');
        if (e.target === modal) {
            modal.classList.remove('active');
        }
    });
    
    // Scheduler buttons
    document.getElementById('start-scheduler-btn').addEventListener('click', async () => {
        try {
            const response = await fetch(`${API_BASE}/sync/start-scheduler`, {
                method: 'POST'
            });
            const data = await response.json();
            if (data.success) {
                showNotification('Scheduler started', 'success');
                await fetchSyncStatus();
            }
        } catch (error) {
            showNotification('Failed to start scheduler', 'error');
        }
    });
    
    document.getElementById('stop-scheduler-btn').addEventListener('click', async () => {
        try {
    loadSettings();
            const response = await fetch(`${API_BASE}/sync/stop-scheduler`, {
                method: 'POST'
            });
            const data = await response.json();
            if (data.success) {
                showNotification('Scheduler stopped', 'success');
                await fetchSyncStatus();
            }
        } catch (error) {
            showNotification('Failed to stop scheduler', 'error');
        }
    });
    
    // Initial load
    refreshData();
    loadExportHistory();
    
    // Auto-refresh sync status every 30 seconds
    setInterval(fetchSyncStatus, 30000);
});

// Make viewLogDetails global
window.viewLogDetails = viewLogDetails;
