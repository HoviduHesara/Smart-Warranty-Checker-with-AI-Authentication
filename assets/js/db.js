/**
 * Smart Warranty Checker - SQLite Database Layer
 * Uses sql.js (SQLite compiled to WebAssembly) for browser-based SQLite.
 * Data is persisted to IndexedDB so it survives page refreshes.
 *
 * CDN: https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.11.0/sql-wasm.js
 * WASM: https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.11.0/sql-wasm.wasm
 */

const SmartDB = (function () {
    // ─── Private State ───────────────────────────────────────────────
    let _db = null;               // sql.js Database instance
    let _SQL = null;              // sql.js module
    const IDB_NAME   = 'SmartWC_IDB';
    const IDB_STORE  = 'sqliteDB';
    const IDB_KEY    = 'swc_sqlite_db';

    // ─── IndexedDB Persistence Helpers ───────────────────────────────

    /** Open (or create) the IndexedDB object store. */
    function _openIDB() {
        return new Promise((resolve, reject) => {
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = e => {
                e.target.result.createObjectStore(IDB_STORE);
            };
            req.onsuccess  = e => resolve(e.target.result);
            req.onerror    = e => reject(e.target.error);
        });
    }

    /** Load the raw SQLite binary from IndexedDB (returns Uint8Array or null). */
    async function _loadFromIDB() {
        const idb = await _openIDB();
        return new Promise((resolve, reject) => {
            const tx  = idb.transaction(IDB_STORE, 'readonly');
            const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
            req.onsuccess = e => resolve(e.target.result || null);
            req.onerror   = e => reject(e.target.error);
        });
    }

    /** Save the current SQLite binary to IndexedDB. */
    async function _saveToIDB() {
        if (!_db) return;
        const data = _db.export();          // Uint8Array
        const idb  = await _openIDB();
        return new Promise((resolve, reject) => {
            const tx  = idb.transaction(IDB_STORE, 'readwrite');
            const req = tx.objectStore(IDB_STORE).put(data, IDB_KEY);
            req.onsuccess = () => resolve();
            req.onerror   = e => reject(e.target.error);
        });
    }

    // ─── Schema ───────────────────────────────────────────────────────

    const SCHEMA_SQL = `
        CREATE TABLE IF NOT EXISTS users (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            name        TEXT    NOT NULL,
            email       TEXT    NOT NULL UNIQUE,
            password    TEXT    NOT NULL,
            created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS devices (
            id                  INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id             INTEGER NOT NULL,
            name                TEXT    NOT NULL,
            brand               TEXT,
            category            TEXT,
            model               TEXT,
            serial_number       TEXT,
            purchase_date       TEXT,
            expiry_date         TEXT    NOT NULL,
            purchase_price      REAL,
            retailer            TEXT,
            notes               TEXT,
            status              TEXT    NOT NULL DEFAULT 'Active',
            authenticity_score  REAL,
            verification_status TEXT    NOT NULL DEFAULT 'Pending',
            device_image        TEXT,
            receipt_image       TEXT,
            created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS settings (
            user_id              INTEGER PRIMARY KEY,
            reminder_days        INTEGER NOT NULL DEFAULT 30,
            email_notifications  INTEGER NOT NULL DEFAULT 1,
            dark_mode            INTEGER NOT NULL DEFAULT 1,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
    `;

    /** Run DDL statements. */
    function _initSchema() {
        _db.run(SCHEMA_SQL);
        // Migration: Add columns if they don't exist
        try { _db.run('ALTER TABLE devices ADD COLUMN device_image TEXT'); } catch(e){}
        try { _db.run('ALTER TABLE devices ADD COLUMN receipt_image TEXT'); } catch(e){}
    }

    // ─── Query Helpers ────────────────────────────────────────────────

    /**
     * Execute a SELECT statement and return an array of plain objects.
     * @param {string} sql
     * @param {any[]}  params  - Positional parameters (? placeholders)
     */
    function _query(sql, params = []) {
        const stmt    = _db.prepare(sql);
        const results = [];
        stmt.bind(params);
        while (stmt.step()) {
            results.push(stmt.getAsObject());
        }
        stmt.free();
        return results;
    }

    /**
     * Execute an INSERT / UPDATE / DELETE statement.
     * Returns the last inserted rowid (useful for INSERT).
     */
    function _run(sql, params = []) {
        _db.run(sql, params);
        return _db.exec('SELECT last_insert_rowid() AS id')[0]?.values[0][0] ?? null;
    }

    // ─── Public API ───────────────────────────────────────────────────

    const API = {

        // ── Lifecycle ─────────────────────────────────────────────

        /**
         * Initialize sql.js, load existing DB from IndexedDB (if any),
         * create schema tables, and return this API for chaining.
         * MUST be awaited before using any other method.
         */
        init: async function () {
            // Load sql.js module (WASM file served from CDN)
            _SQL = await initSqlJs({
                locateFile: file =>
                    `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.11.0/${file}`
            });

            // Try to restore existing database from IndexedDB
            const savedData = await _loadFromIDB();
            _db = savedData ? new _SQL.Database(savedData) : new _SQL.Database();

            // Ensure all tables exist
            _initSchema();

            // Persist any schema changes
            await _saveToIDB();

            console.log('%c[SmartDB] SQLite database ready ✔', 'color:#22c55e;font-weight:bold');
            return API;
        },

        /** Explicitly save the in-memory database to IndexedDB. */
        save: async function () {
            await _saveToIDB();
        },

        // ── Users ─────────────────────────────────────────────────

        /** Return all registered users. */
        getAllUsers: function () {
            return _query('SELECT * FROM users ORDER BY id');
        },

        /** Find a user by email (returns object or undefined). */
        getUserByEmail: function (email) {
            return _query('SELECT * FROM users WHERE email = ?', [email])[0];
        },

        /** Find a user by id (returns object or undefined). */
        getUserById: function (id) {
            return _query('SELECT * FROM users WHERE id = ?', [id])[0];
        },

        /** Validate credentials. Returns user object or null. */
        authenticate: function (email, password) {
            return _query(
                'SELECT * FROM users WHERE email = ? AND password = ?',
                [email, password]
            )[0] || null;
        },

        /**
         * Create a new user.
         * Returns { success, user, error }.
         */
        createUser: async function (name, email, password) {
            if (API.getUserByEmail(email)) {
                return { success: false, error: 'Email already registered.' };
            }
            const id = _run(
                'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
                [name, email, password]
            );
            await _saveToIDB();
            return { success: true, user: API.getUserById(id) };
        },

        /**
         * Update an existing user (partial update).
         * @param {number} userId
         * @param {object} updates  - Plain object (name, password)
         */
        updateUser: async function (userId, updates) {
            const allowed = ['name', 'password'];
            const fields  = Object.keys(updates).filter(k => allowed.includes(k));
            if (!fields.length) return null;

            const setClause = fields.map(f => `${f} = ?`).join(', ');
            const values    = fields.map(f => updates[f]);
            values.push(userId);

            _run(`UPDATE users SET ${setClause} WHERE id = ?`, values);
            await _saveToIDB();
            return API.getUserById(userId);
        },

        // ── Devices ───────────────────────────────────────────────

        /** Return all devices that belong to a user. */
        getDevices: function (userId) {
            return _query(
                'SELECT * FROM devices WHERE user_id = ? ORDER BY created_at DESC',
                [userId]
            );
        },

        /** Return a single device by id. */
        getDevice: function (deviceId) {
            return _query('SELECT * FROM devices WHERE id = ?', [deviceId])[0];
        },

        /**
         * Insert a new device.
         * @param {object} d  - Device fields (snake_case to match schema)
         */
        addDevice: async function (d) {
            const id = _run(
                `INSERT INTO devices
                    (user_id, name, brand, category, model, serial_number,
                     purchase_date, expiry_date, purchase_price, retailer,
                     notes, status, authenticity_score, verification_status,
                     device_image, receipt_image)
                 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
                [
                    d.user_id, d.name, d.brand ?? null, d.category ?? null,
                    d.model ?? null, d.serial_number ?? null,
                    d.purchase_date ?? null, d.expiry_date,
                    d.purchase_price ?? null, d.retailer ?? null,
                    d.notes ?? null, d.status ?? 'Active',
                    d.authenticity_score ?? null, d.verification_status ?? 'Pending',
                    d.device_image ?? null, d.receipt_image ?? null
                ]
            );
            await _saveToIDB();
            return API.getDevice(id);
        },

        /**
         * Update fields on an existing device (partial update).
         * @param {number} deviceId
         * @param {object} updates  - Plain object with fields to update
         */
        updateDevice: async function (deviceId, updates) {
            const allowed = [
                'name','brand','category','model','serial_number',
                'purchase_date','expiry_date','purchase_price','retailer',
                'notes','status','authenticity_score','verification_status',
                'device_image','receipt_image'
            ];
            const fields  = Object.keys(updates).filter(k => allowed.includes(k));
            if (!fields.length) return;

            const setClause = fields.map(f => `${f} = ?`).join(', ');
            const values    = fields.map(f => updates[f]);
            values.push(deviceId);

            _run(`UPDATE devices SET ${setClause} WHERE id = ?`, values);
            await _saveToIDB();
        },

        /** Delete a device by id. */
        deleteDevice: async function (deviceId) {
            _run('DELETE FROM devices WHERE id = ?', [deviceId]);
            await _saveToIDB();
        },

        // ── Settings ──────────────────────────────────────────────

        /** Return settings for a user (or defaults). */
        getSettings: function (userId) {
            const row = _query(
                'SELECT * FROM settings WHERE user_id = ?', [userId]
            )[0];
            // Return sensible defaults if not yet stored
            return row ?? {
                user_id: userId,
                reminder_days: 30,
                email_notifications: 1,
                dark_mode: 1
            };
        },

        /** Upsert settings for a user. */
        saveSettings: async function (userId, s) {
            _run(
                `INSERT INTO settings (user_id, reminder_days, email_notifications, dark_mode)
                 VALUES (?, ?, ?, ?)
                 ON CONFLICT(user_id) DO UPDATE SET
                     reminder_days       = excluded.reminder_days,
                     email_notifications = excluded.email_notifications,
                     dark_mode           = excluded.dark_mode`,
                [
                    userId,
                    s.reminder_days        ?? 30,
                    s.email_notifications  ?? 1,
                    s.dark_mode            ?? 1
                ]
            );
            await _saveToIDB();
        },

        // ── Diagnostics ───────────────────────────────────────────

        /** Return a summary of row counts for debugging. */
        diagnostics: function () {
            return {
                users:    _query('SELECT COUNT(*) AS n FROM users')[0].n,
                devices:  _query('SELECT COUNT(*) AS n FROM devices')[0].n,
                settings: _query('SELECT COUNT(*) AS n FROM settings')[0].n
            };
        },

        /**
         * Wipe ALL data (useful for a "Reset" function or testing).
         * Preserves schema.
         */
        resetAll: async function () {
            _db.run('DELETE FROM devices');
            _db.run('DELETE FROM settings');
            _db.run('DELETE FROM users');
            await _saveToIDB();
        }
    };

    return API;
})();

window.SmartDB = SmartDB;
