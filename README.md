# Smart Warranty Checker with AI

> A fully client-side warranty management system powered by in-browser SQLite (WebAssembly), an AI receipt scanner simulation, and a rule-based chatbot — with zero backend required.

---

## 📋 Table of Contents

1. [Project Overview](#-1-project-overview)
2. [File Structure](#-2-file-structure)
3. [Technical Architecture](#️-3-technical-architecture)
4. [Design & Styling](#-4-design--styling)
5. [Database Layer (SQLite via sql.js)](#️-5-database-layer-sqlite-via-sqljs)
6. [Authentication System](#-6-authentication-system)
7. [Dashboard & Analytics](#-7-dashboard--analytics)
8. [Device Management (CRUD)](#-8-device-management-crud)
9. [AI Features](#-9-ai-features)
10. [Settings & Data Management](#️-10-settings--data-management)
11. [Running the Application](#-11-running-the-application)
12. [Technology Summary](#-12-technology-summary)

---

## 🧩 1. Project Overview

**Smart Warranty Checker with AI** is a multi-page web application that lets users register, log in, and manage warranty information for their electronic devices. Key features include:

- 🔐 **User authentication** with session persistence via `sessionStorage`
- 💾 **In-browser SQLite database** (sql.js + IndexedDB) for robust data persistence
- 📊 **Dashboard** with live stats (total, active, expiring, expired) and device search
- 📱 **Device management** with full CRUD — add, view, update, delete
- 🤖 **AI receipt scanner** simulation with authenticity scoring and pattern detection
- 💬 **AI chatbot** with 13+ intent categories and context-aware responses
- ⚙️ **Settings** — Manage profile details (name update), notification thresholds, and security
- 📤 **Multi-format Export** — Export your warranty records to PDF, Excel, Word, or JSON
- 📱 **Responsive design** with mobile sidebar and adaptive layouts

---

## 📁 2. File Structure

```
SmartWC/
├── index.html          # Login page (entry point)
├── register.html       # User registration
├── dashboard.html      # Main dashboard & analytics hub
├── devices.html        # Device list with search, filter, and CRUD
├── add-device.html     # Add new device form with AI receipt scanner
├── settings.html       # User settings & data management
├── README.md           # This documentation
│
└── assets/
    ├── css/
    │   └── styles.css  # Custom glassmorphism, animations, gradients
    └── js/
        ├── db.js       # SQLite (sql.js) database layer — all CRUD operations
        ├── app.js      # Core application logic, auth, session, UI helpers
        └── ai.js       # AI simulation: receipt analysis & chatbot
```

---

## 🏗️ 3. Technical Architecture

The application follows a **layered MVC-lite** pattern adapted for pure client-side execution:

```
┌──────────────────────────────────────────────┐
│           View (HTML + Tailwind CSS)          │
│  index.html, dashboard.html, devices.html…   │
└─────────────────────┬────────────────────────┘
                      │ DOM events / innerHTML
┌─────────────────────▼────────────────────────┐
│         Controller (JavaScript)               │
│  app.js — auth, session, device logic, UI     │
│  ai.js  — chatbot, receipt analysis            │
└─────────────────────┬────────────────────────┘
                      │ SQL queries / async CRUD
┌─────────────────────▼────────────────────────┐
│         Model (SmartDB — db.js)               │
│  sql.js (SQLite WASM) + IndexedDB persistence │
└──────────────────────────────────────────────┘
```

**Key design decisions:**
- **No backend** — the entire stack runs in the browser tab
- **`sessionStorage`** holds only the logged-in user's ID; full data always comes from the DB
- All pages share the same `db.js` + `app.js` scripts for consistent state

---

## 🎨 4. Design & Styling

The UI follows a **"Premium Dark Slate Glassmorphism"** aesthetic — sophisticated, modern, and high-contrast for a professional look.

### Technologies
| Tool | Role |
|---|---|
| **Tailwind CSS (CDN v3)** | 80% of layout, spacing, typography, and responsive breakpoints |
| **Custom CSS (`styles.css`)** | Glassmorphism cards, gradient text/buttons, keyframe animations |
| **Google Fonts — Outfit** | Primary typeface across all pages |
| **Font Awesome 6** | Icon library for all UI elements |

### Key Visual Techniques
- **Glassmorphism cards**: `background: rgba(15,23,42,0.65)` + `backdrop-filter: blur(16px)` + subtle border (`rgba(255,255,255,0.08)`) create deep, frosted-glass depth on dark backgrounds
- **Dark-Slate Foundation**: Replaced generic whites with `slate-950` (background) and `slate-900/50` (containers), utilizing radial gradients for subtle environmental lighting
- **Gradient accents**: Headers use `bg-gradient-to-r from-blue-400 to-indigo-500` for a futuristic and premium feel
- **Ambient Glows**: Subtle `primary/10` and `secondary/10` glows behind key components enhance the depth without cluttering the interface
- **Animations**: Refined `fade-in-up` staggered entries and `hover:-translate-y-1` interactions make the platform feel responsive and "alive"
- **Responsive**: All pages use Tailwind's `md:` and `lg:` breakpoints; mobile headers and sidebars are adapted for seamless dark-mode navigation

---

## 🗄️ 5. Database Layer (SQLite via sql.js)

Unlike the original `localStorage` approach, the app now uses a **real SQLite database running inside the browser** via [sql.js](https://sql.js.org/) — SQLite compiled to WebAssembly.

### How It Works

```
Browser Tab
 └─ sql.js (WASM)          ← SQLite engine in WebAssembly
     └─ _db (Database)     ← In-memory SQLite database
         └─ exported as Uint8Array
             └─ IndexedDB  ← Persisted across page refreshes
```

1. On every page load, `SmartDB.init()` boots the WASM engine and attempts to reload the binary DB from IndexedDB.
2. All reads and writes happen on the in-memory `_db` instance.
3. After every write (INSERT / UPDATE / DELETE), `_saveToIDB()` serialises the database and persists it back to IndexedDB.

### Schema

```sql
-- Users table
CREATE TABLE users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    email      TEXT NOT NULL UNIQUE,
    password   TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Devices table
CREATE TABLE devices (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id             INTEGER NOT NULL,
    name                TEXT NOT NULL,
    brand               TEXT,
    category            TEXT,
    model               TEXT,
    serial_number       TEXT,
    purchase_date       TEXT,
    expiry_date         TEXT NOT NULL,
    purchase_price      REAL,
    retailer            TEXT,
    notes               TEXT,
    status              TEXT NOT NULL DEFAULT 'Active',
    authenticity_score  REAL,
    verification_status TEXT NOT NULL DEFAULT 'Pending',
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Settings table (one row per user)
CREATE TABLE settings (
    user_id              INTEGER PRIMARY KEY,
    reminder_days        INTEGER NOT NULL DEFAULT 30,
    email_notifications  INTEGER NOT NULL DEFAULT 1,
    dark_mode            INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

### Public API (`SmartDB`)

| Method | Description |
|---|---|
| `SmartDB.init()` | Boot WASM, restore DB from IndexedDB, create schema |
| `SmartDB.getAllUsers()` | Return all registered users |
| `SmartDB.getUserByEmail(email)` | Find user by email |
| `SmartDB.authenticate(email, pw)` | Validate credentials, return user or null |
| `SmartDB.createUser(name, email, pw)` | Register new user |
| `SmartDB.getDevices(userId)` | All devices for a user, newest first |
| `SmartDB.getDevice(id)` | Single device by ID |
| `SmartDB.addDevice(d)` | Insert device, returns created row |
| `SmartDB.updateDevice(id, updates)` | Partial update (allowed fields only) |
| `SmartDB.deleteDevice(id)` | Hard delete |
| `SmartDB.getSettings(userId)` | User settings (or defaults if not yet set) |
| `SmartDB.saveSettings(userId, s)` | Upsert settings |
| `SmartDB.resetAll()` | Wipe all data (preserve schema) |

---

## 🔐 6. Authentication System

Authentication is fully simulated client-side using the SQLite DB for credential storage and `sessionStorage` for the active session.

### Flow

```
Login Page
  │
  ├─ First-ever login? ──→ Auto-register (frictionless demo mode)
  │
  └─ SmartDB.authenticate(email, password)
       ├─ Match found → sessionStorage.setItem('swc_uid', user.id)
       │                → redirect to dashboard.html
       └─ No match    → showToast('Invalid email or password', 'error')

Every protected page on load:
  App.init()
    └─ App._restoreSession()     ← reads swc_uid from sessionStorage
         └─ SmartDB.getUserById(uid) ← fetches full user from DB
    └─ App.checkAuth()
         ├─ Not logged in + on protected page → redirect to index.html
         └─ Logged in + on auth page         → redirect to dashboard.html
```

### Session Design
- **Only the user ID** is stored in `sessionStorage` (not email/password)
- Full user data is always fetched fresh from the SQLite DB on each page load
- Logout clears `swc_uid` and all ephemeral keys (`notified_expiry`, `swc_chat_history`)

---

## 📊 7. Dashboard & Analytics

The dashboard aggregates live data from `SmartDB.getDevices()` on every load.

### Features
- **4 Stats Cards** — Total Devices, Active, Expiring Soon, Expired, each with a dynamic progress bar showing proportion of total
- **Live Search** — The top search bar filters the Recent Devices table in real time by name, category, or serial number
- **Notification Badge** — Bell icon shows a live ping badge if any devices are "Expiring Soon"
- **Mobile Sidebar** — Hamburger menu opens a slide-in panel with backdrop overlay
- **AI Chatbot** — Floating button (bottom-right) opens a chat window with history persisted per session

### Status Calculation

```javascript
calculateWarrantyStatus(expiryDateStr) {
    const diffDays = Math.ceil((new Date(expiryDate) - today) / 86400000);
    if (diffDays < 0)                  return 'Expired';
    if (diffDays <= reminderDays)      return 'Expiring Soon';  // default: 30 days
    return 'Active';
}
```

---

## 📱 8. Device Management (CRUD)

### Add Device (`add-device.html`)

Full form fields:
- **Required**: Device Name, Purchase Date, Warranty Expiry Date
- **Optional**: Category, Brand, Model, Serial Number, Purchase Price (RM), Retailer, Notes
- **Quick Expiry Calculator** — select 1/2/3/5 year period → auto-fills expiry date from purchase date
- **Receipt Upload** — drag & drop or click to upload image; triggers AI authenticity analysis

### My Devices (`devices.html`)

- **Grid / List toggle** — two rendering modes for device cards
- **Real-time search** — filters by name, brand, or serial number
- **Status filter** — All / Active / Expiring Soon / Expired
- **Category filter** — All / Smartphone / Laptop / Tablet / Accessories / Home Appliance / Other
- **Clear Filters** button resets all filters at once
- **Result count** — "N devices found" updates live
- **Multi-format Export** — Generate professional reports as PDF, Excel (.xlsx), Word (.doc), or JSON backups
- **Details Modal** — opens a full-detail card showing all stored fields (brand, model, price, retailer, notes, AI score, dates)
- **Delete** — confirm dialog before removal

### Data Flow (Add Device)

```
User fills form
  └─ App.addDevice(deviceData)       ← camelCase → snake_case mapping
       └─ App.calculateWarrantyStatus(expiryDate)  ← sets initial status
       └─ SmartDB.addDevice(row)     ← INSERT into SQLite
            └─ _saveToIDB()         ← persist to IndexedDB
       └─ showToast('Device added!') + redirect to devices.html
```

---

## 🤖 9. AI Features

All AI is **simulated client-side** — no external API keys or network calls.

### A. Receipt Authenticity Scanner (`add-device.html`)

Uses the `FileReader` API to preview the image, then simulates analysis:

```
User uploads image
  └─ FileReader.readAsDataURL()  ← previews image instantly
  └─ SmartAI.analyzeAuthenticity(file)
       └─ setTimeout(2000ms)     ← simulates network/processing latency
       └─ Deterministic score from (filename.length + filesize) % 100
            ├─ score > 70%  → "Verified"   (green badge)
            └─ score ≤ 70%  → "Suspicious" (red badge)
       └─ 6 named checks: Watermark, Font, Logo, Texture, Date Format, Serial Pattern
       └─ Animated score progress bar rendered in result panel
```

The score and status are saved with the device record (`authenticity_score`, `verification_status`).

### B. AI Chatbot (`dashboard.html`, `ai.js`)

A **rule-based NLP** system using regex keyword matching across 13+ intents:

| Intent | Sample Trigger | Response Style |
|---|---|---|
| Greeting | "hi", "hello", "good morning" | Dynamic — includes live device count |
| Device count | "how many devices" | Reads `App.getDevices()` live |
| Expiring soon | "expiring", "running out" | Lists device names expiring soon |
| Expired | "expired", "overdue" | Lists expired device names |
| Warranty status | "status", "check" | Explains colour-coded badges |
| Add device | "add", "register" | Navigation instructions |
| Delete device | "delete", "remove" | Step-by-step instructions |
| AI verification | "authentic", "receipt", "fake" | Explains the scanner feature |
| Export data | "export", "backup" | Points to Settings page |
| Reminders | "remind", "notification" | Shows current threshold setting |
| Settings | "setting", "profile" | Navigation instructions |
| Help | "help", "what can you do" | Full capability summary |
| Fallback | *(anything else)* | Suggests useful questions |

Chat history is stored in `sessionStorage` so the conversation persists within a browser session but resets on logout.

---

## ⚙️ 10. Settings & Data Management

| Feature | Implementation |
|---|---|
| **Identity Header** | Prominent bar showing name, email, and initials with backdrop-blur |
| **Profile Management** | Update display name in real-time within the SQLite DB |
| **Multi-format Export** | Professional generation of PDF (via jsPDF), Excel (via SheetJS), and Word reports |
| **Email Notifications** | Toggle auto-saves via `SmartDB.saveSettings()` on change |
| **Reminder Threshold** | Number input (1–365 days), validated before saving |
| **Reset All Data** | `SmartDB.resetAll()` wipes all tables, clears `sessionStorage`, redirects to login |
| **Dynamic Profile** | Name and email populated from `data-user-name` / `data-user-email` attributes |

---

## 🚀 11. Running the Application

### Option A — Direct File (simplest)
1. Open `d:\SmartWC\index.html` directly in any modern browser (Chrome, Edge, Firefox)
2. No installation required

> **Note:** Some browsers restrict WebAssembly on `file://` URLs. If the login button stays stuck on "Loading…", use Option B.

### Option B — Local HTTP Server (recommended)

**Python (built-in):**
```bash
cd d:\SmartWC
python -m http.server 8765
```
Then open → **http://localhost:8765/index.html**

**VS Code Live Server:**
- Install the "Live Server" extension → right-click `index.html` → "Open with Live Server"

### First-Time Use
1. Open the login page — the **SQLite WASM engine initialises automatically** (takes ~2–3 seconds on first load)
2. Enter any email and password — if no users exist, the **first login auto-registers** you (frictionless demo mode)
3. On subsequent visits, enter the same credentials to log back in

### Data Persistence
All data is stored in your browser's **IndexedDB** under key `SmartWC_IDB`. It survives:
- ✅ Page refreshes
- ✅ Browser restarts
- ✅ Closing and reopening the tab

It does **not** sync across different browsers or devices (it's purely local).

---

## 🛠️ 12. Technology Summary

| Technology | Version | Purpose |
|---|---|---|
| **HTML5** | — | Semantic page structure |
| **CSS3** | — | Glassmorphism, animations, gradients |
| **Tailwind CSS** | CDN v3 | Utility-first responsive layout |
| **JavaScript (ES6+)** | — | Async/Await, modules, DOM manipulation |
| **sql.js** | 1.11.0 | SQLite compiled to WebAssembly; full SQL in-browser |
| **IndexedDB** | Browser API | Persistent storage for the SQLite binary |
| **sessionStorage** | Browser API | Lightweight session token (user ID only) |
| **Font Awesome** | 6.0.0 | Icon library |
| **Google Fonts — Outfit** | — | Modern sans-serif typeface |
| **FileReader API** | Browser API | Image upload preview for receipt scanner |
| **jsPDF & AutoTable** | 2.5.1 | Client-side PDF generation for warranty reports |
| **SheetJS (XLSX)** | 0.18.5 | Excel spreadsheet generation directly in-browser |

---

> **Architecture Note:** This application is fully **offline-capable** after the initial CDN asset load. All data lives in the browser — no server, no database host, no API keys. It can be deployed as a static site on GitHub Pages, Netlify, or any static host.
