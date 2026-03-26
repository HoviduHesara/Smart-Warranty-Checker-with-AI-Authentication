/**
 * Smart Warranty Checker - Core Application Logic
 * Uses SmartDB (sql.js SQLite) for all data persistence.
 * SmartDB must be initialised before App.init() is called.
 */

const App = {
    // ── State ──────────────────────────────────────────────────────
    currentUser: null,
    settings: {
        reminderDays: 30,
        emailNotifications: true,
        darkMode: false
    },

    // ── Initialisation ─────────────────────────────────────────────
    /**
     * Call this after SmartDB.init() has resolved.
     * Restores the logged-in user from sessionStorage (lightweight
     * session token — only the user-id is stored, full data comes from DB).
     */
    init: function () {
        this._restoreSession();
        this._loadSettings();
        this.checkAuth();
        this.renderGlobalUI();
        this.checkReminders();
    },

    _restoreSession: function () {
        const uid = sessionStorage.getItem('swc_uid');
        if (uid) {
            this.currentUser = SmartDB.getUserById(Number(uid));
        }
    },

    _loadSettings: function () {
        if (!this.currentUser) return;
        const s = SmartDB.getSettings(this.currentUser.id);
        this.settings = {
            reminderDays:       s.reminder_days,
            emailNotifications: !!s.email_notifications,
            darkMode:           !!s.dark_mode
        };
    },

    // ── Authentication ─────────────────────────────────────────────
    checkAuth: function () {
        // Works for both file:// and http:// protocols
        const path      = window.location.pathname;
        const filename  = path.split('/').pop() || '';   // '' when served from root

        const authFiles = ['index.html', 'register.html', ''];
        const isAuthPage = authFiles.some(f => filename === f) ||
                           filename === 'index.html' ||
                           filename === 'register.html';

        if (!this.currentUser && !isAuthPage) {
            window.location.replace('index.html');
        } else if (this.currentUser && isAuthPage) {
            window.location.replace('dashboard.html');
        }
    },

    /** Helper to get user's initials (up to 2 chars). */
    getUserInitials: function () {
        if (!this.currentUser) return '??';
        const parts = this.currentUser.name.trim().split(/\s+/);
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    },

    login: function (email, password) {
        const user = SmartDB.authenticate(email, password);
        if (user) {
            this.currentUser = user;
            sessionStorage.setItem('swc_uid', user.id);
            this._loadSettings();
            this.showToast('Login successful! Welcome back, ' + user.name + '.', 'success');
            setTimeout(() => window.location.href = 'dashboard.html', 1000);
            return true;
        } else {
            this.showToast('Invalid email or password.', 'error');
            return false;
        }
    },

    register: async function (name, email, password) {
        const result = await SmartDB.createUser(name, email, password);
        if (result.success) {
            this.showToast('Account created! Please sign in.', 'success');
            setTimeout(() => window.location.href = 'index.html', 1500);
            return true;
        } else {
            this.showToast(result.error, 'error');
            return false;
        }
    },

    updateProfile: async function (updates) {
        if (!this.currentUser) return null;
        const updated = await SmartDB.updateUser(this.currentUser.id, updates);
        if (updated) {
            this.currentUser = updated;
            this.renderGlobalUI();
            this.showToast('Profile updated successfully!', 'success');
            return updated;
        }
        return null;
    },

    logout: function () {
        this.currentUser = null;
        sessionStorage.removeItem('swc_uid');
        sessionStorage.removeItem('notified_expiry');
        sessionStorage.removeItem('swc_chat_history');
        window.location.href = 'index.html';
    },

    // ── Device Management ──────────────────────────────────────────
    addDevice: async function (deviceData) {
        if (!this.currentUser) return null;

        const expiryDate = deviceData.expiryDate;
        // Map frontend camelCase → snake_case DB columns
        const row = {
            user_id:             this.currentUser.id,
            name:                deviceData.name,
            brand:               deviceData.brand        ?? null,
            category:            deviceData.category     ?? null,
            model:               deviceData.model        ?? null,
            serial_number:       deviceData.serialNumber ?? null,
            purchase_date:       deviceData.purchaseDate ?? null,
            expiry_date:         expiryDate,
            purchase_price:      deviceData.purchasePrice ? Number(deviceData.purchasePrice) : null,
            retailer:            deviceData.retailer     ?? null,
            notes:               deviceData.notes        ?? null,
            status:              this.calculateWarrantyStatus(expiryDate),
            authenticity_score:  deviceData.authenticityScore  ?? null,
            verification_status: deviceData.verificationStatus ?? 'Pending',
            device_image:        deviceData.deviceImage        ?? null,
            receipt_image:       deviceData.receiptImage       ?? null
        };

        const device = await SmartDB.addDevice(row);
        this.showToast('Device added successfully!', 'success');
        return device;
    },

    updateDevice: async function (id, updates) {
        // Convert camelCase keys if needed
        const mapped = {};
        const keyMap = {
            name:               'name',
            brand:              'brand',
            category:           'category',
            model:              'model',
            retailer:           'retailer',
            notes:              'notes',
            serialNumber:       'serial_number',
            purchaseDate:       'purchase_date',
            expiryDate:         'expiry_date',
            purchasePrice:      'purchase_price',
            authenticityScore:  'authenticity_score',
            verificationStatus: 'verification_status',
            deviceImage:        'device_image',
            receiptImage:       'receipt_image'
        };
        for (const [k, v] of Object.entries(updates)) {
            mapped[keyMap[k] ?? k] = v;
        }
        if (mapped.expiry_date) {
            mapped.status = this.calculateWarrantyStatus(mapped.expiry_date);
        }
        await SmartDB.updateDevice(id, mapped);
        this.showToast('Device updated.', 'success');
    },

    deleteDevice: async function (id) {
        await SmartDB.deleteDevice(id);
        this.showToast('Device removed.', 'info');
    },

    getDevices: function () {
        if (!this.currentUser) return [];
        return SmartDB.getDevices(this.currentUser.id);
    },

    // ── Logic Helpers ──────────────────────────────────────────────
    calculateWarrantyStatus: function (expiryDateStr) {
        if (!expiryDateStr) return 'Unknown';
        const today    = new Date(); today.setHours(0,0,0,0);
        const expiry   = new Date(expiryDateStr);
        const diffDays = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));

        if (diffDays < 0)                            return 'Expired';
        if (diffDays <= this.settings.reminderDays)  return 'Expiring Soon';
        return 'Active';
    },

    checkReminders: function () {
        if (!this.currentUser) return;
        const myDevices = this.getDevices();
        let expiringCount = 0;

        myDevices.forEach(d => {
            const currentStatus = this.calculateWarrantyStatus(d.expiry_date);
            if (d.status !== currentStatus) {
                // Fire-and-forget async update
                SmartDB.updateDevice(d.id, { status: currentStatus });
            }
            if (currentStatus === 'Expiring Soon') expiringCount++;
        });

        if (expiringCount > 0 && !sessionStorage.getItem('notified_expiry')) {
            this.showToast(`⚠ ${expiringCount} device(s) expiring soon!`, 'warning');
            sessionStorage.setItem('notified_expiry', 'true');
        }
    },

    // ── Settings ───────────────────────────────────────────────────
    saveSettings: async function (newSettings) {
        if (!this.currentUser) return;
        this.settings = { ...this.settings, ...newSettings };
        await SmartDB.saveSettings(this.currentUser.id, {
            reminder_days:       this.settings.reminderDays,
            email_notifications: this.settings.emailNotifications ? 1 : 0,
            dark_mode:           this.settings.darkMode ? 1 : 0
        });
        this.showToast('Settings saved.', 'success');
        this.checkReminders();
    },

    exportData: function (format = 'json') {
        if (!this.currentUser) return;
        const devices = this.getDevices();
        if (devices.length === 0 && format !== 'json') {
            this.showToast('No devices found to export.', 'warning');
            return;
        }

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename  = `smart_warranty_export_${timestamp}`;

        switch (format) {
            case 'json':
                this._exportJSON(filename);
                break;
            case 'xlsx':
                this._exportExcel(filename, devices);
                break;
            case 'pdf':
                this._exportPDF(filename, devices);
                break;
            case 'word':
                this._exportWord(filename, devices);
                break;
            default:
                this.showToast('Unsupported export format.', 'error');
        }
    },

    _exportJSON: function (filename) {
        const payload = {
            exported_at: new Date().toISOString(),
            user:     { name: this.currentUser.name, email: this.currentUser.email },
            settings: this.settings,
            devices:  this.getDevices()
        };
        const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload, null, 2));
        this._downloadFile(dataStr, `${filename}.json`);
    },

    _exportExcel: function (filename, devices) {
        try {
            const data = devices.map(d => ({
                'Device Name': d.name,
                'Brand': d.brand || '-',
                'Model': d.model || '-',
                'Category': d.category || '-',
                'Serial Number': d.serial_number || '-',
                'Purchase Date': d.purchase_date || '-',
                'Expiry Date': d.expiry_date,
                'Status': d.status,
                'Price (RM)': d.purchase_price || 0,
                'Retailer': d.retailer || '-',
                'AI Score (%)': d.authenticity_score || '-',
                'Notes': d.notes || '-'
            }));

            const ws = XLSX.utils.json_to_sheet(data);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "WarrantyRecords");
            XLSX.writeFile(wb, `${filename}.xlsx`);
            this.showToast('Excel export successful!', 'success');
        } catch (e) {
            console.error('Excel Export Error:', e);
            this.showToast('Failed to export Excel.', 'error');
        }
    },

    _exportPDF: function (filename, devices) {
        try {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF('l', 'mm', 'a4'); // landscape
            
            // Header
            doc.setFontSize(22);
            doc.setTextColor(59, 130, 246); // Primary Blue
            doc.text("Smart Warranty Records", 14, 20);
            
            doc.setFontSize(10);
            doc.setTextColor(100);
            doc.text(`User: ${this.currentUser.name} (${this.currentUser.email})`, 14, 30);
            doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 35);

            const tableData = devices.map(d => [
                d.name,
                d.brand || '-',
                d.category || '-',
                d.serial_number || '-',
                d.purchase_date || '-',
                d.expiry_date,
                d.status,
                d.purchase_price ? `RM ${d.purchase_price}` : '-'
            ]);

            doc.autoTable({
                startY: 45,
                head: [['Device', 'Brand', 'Category', 'Serial #', 'Purchased', 'Expires', 'Status', 'Price']],
                body: tableData,
                theme: 'striped',
                headStyles: { fillColor: [59, 130, 246] },
                alternateRowStyles: { fillColor: [241, 245, 249] },
                margin: { top: 45 }
            });

            doc.save(`${filename}.pdf`);
            this.showToast('PDF export successful!', 'success');
        } catch (e) {
            console.error('PDF Export Error:', e);
            this.showToast('Failed to export PDF.', 'error');
        }
    },

    _exportWord: function (filename, devices) {
        try {
            let html = `
                <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
                <head><meta charset='utf-8'><title>Warranty Report</title></head>
                <body>
                    <h1 style="color: #3b82f6; font-family: sans-serif;">Smart Warranty Inventory Report</h1>
                    <p style="font-family: sans-serif;"><b>User:</b> ${this.currentUser.name} (${this.currentUser.email})<br>
                    <b>Generated:</b> ${new Date().toLocaleString()}</p>
                    <table border="1" cellpadding="8" style="border-collapse: collapse; font-family: sans-serif; width:100%;">
                        <tr style="background-color: #3b82f6; color: white;">
                            <th>Device Name</th><th>Brand</th><th>Category</th><th>Serial Number</th><th>Purchase Date</th><th>Expiry Date</th><th>Status</th><th>Price</th>
                        </tr>
                        ${devices.map(d => `
                            <tr>
                                <td>${d.name}</td>
                                <td>${d.brand || '-'}</td>
                                <td>${d.category || '-'}</td>
                                <td>${d.serial_number || '-'}</td>
                                <td>${d.purchase_date || '-'}</td>
                                <td>${d.expiry_date}</td>
                                <td>${d.status}</td>
                                <td>${d.purchase_price ? 'RM ' + d.purchase_price : '-'}</td>
                            </tr>
                        `).join('')}
                    </table>
                    <p style="font-size: 10px; color: #666; font-family: sans-serif; margin-top: 20px;">Generated by Smart Warranty Checker with AI</p>
                </body>
                </html>
            `;
            
            const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
            const url  = URL.createObjectURL(blob);
            this._downloadFile(url, `${filename}.doc`);
            URL.revokeObjectURL(url);
            this.showToast('Word export successful!', 'success');
        } catch (e) {
            console.error('Word Export Error:', e);
            this.showToast('Failed to export Word.', 'error');
        }
    },

    _downloadFile: function (url, filename) {
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (filename.includes('.json')) {
            this.showToast('JSON Backup exported!', 'success');
        }
    },

    // ── UI Utilities ───────────────────────────────────────────────
    showToast: function (message, type = 'info') {
        const container = document.getElementById('toast-container') ||
                          this._createToastContainer();

        const colorMap = {
            success: '#22c55e',
            error:   '#ef4444',
            warning: '#f59e0b',
            info:    '#3b82f6'
        };
        const iconMap = {
            success: 'fa-circle-check',
            error:   'fa-circle-xmark',
            warning: 'fa-triangle-exclamation',
            info:    'fa-circle-info'
        };

        const toast = document.createElement('div');
        toast.style.cssText = `
            display:flex;align-items:center;gap:10px;padding:12px 18px;
            border-radius:12px;background:rgba(15,23,42,0.94);
            backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,0.12);
            box-shadow:0 8px 32px rgba(0,0,0,0.3);color:#fff;
            font-size:14px;font-weight:500;min-width:260px;max-width:380px;
            transform:translateX(120%);transition:transform .35s cubic-bezier(.4,0,.2,1);
            margin-bottom:8px;
        `;
        toast.innerHTML = `
            <i class="fas ${iconMap[type] || 'fa-circle-info'}" style="color:${colorMap[type]};font-size:18px;flex-shrink:0"></i>
            <span style="flex:1">${message}</span>
            <button onclick="this.closest('div').remove()" style="background:none;border:none;color:rgba(255,255,255,0.5);cursor:pointer;font-size:18px;line-height:1;padding:0 0 0 4px;">&times;</button>
        `;

        container.appendChild(toast);
        requestAnimationFrame(() => {
            toast.style.transform = 'translateX(0)';
        });

        setTimeout(() => {
            toast.style.transform = 'translateX(120%)';
            setTimeout(() => toast.remove(), 350);
        }, 4200);
    },

    _createToastContainer: function () {
        const div = document.createElement('div');
        div.id = 'toast-container';
        div.style.cssText =
            'position:fixed;top:20px;right:20px;z-index:9999;display:flex;flex-direction:column;align-items:flex-end;';
        document.body.appendChild(div);
        return div;
    },

    renderGlobalUI: function () {
        // Update any elements across all pages that show user info
        const nameEls     = document.querySelectorAll('[data-user-name]');
        const emailEls    = document.querySelectorAll('[data-user-email]');
        const initialEls  = document.querySelectorAll('[data-user-initials]');

        if (this.currentUser) {
            nameEls.forEach(el    => el.textContent = this.currentUser.name);
            emailEls.forEach(el   => el.textContent = this.currentUser.email);
            initialEls.forEach(el => el.textContent = this.getUserInitials());
        }
    }
};

window.App = App;
