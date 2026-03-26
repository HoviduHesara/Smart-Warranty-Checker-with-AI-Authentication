/**
 * Smart Warranty Checker - AI Module
 * Handles mock authenticity verification and rule-based chatbot interactions.
 * The chatbot uses App.getDevices() for context-aware responses.
 */

const AI = {

    // ── Receipt / Image Authenticity Simulation ──────────────────────
    analyzeAuthenticity: async (file) => {
        return new Promise((resolve) => {
            // Simulate 2s AI processing delay
            setTimeout(() => {
                // Use filename + file size as a deterministic seed for reproducibility
                const seed         = (file.name.length + file.size) % 100;
                const isSuspicious = seed > 80;               // ~20% chance suspicious
                const baseScore    = isSuspicious
                    ? 30 + Math.floor(seed / 5)               // 30–46 suspicious range
                    : 72 + Math.floor((100 - seed) / 5);      // 72–92 verified range

                const checks = [
                    { name: 'Watermark Check',       pass: !isSuspicious },
                    { name: 'Font Consistency',       pass: true },
                    { name: 'Retailer Logo Match',    pass: !isSuspicious },
                    { name: 'Texture Analysis',       pass: !isSuspicious || seed > 90 },
                    { name: 'Date Format Valid',      pass: true },
                    { name: 'Serial Number Pattern',  pass: !isSuspicious }
                ];

                resolve({
                    score:    baseScore,
                    status:   isSuspicious ? 'Suspicious' : 'Verified',
                    patterns: checks.map(c => ({
                        name:   c.name,
                        status: c.pass ? (c.name.includes('Logo') ? 'High Confidence' : 'Pass')
                                       : (c.name.includes('Logo') ? 'Low Confidence' : 'Failed')
                    })),
                    details: isSuspicious
                        ? 'Potential inconsistencies detected in receipt layout. Watermark or logo patterns do not match known retailer templates. We recommend manual verification.'
                        : 'High confidence in document authenticity. Standard security features, watermarks, and retailer patterns all detected as expected.'
                });
            }, 2000);
        });
    },

    // ── Rule-Based Chatbot ────────────────────────────────────────────
    getChatResponse: (message) => {
        const m = message.toLowerCase().trim();

        // Greetings
        if (/^(hi|hello|hey|howdy|good (morning|afternoon|evening))/.test(m)) {
            const devices = (typeof App !== 'undefined') ? App.getDevices() : [];
            const expiring = devices.filter(d => d.status === 'Expiring Soon').length;
            let greeting = "Hello! I'm your Smart Warranty Assistant. 😊";
            if (devices.length > 0) {
                greeting += ` You have ${devices.length} device(s) registered.`;
                if (expiring > 0) greeting += ` ⚠️ ${expiring} are expiring soon!`;
            } else {
                greeting += " You haven't added any devices yet — try 'Add Device' to get started!";
            }
            return greeting;
        }

        // How many / count devices
        if (/(how many|count|total|number of) (device|warranty|item)/.test(m)) {
            if (typeof App === 'undefined') return "Please log in to see your device count.";
            const devices = App.getDevices();
            if (devices.length === 0) return "You have no devices registered yet. Add one from the 'Add Device' page!";
            const active   = devices.filter(d => d.status === 'Active').length;
            const expiring = devices.filter(d => d.status === 'Expiring Soon').length;
            const expired  = devices.filter(d => d.status === 'Expired').length;
            return `You have ${devices.length} device(s) total: ${active} active, ${expiring} expiring soon, and ${expired} expired.`;
        }

        // Expiring soon
        if (/(expiring|expire|running out|about to|soon|warning|alert)/.test(m)) {
            if (typeof App === 'undefined') return "Please log in to check expiring warranties.";
            const expiring = App.getDevices().filter(d => d.status === 'Expiring Soon');
            if (expiring.length === 0) return "Great news! No warranties are expiring soon. 🎉";
            return `You have ${expiring.length} device(s) expiring soon: ${expiring.map(d => d.name).join(', ')}. Go to 'My Devices' for details.`;
        }

        // Expired
        if (/(expired|overdue|no longer valid|out of warranty)/.test(m)) {
            if (typeof App === 'undefined') return "Please log in to check expired warranties.";
            const expired = App.getDevices().filter(d => d.status === 'Expired');
            if (expired.length === 0) return "No expired warranties — all your active devices are still covered! ✅";
            return `You have ${expired.length} expired device(s): ${expired.map(d => d.name).join(', ')}. Consider removing or archiving them.`;
        }

        // Warranty status check
        if (/(warranty|status|check)/.test(m)) {
            return "To check a warranty status, go to your Dashboard or 'My Devices' page. The colour-coded badges (green = Active, yellow = Expiring Soon, red = Expired) make it easy to see at a glance.";
        }

        // Add device
        if (/(add|register|new device|track)/.test(m)) {
            return "You can add a new device by clicking 'Add Device' in the sidebar or top-right button. Fill in the name, dates, and optionally upload a receipt image for AI authenticity verification!";
        }

        // Delete / remove device
        if (/(delete|remove|get rid of|trash)/.test(m)) {
            return "To remove a device, open 'My Devices', click the 👁 Details button, then click Delete — or press the trash icon on the card directly.";
        }

        // AI / authenticity
        if (/(ai|authentic|fake|genuine|verify|verification|receipt|scan)/.test(m)) {
            return "Our AI analyzes your receipt image for watermarks, font consistency, retailer logo patterns, and texture analysis. A score above 70% is considered Verified. Upload a clear, well-lit photo for best results!";
        }

        // Export
        if (/(export|download|backup|save data|json)/.test(m)) {
            return "You can export all your warranty data as a JSON file from the Settings page. This is useful for backups or sharing with your insurance provider.";
        }

        // Reminders / notifications
        if (/(remind|notif|alert|days|threshold)/.test(m)) {
            const days = (typeof App !== 'undefined') ? App.settings.reminderDays : 30;
            return `You're currently set to receive reminders ${days} days before warranty expiration. You can change this in Settings → Notifications.`;
        }

        // Settings
        if (/(setting|preference|profile|account|password|change)/.test(m)) {
            return "You can manage your account preferences, notification settings, and data export in the Settings page (⚙️ in the sidebar).";
        }

        // Dashboard
        if (/(dashboard|overview|summary|home)/.test(m)) {
            return "Your Dashboard shows a live summary of all your warranties — total, active, expiring soon, and expired — plus a table of recent devices. Search in real time using the search bar at the top.";
        }

        // Help / what can you do
        if (/(help|what can you|guide|tutorial|support)/.test(m)) {
            return "I can help you with:\n• Checking how many devices you have\n• Finding expiring or expired warranties\n• Explaining receipt AI verification\n• Guiding you through adding or removing devices\n• Explaining settings and reminders\n\nTry asking: 'Which warranties are expiring soon?'";
        }

        // Fallback
        return "I'm not sure about that. I can help with warranty tracking, device management, AI receipt verification, and reminders. Try asking: 'How many devices do I have?' or 'Which warranties are expiring soon?'";
    }
};

window.SmartAI = AI;
