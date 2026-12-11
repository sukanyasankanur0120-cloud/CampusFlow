# CampusFlow — Future Scope & Roadmap Beyond v1.0.0

1. **Native Push Notifications (Web Push / VAPID)**: Extend the installable PWA manifest with Service Worker background push alerts so maintenance staff receive vibration/lock-screen alerts for critical electrical or safety dispatches even when the browser tab is closed.
2. **Offline-First Mobile Queue (IndexedDB)**: Upgrade the current `localStorage` text draft autosave to IndexedDB blob storage with Background Sync so students in basement labs or dead Wi-Fi zones can capture evidence photos offline and auto-upload once signal returns.
3. **Asset & Inventory Lifecycle Management**: Link individual campus assets (projectors, AC units, lab PCs, water coolers) via serial-number QR tags inside each location to track mean-time-between-failure (MTBF), warranty expiry, and spare-part consumption.
4. **Automated Escalation Rules (pg_cron / Edge Functions)**: Automatically escalate unaccepted critical assignments after 2 hours and notify department heads when a ticket crosses 80% of its SLA window.
5. **Preventive Maintenance Schedules**: Convert flagged **Recurring Problems** (3+ incidents in 30 days) into scheduled recurring preventive maintenance checklists with one click.
6. **Multilingual Campus Support**: Add i18n translations (English + regional Indian languages) for housekeeping and estate staff work orders.
7. **SSO / University Identity Federation**: Integrate SAML 2.0 / Google Workspace institutional domain enforcement (`@college.edu`) via Supabase Auth enterprise SSO when deployed campus-wide.
8. **IoT Sensor Ingestion**: Accept webhook telemetry from smart water-level sensors, UPS power monitors, or server-room temperature probes to auto-file critical infrastructure tickets before humans notice outages.
