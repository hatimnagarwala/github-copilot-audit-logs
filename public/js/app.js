// API Base URL
const API_BASE = '/api';

// State
let currentPage = 1;
let currentFilters = {};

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

// Tab Navigation
function switchTab(tabName) {
    // Remove active class from all nav items and content sections
    document.querySelectorAll('.nav-item').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.content-section').forEach(section => section.classList.remove('active'));
    
    // Add active class to selected tab
    const navBtn = document.querySelector(`[data-tab="${tabName}"]`);
    const contentSection = document.getElementById(`${tabName}-content`);
    
    if (navBtn) navBtn.classList.add('active');
    if (contentSection) contentSection.classList.add('active');
    
    // Load data for the tab
    if (tabName === 'dashboard') {
        fetchStats();
        fetchSyncStatus();
        fetchSyncHistory(10);
    } else if (tabName === 'logs') {
        fetchLogs(1, currentFilters);
        loadFilterOptions();
    } else if (tabName === 'sync') {
        fetchSyncStatus();
        fetchSyncHistory(50);
    } else if (tabName === 'export') {
        fetchExportHistory();
        loadFilterOptions();
    } else if (tabName === 'settings') {
        loadSettings();
    }
}

// API Calls
async function fetchStats() {
    try {
        const response = await fetch(`${API_BASE}/logs/stats`);
        const data = await response.json();
        
        if (data.success) {
            document.getElementById('stat-total-logs').textContent = data.data.total_logs || 0;
            const orgsEl = document.getElementById('stat-unique-orgs');
            if (orgsEl) orgsEl.textContent = data.data.unique_orgs || 0;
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
            
            // Update dashboard
            const lastSyncEl = document.getElementById('last-sync-time');
            const syncActiveEl = document.getElementById('sync-active');
            
            if (lastSyncEl) {
                lastSyncEl.textContent = status.lastSyncTime ? formatDateFromISO(status.lastSyncTime) : 'Never';
            }
            
            if (syncActiveEl) {
                syncActiveEl.textContent = status.isSyncing ? 'Syncing...' : (status.cronJobActive ? 'Running' : 'Not Running');
            }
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
            const fullHistory = document.getElementById('full-sync-history');
            if (fullHistory) displaySyncHistory(data.data, 'full-sync-history');
        }
    } catch (error) {
        console.error('Failed to fetch sync history:', error);
    }
}

function displaySyncHistory(history, elementId) {
    const container = document.getElementById(elementId);
    if (!container) return;
    
    if (!history || history.length === 0) {
        container.innerHTML = '<p class="no-data">No sync history available</p>';
        return;
    }
    
    container.innerHTML = history.map(sync => `
        <div class="history-item">
            <div class="history-item-left">
                <div class="history-item-title">Sync #${sync.id}</div>
                <div class="history-item-subtitle">${formatDateFromISO(sync.sync_start)}</div>
            </div>
            <div class="history-item-right">
                <div class="history-item-value">${sync.logs_inserted || 0} logs</div>
                <div class="history-item-time"><span class="status-badge status-${sync.status}">${sync.status}</span></div>
            </div>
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
        tbody.innerHTML = '<tr><td colspan="6" class="no-data">No logs found</td></tr>';
        return;
    }
    
    tbody.innerHTML = logs.map(log => `
        <tr>
            <td>${formatDate(log.timestamp)}</td>
            <td><strong>${log.action || '-'}</strong></td>
            <td>${log.actor || '-'}</td>
            <td>${log.org || '-'}</td>
            <td>${log.repo || '-'}</td>
            <td><button class="btn-link" onclick="alert('Log ID: ${log.id}')">View</button></td>
        </tr>
    `).join('');
}

function updatePagination(pagination) {
    currentPage = pagination.page;
    
    document.getElementById('page-info').textContent = 
        `Page ${pagination.page} of ${pagination.totalPages}`;
    
    document.getElementById('prev-page-btn').disabled = pagination.page <= 1;
    document.getElementById('next-page-btn').disabled = pagination.page >= pagination.totalPages;
}

async function loadFilterOptions() {
    try {
        const [actionsRes, actorsRes, orgsRes] = await Promise.all([
            fetch(`${API_BASE}/logs/filters/actions`),
            fetch(`${API_BASE}/logs/filters/actors`),
            fetch(`${API_BASE}/logs/filters/orgs`)
        ]);
        
        const [actionsData, actorsData, orgsData] = await Promise.all([
            actionsRes.json(),
            actorsRes.json(),
            orgsRes.json()
        ]);
        
        if (actionsData.success) {
            populateSelect('action-filter', actionsData.data, 'action');
        }
        if (actorsData.success) {
            populateSelect('actor-filter', actorsData.data, 'actor');
        }
        if (orgsData.success) {
            populateSelect('org-filter', orgsData.data, 'org');
        }
    } catch (error) {
        console.error('Failed to load filter options:', error);
    }
}

function populateSelect(selectId, options, field) {
    const select = document.getElementById(selectId);
    if (!select) return;
    
    const currentValue = select.value;
    const defaultOption = select.querySelector('option[value=""]');
    
    select.innerHTML = '';
    if (defaultOption) select.appendChild(defaultOption);
    
    options.forEach(item => {
        const value = item[field];
        if (value) {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = value;
            select.appendChild(option);
        }
    });
    
    select.value = currentValue;
}

function applyFilters() {
    currentFilters = {
        action: document.getElementById('action-filter')?.value || '',
        actor: document.getElementById('actor-filter')?.value || '',
        org: document.getElementById('org-filter')?.value || '',
        startDate: document.getElementById('start-date')?.value || '',
        endDate: document.getElementById('end-date')?.value || ''
    };
    
    fetchLogs(1, currentFilters);
}

function clearFilters() {
    document.getElementById('action-filter').value = '';
    document.getElementById('actor-filter').value = '';
    document.getElementById('org-filter').value = '';
    document.getElementById('start-date').value = '';
    document.getElementById('end-date').value = '';
    
    currentFilters = {};
    fetchLogs(1, {});
}

// Sync Functions
async function triggerSync() {
    const btn = document.getElementById('trigger-sync-btn');
    btn.disabled = true;
    btn.textContent = 'Syncing...';
    
    try {
        const response = await fetch(`${API_BASE}/sync/trigger`, { method: 'POST' });
        const data = await response.json();
        
        if (data.success) {
            showNotification('Sync started successfully', 'success');
            setTimeout(() => {
                fetchSyncStatus();
                fetchSyncHistory();
                fetchStats();
            }, 2000);
        } else {
            showNotification(data.error || 'Sync failed', 'error');
        }
    } catch (error) {
        console.error('Failed to trigger sync:', error);
        showNotification('Failed to trigger sync', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" style="margin-right: 8px;">
                <path fill-rule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z"/>
            </svg>
            Sync Now
        `;
    }
}

async function startScheduledSync() {
    try {
        const response = await fetch(`${API_BASE}/sync/start`, { method: 'POST' });
        const data = await response.json();
        
        if (data.success) {
            showNotification('Scheduled sync enabled', 'success');
            fetchSyncStatus();
        } else {
            showNotification(data.error || 'Failed to enable sync', 'error');
        }
    } catch (error) {
        console.error('Failed to start scheduled sync:', error);
        showNotification('Failed to enable scheduled sync', 'error');
    }
}

async function stopScheduledSync() {
    try {
        const response = await fetch(`${API_BASE}/sync/stop`, { method: 'POST' });
        const data = await response.json();
        
        if (data.success) {
            showNotification('Scheduled sync disabled', 'success');
            fetchSyncStatus();
        } else {
            showNotification(data.error || 'Failed to disable sync', 'error');
        }
    } catch (error) {
        console.error('Failed to stop scheduled sync:', error);
        showNotification('Failed to disable scheduled sync', 'error');
    }
}

// Export Functions
async function exportLogs() {
    const startDate = document.getElementById('export-start-date')?.value;
    const endDate = document.getElementById('export-end-date')?.value;
    
    try {
        const params = new URLSearchParams();
        if (startDate) params.append('startDate', startDate);
        if (endDate) params.append('endDate', endDate);
        
        const response = await fetch(`${API_BASE}/export/csv?${params}`, { method: 'POST' });
        const data = await response.json();
        
        if (data.success) {
            showNotification(`Export created: ${data.data.filename}`, 'success');
            fetchExportHistory();
            
            // Download the file
            window.location.href = `/exports/${data.data.filename}`;
        } else {
            showNotification(data.error || 'Export failed', 'error');
        }
    } catch (error) {
        console.error('Failed to export logs:', error);
        showNotification('Failed to export logs', 'error');
    }
}

async function fetchExportHistory() {
    try {
        const response = await fetch(`${API_BASE}/export/history?limit=10`);
        const data = await response.json();
        
        if (data.success) {
            displayExportHistory(data.data);
        }
    } catch (error) {
        console.error('Failed to fetch export history:', error);
    }
}

function displayExportHistory(history) {
    const container = document.getElementById('export-history-list');
    if (!container) return;
    
    if (!history || history.length === 0) {
        container.innerHTML = '<p class="no-data">No export history available</p>';
        return;
    }
    
    container.innerHTML = history.map(exp => `
        <div class="history-item">
            <div class="history-item-left">
                <div class="history-item-title">${exp.filename}</div>
                <div class="history-item-subtitle">${formatDateFromISO(exp.created_at)}</div>
            </div>
            <div class="history-item-right">
                <div class="history-item-value">${exp.row_count} rows</div>
                <div class="history-item-time">${(exp.file_size / 1024).toFixed(2)} KB</div>
            </div>
        </div>
    `).join('');
}

// Settings Functions
async function loadSettings() {
    try {
        const response = await fetch(`${API_BASE}/settings`);
        const data = await response.json();
        
        if (data.success) {
            const settings = data.data;
            
            document.getElementById('enterprise-name').value = settings.enterpriseName || '';
            document.getElementById('sync-enabled').checked = settings.syncEnabled === true;
            document.getElementById('sync-interval').value = settings.syncInterval || '0 */6 * * *';
            
            // Update current config display
            document.getElementById('current-enterprise').textContent = settings.enterpriseName || 'Not set';
            document.getElementById('current-pat-status').textContent = settings.githubPatConfigured ? 'Configured' : 'Not configured';
            document.getElementById('current-sync-enabled').textContent = settings.syncEnabled ? 'Yes' : 'No';
            document.getElementById('current-sync-interval').textContent = settings.syncInterval || '-';
        }
    } catch (error) {
        console.error('Failed to load settings:', error);
    }
}

async function saveSettings(event) {
    event.preventDefault();
    
    const settings = {
        enterpriseName: document.getElementById('enterprise-name').value,
        githubPat: document.getElementById('github-pat').value,
        syncEnabled: document.getElementById('sync-enabled').checked,
        syncInterval: document.getElementById('sync-interval').value
    };
    
    try {
        const response = await fetch(`${API_BASE}/settings`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(settings)
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotification('Settings saved successfully. Restart may be required for some changes.', 'success');
            loadSettings();
        } else {
            showNotification(data.error || 'Failed to save settings', 'error');
        }
    } catch (error) {
        console.error('Failed to save settings:', error);
        showNotification('Failed to save settings', 'error');
    }
}

async function testConnection() {
    const btn = document.getElementById('test-connection-btn');
    btn.disabled = true;
    btn.textContent = 'Testing...';
    
    try {
        const response = await fetch(`${API_BASE}/settings/test-connection`, { method: 'POST' });
        const data = await response.json();
        
        if (data.success) {
            showNotification('Connection test successful!', 'success');
        } else {
            showNotification(data.error || 'Connection test failed', 'error');
        }
    } catch (error) {
        console.error('Connection test failed:', error);
        showNotification('Connection test failed', 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Test Connection';
    }
}

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
    // Tab navigation
    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const tab = e.currentTarget.dataset.tab;
            switchTab(tab);
        });
    });
    
    // Filters
    const applyBtn = document.getElementById('apply-filters-btn');
    if (applyBtn) applyBtn.addEventListener('click', applyFilters);
    
    const clearBtn = document.getElementById('clear-filters-btn');
    if (clearBtn) clearBtn.addEventListener('click', clearFilters);
    
    // Pagination
    const prevBtn = document.getElementById('prev-page-btn');
    if (prevBtn) prevBtn.addEventListener('click', () => fetchLogs(currentPage - 1, currentFilters));
    
    const nextBtn = document.getElementById('next-page-btn');
    if (nextBtn) nextBtn.addEventListener('click', () => fetchLogs(currentPage + 1, currentFilters));
    
    // Sync
    const triggerSyncBtn = document.getElementById('trigger-sync-btn');
    if (triggerSyncBtn) triggerSyncBtn.addEventListener('click', triggerSync);
    
    const startSchedulerBtn = document.getElementById('start-scheduler-btn');
    if (startSchedulerBtn) startSchedulerBtn.addEventListener('click', startScheduledSync);
    
    const stopSchedulerBtn = document.getElementById('stop-scheduler-btn');
    if (stopSchedulerBtn) stopSchedulerBtn.addEventListener('click', stopScheduledSync);
    
    // Export
    const exportBtn = document.getElementById('export-csv-btn');
    if (exportBtn) exportBtn.addEventListener('click', exportLogs);
    
    // Settings
    const settingsForm = document.getElementById('settings-form');
    if (settingsForm) settingsForm.addEventListener('submit', saveSettings);
    
    const testConnBtn = document.getElementById('test-connection-btn');
    if (testConnBtn) testConnBtn.addEventListener('click', testConnection);
    
    // Load initial data
    switchTab('dashboard');
});
