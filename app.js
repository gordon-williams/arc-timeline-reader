// Logging now lives in arc-state.js (loaded first)
logInfo(`📦 Loaded app.js • Build ${window.__ARC_BUILD__ || '???'}`);

// Handle both direct load and dynamic load (DOMContentLoaded may have already fired)
function initApp() {

// Performance profiling — enable with: localStorage.setItem('arcPerf', '1')
const PERF = localStorage.getItem('arcPerf') === '1';

// Allow analysis page to bring this window to front via window.open('', name)
window.name = 'arc-diary-reader';

// === Smart map movement: animate short hops, jump long distances ===
function moveMapSmart(latlng, zoom) {
    if (!window.map) return;

    const current = window.map.getCenter();
    const distM = current.distanceTo(latlng);

    const LONG_JUMP_M = 3000; // 3 km threshold – tune if needed

    // For long distances, jump immediately (avoids slow tile loading during animation).
    if (distM > LONG_JUMP_M) {
        const z = (typeof zoom === 'number') ? zoom : window.map.getZoom();
        window.map.setView(latlng, z, { animate: false });
        return;
    }

    // For short hops, animate smoothly.
    const z = (typeof zoom === 'number') ? zoom : window.map.getZoom();
    window.map.flyTo(latlng, z, { animate: true, duration: 0.8 });
}

// Build Information — format is VV.BBB (version.build)
        // VV increments for major feature releases, BBB increments with every code change
        // Source of truth: index.html window.__ARC_BUILD__
        const BUILD = window.__ARC_BUILD__ || "???";

        logInfo(`📔 Arc Timeline Diary Reader • Build ${BUILD}`);

        const fileInput = document.getElementById('fileInput');

        const fileCount = document.getElementById('fileCount');
        const cancelBtn = document.getElementById('cancelBtn');
        const progress = document.getElementById('progress');
        const progressFill = document.getElementById('progressFill');
        const progressText = document.getElementById('progressText');
        const results = document.getElementById('results');
        const resultsList = document.getElementById('resultsList');
        const logDiv = document.getElementById('log');
        const modalOverlay = document.getElementById('modalOverlay');
        const monthSelector = document.getElementById('monthSelector');
        const yearSelector = document.getElementById('yearSelector');
        const markdownContent = document.getElementById('markdownContent');
        const prevMonthBtn = document.getElementById('prevMonthBtn');
        const nextMonthBtn = document.getElementById('nextMonthBtn');
        const searchInput = document.getElementById('searchInput');
        const searchCount = document.getElementById('searchCount');
        const prevSearchBtn = document.getElementById('prevSearchBtn');
        const nextSearchBtn = document.getElementById('nextSearchBtn');
		  
		  function shouldListDayInDiary(dayObj) {
				// Robust: treat “has notes” as either (a) any location pin with note or (b) any explicit day notes list
				const hasPinNotes = Array.isArray(dayObj.locations) && dayObj.locations.some(p => !!p.hasNote);
				const hasDayNotes = Array.isArray(dayObj.notes) && dayObj.notes.some(n => (n || '').trim().length > 0);
		  
				return hasPinNotes || hasDayNotes;
		  }
        // Version info
        const APP_VERSION = BUILD;
        
        
        // ========================================
        // IndexedDB Layer — Bridge to arc-db.js
        // ========================================
        
        const S = window.ArcState;
        const {
            initDatabase,
            ensureDb,
            setUICallbacks: _setDBCallbacks,
            getDBStats,
            saveMetadata,
            getMetadata,
            getDayFromDB,
            getAllDayKeysFromDB,
            getMonthDaysFromDB,
            clearDatabase,
            exportDatabaseToJSON,
            filterGhostItems,
            applyImportFixes,
            getLocalDayKey,
            getPreviousDayKey,
            getStoredDisplayNameForTimelineItem,
            getStoredActivityTypeForTimelineItem,
            loadPlacesFromSelectedFiles,
            checkAndRebuildAnalysisData,
            updateAnalysisDataInBackground,
            rebuildLocationsAggregate,
        } = window.ArcDB;

        // ========================================
        // Utilities — Bridge to arc-utils.js
        // ========================================

        const { addLog, formatTime, formatDate, formatDuration, formatDistance,
                calculateDistance, decompressFile } = window.ArcUtils;

        // ========================================
        // Data Extraction — Bridge to arc-data.js
        // ========================================

        const {
            getActivityFilterType,
            extractNotesFromData,
            extractEntriesAndNotesFromData,
            extractPinsFromData,
            extractTracksFromData,
            getDaysFromModel,
            getFilteredNotesForDay,
            calculateDailyActivityStats,
            calculateMonthlyActivityStats,
        } = window.ArcData;

        // Alias — backward compat
        const calculateDistanceMeters = calculateDistance;

        // Simple HTML escaper (was in events section, still needed for generateMarkdown)
        function escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text;
            return div.innerHTML;
        }

        // Escape for HTML attribute values (quotes must be encoded).
        function escapeAttr(value) {
            return String(value ?? '')
                .replace(/&/g, '&amp;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
        }

        // Validate CSS color values to prevent injection via style attributes
        function safeColor(color) {
            if (!color || typeof color !== 'string') return '#999';
            const trimmed = color.trim();
            if (/^(#[0-9a-fA-F]{3,8}|rgb\(\d{1,3},\s*\d{1,3},\s*\d{1,3}\)|[a-zA-Z]{1,20})$/.test(trimmed)) return trimmed;
            return '#999';
        }

        // Local aliases for shared state (backward compat with existing code)
        let db = null;                  // synced from S.db
        let _dbReadyResolve = S.dbReadyResolve;
        const dbReadyPromise = S.dbReadyPromise;

        // placesById — local alias kept in sync with ArcState
        let placesById = S.placesById;

        // Update database status display in UI
        async function updateDBStatusDisplay() {
            const stats = await getDBStats();
            const dbStatusSection = document.getElementById('dbStatusSection');
            const dbStats = document.getElementById('dbStats');
            const fileInputSection = document.getElementById('fileInputSection');

            if (stats.dayCount > 0) {
                // Show database status
                if (dbStatusSection) dbStatusSection.style.display = 'block';

                const lastSyncText = stats.lastSync
                    ? `Last sync: ${new Date(stats.lastSync).toLocaleString()}`
                    : 'Never synced';

                if (dbStats) dbStats.textContent = `${stats.monthCount} months • ${stats.dayCount} days • ${lastSyncText}`;

                // Hide file input section when database has data
                if (fileInputSection) fileInputSection.style.display = 'none';
            } else {
                // No data - show file input
                if (dbStatusSection) dbStatusSection.style.display = 'none';
                if (fileInputSection) fileInputSection.style.display = 'block';
            }
        }
        
        // Import files to IndexedDB — delegates to import module
        async function importFilesToDatabase() {
            return window.ArcImport.importFilesToDatabase();
        }

        
        // Load most recent month from database (optimized for large datasets)
        async function loadMostRecentMonth() {
            // Get unique months using cursor (efficient for large datasets)
            const months = await new Promise((resolve, reject) => {
                const tx = db.transaction(['days'], 'readonly');
                const dayStore = tx.objectStore('days');
                const monthIndex = dayStore.index('monthKey');
                
                const monthSet = new Set();
                const cursorReq = monthIndex.openCursor(null, 'nextunique');
                
                cursorReq.onsuccess = (event) => {
                    const cursor = event.target.result;
                    if (cursor) {
                        monthSet.add(cursor.key);
                        cursor.continue();
                    }
                };
                
                tx.oncomplete = () => {
                    resolve(Array.from(monthSet).sort());
                };
                
                tx.onerror = () => reject(tx.error);
            });
            
            if (months.length === 0) {
                addLog('No data in database', 'error');
                return;
            }
            
            // Populate global monthKeys with ALL months
            monthKeys = months;
            const mostRecentMonth = months[months.length - 1]; // Get last (most recent)
            
            logDebug(`📅 Available months in database: ${months.length} months from ${months[0]} to ${months[months.length - 1]}`);
            addLog(`Loading ${mostRecentMonth}...`);
            
            // Set current month BEFORE loading (critical for selector population)
            currentMonth = mostRecentMonth;
            currentYear = mostRecentMonth.split('-')[0];
            currentMonthNum = parseInt(mostRecentMonth.split('-')[1]);
            
            // Load ONLY the most recent month's data into memory
            await loadMonthFromDatabase(mostRecentMonth);
            
            // Update current month display (if modal is open)
            const currentMonthDisplay = document.getElementById('currentMonthDisplay');
            if (currentMonthDisplay) {
                currentMonthDisplay.textContent = formatMonthDisplay(mostRecentMonth);
            }
            
            // Populate year and month selectors
            await populateYearAndMonthSelectors();
        }
        
        // Load a specific month from database into memory
        // ── Spanning visits index builder (shared by DB load and tour load) ──
        // Builds a Map<dayKey, visit[]> of visits that span INTO each day.
        // dayRecords: the month's day records. extraRecords: optional additional records
        // (e.g., previous month from DB, or all tour days for cross-month spanning).
        function buildSpanningVisitsIndex(dayRecords, extraRecords) {
            const spanningVisitsIndex = new Map();
            const allSpanningVisits = [];
            const seenSpanningItemIds = new Set();

            // Scan provided records for multi-day visits
            const allRecords = extraRecords ? [...dayRecords, ...extraRecords] : dayRecords;
            for (const rec of allRecords) {
                if (!rec.data?.timelineItems) continue;
                for (const item of rec.data.timelineItems) {
                    if (!item.isVisit || !item.endDate || !item.startDate) continue;
                    if (!item.itemId || seenSpanningItemIds.has(item.itemId)) continue;

                    const startDay = getLocalDayKey(item.startDate);
                    const endDay = getLocalDayKey(item.endDate);
                    if (endDay > startDay) {
                        seenSpanningItemIds.add(item.itemId);
                        allSpanningVisits.push({ item, startDay, endDay });
                    }
                }
            }

            // Build the index: for each day, which visits span into it?
            for (const { item, startDay, endDay } of allSpanningVisits) {
                let currentDay = getPreviousDayKey(endDay);
                while (currentDay > startDay) {
                    if (!spanningVisitsIndex.has(currentDay)) {
                        spanningVisitsIndex.set(currentDay, []);
                    }
                    spanningVisitsIndex.get(currentDay).push(item);
                    currentDay = getPreviousDayKey(currentDay);
                }
                if (endDay > startDay) {
                    if (!spanningVisitsIndex.has(endDay)) {
                        spanningVisitsIndex.set(endDay, []);
                    }
                    spanningVisitsIndex.get(endDay).push(item);
                }
            }
            return spanningVisitsIndex;
        }

        // ── Process day records into generatedDiaries (shared pipeline) ──
        // Processes allDayRecords + spanningVisitsIndex and stores result in generatedDiaries[monthKey].
        function processMonthDayRecords(monthKey, allDayRecords, spanningVisitsIndex) {
            const monthData = {
                month: monthKey,
                days: {},
                emptyDays: new Set()
            };

            let totalTracks = 0;
            let totalPoints = 0;
            let totalEntries = 0;
            let totalNotes = 0;

            for (const dayRecord of allDayRecords) {
                const dayKey = dayRecord.dayKey;
                const data = dayRecord.data;
                const sourceFile = dayRecord.sourceFile || 'json-import';

                const spanningVisits = spanningVisitsIndex.get(dayKey) || [];
                const existingItemIds = new Set();
                if (data?.timelineItems) {
                    for (const item of data.timelineItems) {
                        if (item.itemId) existingItemIds.add(item.itemId);
                    }
                }
                const newSpanningVisits = spanningVisits.filter(v => !existingItemIds.has(v.itemId));

                let mergedItems = [...newSpanningVisits, ...(data.timelineItems || [])];
                mergedItems.sort((a, b) => {
                    const aStart = a.startDate ? new Date(a.startDate).getTime() : 0;
                    const bStart = b.startDate ? new Date(b.startDate).getTime() : 0;
                    return aStart - bStart;
                });
                mergedItems = filterGhostItems(mergedItems);

                const mergedData = { ...data, timelineItems: mergedItems };
                const notes = extractNotesFromData(mergedData, dayKey, sourceFile);
                const pins = extractPinsFromData(mergedData);
                const tracks = extractTracksFromData(mergedData);
                const { entries, notes: itemNotes } = extractEntriesAndNotesFromData(mergedData, dayKey);

                // Diagnostic: detect activities with distance in notes but no track drawn
                const trackItemIds = new Set(tracks.map(t => t.timelineItemId));
                for (const note of notes) {
                    if (!note.isVisit && note.distance && note.distance > 0 && !trackItemIds.has(note.timelineItemId)) {
                        const item = mergedData.timelineItems?.find(i => (i.itemId || `${i.startDate}_${note.location}`) === note.timelineItemId);
                        logWarn(`⚠️ Activity has distance (${(note.distance/1000).toFixed(1)}km) but no track: ${note.activityType || 'unknown'} "${note.location}", samples=${item?.samples?.length || 0}, startDate=${note.startDate}, dayKey=${dayKey}, id=${note.timelineItemId}`);
                        if (item?.samples?.length > 0) {
                            const s = item.samples[0];
                            logWarn(`   Sample[0] keys: ${Object.keys(s).join(',')}, location keys: ${s.location ? Object.keys(s.location).join(',') : 'N/A'}`);
                        }
                    }
                }

                totalTracks += tracks.length;
                totalEntries += entries.length;
                totalNotes += itemNotes.length;

                if (notes.length > 0 || (pins && pins.length > 0) || (tracks && tracks.length > 0) || entries.length > 0) {
                    monthData.days[dayKey] = {
                        date: dayKey,
                        _rawData: mergedData,
                        _sourceFile: sourceFile,
                        notes: notes,
                        locations: pins || [],
                        tracks: tracks || [],
                        entries: entries,
                        itemNotes: itemNotes
                    };
                } else {
                    monthData.emptyDays.add(dayKey);
                }
            }

            // Store in memory
            generatedDiaries[monthKey] = {
                monthData: monthData,
                routesByDay: {},
                locationsByDay: {}
            };

            // Process locationsByDay and routesByDay
            let totalRoutePoints = 0;
            for (const dayKey in monthData.days) {
                const dayData = monthData.days[dayKey];

                const dayPins = dayData.locations || [];
                const seen = new Set();
                const locs = [];
                for (const p of dayPins) {
                    if (!p.lat || !p.lng) continue;
                    const uniqueKey = p.timelineItemId || `${p.location}_${p.lat}_${p.lng}`;
                    if (seen.has(uniqueKey)) continue;
                    seen.add(uniqueKey);
                    locs.push({
                        day: dayKey,
                        name: p.location || 'Unknown Location',
                        location: p.location || 'Unknown Location',
                        lat: p.lat, lng: p.lng,
                        altitude: p.altitude ?? null,
                        date: p.startDate || null,
                        startDate: p.startDate || null,
                        endDate: p.endDate || null,
                        hasNote: !!p.hasNote,
                        noteText: p.noteText || null,
                        timelineItemId: p.timelineItemId || uniqueKey
                    });
                }
                if (locs.length) {
                    generatedDiaries[monthKey].locationsByDay[dayKey] = locs;
                }

                if (dayData.tracks && dayData.tracks.length > 0) {
                    logDebug(`📊 Day ${dayKey}: ${dayData.tracks.length} tracks, types: ${dayData.tracks.map(t => `${t.activityType}(${t.points?.length || 0}pts)`).join(', ')}`);
                    const routePoints = [];
                    for (const track of dayData.tracks) {
                        if (track.points) {
                            for (const point of track.points) {
                                routePoints.push({
                                    lat: point.lat, lng: point.lng,
                                    altitude: point.alt ?? null,
                                    activityType: track.activityType || 'unknown',
                                    timelineItemId: point.timelineItemId || track.timelineItemId || null,
                                    timestamp: point.t, date: point.t,
                                    dayKey: dayKey, t: point.t
                                });
                            }
                            totalPoints += track.points.length;
                        }
                    }
                    routePoints.sort((a, b) => {
                        if (a.t == null && b.t == null) return 0;
                        if (a.t == null) return 1;
                        if (b.t == null) return -1;
                        const ta = (typeof a.t === 'number') ? a.t : Date.parse(a.t);
                        const tb = (typeof b.t === 'number') ? b.t : Date.parse(b.t);
                        return (ta || 0) - (tb || 0);
                    });
                    if (routePoints.length >= 2) {
                        generatedDiaries[monthKey].routesByDay[dayKey] = routePoints;
                        totalRoutePoints += routePoints.length;
                    }
                }
            }

            logDebug(`✅ Processed ${monthKey}: ${Object.keys(monthData.days).length} days, ${Object.keys(generatedDiaries[monthKey].locationsByDay).length} days with locations, ${totalRoutePoints} route points, ${totalEntries} entries, ${totalNotes} notes`);
        }

        // ── Load month from IndexedDB ──
        async function loadMonthFromDatabase(monthKey) {
            const dayRecords = await getMonthDaysFromDB(monthKey);

            logDebug(`📅 Loading ${monthKey}: ${dayRecords.length} day records from DB`);

            if (dayRecords.length === 0) {
                addLog(`No data found for ${monthKey}`, 'error');
                return;
            }

            dayRecords.sort((a, b) => a.dayKey.localeCompare(b.dayKey));

            // Build spanning visits index (with previous-month DB lookup for cross-month spanning)
            const extraRecords = [];
            if (dayRecords.length > 0) {
                const firstDayKey = dayRecords[0].dayKey;
                const prevDayKey = getPreviousDayKey(firstDayKey);
                if (prevDayKey.substring(0, 7) !== monthKey) {
                    const prevDayRecord = await getDayFromDB(prevDayKey);
                    if (prevDayRecord?.data?.timelineItems) {
                        extraRecords.push(prevDayRecord);
                    }
                }
            }
            const spanningVisitsIndex = buildSpanningVisitsIndex(dayRecords, extraRecords.length > 0 ? extraRecords : null);

            // Find days with spanning visits but no day record
            const existingDayKeys = new Set(dayRecords.map(r => r.dayKey));
            const spanningOnlyDays = [];
            for (const [dayKey, visits] of spanningVisitsIndex) {
                if (dayKey.startsWith(monthKey) && !existingDayKeys.has(dayKey)) {
                    spanningOnlyDays.push({ dayKey, data: { timelineItems: visits } });
                }
            }
            const allDayRecords = [...dayRecords, ...spanningOnlyDays];
            allDayRecords.sort((a, b) => a.dayKey.localeCompare(b.dayKey));

            // Process through shared pipeline
            processMonthDayRecords(monthKey, allDayRecords, spanningVisitsIndex);

            // Update global state
            currentMonth = monthKey;
            if (monthSelector) {
                monthSelector.value = monthKey;
            }
            updateMonthNavButtons();

            // Display
            if (modalOverlay.style.display === 'block') {
                displayDiary(monthKey);
                showMonthMap();
                setTimeout(() => updateStatsForCurrentView(), 10);
            } else {
                openDiaryReader();
            }
        }
        
        // ========================================
        // Theme Management (Dark Mode)
        // ========================================

        // Force light theme — dark mode removed
        document.documentElement.dataset.theme = 'light';

        function isDarkThemeActive() { return false; }
        function toggleTheme() {} // no-op stub

        // RGBA helpers for transparency system (light-only)
        function getThemeRGBA(opacity) {
            return `rgba(255, 255, 255, ${opacity})`;
        }

        function getThemeHeaderRGBA(opacity) {
            return `rgba(248, 249, 250, ${opacity})`;
        }

        // Helper: Format month for display
        function formatMonthDisplay(monthKey) {
            const [year, month] = monthKey.split('-');
            const date = new Date(year, parseInt(month) - 1);
            return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        }
        
        // Open Diary button handler - loads most recent month
        async function openDiaryFromDatabase() {
            try {
                // Wait for database to be ready
                await dbReadyPromise;
                
                if (!db) {
                    throw new Error('Database not initialized');
                }
                
                await loadMostRecentMonth();
            } catch (error) {
                logError('Error loading diary:', error);
                alert('Error loading diary: ' + error.message);
            }
        }
        
        // Key/token fields on the main page (Mapbox token, CARTO key).
        // Shared logic: badge state, subdued "Saved" button, save/clear.
        const KEY_SETTINGS = {
            mapbox: { storageKey: 'arc_mapbox_token', inputId: 'mainMapboxToken', badgeId: 'mapboxStatusBadge', btnId: 'mapboxSaveBtn' },
            carto:  { storageKey: 'arc_carto_key',    inputId: 'mainCartoKey',    badgeId: 'cartoStatusBadge',  btnId: 'cartoSaveBtn' }
        };

        function initKeySetting(cfg) {
            const token = localStorage.getItem(cfg.storageKey) || '';
            const input = document.getElementById(cfg.inputId);
            const badge = document.getElementById(cfg.badgeId);
            const saveBtn = document.getElementById(cfg.btnId);

            if (input) input.value = token;

            if (badge) {
                if (token) {
                    badge.textContent = 'Active';
                    badge.style.background = '#34c759';
                    badge.style.color = 'white';
                } else {
                    badge.textContent = 'Not configured';
                    badge.style.background = '#e5e5ea';
                    badge.style.color = '#86868b';
                }
            }

            // When a token is saved: subdued button, read-only input until focused
            if (saveBtn && input) {
                const setSavedAppearance = () => {
                    saveBtn.textContent = 'Saved';
                    saveBtn.style.cssText = 'width:auto; flex:none; padding:8px 12px; background:var(--bg-app); color:var(--text-secondary); border:none; border-radius:8px; font-size:13px; font-weight:600; white-space:nowrap; cursor:default;';
                    saveBtn.disabled = true;
                    input.style.opacity = '0.7';
                };
                const setEditAppearance = () => {
                    input.style.opacity = '1';
                    saveBtn.textContent = 'Save';
                    saveBtn.style.cssText = 'width:auto; flex:none; padding:10px 16px; background:var(--accent); color:white; border:none; border-radius:8px; font-size:13px; font-weight:600; white-space:nowrap; cursor:pointer;';
                    saveBtn.disabled = false;
                };

                if (token) {
                    setSavedAppearance();
                    input.onfocus = setEditAppearance;
                    input.onblur = (e) => {
                        // If blur target is the save button, let the click go through
                        if (e.relatedTarget === saveBtn) return;
                        // Revert to saved appearance if value unchanged
                        if (input.value.trim() === token) setSavedAppearance();
                    };
                } else {
                    setEditAppearance();
                    input.onfocus = null;
                    input.onblur = null;
                }
            }
        }

        function saveKeySetting(cfg) {
            const input = document.getElementById(cfg.inputId);
            const token = input?.value.trim() || '';

            if (token) {
                localStorage.setItem(cfg.storageKey, token);
            } else {
                localStorage.removeItem(cfg.storageKey);
            }

            if (input) input.blur();
            initKeySetting(cfg);

            // Notify listeners on this page (other tabs get the real storage event)
            window.dispatchEvent(new StorageEvent('storage', {
                key: cfg.storageKey,
                newValue: token || null
            }));
        }

        window.saveMainMapboxToken = () => saveKeySetting(KEY_SETTINGS.mapbox);
        window.saveMainCartoKey = () => saveKeySetting(KEY_SETTINGS.carto);

        // Initialize key settings when page loads
        // Call directly since we're already in DOMContentLoaded/ready state
        initKeySetting(KEY_SETTINGS.mapbox);
        initKeySetting(KEY_SETTINGS.carto);

        // Populate month selector from monthKeys (works with IndexedDB)
        // Populate year and month selectors from database (v3.0 multi-year support)
        async function populateYearAndMonthSelectors() {
            // Extract unique years from monthKeys
            availableYears = [...new Set(monthKeys.map(mk => mk.split('-')[0]))].sort();
            
            // Populate year selector
            yearSelector.innerHTML = '';
            for (const year of availableYears) {
                const option = document.createElement('option');
                option.value = year;
                option.textContent = year;
                yearSelector.appendChild(option);
            }
            
            // Set current year
            if (currentMonth) {
                currentYear = currentMonth.split('-')[0];
                currentMonthNum = parseInt(currentMonth.split('-')[1]);
                yearSelector.value = currentYear;
            }
            
            // Populate month selector based on current year
            populateMonthSelector(currentYear);
            
            // Set month selector to current month
            if (currentMonthNum) {
                monthSelector.value = currentMonthNum;
            }
        }
        
        // Populate month selector with months that have data for selected year
        function populateMonthSelector(year) {
            monthSelector.innerHTML = '';
            
            // Defensive: if no year provided, try to get from monthKeys
            if (!year && monthKeys.length > 0) {
                year = monthKeys[monthKeys.length - 1].split('-')[0];
            }
            
            // Filter monthKeys to only this year
            const monthsInYear = monthKeys
                .filter(mk => mk.startsWith(year + '-'))
                .map(mk => parseInt(mk.split('-')[1]));
            
            // Create all 12 months but disable ones without data
            const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                               'July', 'August', 'September', 'October', 'November', 'December'];
            
            // Only show months that have data
            for (let m = 1; m <= 12; m++) {
                if (!monthsInYear.includes(m)) continue;
                
                const option = document.createElement('option');
                option.value = m;
                option.textContent = monthNames[m - 1];
                monthSelector.appendChild(option);
            }
            
            // Don't auto-select here - let loadAndDisplayMonth() handle it
            // This prevents the selector from jumping to wrong values
        }
        
        // Handle year change with smart month preservation
        async function switchYear() {
            const selectedYear = yearSelector.value;

            // Get months available in this year
            const monthsInYear = monthKeys
                .filter(mk => mk.startsWith(selectedYear + '-'))
                .map(mk => parseInt(mk.split('-')[1]));
            
            
            if (monthsInYear.length === 0) {
                logError(`❌ No data found for year ${selectedYear}`);
                // Reset year selector back to current year since selected year has no data
                yearSelector.value = currentYear;
                alert(`No data available for ${selectedYear}`);
                return;
            }
            
            // Update month selector for this year (disables unavailable months)
            populateMonthSelector(selectedYear);
            
            // Smart month selection logic:
            // 1. Try to preserve current month (e.g., Dec 2025 → Dec 2024)
            // 2. If not available, use closest earlier month (e.g., Dec → Nov → Oct...)
            // 3. If no earlier month, use first available (e.g., only Jan-Mar data → Mar)
            
            let targetMonth = null;
            
            if (currentMonthNum && monthsInYear.includes(currentMonthNum)) {
                // Same month exists in new year - use it!
                targetMonth = currentMonthNum;
                logDebug(`📅 Preserving month ${currentMonthNum} in year ${selectedYear}`);
            } else {
                // Find closest available month
                // First try earlier months (Dec→Nov→Oct...)
                for (let m = currentMonthNum - 1; m >= 1; m--) {
                    if (monthsInYear.includes(m)) {
                        targetMonth = m;
                        logDebug(`📅 Month ${currentMonthNum} not available, using earlier month ${m}`);
                        break;
                    }
                }
                
                // If no earlier month found, use latest available month
                if (!targetMonth) {
                    targetMonth = Math.max(...monthsInYear);
                    logDebug(`📅 No earlier month available, using latest month ${targetMonth}`);
                }
            }
            
            // Load the selected month via NavigationController
            const monthKey = `${selectedYear}-${String(targetMonth).padStart(2, '0')}`;
            
            // Clear selection state - we're jumping to a new month via dropdown
            NavigationController.reset();

            await NavigationController.selectMonth(monthKey);

            // Auto-select the first day of the new month
            const days = getDaysInCurrentMonth();
            if (days.length > 0) {
                NavigationController.selectDay(days[0], { instant: true });
            }
        }

        // Handle month change
        async function switchMonth() {
            const selectedYear = yearSelector.value;
            const selectedMonthNum = monthSelector.value;
            const monthKey = `${selectedYear}-${selectedMonthNum.padStart(2, '0')}`;

            // Clear selection state - we're jumping to a new month via dropdown
            NavigationController.reset();

            await NavigationController.selectMonth(monthKey);

            // Auto-select the first day of the new month
            const days = getDaysInCurrentMonth();
            if (days.length > 0) {
                NavigationController.selectDay(days[0], { instant: true });
            }
        }
        
        // Helper function to load and display a month
        async function loadAndDisplayMonth(monthKey) {
            logDebug(`🔄 loadAndDisplayMonth: ${monthKey}`);

            // Set currentMonth FIRST, unconditionally (fixes year selector bug)
            currentMonth = monthKey;

            // Ask photo server to prioritise EXIF enrichment for this month
            // (fire-and-forget — does not block navigation)
            if (window.ArcPhotos?.requestEnrichment) {
                window.ArcPhotos.requestEnrichment(monthKey);
            }

            // Load the month — from tour data if in tour mode, otherwise from database
            if (!generatedDiaries[monthKey]) {
                if (window.ArcShare?.isTourActive()) {
                    logDebug(`📥 Loading ${monthKey} from tour data...`);
                    window.ArcShare.loadMonthFromTourData(monthKey);
                } else {
                    logDebug(`📥 Loading ${monthKey} from database...`);
                    await loadMonthFromDatabase(monthKey);
                }
                // loadMonthFromDatabase/loadMonthFromTourData handles display and map updates
            } else {
                // Month already loaded, just display it
                displayDiary(currentMonth);
                updateMonthNavButtons();
                
                // Show month map for new month
                showMonthMap();
            }
            
            // Update tracking variables
            currentYear = monthKey.split('-')[0];
            currentMonthNum = parseInt(monthKey.split('-')[1]);
            
            // Update the selector UI elements to match
            yearSelector.value = currentYear;
            monthSelector.value = currentMonthNum;
            
            // Safety check: verify selector actually updated (can fail if dropdown was repopulated for different year)
            if (monthSelector.value != currentMonthNum) {
                logWarn(`⚠️ Month selector mismatch! Wanted ${currentMonthNum}, got "${monthSelector.value}". Repopulating...`);
                populateMonthSelector(currentYear);
                monthSelector.value = currentMonthNum;
            }
            
            
            // Update current month display (if element exists - modal may not be open yet)
            const currentMonthDisplay = document.getElementById('currentMonthDisplay');
            if (currentMonthDisplay) {
                currentMonthDisplay.textContent = formatMonthDisplay(monthKey);
            }

            // Auto-fetch photos from server for this month (progressive display).
            // Runs after diary is rendered — fetches enriched photos, stores in IDB,
            // then refreshes photo strips if any new ones were added.
            autoFetchPhotosForMonth(monthKey);
        }
        
        // Import More Files button handler
        function importMoreFiles() {
            // Close location search popup if open
            if (typeof window.closeSearchPopup === 'function') {
                window.closeSearchPopup();
            }

            // Delegate to import module if available
            if (window.ArcImport?.importMoreFiles) {
                return window.ArcImport.importMoreFiles();
            }

            // Fallback: original implementation
            const logDiv = document.getElementById('log');
            if (logDiv) logDiv.style.display = 'none';

            fileInput.value = '';
            selectedFiles = [];
            fileCount.textContent = '';

            document.getElementById('fileInputSection').style.display = 'block';
            document.getElementById('fileInputSection').scrollIntoView({ behavior: 'smooth' });
        }
        
        // Export database to JSON file
        async function exportDatabaseBackup() {
            const data = await exportDatabaseToJSON();
            
            if (!data) {
                alert('No data to export');
                return;
            }
            
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `arc-diary-backup-${new Date().toISOString().split('T')[0]}.json`;
            a.click();
            URL.revokeObjectURL(url);
            
            addLog(`✅ Exported ${data.dayCount} days to JSON backup`);
        }
        
        // Clear database and reset UI
        async function clearDatabaseAndReset() {
            await clearDatabase();
            generatedDiaries = Object.create(null);
            S.generatedDiaries = generatedDiaries; // sync to ArcState
            monthKeys = [];
            currentMonth = null;
            
            await updateDBStatusDisplay();
            
            // Close diary reader if open
            if (modalOverlay.style.display === 'block') {
                modalOverlay.style.display = 'none';
            }
            
            addLog('✅ Database cleared');
        }
        
        // ============================================================
        // Delete Days Modal
        // ============================================================

        function openDeleteModal() {
            const overlay = document.getElementById('deleteModalOverlay');
            if (!overlay) return;

            // Default date to currently viewed day or today
            const dayKey = (window.NavigationController && window.NavigationController.dayKey) || currentDayKey;
            const defaultDate = dayKey || new Date().toISOString().slice(0, 10);

            const singleInput = document.getElementById('deleteSingleDate');
            const startInput = document.getElementById('deleteStartDate');
            const endInput = document.getElementById('deleteEndDate');

            if (singleInput) singleInput.value = defaultDate;
            if (startInput) startInput.value = defaultDate;
            if (endInput) endInput.value = defaultDate;

            // Reset to single day mode
            const singleRadio = document.querySelector('input[name="deleteMode"][value="single"]');
            if (singleRadio) singleRadio.checked = true;

            document.getElementById('deleteSingleRow').style.display = '';
            document.getElementById('deleteRangeRow').style.display = 'none';

            overlay.style.display = 'flex';
            updateDeletePreview();
        }

        function closeDeleteModal() {
            const overlay = document.getElementById('deleteModalOverlay');
            if (overlay) overlay.style.display = 'none';
        }

        async function updateDeletePreview() {
            const mode = document.querySelector('input[name="deleteMode"]:checked')?.value || 'single';
            const preview = document.getElementById('deletePreview');
            const deleteBtn = document.getElementById('deleteConfirmBtn');
            const singleRow = document.getElementById('deleteSingleRow');
            const rangeRow = document.getElementById('deleteRangeRow');

            // Show/hide date inputs based on mode
            if (singleRow) singleRow.style.display = (mode === 'single') ? '' : 'none';
            if (rangeRow) rangeRow.style.display = (mode === 'range') ? '' : 'none';

            if (mode === 'all') {
                const stats = await getDBStats();
                if (preview) {
                    preview.style.color = '#ff3b30';
                    preview.textContent = `⚠️ All ${stats.dayCount.toLocaleString()} days will be permanently deleted`;
                }
                if (deleteBtn) deleteBtn.disabled = stats.dayCount === 0;
                return;
            }

            let startKey, endKey;
            if (mode === 'single') {
                const val = document.getElementById('deleteSingleDate')?.value;
                if (!val) {
                    if (preview) { preview.style.color = '#86868b'; preview.textContent = 'Select a date'; }
                    if (deleteBtn) deleteBtn.disabled = true;
                    return;
                }
                startKey = endKey = val;
            } else {
                startKey = document.getElementById('deleteStartDate')?.value;
                endKey = document.getElementById('deleteEndDate')?.value;
                if (!startKey || !endKey) {
                    if (preview) { preview.style.color = '#86868b'; preview.textContent = 'Select start and end dates'; }
                    if (deleteBtn) deleteBtn.disabled = true;
                    return;
                }
                if (startKey > endKey) {
                    if (preview) { preview.style.color = '#ff3b30'; preview.textContent = 'Start date must be before end date'; }
                    if (deleteBtn) deleteBtn.disabled = true;
                    return;
                }
            }

            try {
                const dayKeys = await getDayKeysInRange(startKey, endKey);
                if (dayKeys.length === 0) {
                    if (preview) { preview.style.color = '#86868b'; preview.textContent = 'No days found in this range'; }
                    if (deleteBtn) deleteBtn.disabled = true;
                } else {
                    const label = dayKeys.length === 1
                        ? `1 day will be deleted (${dayKeys[0]})`
                        : `${dayKeys.length} days will be deleted (${dayKeys[0]} to ${dayKeys[dayKeys.length - 1]})`;
                    if (preview) { preview.style.color = '#ff3b30'; preview.textContent = label; }
                    if (deleteBtn) deleteBtn.disabled = false;
                }
            } catch (err) {
                if (preview) { preview.style.color = '#ff3b30'; preview.textContent = 'Error reading database'; }
                if (deleteBtn) deleteBtn.disabled = true;
            }
        }

        async function getDayKeysInRange(startKey, endKey) {
            if (!db) return [];
            return new Promise((resolve, reject) => {
                const tx = db.transaction(['days'], 'readonly');
                const store = tx.objectStore('days');
                const range = IDBKeyRange.bound(startKey, endKey);
                const req = store.getAllKeys(range);
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => reject(req.error);
            });
        }

        async function confirmDeleteDays() {
            const mode = document.querySelector('input[name="deleteMode"]:checked')?.value || 'single';

            if (mode === 'all') {
                if (confirm('Are you sure you want to clear the entire database? This cannot be undone.')) {
                    closeDeleteModal();
                    await clearDatabaseAndReset();
                }
                return;
            }

            let startKey, endKey;
            if (mode === 'single') {
                startKey = endKey = document.getElementById('deleteSingleDate')?.value;
            } else {
                startKey = document.getElementById('deleteStartDate')?.value;
                endKey = document.getElementById('deleteEndDate')?.value;
            }

            if (!startKey || !endKey) return;

            const dayKeys = await getDayKeysInRange(startKey, endKey);
            if (dayKeys.length === 0) return;

            const label = dayKeys.length === 1
                ? `Delete ${dayKeys[0]}? This cannot be undone.`
                : `Delete ${dayKeys.length} days (${dayKeys[0]} to ${dayKeys[dayKeys.length - 1]})? This cannot be undone.`;

            if (!confirm(label)) return;

            closeDeleteModal();
            const count = await deleteDaysFromDB(dayKeys);
            addLog(`🗑️ Deleted ${count} day${count !== 1 ? 's' : ''}`);
        }

        async function deleteDaysFromDB(dayKeys) {
            if (!db || dayKeys.length === 0) return 0;

            // Delete from days, dailySummaries, locationVisits, and reset sync timestamps
            const stores = ['days', 'metadata'];
            if (db.objectStoreNames.contains('dailySummaries')) stores.push('dailySummaries');
            if (db.objectStoreNames.contains('locationVisits')) stores.push('locationVisits');

            await new Promise((resolve, reject) => {
                const tx = db.transaction(stores, 'readwrite');
                const daysStore = tx.objectStore('days');
                const metaStore = tx.objectStore('metadata');
                const summaryStore = stores.includes('dailySummaries') ? tx.objectStore('dailySummaries') : null;
                const visitStore = stores.includes('locationVisits') ? tx.objectStore('locationVisits') : null;

                for (const dayKey of dayKeys) {
                    daysStore.delete(dayKey);
                    if (summaryStore) summaryStore.delete(dayKey);

                    // Delete locationVisits for this dayKey via index
                    if (visitStore) {
                        const dayIndex = visitStore.index('dayKey');
                        const cursor = dayIndex.openCursor(IDBKeyRange.only(dayKey));
                        cursor.onsuccess = (e) => {
                            const c = e.target.result;
                            if (c) { c.delete(); c.continue(); }
                        };
                    }
                }

                // Reset sync timestamps so next import will re-process deleted days
                metaStore.delete('lastBackupSync');
                metaStore.delete('lastSync');

                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });

            // Rebuild location aggregates
            if (db.objectStoreNames.contains('locationVisits')) {
                try { await rebuildLocationsAggregate(); } catch (e) { logWarn('Location rebuild failed:', e); }
            }

            // Clear memory caches
            for (const dayKey of dayKeys) {
                const monthKey = dayKey.substring(0, 7);
                if (generatedDiaries[monthKey]) {
                    delete generatedDiaries[monthKey].days?.[dayKey];
                    delete generatedDiaries[monthKey].locationsByDay?.[dayKey];
                    delete generatedDiaries[monthKey].routesByDay?.[dayKey];
                }
            }

            // Update UI
            await updateDBStatusDisplay();

            // If diary is open, close it (simplest safe approach)
            if (modalOverlay && modalOverlay.style.display === 'block') {
                modalOverlay.style.display = 'none';
            }

            return dayKeys.length;
        }

        let selectedFiles = [];
        let generatedDiaries = S.generatedDiaries; // shared with arc-db.js via ArcState
        let currentMonth = null;
        let monthKeys = [];
        
        // Import type/backup UI — delegated to import.js

        // Backup import functions — delegated to import.js
        // (selectBackupFolder, handleBackupFolderSelected, importFromBackupDir, importFromBackupFiles, etc.)

        // REMOVED: setupBackupImportHandler, selectBackupFolder, handleBackupFolderSelected,
        // selectBackupFolderModern, readJsonFilesFromHexDirs, getRecentMonthKeys, getRecentWeekKeys,
        // readFileAsJson, toRecordArray, mapArcEditorActivityType, normalizeBackupItem,
        // normalizeBackupPlace, normalizeBackupNote, normalizeBackupSample,
        // createBackupImportDiagnostics, logBackupImportDiagnostics, orderItemsByLinkedList,
        // readGzippedFileAsJson, importFromBackupDir, importFromBackupFiles,
        // getISOWeek, getISOWeekUTC, getAdjacentWeekKeys, getCandidateWeekKeysForItem
        // All moved to import.js (Phase 2 modularization)

        // ── backup import section removed ── see import.js ──

        // Track days added/updated in last import (for diary display)
        // Synced from import.js via deps.updateImportTracking
        let importAddedDays = [];
        let importUpdatedDays = [];
        let importChangedItemIds = new Set(); // itemIds changed in last import (for + bullet)

        // Year/Month tracking for selector
        let currentYear = null;
        let currentMonthNum = null; // 1-12
        let availableYears = []; // List of years that have data
        
        // Map state
        let mapMode = null; // 'day' or 'month'
        let currentDayKey = null;
        let allSearchMatches = [];
        let currentSearchIndex = -1;
        let currentMonthMatches = [];
        let originalContent = '';
        
        // Favorites state
        const FAVORITES_STORAGE_KEY = 'arcDiaryFavorites';
        const MAX_FAVORITES = 12;
        let favorites = [];
        let searchDropdownVisible = false;
        
        // Favorites management functions
        function loadFavorites() {
            try {
                const stored = localStorage.getItem(FAVORITES_STORAGE_KEY);
                favorites = stored ? JSON.parse(stored) : [];
                logDebug(`⭐ Loaded ${favorites.length} favorites`);
            } catch (error) {
                logError('Error loading favorites:', error);
                favorites = [];
            }
        }
        
        function saveFavorites() {
            try {
                localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
                logDebug(`⭐ Saved ${favorites.length} favorites`);
            } catch (error) {
                logError('Error saving favorites:', error);
            }
        }
        
        function isFavorite(lat, lng) {
            // Check if location is in favorites (with tolerance for GPS precision)
            return favorites.some(fav => 
                Math.abs(fav.lat - lat) < 0.0001 && 
                Math.abs(fav.lng - lng) < 0.0001
            );
        }
        
        function addFavorite(name, lat, lng, altitude = null, monthKey = null, dayKey = null) {
            if (favorites.length >= MAX_FAVORITES) {
                alert(`Maximum ${MAX_FAVORITES} favorites reached. Please remove one first.`);
                return false;
            }
            
            if (isFavorite(lat, lng)) {
                return false; // Already favorited
            }
            
            favorites.push({
                name: name,
                lat: lat,
                lng: lng,
                altitude: altitude,
                monthKey: monthKey || currentMonth,  // Store current month
                dayKey: dayKey || currentDayKey,      // Store current day
                addedDate: new Date().toISOString()
            });
            
            saveFavorites();
            updateFavouriteTags(); // Update diary display
            return true;
        }
        
        function removeFavorite(lat, lng) {
            const initialLength = favorites.length;
            favorites = favorites.filter(fav => 
                Math.abs(fav.lat - lat) >= 0.0001 || 
                Math.abs(fav.lng - lng) >= 0.0001
            );
            
            if (favorites.length < initialLength) {
                saveFavorites();
                updateFavouriteTags(); // Update diary display
                return true;
            }
            return false;
        }
        
        function toggleFavorite(name, lat, lng, altitude = null, monthKey = null, dayKey = null) {
            if (isFavorite(lat, lng)) {
                removeFavorite(lat, lng);
                return false; // Removed
            } else {
                addFavorite(name, lat, lng, altitude, monthKey, dayKey);
                return true; // Added
            }
        }


        // ========================================
        // Events — Bridge to events.js
        // ========================================

        const {
            createEvent,
            updateEvent,
            deleteEvent,
            getEventById,
            getAllEvents,
            getEventsForDay,
            getEventsForDateTime,
            getEventsInRange,
            getEventCategory,
            addEventCategory,
            updateEventCategory,
            deleteEventCategory,
            exportEventsData,
            importEventsData,
            openEventSlider,
            openEventList,
            closeEventSlider,
            cancelEventEdit,
            navigateToEvent,
            setEventBoundMode,
            handleEventBoundSelection,
            updateEventBoundFromInput,
            saveEvent: saveEventFn,
            deleteCurrentEvent,
            startNewEvent,
            openCategoryManager,
            closeCategoryManager,
            updateCategoryColor,
            updateCategoryName,
            deleteCategoryFromManager,
            addNewCategory,
            getEventCreationState,
            getEventBoundMode,
            setUICallbacks: _setEventsCallbacks,
        } = window.ArcEvents;


        let map = null;
        let currentTileLayer = null;
        let currentMapStyle = 'street';
        let mapResizeObserver = null;
        let markerLayer = null;
        let clusterGroup = null;
        let photoMarkerLayer = null;
        let cancelProcessing = false;
        let dayRoutePolyline = null;
        let allRouteSegments = [];
        let allCircleMarkers = []; // Track circle markers for zoom-based resizing
        
        // Popup delay functions
        let pendingPopupTimer = null;
        const POPUP_DELAY_MS = 400;
        
        function openPopupDelayed(target, delay = POPUP_DELAY_MS) {
            if (pendingPopupTimer) {
                clearTimeout(pendingPopupTimer);
                pendingPopupTimer = null;
            }
            
            pendingPopupTimer = setTimeout(() => {
                pendingPopupTimer = null;
                if (target && target.openPopup) {
                    target.openPopup();
                    updatePopupZoomLevel();
                }
            }, delay);
        }
        
        function cancelPendingPopup() {
            if (pendingPopupTimer) {
                clearTimeout(pendingPopupTimer);
                pendingPopupTimer = null;
            }
        }


        // Calculate marker radius based on zoom level (like Arc Timeline)
        function getMarkerRadius(zoom) {
            // REVERSED LOGIC: Smaller when zoomed out (to avoid confusion with cluster markers)
            // Larger when zoomed in (better for touch interaction)
            // Cluster markers are 40px, so stay well below that when zoomed out
            if (zoom <= 10) return 7;   // Zoomed out: 14px diameter (country view)
            if (zoom <= 13) return 8;   // Medium zoom: 16px diameter
            if (zoom <= 15) return 10;  // Getting closer: 20px diameter
            return 12;                  // Zoomed in: 24px diameter (street level)
        }
        
        // Update zoom level in any open popup (dynamically updates as user zooms)
        function updatePopupZoomLevel() {
            if (!map) return;
            
            const currentZoom = Math.round(map.getZoom() * 10) / 10; // Round to 1 decimal
            const openPopup = map._popup;
            
            if (openPopup) {
                // Skip measure popup and route popup - they shouldn't show zoom
                if (MeasurementTool.isMeasurePopup(openPopup)) {
                    return;
                }
                if (openPopup.options?.className === 'route-popup') {
                    return;
                }
                
                const content = openPopup.getContent();
                // Skip popups with DOM element content (e.g. photo popups)
                if (typeof content !== 'string') return;
                // Remove existing zoom line if present
                const contentWithoutZoom = content.replace(/<div class="popup-zoom".*?<\/div>/, '');
                // Add updated zoom line
                const newContent = contentWithoutZoom + `<div class="popup-zoom" style="margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.2); font-size: 11px; opacity: 0.7;">Zoom: ${currentZoom}</div>`;
                openPopup.setContent(newContent);
            }
        }
        
        // Set default date range - removed in v3.0 (date range inputs no longer exist)
        
        // Quick year range selector
        // selectYearRange function removed - date range inputs no longer exist in v3.0
        
        // Display version
        document.getElementById('appVersion').textContent = APP_VERSION;
        
        // Year button population removed - Quick Select buttons no longer exist in v3.0
        
        // Diary view filter handler is now global applyDiaryViewFilter()
        
        // Raw timeline toggle removed
        
        fileInput.addEventListener('change', async (e) => {
            const allFiles = Array.from(e.target.files);

            // Load custom place names from Arc export (places/*.json), if present
            await loadPlacesFromSelectedFiles(allFiles);
            
            selectedFiles = allFiles.filter(file => {
                return /^\d{4}-\d{2}-\d{2}\.json(\.gz)?$/.test(file.name);
            });
            
            const totalFiles = allFiles.length;
            const validFiles = selectedFiles.length;
            
            if (validFiles === 0) {
                fileCount.textContent = `No valid daily JSON files found in this folder`;
                fileCount.style.color = '#d32f2f';
            } else {
                fileCount.textContent = `Found ${validFiles} daily JSON file${validFiles !== 1 ? 's' : ''} - Processing...`;
                if (validFiles < totalFiles) {
                    fileCount.textContent += ` (${totalFiles - validFiles} other files ignored)`;
                }
                fileCount.style.color = '#388e3c';
                fileCount.style.fontWeight = '600';
                
                // v3.0: Import to IndexedDB instead of generating in-memory
                await importFilesToDatabase();
            }
        });
        
        // Initialize import module (if loaded)
        // (setupBackupImportHandler is now called inside import.js init)
        if (window.ArcImportModule) {
            window.ArcImportModule.init({
                // Database access
                getDB: () => S.db,
                ensureDb: ensureDb,
                getDayFromDB: getDayFromDB,
                getLocalDayKey: getLocalDayKey,
                getStoredDisplayNameForTimelineItem: getStoredDisplayNameForTimelineItem,
                getStoredActivityTypeForTimelineItem: getStoredActivityTypeForTimelineItem,

                // State access
                getSelectedFiles: () => selectedFiles,
                getCancelProcessing: () => cancelProcessing,
                setCancelProcessing: (val) => { cancelProcessing = val; },

                // Metadata functions
                getMetadata: getMetadata,
                saveMetadata: saveMetadata,

                // UI functions
                addLog: addLog,
                updateDBStatusDisplay: updateDBStatusDisplay,
                loadMostRecentMonth: loadMostRecentMonth,

                // Data processing
                decompressFile: decompressFile,
                applyImportFixes: applyImportFixes,

                // Cache management
                invalidateMonthCache: (affectedMonths) => {
                    affectedMonths.forEach(monthKey => {
                        if (generatedDiaries[monthKey]) {
                            logDebug(`🗑️ Invalidating cache for ${monthKey}`);
                            delete generatedDiaries[monthKey];
                        }
                    });
                },

                // Places management
                updatePlacesById: (placeLookup) => {
                    for (const [placeId, place] of placeLookup) {
                        if (place.name) {
                            placesById[placeId] = place.name;
                        }
                    }
                    saveMetadata('placesById', placesById);
                },

                // Analysis update
                updateAnalysisDataInBackground: updateAnalysisDataInBackground,

                // File input reset
                resetFileInput: () => {
                    fileInput.value = '';
                    selectedFiles = [];
                    fileCount.textContent = '';
                },

                // Update import tracking (syncs import.js state to app.js)
                updateImportTracking: (added, updated, changedIds) => {
                    importAddedDays = added || [];
                    importUpdatedDays = updated || [];
                    importChangedItemIds = changedIds instanceof Set ? changedIds : new Set(changedIds || []);
                }
            });
            logInfo('📦 Import module connected');
        }

        async function openDiaryReader(skipMapInit = false) {
            // Check if we have data - either in old generatedDiaries or in IndexedDB
            const hasOldData = Object.keys(generatedDiaries).length > 0;
            let hasDbData = db && monthKeys && monthKeys.length > 0;
            
            // If DB exists but monthKeys not loaded, try loading
            if (db && !hasDbData) {
                try {
                    await loadMostRecentMonth();
                    hasDbData = monthKeys && monthKeys.length > 0;
                } catch (e) {
                    console.error('Failed to load data:', e);
                }
            }
            
            if (!hasOldData && !hasDbData) {
                alert('Please import data first');
                return;
            }
				modalOverlay.style.display = 'block';
				document.body.style.overflow = 'hidden';
				
				const modalDialog = document.querySelector('.modal-dialog');
				
				// Prevent visible “jump”: initialise hidden, lock position, then fade in
				if (modalDialog) {
					 modalDialog.style.animation = 'none';              // avoid slideIn (uses transform)
					 modalDialog.style.transition = 'opacity 0.15s ease';
					 modalDialog.style.opacity = '0';
					 modalDialog.style.visibility = 'hidden';
				}
				
				if (modalDialog && !modalDialog.dataset.positionFixed) {
					 requestAnimationFrame(() => {
						  // While still hidden, capture where it is and lock that as top/left
						  const rect = modalDialog.getBoundingClientRect();
						  modalDialog.style.top = rect.top + 'px';
						  modalDialog.style.left = rect.left + 'px';
						  modalDialog.style.transform = 'none';
						  modalDialog.dataset.positionFixed = 'true';
				
						  // Next frame: reveal (now it will appear already “settled”)
						  requestAnimationFrame(() => {
								modalDialog.style.visibility = 'visible';
								modalDialog.style.opacity = '1';
						  });
					 });
				} else if (modalDialog) {
					 // Already fixed: just reveal cleanly
					 requestAnimationFrame(() => {
						  modalDialog.style.visibility = 'visible';
						  modalDialog.style.opacity = '1';
					 });
				}            
            
				// Re-render diary on open to restore click handlers (search/innerHTML operations can wipe them)
				if (!currentMonth) {
					 currentMonth = monthKeys[0] || monthSelector.value;
				}
				if (currentMonth) {
					 // Set year and month from currentMonth
					 currentYear = currentMonth.split('-')[0];
					 currentMonthNum = parseInt(currentMonth.split('-')[1]);
					 
					 // Populate selectors with options FIRST
					 await populateYearAndMonthSelectors();
					 
					 // CRITICAL: Reload from DB if cache was invalidated (e.g., after import)
					 if (!generatedDiaries[currentMonth]) {
					     logDebug(`📥 Cache miss for ${currentMonth}, reloading from DB...`);
					     await loadMonthFromDatabase(currentMonth);
					 } else {
					     displayDiary(currentMonth, true); // skipSearch=true, but rebind all click handlers
					 }
				}
				
				// Wait for initialization to complete
				await new Promise(resolve => {
					setTimeout(() => {
						 initializeMapPanel(skipMapInit);
						 initializeDiaryResize();
						 initPhotoSliderResize();
						 initializeResponsiveDiaryHeader();
						 
						 // Set build number in diary header
						 const diaryBuild = document.getElementById('diaryBuild');
						 if (diaryBuild) {
						     diaryBuild.textContent = `Build ${BUILD}`;
						 }
						 
						 restoreDiaryFontSize();
						 initializeFocusHandling();
						 // Load saved transparency setting from localStorage
						 loadTransparencySetting();
						 // Set initial transparency based on map style (unless custom value is set)
						 updateDiaryTransparencyForMapStyle(currentMapStyle);
						 
						 // Initialize NavigationController viewport margins
						 const diaryFloat = document.querySelector('.diary-float');
						 const statsFloat = document.getElementById('statsFloat');
						 if (diaryFloat) {
						     const diaryWidth = diaryFloat.offsetWidth || 0;
						     const statsWidth = (statsFloat && statsFloat.style.display !== 'none') ? (statsFloat.offsetWidth || 0) : 0;
						     NavigationController.updateViewportMargins({
						         left: diaryWidth,
						         right: statsWidth,
						         sliderLeft: 0
						     }, { delay: 0 });
						 }
						 
						 // Resolve after everything is initialized
						 resolve();
					}, 100);
				});
				
				// Handle URL parameters (deep links from Analysis tool)
				await handleUrlParameters();
        }
        
        // Handle URL parameters for deep linking (e.g., ?day=2024-03-15 or ?date=2024-03-15 or ?month=2024-03)
        // Communication interface with standalone Analysis tool
        async function handleUrlParameters() {
            const urlParams = new URLSearchParams(window.location.search);
            const dayParam = urlParams.get('day') || urlParams.get('date');
            const monthParam = urlParams.get('month');
            
            // Clear URL params after reading (don't pollute browser history)
            if (dayParam || monthParam) {
                window.history.replaceState({}, '', window.location.pathname);
            }
            
            if (dayParam && /^\d{4}-\d{2}-\d{2}$/.test(dayParam)) {
                logDebug(`🔗 URL parameter: day=${dayParam}`);
                
                // Navigate via NavigationController
                await NavigationController.selectEntry(null, dayParam, { source: 'url' });
            } else if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
                logDebug(`🔗 URL parameter: month=${monthParam}`);
                
                // Navigate to month view
                await navigateToMonth(monthParam);
            }
        }
        
        function closeDiaryReader() {
            // End tour mode if active (before hiding modal)
            if (window.ArcShare?.isTourActive()) {
                window.ArcShare.closeTour();
            }

            modalOverlay.style.display = 'none';
            document.body.style.overflow = 'auto';

            // Close route search popup if open
            if (typeof window.closeSearchPopup === 'function') {
                window.closeSearchPopup();
            }

				// Just reset the search UI state.
				searchInput.value = '';
				searchCount.textContent = '';
				currentSearchIndex = -1;
				allSearchMatches = [];
				currentMonthMatches = [];
				prevSearchBtn.disabled = true;
				nextSearchBtn.disabled = true;
            
            // Reset modal position for next open
            const modalDialog = document.querySelector('.modal-dialog');
            if (modalDialog) {
					 modalDialog.style.top = '50%';
					 modalDialog.style.left = '50%';
					 modalDialog.style.transform = 'translate(-50%, -50%)';
					 delete modalDialog.dataset.positionFixed;
				
					 // Reset visibility/animation overrides used for no-jump opening
					 modalDialog.style.opacity = '';
					 modalDialog.style.visibility = '';
					 modalDialog.style.transition = '';
					 modalDialog.style.animation = '';
				
					 // Reset draggable init so it reinitializes properly
					 const header = document.querySelector('.modal-header');
					 if (header) delete header.dataset.draggableInit;
				}
            
            if (mapResizeObserver) {
                mapResizeObserver.disconnect();
                mapResizeObserver = null;
            }
        }
        
        async function navigateMonth(direction) {
            const currentIndex = monthKeys.indexOf(currentMonth);
            const newIndex = currentIndex + direction;
            
            if (newIndex >= 0 && newIndex < monthKeys.length) {
                const newMonth = monthKeys[newIndex];
                
                // Use helper function to load and display
                await loadAndDisplayMonth(newMonth);
                
                // Update year and month selectors
                yearSelector.value = currentYear;
                monthSelector.value = currentMonthNum;
                
                // Reset day index
                currentDayIndex = -1;
                
                // Update nav buttons
                updateMonthNavButtons();
            }
        }
        
        function updateMonthNavButtons() {
            const currentIndex = monthKeys.indexOf(currentMonth);
            prevMonthBtn.disabled = currentIndex <= 0;
            nextMonthBtn.disabled = currentIndex >= monthKeys.length - 1;
        }
        
        // Day navigation
        let currentDayIndex = 0;
        let currentLocationIndex = 0; // Track current location for up/down navigation
        
        
        // ============================================================
        // NAVIGATION CONTROLLER (ES6 Class)
        // Single source of truth for navigation state.
        // All navigation must go through this controller.
        // See: STATE_MODEL.md for rules.
        // ============================================================
        class NavigationControllerClass {
            // ═══════════════════════════════════════════════════════════════
            // PRIVATE STATE - only this class can modify
            // ═══════════════════════════════════════════════════════════════
            #monthKey = null;
            #dayKey = null;
            #entryId = null;
            #entryIndex = 0;
            #atDayLevel = false;
            #renderVersion = 0;
            #internalCall = false;
            #panVersion = 0;    // Incremented on each pan — stale animations check this
            #lastPanTime = 0;   // Timestamp of last panToWithOffset call

            // Viewport margin state (pixels from each edge that are obstructed)
            #margins = {
                left: 0,      // Diary panel width
                sliderLeft: 0, // Search slider width (added to left)
                right: 0,     // Stats panel width
                top: 95,      // Title bar (8px margin + 72px height + 15px gap)
                bottom: 0
            };
            
            // ═══════════════════════════════════════════════════════════════
            // PUBLIC GETTERS - read-only access to state
            // ═══════════════════════════════════════════════════════════════
            get monthKey() { return this.#monthKey; }
            get dayKey() { return this.#dayKey; }
            get entryId() { return this.#entryId; }
            get entryIndex() { return this.#entryIndex; }
            get atDayLevel() { return this.#atDayLevel; }
            get renderVersion() { return this.#renderVersion; }
            get margins() { return { ...this.#margins }; }  // Return copy to prevent mutation
            
            // Legacy getters for backwards compatibility
            get selectedMonthKey() { return this.#monthKey; }
            get selectedDayKey() { return this.#dayKey; }
            get selectedEntryId() { return this.#entryId; }
            get selectedEntryIndex() { return this.#entryIndex; }
            
            /**
             * Get current map padding for fitBounds operations
             * @returns {{paddingTopLeft: [number, number], paddingBottomRight: [number, number]}}
             */
            get mapPadding() {
                const buffer = 20; // Extra buffer around content
                return {
                    paddingTopLeft: [this.#margins.left + this.#margins.sliderLeft + buffer, this.#margins.top + buffer],
                    paddingBottomRight: [this.#margins.right + buffer, this.#margins.bottom + buffer]
                };
            }
            
            // ═══════════════════════════════════════════════════════════════
            // VIEWPORT MARGIN MANAGEMENT
            // ═══════════════════════════════════════════════════════════════
            
            /**
             * Update viewport margins and refit map to new bounds
             * @param {Object} margins - Partial margins to update {left?, sliderLeft?, right?, top?, bottom?}
             * @param {Object} options - {animate?: boolean, delay?: number}
             */
            updateViewportMargins(margins, options = {}) {
                const { animate = true, delay = 0, noRefit = false } = options;
                
                // Update only provided margins
                if (margins.left !== undefined) this.#margins.left = margins.left;
                if (margins.sliderLeft !== undefined) this.#margins.sliderLeft = margins.sliderLeft;
                if (margins.right !== undefined) this.#margins.right = margins.right;
                if (margins.top !== undefined) this.#margins.top = margins.top;
                if (margins.bottom !== undefined) this.#margins.bottom = margins.bottom;
                
                logDebug(`🗺️ updateMargins: L=${this.#margins.left} slider=${this.#margins.sliderLeft} R=${this.#margins.right} T=${this.#margins.top}`);

                // Reposition elevation panel if visible
                if (typeof positionElevationPanel === 'function') {
                    positionElevationPanel();
                }

                // Skip refit entirely if explicitly requested (caller handles positioning)
                if (noRefit) {
                    if (map) map.invalidateSize();
                    return;
                }
                
                // Refit map after optional delay (for animations)
                const doRefit = () => {
                    if (!map) return;
                    
                    map.invalidateSize();
                    
                    // Skip refit if fitBounds was called recently (within 500ms)
                    // This prevents margin changes from overriding intentional zoom operations
                    const timeSinceFitBounds = Date.now() - (window._lastFitBoundsTime || 0);
                    if (timeSinceFitBounds < 500) {
                        logDebug(`🗺️ updateMargins: skipping refit (fitBounds was ${timeSinceFitBounds}ms ago)`);
                        return;
                    }

                    // Skip refit if a panToWithOffset is still animating (within 800ms)
                    // This prevents margin updates from overriding an in-progress location pan
                    const timeSinceLastPan = Date.now() - this.#lastPanTime;
                    if (timeSinceLastPan < 800) {
                        logDebug(`🗺️ updateMargins: skipping refit (pan was ${timeSinceLastPan}ms ago)`);
                        return;
                    }
                    
                    // If route search has active route, refit to those bounds
                    if (window.routeSearchLayer) {
                        map.fitBounds(window.routeSearchLayer.getBounds(), { padding: [50, 50] });
                        return;
                    }
                    
                    // If we have a highlighted location entry, pan to it
                    const highlighted = document.querySelector('li.diary-highlight .location-data');
                    if (highlighted) {
                        const lat = parseFloat(highlighted.dataset.lat);
                        const lng = parseFloat(highlighted.dataset.lng);
                        if (!isNaN(lat) && !isNaN(lng)) {
                            this.#panToWithOffset(lat, lng, null, animate);
                            return;
                        }
                    }
                    
                    // Refit bounds with current padding
                    refitMapBounds(true);
                };
                
                if (delay > 0) {
                    setTimeout(doRefit, delay);
                } else {
                    doRefit();
                }
            }
            
            /**
             * Pan map to location with offset for obstructed areas
             * @private
             */
            #panToWithOffset(lat, lng, zoom = null, animate = true) {
                if (!map) return;
                this.#panVersion++;
                this.#lastPanTime = Date.now();

                // Close any open popup so it doesn't auto-pan the map
                map.closePopup();

                // Calculate offset to center target in visible area (between UI panels)
                // Visible area: left edge at (left + sliderLeft), right edge at (mapWidth - right)
                // To center: shift map by (leftObstruction - rightObstruction) / 2
                const leftObstruction = this.#margins.left + this.#margins.sliderLeft;
                const rightObstruction = this.#margins.right;
                const horizontalOffsetPixels = (leftObstruction - rightObstruction) / 2;
                
                // Vertical: shift by (topObstruction - bottomObstruction) / 2
                const topObstruction = this.#margins.top;
                const bottomObstruction = this.#margins.bottom;
                const verticalOffsetPixels = (topObstruction - bottomObstruction) / 2;
                
                // Visual debug: show target point on map (persists until next command)
                if (window.__ARC_DEBUG_LOGS__) {
                    // Remove all previous debug elements
                    if (window._debugBoundsRect) {
                        window._debugBoundsRect.remove();
                        window._debugBoundsRect = null;
                    }
                    if (window._debugBoundsLabel) {
                        window._debugBoundsLabel.remove();
                        window._debugBoundsLabel = null;
                    }
                    if (window._debugTargetMarker) {
                        window._debugTargetMarker.remove();
                    }
                    if (window._debugTargetLabel) {
                        window._debugTargetLabel.remove();
                    }
                    
                    // Draw circle at target location
                    window._debugTargetMarker = L.circleMarker([lat, lng], {
                        radius: 15,
                        color: '#00ff00',
                        weight: 3,
                        fillColor: '#00ff00',
                        fillOpacity: 0.3,
                        interactive: false
                    }).addTo(map);
                    
                    // Add label
                    window._debugTargetLabel = L.marker([lat, lng], {
                        icon: L.divIcon({
                            className: 'debug-target-label',
                            html: `<div style="background:rgba(0,200,0,0.8);color:white;padding:2px 6px;border-radius:3px;font-size:11px;white-space:nowrap;">panTo</div>`,
                            iconSize: [60, 20],
                            iconAnchor: [30, -10]
                        }),
                        interactive: false
                    }).addTo(map);
                }
                
                const targetZoom = zoom !== null ? zoom : map.getZoom();
                const targetPoint = map.project([lat, lng], targetZoom);
                const offsetPoint = L.point(
                    targetPoint.x - horizontalOffsetPixels,
                    targetPoint.y + verticalOffsetPixels
                );
                const offsetLatLng = map.unproject(offsetPoint, targetZoom);

                logDebug(`📍 panTo: input=(${lat.toFixed(5)},${lng.toFixed(5)}) offset=(${horizontalOffsetPixels.toFixed(0)}px,${verticalOffsetPixels.toFixed(0)}px) zoom=${targetZoom}`);

                // Calculate zoom delta for adaptive animation speed
                const currentZoom = map.getZoom();
                const zoomDelta = Math.abs(targetZoom - currentZoom);
                
                // Slow down animation for large zoom changes (> 3 levels)
                let duration = 0.8;
                if (zoomDelta > 3) {
                    duration = 0.4 + (zoomDelta * 0.15); // Base 0.4s + 0.15s per zoom level
                    duration = Math.min(duration, 1.5); // Cap at 1.5s
                    logDebug(`📍 panTo: zoomDelta=${zoomDelta.toFixed(1)}, duration=${duration.toFixed(2)}s`);
                }
                
                const animateOptions = animate ? { animate: true, duration } : { animate: false };
                
                if (zoom !== null) {
                    map.setView(offsetLatLng, zoom, animateOptions);
                } else {
                    map.panTo(offsetLatLng, animateOptions);
                }
            }
            
            /**
             * Public method to pan to a location with viewport offset
             * Used by map display functions
             */
            panToLocation(lat, lng, zoom = null, animate = true) {
                this.#panToWithOffset(lat, lng, zoom, animate);
            }
            
            // ═══════════════════════════════════════════════════════════════
            // PUBLIC ACTIONS - the ONLY way to change state
            // ═══════════════════════════════════════════════════════════════
            
            /**
             * Reset selection state (e.g., after month dropdown change)
             * Clears day/entry selection, puts controller in "no selection" state
             */
            reset() {
                logDebug(`🎯 NavigationController.reset()`);
                this.#dayKey = null;
                this.#entryId = null;
                this.#entryIndex = 0;
                this.#atDayLevel = false;
                
                // Sync legacy globals
                currentDayIndex = -1;
                currentLocationIndex = 0;
                
                // Clear highlights
                clearDayHighlights();
                clearLocationHighlights();
            }
            
            /**
             * Select a month - loads and displays the month
             * @param {string} monthKey - YYYY-MM format
             * @returns {Promise<boolean>} - true if successful
             */
            async selectMonth(monthKey, options = {}) {
                if (!this.#internalCall) {
                    this.#renderVersion++;
                }
                const version = this.#renderVersion;
                
                logDebug(`🎯 NavigationController.selectMonth(${monthKey})`);
                
                // Clear route search if active (user is returning to diary mode)
                if (window.routeSearchLayer && !options.preserveRouteSearch && !window.routeSearchState?.active) {
                    clearRouteSearch();
                    if (typeof showDiaryRoutes === 'function') {
                        showDiaryRoutes();
                    }
                }
                
                // Update state
                this.#monthKey = monthKey;
                
                // Load and display
                await loadAndDisplayMonth(monthKey);
                
                // Async safety check
                if (this.#renderVersion !== version) {
                    logDebug(`⚠️ selectMonth(${monthKey}) superseded`);
                    return false;
                }
                return true;
            }
            
            /**
             * Select a day within current month
             * @param {string} dayKey - YYYY-MM-DD format
             */
            selectDay(dayKey, options = {}) {
                this.#renderVersion++;
                logDebug(`🎯 NavigationController.selectDay(${dayKey})`);
                
                // Clear route search if active (user is returning to diary mode)
                if (window.routeSearchLayer && !options.preserveRouteSearch && !window.routeSearchState?.active) {
                    clearRouteSearch();
                    if (typeof showDiaryRoutes === 'function') {
                        showDiaryRoutes();
                    }
                }
                
                // Update state
                this.#dayKey = dayKey;
                this.#entryId = null;
                this.#atDayLevel = true;
                
                // Sync legacy globals (but NOT currentDayKey yet - map needs to compare)
                const days = getDaysInCurrentMonth();
                currentDayIndex = days.indexOf(dayKey);
                if (currentDayIndex === -1) currentDayIndex = 0;
                
                // Find first entry of this day for keyboard nav continuity
                const entries = getLocationsInCurrentMonth();
                const firstEntryIdx = entries.findIndex(li => {
                    const locData = li.querySelector('.location-data');
                    return locData && locData.dataset.daykey === dayKey;
                });
                if (firstEntryIdx !== -1) {
                    currentLocationIndex = firstEntryIdx;
                    this.#entryIndex = firstEntryIdx;
                }
                
                // Render
                clearDayHighlights();
                clearLocationHighlights();
                highlightAndScrollToDay(dayKey, { instant: !!options.instant, skipScroll: !!options.skipScroll });
                showDayMap(dayKey);
                
                // NOW update currentDayKey (after map has checked/rebuilt)
                currentDayKey = dayKey;
                if (!options.skipPhotoSync) syncPhotoViewerToDay(dayKey);

                // Auto-fetch photos for this day from the server (fire-and-forget)
                autoFetchPhotosForDay(dayKey);
            }
            
            /**
             * Select an entry from diary/map click
             * @param {string} entryId - Entry identifier
             * @param {string} dayKey - YYYY-MM-DD format
             * @param {Object} options - {source, type, startTime, lat, lng}
             * @returns {Promise<boolean>}
             */
            async selectEntry(entryId, dayKey, options = {}) {
                this.#renderVersion++;
                const version = this.#renderVersion;

                logDebug(`🎯 NavigationController.selectEntry(${entryId}, ${dayKey}, ${options.source || 'unknown'})`);

                // Handle replay mode interactions
                if (window.replayState && window.replayState.active) {
                    const replayDayKey = window.replayState.selectedDayKey;

                    if (dayKey === replayDayKey) {
                        // Same day - pause replay and seek to entry's start time
                        let seekTime = null;

                        if (options.startTime) {
                            // Activity click - startTime is already a timestamp
                            seekTime = options.startTime;
                        } else if (options.date) {
                            // Location click - date is ISO string
                            seekTime = new Date(options.date).getTime();
                        }

                        if (seekTime && typeof window.replaySeekToTime === 'function') {
                            window.replaySeekToTime(seekTime);

                            // Still highlight the entry in the diary
                            const entries = getLocationsInCurrentMonth();
                            const entryIndex = this.#findEntryIndex(entries, entryId, options, dayKey);
                            clearDiaryHighlights();
                            if (entryIndex !== -1 && entries[entryIndex]) {
                                entries[entryIndex].classList.add('diary-highlight');
                                entries[entryIndex].scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }
                            return true;
                        }
                    } else {
                        // Different day - close replay and proceed with normal navigation
                        if (typeof window.closeReplayController === 'function') {
                            window.closeReplayController();
                        }
                    }
                }

                // Clear route search if active (user is returning to diary mode)
                if (window.routeSearchLayer && !options.preserveRouteSearch && !window.routeSearchState?.active) {
                    clearRouteSearch();
                    if (typeof showDiaryRoutes === 'function') {
                        showDiaryRoutes();
                    }
                }

                // Ensure correct month is loaded
                const monthKey = dayKey.substring(0, 7);
                if (currentMonth !== monthKey) {
                    this.#internalCall = true;
                    const success = await this.selectMonth(monthKey);
                    this.#internalCall = false;
                    if (!success) return false;
                }
                
                // Async safety check
                if (this.#renderVersion !== version) {
                    logDebug(`⚠️ selectEntry superseded`);
                    return false;
                }
                
                // Update state
                this.#monthKey = monthKey;
                this.#dayKey = dayKey;
                this.#entryId = entryId;
                this.#atDayLevel = false;
                
                // Sync legacy globals
                const days = getDaysInCurrentMonth();
                currentDayIndex = days.indexOf(dayKey);
                if (currentDayIndex === -1) currentDayIndex = 0;
                
                // Show on map
                if (options.type === 'activity' && options.startTime) {
                    showActivityRoutePopup(dayKey, options.startTime);
                } else if (options.lat !== undefined && options.lng !== undefined) {
                    showDayMap(dayKey, options.lat, options.lng);
                } else {
                    showDayMap(dayKey);
                }
                
                // Find and highlight entry
                const entries = getLocationsInCurrentMonth();
                const entryIndex = this.#findEntryIndex(entries, entryId, options, dayKey);
                if (entryIndex !== -1) {
                    currentLocationIndex = entryIndex;
                    this.#entryIndex = entryIndex;
                }
                
                // Render highlight
                clearDiaryHighlights();
                clearDayHighlights();
                if (entryIndex !== -1 && entries[entryIndex]) {
                    entries[entryIndex].classList.add('diary-highlight');
                    entries[entryIndex].scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
                
                return true;
            }
            
            /**
             * Navigate by delta (keyboard navigation)
             * @param {number} delta - +1 for next, -1 for previous
             * @param {string} level - 'day' or 'entry'
             * @returns {Promise<boolean>}
             */
            async navigateBy(delta, level = 'entry') {
                this.#renderVersion++;
                const version = this.#renderVersion;
                logDebug(`🎯 NavigationController.navigateBy(${delta}, ${level})`);
                
                if (level === 'day') {
                    return this.#navigateByDay(delta, version);
                } else {
                    return this.#navigateByEntry(delta, version);
                }
            }
            
            /**
             * Navigate to next/previous month
             * @param {number} delta - +1 for next, -1 for previous
             * @returns {Promise<boolean>}
             */
            async navigateMonth(delta) {
                this.#renderVersion++;
                const version = this.#renderVersion;
                logDebug(`🎯 NavigationController.navigateMonth(${delta})`);
                
                const monthKey = this.#monthKey || currentMonth;
                const currentIndex = monthKeys.indexOf(monthKey);
                const newIndex = currentIndex + delta;
                
                if (newIndex < 0 || newIndex >= monthKeys.length) {
                    return false;
                }
                
                const newMonth = monthKeys[newIndex];
                
                // Clear selection - going to month level
                this.#dayKey = null;
                this.#entryId = null;
                this.#atDayLevel = false;
                
                // Load month
                await this.selectMonth(newMonth);
                if (this.#renderVersion !== version) return false;
                
                // Update selectors
                const yearSelector = document.getElementById('yearSelector');
                const monthSelector = document.getElementById('monthSelector');
                if (yearSelector) yearSelector.value = currentYear;
                if (monthSelector) monthSelector.value = currentMonthNum;
                
                // Reset indices
                currentDayIndex = -1;
                currentLocationIndex = 0;
                
                // Clear highlights
                clearDayHighlights();
                clearLocationHighlights();
                
                updateMonthNavButtons();
                return true;
            }
            
            /**
             * Select entry from map marker click
             * @param {number} lat
             * @param {number} lng
             * @param {string} dayKey - optional
             * @returns {boolean}
             */
            selectEntryFromMap(lat, lng, dayKey = null) {
                logDebug(`🎯 NavigationController.selectEntryFromMap(${lat}, ${lng}, ${dayKey})`);
                
                this.#atDayLevel = false;
                
                const entries = getLocationsInCurrentMonth();
                for (let i = 0; i < entries.length; i++) {
                    const li = entries[i];
                    const locData = li.querySelector('.location-data');
                    if (!locData) continue;
                    
                    if (dayKey && locData.dataset.daykey !== dayKey) continue;
                    
                    const entryLat = parseFloat(locData.dataset.lat);
                    const entryLng = parseFloat(locData.dataset.lng);
                    
                    if (Math.abs(entryLat - lat) < 0.00001 && Math.abs(entryLng - lng) < 0.00001) {
                        // Update state
                        this.#entryIndex = i;
                        this.#entryId = `${lat},${lng}`;
                        this.#dayKey = locData.dataset.daykey;
                        currentLocationIndex = i;
                        
                        // Render
                        clearDiaryHighlights();
                        clearDayHighlights();
                        li.classList.add('diary-highlight');
                        li.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        return true;
                    }
                }
                return false;
            }
            
            /**
             * Select entry from map by placeId
             * @param {string} placeId
             * @returns {boolean}
             */
            selectEntryFromMapById(placeId) {
                logDebug(`🎯 NavigationController.selectEntryFromMapById(${placeId})`);
                
                this.#atDayLevel = false;
                
                const locationData = markdownContent.querySelector(`[data-place-id="${placeId}"]`);
                if (!locationData) return false;
                
                const listItem = locationData.closest('li');
                if (!listItem) return false;
                
                const entries = getLocationsInCurrentMonth();
                const idx = entries.indexOf(listItem);
                
                if (idx !== -1) {
                    // Update state
                    this.#entryIndex = idx;
                    this.#dayKey = locationData.dataset.daykey;
                    const lat = parseFloat(locationData.dataset.lat);
                    const lng = parseFloat(locationData.dataset.lng);
                    if (!isNaN(lat) && !isNaN(lng)) {
                        this.#entryId = `${lat},${lng}`;
                    }
                    currentLocationIndex = idx;
                    
                    // Render
                    clearDiaryHighlights();
                    clearDayHighlights();
                    listItem.classList.add('diary-highlight');
                    listItem.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    return true;
                }
                return false;
            }
            
            /**
             * Go to first entry of current month (Home key)
             * @returns {boolean}
             */
            goToFirst() {
                logDebug(`🎯 NavigationController.goToFirst()`);
                
                const monthKey = this.#monthKey || currentMonth;
                if (!monthKey) return false;
                
                const domEntries = getLocationsInCurrentMonth();
                if (domEntries.length === 0) return false;
                
                return this.#selectDomEntry(domEntries, 0, monthKey);
            }
            
            /**
             * Go to last entry of current month (End key)
             * @returns {boolean}
             */
            goToLast() {
                logDebug(`🎯 NavigationController.goToLast()`);
                
                const monthKey = this.#monthKey || currentMonth;
                if (!monthKey) return false;
                
                const domEntries = getLocationsInCurrentMonth();
                if (domEntries.length === 0) return false;
                
                const lastIdx = domEntries.length - 1;
                return this.#selectDomEntry(domEntries, lastIdx, monthKey);
            }
            
            // ═══════════════════════════════════════════════════════════════
            // PRIVATE METHODS
            // ═══════════════════════════════════════════════════════════════
            
            async #navigateByDay(delta, version) {
                const monthKey = this.#monthKey || currentMonth;
                if (!monthKey) return false;
                const fromDayKey = this.#dayKey || currentDayKey || null;
                
                const days = getDaysFromModel(monthKey);
                if (days.length === 0) return false;
                
                // No selection state - conceptually "before" the month
                if (this.#dayKey === null && this.#entryId === null) {
                    if (delta > 0) {
                        // Right → first day
                        this.selectDay(days[0], { instant: shouldUseInstantDayJump(fromDayKey, days[0]) });
                    } else {
                        // Left → previous month's last day
                        const prevMonthIdx = monthKeys.indexOf(monthKey) - 1;
                        if (prevMonthIdx < 0) return false;
                        
                        const prevMonth = monthKeys[prevMonthIdx];
                        this.#internalCall = true;
                        await this.selectMonth(prevMonth);
                        this.#internalCall = false;
                        if (this.#renderVersion !== version) return false;
                        
                        const prevDays = getDaysFromModel(prevMonth);
                        if (prevDays.length > 0) {
                            const targetDay = prevDays[prevDays.length - 1];
                            this.selectDay(targetDay, { instant: shouldUseInstantDayJump(fromDayKey, targetDay) });
                        }
                    }
                    return true;
                }
                
                // Find current position
                let currentIdx = days.indexOf(this.#dayKey || currentDayKey);
                if (currentIdx === -1) currentIdx = 0;
                
                // At entry level - behavior depends on direction
                if (!this.#atDayLevel) {
                    if (delta < 0) {
                        // Left: go to current day's day level
                        this.selectDay(days[currentIdx], { instant: shouldUseInstantDayJump(fromDayKey, days[currentIdx]) });
                        return true;
                    }
                    // Right: fall through to next day
                }
                
                // Navigate to adjacent day
                const newIdx = currentIdx + delta;
                
                // Handle month boundaries
                if (newIdx < 0) {
                    const prevMonthIdx = monthKeys.indexOf(monthKey) - 1;
                    if (prevMonthIdx < 0) return false;
                    
                    const prevMonth = monthKeys[prevMonthIdx];
                    this.#internalCall = true;
                    await this.selectMonth(prevMonth);
                    this.#internalCall = false;
                    if (this.#renderVersion !== version) return false;
                    
                    const prevDays = getDaysFromModel(prevMonth);
                    if (prevDays.length > 0) {
                        const targetDay = prevDays[prevDays.length - 1];
                        this.selectDay(targetDay, { instant: shouldUseInstantDayJump(fromDayKey, targetDay) });
                    }
                    return true;
                }
                
                if (newIdx >= days.length) {
                    const nextMonthIdx = monthKeys.indexOf(monthKey) + 1;
                    if (nextMonthIdx >= monthKeys.length) return false;
                    
                    const nextMonth = monthKeys[nextMonthIdx];
                    this.#internalCall = true;
                    await this.selectMonth(nextMonth);
                    this.#internalCall = false;
                    if (this.#renderVersion !== version) return false;
                    
                    const nextDays = getDaysFromModel(nextMonth);
                    if (nextDays.length > 0) {
                        const targetDay = nextDays[0];
                        this.selectDay(targetDay, { instant: shouldUseInstantDayJump(fromDayKey, targetDay) });
                    }
                    return true;
                }
                
                // Same month
                this.selectDay(days[newIdx], { instant: shouldUseInstantDayJump(fromDayKey, days[newIdx]) });
                return true;
            }
            
            async #navigateByEntry(delta, version) {
                const monthKey = this.#monthKey || currentMonth;
                if (!monthKey) return false;
                
                const domEntries = getLocationsInCurrentMonth();
                logDebug(`🔢 #navigateByEntry: delta=${delta}, entries=${domEntries.length}, atDayLevel=${this.#atDayLevel}`);
                if (domEntries.length === 0) return false;
                
                // Day level navigation
                if (this.#atDayLevel) {
                    this.#atDayLevel = false;
                    
                    if (delta > 0) {
                        // Down → first entry of current day
                        return this.#selectDomEntry(domEntries, currentLocationIndex, monthKey);
                    } else {
                        // Up → last entry of previous day
                        const newIdx = currentLocationIndex - 1;
                        if (newIdx < 0) {
                            return this.#goToPreviousMonthLastEntry(version);
                        }
                        return this.#selectDomEntry(domEntries, newIdx, monthKey);
                    }
                }
                
                // No selection state
                if (this.#entryId === null) {
                    if (delta > 0) {
                        // Down → first entry
                        return this.#selectDomEntry(domEntries, 0, monthKey);
                    } else {
                        // Up → previous month's last entry
                        return this.#goToPreviousMonthLastEntry(version);
                    }
                }
                
                // Normal entry navigation
                let currentIdx = currentLocationIndex;
                if (currentIdx < 0 || currentIdx >= domEntries.length) {
                    currentIdx = 0;
                }
                
                const newIdx = currentIdx + delta;
                logDebug(`🔢 currentIdx=${currentIdx}, newIdx=${newIdx}`);
                
                // Previous month boundary
                if (newIdx < 0) {
                    return this.#goToPreviousMonthLastEntry(version);
                }
                
                // Next month boundary
                if (newIdx >= domEntries.length) {
                    return this.#goToNextMonthFirstEntry(version);
                }
                
                // Same month
                return this.#selectDomEntry(domEntries, newIdx, monthKey);
            }
            
            async #goToPreviousMonthLastEntry(version) {
                const monthKey = this.#monthKey || currentMonth;
                const prevMonthIdx = monthKeys.indexOf(monthKey) - 1;
                if (prevMonthIdx < 0) return false;
                
                const prevMonth = monthKeys[prevMonthIdx];
                logDebug(`🔢 Going to previous month: ${prevMonth}`);
                
                this.#internalCall = true;
                await this.selectMonth(prevMonth);
                this.#internalCall = false;
                if (this.#renderVersion !== version) return false;
                
                const prevDomEntries = getLocationsInCurrentMonth();
                if (prevDomEntries.length > 0) {
                    const lastIdx = prevDomEntries.length - 1;
                    currentLocationIndex = lastIdx;
                    return this.#selectDomEntry(prevDomEntries, lastIdx, prevMonth);
                }
                return false;
            }
            
            async #goToNextMonthFirstEntry(version) {
                const monthKey = this.#monthKey || currentMonth;
                const nextMonthIdx = monthKeys.indexOf(monthKey) + 1;
                if (nextMonthIdx >= monthKeys.length) return false;
                
                const nextMonth = monthKeys[nextMonthIdx];
                logDebug(`🔢 Going to next month: ${nextMonth}`);
                
                this.#internalCall = true;
                await this.selectMonth(nextMonth);
                this.#internalCall = false;
                if (this.#renderVersion !== version) return false;
                
                const nextDomEntries = getLocationsInCurrentMonth();
                if (nextDomEntries.length > 0) {
                    currentLocationIndex = 0;
                    return this.#selectDomEntry(nextDomEntries, 0, nextMonth);
                }
                return false;
            }
            
            #selectDomEntry(domEntries, idx, monthKey) {
                if (idx < 0 || idx >= domEntries.length) return false;
                
                const li = domEntries[idx];
                const locationData = li.querySelector('.location-data');
                if (!locationData) return false;
                
                const dayKey = locationData.dataset.daykey;
                const lat = parseFloat(locationData.dataset.lat);
                const lng = parseFloat(locationData.dataset.lng);
                const startDate = locationData.dataset.startDate;
                const isActivity = locationData.dataset.type === 'activity';
                
                // Update state
                this.#monthKey = monthKey;
                this.#dayKey = dayKey;
                this.#entryIndex = idx;
                this.#atDayLevel = false;
                
                if (isActivity && startDate) {
                    this.#entryId = `activity-${new Date(startDate).getTime()}`;
                } else if (!isNaN(lat) && !isNaN(lng)) {
                    this.#entryId = `${lat},${lng}`;
                }
                
                // Sync legacy globals (but NOT currentDayKey yet - map functions need to compare)
                currentLocationIndex = idx;
                const days = getDaysInCurrentMonth();
                currentDayIndex = days.indexOf(dayKey);
                if (currentDayIndex === -1) currentDayIndex = 0;
                
                // Render: highlight diary
                clearLocationHighlights();
                clearDayHighlights();
                
                li.classList.add('diary-highlight');
                const diaryPanel = document.querySelector('.diary-panel');
                if (diaryPanel) {
                    const itemRect = li.getBoundingClientRect();
                    const panelRect = diaryPanel.getBoundingClientRect();
                    const scrollTop = itemRect.top - panelRect.top + diaryPanel.scrollTop - 60;
                    diaryPanel.scrollTo({ top: scrollTop, behavior: 'smooth' });
                }
                
                // Render: show on map (BEFORE updating currentDayKey so map knows if day changed)
                if (isActivity && startDate) {
                    showActivityRoutePopup(dayKey, new Date(startDate).getTime());
                } else if (!isNaN(lat) && !isNaN(lng)) {
                    showDayMap(dayKey, lat, lng);
                } else {
                    showDayMap(dayKey);
                }
                
                // NOW update currentDayKey (after map has checked/rebuilt)
                currentDayKey = dayKey;
                
                return true;
            }
            
            #findEntryIndex(entries, entryId, options, dayKey) {
                for (let i = 0; i < entries.length; i++) {
                    const li = entries[i];
                    const locationData = li.querySelector('.location-data');
                    if (!locationData) continue;
                    
                    if (dayKey && locationData.dataset.daykey !== dayKey) continue;
                    
                    if (options.type === 'activity' && options.startTime) {
                        const startDate = locationData.dataset.startDate;
                        if (startDate) {
                            const entryTime = new Date(startDate).getTime();
                            if (entryTime === options.startTime) return i;
                        }
                    } else if (options.lat !== undefined && options.lng !== undefined) {
                        const lat = parseFloat(locationData.dataset.lat);
                        const lng = parseFloat(locationData.dataset.lng);
                        const entryDate = locationData.dataset.date;
                        
                        // If date is provided, use it for unique matching (handles same location visited multiple times)
                        if (options.date && entryDate) {
                            if (options.date === entryDate) {
                                return i;
                            }
                        } else {
                            // Fallback to coordinate matching (for map clicks)
                            if (Math.abs(lat - options.lat) < 0.00001 && Math.abs(lng - options.lng) < 0.00001) {
                                return i;
                            }
                        }
                    }
                }
                return -1;
            }
        }
        
        // Create singleton instance (this is what external code uses)
        const NavigationController = new NavigationControllerClass();
        
        // Expose for analysis.js
        window.NavigationController = NavigationController;
        
        /* =========================
           Analysis Module
           Moved to analysis.js (Build 270)
           ========================= */
        
        function getLocationsInCurrentMonth() {
            // Get all diary entries (list items) in the CURRENT month only
            if (!markdownContent || !currentMonth) {
                return [];
            }
            
            // Get all list items that have location-data for the current month
            const listItems = markdownContent.querySelectorAll('li');
            const entries = [];
            
            listItems.forEach(li => {
                const locationData = li.querySelector('.location-data');
                if (locationData) {
                    const dayKey = locationData.dataset.daykey;
                    // dayKey format: "2019-12-02", currentMonth format: "2019-12"
                    if (dayKey && dayKey.startsWith(currentMonth)) {
                        entries.push(li);
                    }
                }
            });
            
            return entries;
        }
        
        // REMOVED: navigateLocation() - replaced by NavigationController.navigateBy()
        
        function clearLocationHighlights() {
            // Use the global markdownContent variable
            if (!markdownContent) return;
            
            // Remove highlight from all diary entries (list items)
            markdownContent.querySelectorAll('li.diary-highlight').forEach(li => {
                li.classList.remove('diary-highlight');
            });
        }
        
        // REMOVED: highlightAndScrollToLocation() - replaced by NavigationController.#selectDomEntry()
        
        function showLocationOnMap(lat, lon, radius) {
            // Center map on the location
            if (map) {
                map.setView([lat, lon], 16);
                
                // Optionally add a temporary highlight circle
                if (window.tempLocationCircle) {
                    map.removeLayer(window.tempLocationCircle);
                }
                
                if (radius && radius > 0) {
                    window.tempLocationCircle = L.circle([lat, lon], {
                        radius: radius,
                        color: '#FF6B35',
                        fillColor: '#FF6B35',
                        fillOpacity: 0.2,
                        weight: 3
                    }).addTo(map);
                    
                    // Remove after 3 seconds
                    setTimeout(() => {
                        if (window.tempLocationCircle) {
                            map.removeLayer(window.tempLocationCircle);
                            window.tempLocationCircle = null;
                        }
                    }, 3000);
                }
            }
        }
        
        function getDaysInCurrentMonth() {
            const dayTitles = markdownContent.querySelectorAll('.day-map-title');
            return Array.from(dayTitles).map(el => el.dataset.day).filter(Boolean);
        }

        function shouldUseInstantDayJump(fromDayKey, toDayKey) {
            if (!fromDayKey || !toDayKey) return false;
            // Month boundary transitions should always be instant.
            if (fromDayKey.slice(0, 7) !== toDayKey.slice(0, 7)) return true;
            const fromMs = Date.parse(fromDayKey + 'T00:00:00Z');
            const toMs = Date.parse(toDayKey + 'T00:00:00Z');
            if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return false;
            const dayDelta = Math.abs((toMs - fromMs) / (24 * 60 * 60 * 1000));
            return dayDelta > 5;
        }
        
        async function navigateDay(direction) {
            const days = getDaysInCurrentMonth();
            if (days.length === 0) return;
            const fromDayKey = currentDayKey || days[Math.max(0, currentDayIndex)] || null;
            
            // Clear previous day highlight
            clearDayHighlights();
            
            // Clear location highlights (day navigation takes precedence)
            clearLocationHighlights();
            currentLocationIndex = 0;
            
            // Calculate new index
            const newIndex = currentDayIndex + direction;
            
            // Check if we need to change months
            if (newIndex < 0) {
                // Going backward from first day - try to go to previous month
                const currentMonthIndex = monthKeys.indexOf(currentMonth);
                if (currentMonthIndex > 0) {
                    // Switch to previous month via NavigationController
                    const prevMonth = monthKeys[currentMonthIndex - 1];
                    await NavigationController.selectMonth(prevMonth);
                    
                    // Go to last day of previous month
                    const prevMonthDays = getDaysInCurrentMonth();
                    currentDayIndex = prevMonthDays.length - 1;
                    if (prevMonthDays.length > 0) {
                        const targetDayKey = prevMonthDays[currentDayIndex];
                        highlightAndScrollToDay(targetDayKey, { instant: shouldUseInstantDayJump(fromDayKey, targetDayKey) });
                    }
                    return;
                } else {
                    // Already at first month, wrap to last day of current month
                    currentDayIndex = days.length - 1;
                    const targetDayKey = days[currentDayIndex];
                    highlightAndScrollToDay(targetDayKey, { instant: shouldUseInstantDayJump(fromDayKey, targetDayKey) });
                }
            } else if (newIndex >= days.length) {
                // Going forward from last day - try to go to next month
                const currentMonthIndex = monthKeys.indexOf(currentMonth);
                if (currentMonthIndex < monthKeys.length - 1) {
                    // Switch to next month via NavigationController
                    const nextMonth = monthKeys[currentMonthIndex + 1];
                    await NavigationController.selectMonth(nextMonth);
                    
                    // Go to first day of next month
                    currentDayIndex = 0;
                    const nextMonthDays = getDaysInCurrentMonth();
                    if (nextMonthDays.length > 0) {
                        const targetDayKey = nextMonthDays[0];
                        highlightAndScrollToDay(targetDayKey, { instant: shouldUseInstantDayJump(fromDayKey, targetDayKey) });
                    }
                    return;
                } else {
                    // Already at last month, wrap to first day of current month
                    currentDayIndex = 0;
                    const targetDayKey = days[0];
                    highlightAndScrollToDay(targetDayKey, { instant: shouldUseInstantDayJump(fromDayKey, targetDayKey) });
                }
            } else {
                // Normal navigation within same month
                currentDayIndex = newIndex;
                const targetDayKey = days[currentDayIndex];
                highlightAndScrollToDay(targetDayKey, { instant: shouldUseInstantDayJump(fromDayKey, targetDayKey) });
            }
            
            // Update day nav button states
            updateDayNavButtons();
            
            // Update stats panel if it's open
            updateStatsForCurrentView();
        }
        
        function highlightAndScrollToDay(dayKey, options = {}) {
            const instant = !!options.instant;
            const skipScroll = !!options.skipScroll;
            // Find and highlight the day title
            const dayTitle = markdownContent.querySelector(`.day-map-title[data-day="${dayKey}"]`);
            if (dayTitle) {
                const h2 = dayTitle.closest('h2');
                if (h2) {
                    h2.classList.add('day-highlight');
                }

                // Scroll to day header (skipped when caller will scroll
                // to a specific element, e.g. a clicked thumbnail strip)
                if (!skipScroll) {
                    // Scroll to position with breathing room at top
                    const diaryPanel = markdownContent.closest('.diary-panel');
                    if (diaryPanel) {
                        // Get the position of the h2 relative to the scrollable container
                        const h2Rect = h2.getBoundingClientRect();
                        const panelRect = diaryPanel.getBoundingClientRect();
                        const currentScroll = diaryPanel.scrollTop;

                        // Calculate how far down the h2 is from the current scroll position
                        const h2OffsetFromViewport = h2Rect.top - panelRect.top;

                        // Scroll so the h2 is 37px from the top (clean day start, previous day hidden)
                        const targetScroll = currentScroll + h2OffsetFromViewport - 37;
                        const nextTop = Math.max(0, targetScroll);
                        if (instant) {
                            // Hard jump to cancel any in-flight smooth scrolling.
                            diaryPanel.scrollTop = nextTop;
                        } else {
                            diaryPanel.scrollTo({
                                top: nextTop,
                                behavior: 'smooth'
                            });
                        }
                    } else {
                        // Fallback to standard scrollIntoView
                        if (instant) {
                            dayTitle.scrollIntoView({ block: 'start' });
                        } else {
                            dayTitle.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                    }
                }

                // Show day on map
                showDayMap(dayKey);
            }
        }
        
        function clearDayHighlights() {
            const highlighted = markdownContent.querySelectorAll('h2.day-highlight');
            highlighted.forEach(el => el.classList.remove('day-highlight'));
        }
        
        // Reset all map highlights (polylines and diary) when clicking on empty map area
        function resetMapHighlights() {
            // Reset all route segment opacity and colors
            allRouteSegments.forEach(seg => {
                seg.segment.setStyle({ 
                    opacity: 1.0, 
                    weight: 7,
                    color: seg.color  // Reset to original color
                });
                seg.border.setStyle({ 
                    opacity: 1.0, 
                    weight: 10 
                });
                seg.segment._isHighlighted = false;
                seg.border._isHighlighted = false;
            });

            // Clear selected profile segment
            selectedProfileSegmentPoints = null;
            selectedProfileSegmentColor = null;
            if (elevationPanelVisible) updateElevationChart();
            
            // Clear diary highlights
            clearDiaryHighlights();
            
            // Clear location highlights
            const highlightedLocations = markdownContent.querySelectorAll('h3.location-highlight');
            highlightedLocations.forEach(el => el.classList.remove('location-highlight'));
        }
        
        function updateDayNavButtons() {
            const days = getDaysInCurrentMonth();
            const prevBtn = document.getElementById('prevDayBtn');
            const nextBtn = document.getElementById('nextDayBtn');
            
            // Always enabled since we wrap around, but disable if no days
            if (prevBtn) prevBtn.disabled = days.length === 0;
            if (nextBtn) nextBtn.disabled = days.length === 0;
        }
        
        // Diary highlighting functions
        function clearDiaryHighlights() {
            const highlightedItems = markdownContent.querySelectorAll('.diary-highlight');
            highlightedItems.forEach(item => item.classList.remove('diary-highlight'));
        }
        
        function highlightDiaryEntryByTime(dayKey, timestamp, activityType) {
            clearDiaryHighlights();
            
            // Find diary entries for this day
            const locationDataElements = markdownContent.querySelectorAll(`.location-data[data-daykey="${dayKey}"]`);
            
            if (locationDataElements.length === 0) {
                return;
            }
            
            // Convert timestamp to Date object for comparison
            const targetTime = new Date(timestamp);
            let closestEntry = null;
            let closestTimeDiff = Infinity;
            
            for (const locData of locationDataElements) {
                // For activities, prefer startDate over note date for matching
                const startDate = locData.dataset.startDate;
                const entryDate = startDate ? new Date(startDate) : new Date(locData.dataset.date);
                const timeDiff = Math.abs(entryDate - targetTime);
                
                // Find the entry closest to this timestamp
                if (timeDiff < closestTimeDiff) {
                    closestTimeDiff = timeDiff;
                    closestEntry = locData;
                }
            }
            
            // Highlight the closest entry
            // Use a 15-minute tolerance for activities (routes can have timing variance between start and recorded time)
            if (closestEntry && closestTimeDiff < 900000) { // Within 15 minutes
                const listItem = closestEntry.closest('li');
                if (listItem) {
                    listItem.classList.add('diary-highlight');
                    
                    // Update currentLocationIndex so arrow navigation works from here
                    const entries = getLocationsInCurrentMonth();
                    const idx = entries.indexOf(listItem);
                    if (idx !== -1) {
                        currentLocationIndex = idx;
                    }
                    
                    // Scroll to the highlighted entry within the diary panel
                    const diaryPanel = markdownContent.closest('.diary-panel');
                    if (diaryPanel) {
                        const listItemRect = listItem.getBoundingClientRect();
                        const panelRect = diaryPanel.getBoundingClientRect();
                        const currentScroll = diaryPanel.scrollTop;
                        const listItemOffsetFromViewport = listItemRect.top - panelRect.top;
                        
                        // Center the item in the viewport
                        const targetScroll = currentScroll + listItemOffsetFromViewport - (panelRect.height / 2) + (listItemRect.height / 2);
                        diaryPanel.scrollTo({ top: Math.max(0, targetScroll), behavior: 'smooth' });
                    }
                }
            }
        }
        
        // REMOVED: highlightDiaryEntry() - replaced by NavigationController.selectEntryFromMap()
        // REMOVED: highlightDiaryEntryById() - replaced by NavigationController.selectEntryFromMap()
        
        function scrollToDiaryDay(dayKey) {
            // Find the day title in the diary
            const dayTitle = markdownContent.querySelector(`.day-map-title[data-day="${dayKey}"]`);
            if (dayTitle) {
                const h2 = dayTitle.closest('h2');
                const diaryPanel = markdownContent.closest('.diary-panel');
                
                if (h2 && diaryPanel) {
                    // Get the position of the h2 relative to the current viewport
                    const h2Rect = h2.getBoundingClientRect();
                    const panelRect = diaryPanel.getBoundingClientRect();
                    const currentScroll = diaryPanel.scrollTop;
                    
                    // Calculate how far down the h2 is from the current scroll position
                    const h2OffsetFromViewport = h2Rect.top - panelRect.top;
                    
                    // Scroll so the h2 is 37px from the top (clean day start, previous day hidden)
                    const targetScroll = currentScroll + h2OffsetFromViewport - 37;
                    diaryPanel.scrollTo({
                        top: Math.max(0, targetScroll),
                        behavior: 'smooth'
                    });
                } else {
                    // Fallback to standard scrollIntoView
                    dayTitle.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }
        }
        
        // Attach click handlers to diary elements (locations, activities, day titles, month title)
        // Must be called after any innerHTML modification (e.g., search highlighting)
        function attachDiaryClickHandlers() {
            const listItems = markdownContent.querySelectorAll('li');
            
            // Add click handlers for LOCATIONS -> Open Day Map with Popup
            let clickableCount = 0;
            listItems.forEach((li) => {
                const locationData = li.querySelector('.location-data');
                if (locationData) {
                    const firstStrong = li.querySelector('strong');
                    if (firstStrong && !firstStrong.classList.contains('diary-clickable')) {
                        firstStrong.style.cursor = 'pointer';
                        firstStrong.title = 'Show on day map';
                        firstStrong.classList.add('diary-clickable');
                        clickableCount++;
                        
                        firstStrong.addEventListener('click', function(e) {
                            e.stopPropagation();
                            const lat = parseFloat(locationData.dataset.lat);
                            const lng = parseFloat(locationData.dataset.lng);
                            const dayKey = locationData.dataset.daykey;
                            const entryId = `${lat},${lng}`;
                            const date = locationData.dataset.date;
                            const placeId = locationData.dataset.placeId;

                            // Check if we're in event bound selection mode
                            if (getEventCreationState().active && getEventBoundMode()) {
                                // Extract time from date - parse as Date for proper timezone handling
                                let time = null;
                                if (date) {
                                    const d = new Date(date);
                                    if (!isNaN(d.getTime())) {
                                        const hours = d.getHours().toString().padStart(2, '0');
                                        const mins = d.getMinutes().toString().padStart(2, '0');
                                        time = `${hours}:${mins}`;
                                    }
                                }
                                handleEventBoundSelection(dayKey, time, placeId || entryId);
                                return;
                            }

                            // All selection via NavigationController
                            // Pass date for unique matching when multiple entries have same coordinates
                            // Guard: skip map pan if no GPS coordinates
                            if (isNaN(lat) || isNaN(lng)) {
                                logDebug(`⚠️ Diary click: no GPS for ${locationData.dataset.location}`);
                                return;
                            }
                            logDebug(`📌 Diary click: "${locationData.dataset.location}" → (${lat},${lng}) ${dayKey}`);
                            NavigationController.selectEntry(entryId, dayKey, {
                                source: 'diary',
                                type: 'location',
                                lat: lat,
                                lng: lng,
                                date: date  // Use date for unique matching
                            });
                        });
                    }
                }
            });
            
            // Add click handlers for ACTIVITIES (routes) -> Show route popup at center
            let activityClickableCount = 0;
            listItems.forEach((li) => {
                const locationData = li.querySelector('.location-data');
                if (!locationData) return;
                
                const startDate = locationData.dataset.startDate;
                if (!startDate) return;
                
                const firstStrong = li.querySelector('strong');
                if (firstStrong) return;
                
                const firstSpan = li.querySelector('span[style*="color"]');
                if (firstSpan && !firstSpan.classList.contains('diary-activity-clickable')) {
                    firstSpan.style.cursor = 'pointer';
                    firstSpan.title = 'Show route on map';
                    firstSpan.classList.add('diary-activity-clickable');
                    activityClickableCount++;
                    
                    firstSpan.addEventListener('click', function(e) {
                        const dayKey = locationData.dataset.daykey;
                        const activityStartTime = new Date(startDate).getTime();
                        const entryId = `activity-${activityStartTime}`;

                        // Check if we're in event bound selection mode
                        if (getEventCreationState().active && getEventBoundMode()) {
                            // Extract time from startDate - parse as Date for proper timezone handling
                            let time = null;
                            if (startDate) {
                                const d = new Date(startDate);
                                if (!isNaN(d.getTime())) {
                                    const hours = d.getHours().toString().padStart(2, '0');
                                    const mins = d.getMinutes().toString().padStart(2, '0');
                                    time = `${hours}:${mins}`;
                                }
                            }
                            handleEventBoundSelection(dayKey, time, entryId);
                            return;
                        }

                        // All selection via NavigationController
                        NavigationController.selectEntry(entryId, dayKey, {
                            source: 'diary',
                            type: 'activity',
                            startTime: activityStartTime
                        });
                    });
                }
            });
            
            // Add click handlers to day titles
            const dayMapTitles = markdownContent.querySelectorAll('.day-map-title');
            dayMapTitles.forEach(title => {
                if (title.classList.contains('day-title-clickable')) return;
                title.classList.add('day-title-clickable');
                
                title.addEventListener('click', function() {
                    const dayKey = this.dataset.day;
                    
                    // Use NavigationController for consistent state management
                    NavigationController.selectDay(dayKey);
                    
                    setTimeout(() => {
                        const monthKey = dayKey.substring(0, 7);
                        
                        if (generatedDiaries[monthKey]?.monthData?.days?.[dayKey]) {
                            const dayData = generatedDiaries[monthKey].monthData.days[dayKey];
                            const includeAll = !isNotesOnlyFilter();
                            const visibleNotes = getFilteredNotesForDay(dayData, includeAll, includeAll);
                            const dayStats = calculateDailyActivityStats(visibleNotes);
                            
                            if (dayStats && Object.keys(dayStats).length > 0) {
                                const date = new Date(dayKey);
                                const dayName = date.toLocaleDateString('en-US', { 
                                    weekday: 'long', 
                                    month: 'long', 
                                    day: 'numeric' 
                                });
                                showStatsPanel(dayStats, dayName);
                            }
                        }
                    }, 100);
                });
            });
            
            // Add click handler to month title
            const monthMapTitle = markdownContent.querySelector('.month-map-title');
            if (monthMapTitle && !monthMapTitle.classList.contains('month-title-clickable')) {
                monthMapTitle.classList.add('month-title-clickable');
                
                monthMapTitle.addEventListener('click', function() {
                    // Clear route search if active (user is returning to diary mode)
                    if (window.routeSearchLayer) {
                        clearRouteSearch();
                        if (typeof showDiaryRoutes === 'function') {
                            showDiaryRoutes();
                        }
                    }

                    currentDayIndex = -1;
                    clearDayHighlights();
                    showMonthMap();
                    
                    setTimeout(() => {
                        const monthKey = this.dataset.month;
                        if (monthKey && generatedDiaries[monthKey]?.monthData) {
                            const monthStats = calculateMonthlyActivityStats(generatedDiaries[monthKey].monthData);
                            if (monthStats && Object.keys(monthStats).length > 0) {
                                const [year, month] = monthKey.split('-');
                                const monthName = new Date(year, month - 1).toLocaleString('en-US', { month: 'long' });
                                showStatsPanel(monthStats, `${monthName} ${year}`);
                            }
                        }
                    }, 300);
                });
            }
        }
        
        // Re-extract notes from stored raw data (when coalesce settings change)
        function regenerateCurrentMonthDiary() {
            if (!currentMonth) return;
            const diary = generatedDiaries[currentMonth];
            if (!diary || !diary.monthData?.days) return;
            
            // Re-extract notes for each day from stored raw data
            for (const dayKey in diary.monthData.days) {
                const dayData = diary.monthData.days[dayKey];
                if (!dayData._rawData) continue;
                
                // Re-extract with current coalesce settings, using stored source file
                const sourceFile = dayData._sourceFile || 'json-import';
                const notes = extractNotesFromData(dayData._rawData, dayKey, sourceFile);
                dayData.notes = notes;
            }
            
            // Re-display the diary
            displayDiary(currentMonth, true);
            
            // Update stats panel
            setTimeout(() => updateStatsForCurrentView(), 10);
        }
        
        function sanitizeHtml(html) {
            if (window.DOMPurify) {
                return window.DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
            }
            // Fail-safe fallback: escape HTML if sanitizer isn't available.
            const div = document.createElement('div');
            div.textContent = html;
            return div.innerHTML;
        }

        function displayDiary(monthKey, skipSearch = false, onComplete = null) {
            const diary = generatedDiaries[monthKey];
            if (!diary) return;
            
            // Render markdown — 'notes' filter shows only entries with notes
            const filter = getDiaryViewFilter();
            const includeAll = filter !== 'notes';
            const md = generateMarkdown(diary.monthData, includeAll, includeAll);
            diary.markdown = md; 
            markdownContent.innerHTML = sanitizeHtml(marked.parse(md));
            
            // Store original for search (before any highlighting)
            originalContent = markdownContent.innerHTML;
            
            // Apply search highlighting BEFORE attaching click handlers
            // This way handlers are attached to the final DOM state
            if (!skipSearch && searchInput.value && searchInput.value.length >= 2) {
                highlightMatchesInCurrentMonth();
            }
            
            updateMonthNavButtons();
            
            // Attach all click handlers (locations, activities, day titles, month title)
            attachDiaryClickHandlers();

            // Inject photo thumbnails into diary entries (async, non-blocking)
            attachPhotoStrips();

            // Re-enable route search click mode if search popup is open
            const searchPopup = document.getElementById('searchPopup');
            if (searchPopup && searchPopup.style.display !== 'none' && typeof enableDiaryLocationClickMode === 'function') {
                enableDiaryLocationClickMode();
            }

            // Update favourite tags based on current favourites
            updateFavouriteTags();

            // Reset day navigation
            currentDayIndex = 0;
            clearDayHighlights();
            updateDayNavButtons();
            
            // Reset location navigation
            currentLocationIndex = 0;
            clearLocationHighlights();

            // Search highlighting was already applied at the start of displayDiary
            // (before click handlers were attached, so handlers survive)
            
            // Execute completion callback after diary DOM is fully rendered
            if (onComplete && typeof onComplete === 'function') {
                // Use requestAnimationFrame to ensure DOM is painted
                requestAnimationFrame(() => onComplete());
            }
        }

        
        // Update favourite tags on diary entries based on current favourites
        function updateFavouriteTags() {
            if (!markdownContent) return;
            
            // Remove all existing favourite tags first
            markdownContent.querySelectorAll('.diary-tag-favourite').forEach(tag => tag.remove());
            
            // Find all location-data elements that are VISITS with lat/lng coordinates
            const locationDataElements = markdownContent.querySelectorAll('.location-data[data-lat][data-lng][data-is-visit="true"]');
            
            locationDataElements.forEach(locData => {
                const lat = parseFloat(locData.dataset.lat);
                const lng = parseFloat(locData.dataset.lng);
                
                if (isNaN(lat) || isNaN(lng)) return;
                
                // Check if this location is a favourite
                if (isFavorite(lat, lng)) {
                    // Add space then favourite star after location-data span
                    const space = document.createTextNode(' ');
                    const favouriteTag = document.createElement('span');
                    favouriteTag.className = 'diary-tag diary-tag-favourite';
                    favouriteTag.textContent = '⭐';
                    locData.after(space, favouriteTag);
                }
            });
        }
        
        // Helper function to get map padding based on visible panels
        function getMapPadding() {
            // Delegate to NavigationController which owns viewport margin state
            return NavigationController.mapPadding;
        }
        
        // Debug wrapper for map.fitBounds - logs bounds and padding
        function debugFitBounds(bounds, options, caller = 'unknown') {
            if (!map || !bounds) return;
            
            // Mark that we just did a fitBounds - prevent panTo override for 500ms
            window._lastFitBoundsTime = Date.now();
            
            // Calculate actual bounds extent
            let boundsObj;
            if (Array.isArray(bounds)) {
                boundsObj = L.latLngBounds(bounds);
            } else {
                boundsObj = bounds;
            }
            
            const sw = boundsObj.getSouthWest();
            const ne = boundsObj.getNorthEast();
            const center = boundsObj.getCenter();
            
            logDebug(`📍 fitBounds [${caller}]: content bounds SW=(${sw.lat.toFixed(5)},${sw.lng.toFixed(5)}) NE=(${ne.lat.toFixed(5)},${ne.lng.toFixed(5)}) center=(${center.lat.toFixed(5)},${center.lng.toFixed(5)})`);
            logDebug(`📍 fitBounds [${caller}]: padding L=${options.paddingTopLeft?.[0]} T=${options.paddingTopLeft?.[1]} R=${options.paddingBottomRight?.[0]} B=${options.paddingBottomRight?.[1]}`);
            
            // Visual debug: show content bounds rectangle on map (persists until next command)
            if (window.__ARC_DEBUG_LOGS__) {
                // Remove previous debug elements
                if (window._debugBoundsRect) {
                    window._debugBoundsRect.remove();
                }
                if (window._debugBoundsLabel) {
                    window._debugBoundsLabel.remove();
                }
                if (window._debugTargetMarker) {
                    window._debugTargetMarker.remove();
                    window._debugTargetMarker = null;
                }
                if (window._debugTargetLabel) {
                    window._debugTargetLabel.remove();
                    window._debugTargetLabel = null;
                }
                
                // Draw rectangle showing content bounds
                window._debugBoundsRect = L.rectangle(boundsObj, {
                    color: '#ff0000',
                    weight: 3,
                    fillColor: '#ff0000',
                    fillOpacity: 0.1,
                    dashArray: '10, 5',
                    interactive: false
                }).addTo(map);
                
                // Add label at center
                window._debugBoundsLabel = L.marker(center, {
                    icon: L.divIcon({
                        className: 'debug-bounds-label',
                        html: `<div style="background:rgba(255,0,0,0.8);color:white;padding:2px 6px;border-radius:3px;font-size:11px;white-space:nowrap;">${caller}</div>`,
                        iconSize: [100, 20],
                        iconAnchor: [50, 10]
                    }),
                    interactive: false
                }).addTo(map);
            }
            
            // Calculate zoom delta to determine animation speed
            const currentZoom = map.getZoom();
            const targetZoom = map.getBoundsZoom(boundsObj, false, options.paddingTopLeft || [0, 0]);
            const zoomDelta = Math.abs(targetZoom - currentZoom);
            
            // Slow down animation for large zoom changes (> 3 levels = 50% slower)
            if (zoomDelta > 3 && options.animate !== false) {
                const duration = 0.25 + (zoomDelta * 0.1); // Base 0.25s + 0.1s per zoom level
                logDebug(`📍 fitBounds [${caller}]: zoomDelta=${zoomDelta.toFixed(1)}, duration=${duration.toFixed(2)}s`);
                map.fitBounds(bounds, { ...options, animate: true, duration: Math.min(duration, 1.5) });
            } else {
                map.fitBounds(bounds, options);
            }

        }
        
        // Initialize the map panel with month routes
        function initializeMapPanel(skipMapInit = false) {
            const mapContainer = document.getElementById('mapContainer');
            const placeholder = document.getElementById('mapPlaceholder');
            
            if (placeholder) {
                placeholder.style.display = 'none';
            }
            
            // Create map if it doesn't exist
            if (!map) {
                map = L.map('mapContainer', {
                    zoomControl: false,  // Disable default zoom controls, using custom ones
                    zoomDelta: 0.5,      // Make scroll wheel zoom 50% more gradual
                    zoomSnap: 0.5        // Allow half-zoom levels for smoother zooming
                }).setView([0, 0], 2);
                
                // Create custom pane for circle markers so they appear ABOVE route polylines
                // Default overlayPane (polylines) is z-index 400, markerPane is 600
                map.createPane('circleMarkerPane');
                map.getPane('circleMarkerPane').style.zIndex = 450;
                
                currentTileLayer = getTileLayer(currentMapStyle);
                currentTileLayer.addTo(map);
                applyTileOpacityForCurrentStyle();

                // Prevent map drag/scroll when interacting with floating controls
                const opacityEl = document.getElementById('tileOpacityFloat');
                if (opacityEl) {
                    L.DomEvent.disableClickPropagation(opacityEl);
                    L.DomEvent.disableScrollPropagation(opacityEl);
                }

                // Pan the map if the current open popup extends beyond the viewport.
                // Called on popupopen and after note expand/collapse toggle.
                function panToFitPopup() {
                    if (!map) return;
                    const openPopup = map._popup || (map._layers && Object.values(map._layers).find(l => l._popup && l._popup.isOpen && l._popup.isOpen()));
                    // Find the open popup element directly from the DOM
                    const container = map.getContainer()?.querySelector('.leaflet-popup');
                    if (!container) return;
                    const popupRect = container.getBoundingClientRect();
                    const mapRect = map.getContainer().getBoundingClientRect();
                    let dx = 0, dy = 0;
                    const pad = 20;
                    if (popupRect.top < mapRect.top + pad) {
                        dy = popupRect.top - (mapRect.top + pad);
                    }
                    if (popupRect.bottom > mapRect.bottom - pad) {
                        dy = popupRect.bottom - (mapRect.bottom - pad);
                    }
                    if (popupRect.left < mapRect.left + pad) {
                        dx = popupRect.left - (mapRect.left + pad);
                    }
                    if (popupRect.right > mapRect.right - pad) {
                        dx = popupRect.right - (mapRect.right - pad);
                    }
                    if (dx !== 0 || dy !== 0) {
                        map.panBy([dx, dy], { animate: true, duration: 0.3 });
                    }
                }
                window._arcPanToFitPopup = panToFitPopup;

                // Ensure popup is fully visible after opening — Leaflet's built-in
                // autoPan doesn't always work with marker clusters.
                map.on('popupopen', function() {
                    setTimeout(panToFitPopup, 50);
                });

                // Add zoom event listener to dynamically resize markers (like Arc Timeline)
                map.on('zoomend', function() {
                    const newZoom = map.getZoom();
                    const newRadius = getMarkerRadius(newZoom);
                    
                    // Update all circle markers with new radius
                    allCircleMarkers.forEach(marker => {
                        if (marker && marker.setRadius) {
                            marker.setRadius(newRadius);
                        }
                    });
                    
                    // Update zoom level in any open popup
                    updatePopupZoomLevel();
                });
                
                // Add click handler to reset highlights when clicking on empty map area
                map.on('click', function(e) {
                    // Handle measurement tool clicks
                    if (window.measurementTool?.isActive) {
                        window.measurementTool.handleClick(e);
                        return;
                    }
                    
                    // Check if click was on a route segment or marker (they handle their own clicks)
                    // This only triggers for clicks on the empty map area
                    resetMapHighlights();
                });
                
                // Handle double-click to finish measurement
                map.on('dblclick', function(e) {
                    if (window.measurementTool?.isActive) {
                        window.measurementTool.handleDoubleClick(e);
                        L.DomEvent.stopPropagation(e);
                    }
                });

                // Right-click context menu for Street View
                map.on('contextmenu', function(e) {
                    // Remove existing context menu if any
                    const existingMenu = document.querySelector('.map-context-menu');
                    if (existingMenu) existingMenu.remove();

                    const lat = e.latlng.lat.toFixed(6);
                    const lng = e.latlng.lng.toFixed(6);
                    const streetViewUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
                    const googleMapsUrl = `https://www.google.com/maps/@${lat},${lng},17z`;

                    const menu = document.createElement('div');
                    menu.className = 'map-context-menu';
                    menu.innerHTML = `
                        <a href="${streetViewUrl}" target="_blank" class="context-menu-item">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                                <circle cx="12" cy="8" r="4"/>
                                <path d="M12 14c-4 0-6 2-6 4v2h12v-2c0-2-2-4-6-4z"/>
                            </svg>
                            Street View
                        </a>
                        <a href="${googleMapsUrl}" target="_blank" class="context-menu-item">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
                            </svg>
                            Google Maps
                        </a>
                        <div class="context-menu-item context-menu-coords">${lat}, ${lng}</div>
                    `;

                    // Position menu at click location
                    menu.style.left = e.containerPoint.x + 'px';
                    menu.style.top = e.containerPoint.y + 'px';

                    document.getElementById('mapContainer').appendChild(menu);

                    // Close menu when clicking elsewhere
                    const closeMenu = () => {
                        if (menu.parentNode) menu.remove();
                        document.removeEventListener('click', closeMenu);
                        map.off('click', closeMenu);
                        map.off('movestart', closeMenu);
                    };
                    setTimeout(() => {
                        document.addEventListener('click', closeMenu);
                        map.on('click', closeMenu);
                        map.on('movestart', closeMenu);
                    }, 10);
                });

                // Initialize measurement tool now that map exists
                window.measurementTool = new MeasurementTool(map);

                // Expose map globally for map-tools.js (route search, etc.)
                window.map = map;
            }
            
            // Setup resize observer
            monitorMapResize();
            
            // Show month map (unless caller wants to show a different map)
            if (!skipMapInit) {
                showMonthMap();
            }
        }
        
        // Get the geo-coordinate at the centre of the safe area (between diary and stats panels)
        function getSafeAreaCenter() {
            const margins = NavigationController.margins;
            const leftObstruction = margins.left + margins.sliderLeft;
            const rightObstruction = margins.right;
            const topObstruction = margins.top;
            const bottomObstruction = margins.bottom;

            const mapSize = map.getSize();
            // Safe area centre in pixel coordinates
            const safeCenterX = (leftObstruction + mapSize.x - rightObstruction) / 2;
            const safeCenterY = (topObstruction + mapSize.y - bottomObstruction) / 2;

            return map.containerPointToLatLng(L.point(safeCenterX, safeCenterY));
        }

        // Zoom functions — zoom toward the centre of the safe area
        function zoomIn() {
            if (!map) return;
            const safeCenter = L.point(
                (NavigationController.margins.left + NavigationController.margins.sliderLeft + map.getSize().x - NavigationController.margins.right) / 2,
                (NavigationController.margins.top + map.getSize().y - NavigationController.margins.bottom) / 2
            );
            map.setZoomAround(safeCenter, map.getZoom() + 1);
        }

        function zoomOut() {
            if (!map) return;
            const safeCenter = L.point(
                (NavigationController.margins.left + NavigationController.margins.sliderLeft + map.getSize().x - NavigationController.margins.right) / 2,
                (NavigationController.margins.top + map.getSize().y - NavigationController.margins.bottom) / 2
            );
            map.setZoomAround(safeCenter, map.getZoom() - 1);
        }
        
        // Diary view filter — returns 'all', 'notes', 'hide-media', or 'videos'
        function getDiaryViewFilter() {
            return document.getElementById('diaryViewFilter')?.value || 'all';
        }

        // Check if the current filter shows notes-only (hides non-note entries)
        function isNotesOnlyFilter() {
            return getDiaryViewFilter() === 'notes';
        }

        // Reset filter to 'all' (used when auto-unchecking is needed)
        function resetDiaryFilter() {
            const el = document.getElementById('diaryViewFilter');
            if (el) el.value = 'all';
        }

        function applyDiaryViewFilter(value) {
            if (currentMonth) {
                displayDiary(currentMonth, true);
                setTimeout(() => updateStatsForCurrentView(), 10);
            }

            // Remove or restore photo map markers based on filter
            const filter = getDiaryViewFilter();
            if (filter === 'hide-media' || filter === 'notes') {
                if (photoMarkerLayer) {
                    try { map.removeLayer(photoMarkerLayer); } catch (e) { /* ignore */ }
                    photoMarkerLayer = null;
                }
            } else if (currentDayKey) {
                // Re-add photo markers for current day
                addPhotoMapMarkers(currentDayKey);
            }
        }

        // Toggle diary visibility
        function toggleDiary() {
            const diaryFloat = document.querySelector('.diary-float');
            const toggleBtn = document.getElementById('toggleDiaryBtn');
            const floatToggle = document.getElementById('diaryToggleFloat');
            
            if (!diaryFloat || !map) return;
            
            // Get current diary width before any changes
            const oldWidth = diaryFloat.style.display === 'none' ? 0 : (diaryFloat.offsetWidth || 0);
            
            if (diaryFloat.style.display === 'none') {
                // Show diary
                diaryFloat.style.display = 'flex';
                if (toggleBtn) {
                    toggleBtn.innerHTML = '&times;';
                    toggleBtn.title = 'Hide diary';
                }
                if (floatToggle) {
                    floatToggle.style.display = 'none';
                }
                
                // Get new width after showing
                const newWidth = diaryFloat.offsetWidth || 0;
                const delta = newWidth - oldWidth;
                
                // Update margin tracking
                NavigationController.updateViewportMargins({ left: newWidth }, { noRefit: true });

                // Scroll diary to the highlighted entry and pan map to it
                // Use direct panTo with diary offset instead of panToWithDiaryOffset
                // to preserve any open popup
                const highlighted = document.querySelector('li.diary-highlight');
                if (highlighted) {
                    highlighted.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    const locData = highlighted.querySelector('.location-data');
                    if (locData) {
                        const lat = parseFloat(locData.dataset.lat);
                        const lng = parseFloat(locData.dataset.lng);
                        if (!isNaN(lat) && !isNaN(lng)) {
                            setTimeout(() => {
                                // Pan with diary offset but don't close popup
                                const m = NavigationController.margins;
                                const hOffset = ((m.left + m.sliderLeft) - m.right) / 2;
                                const vOffset = (m.top - m.bottom) / 2;
                                const zoom = map.getZoom();
                                const target = map.project([lat, lng], zoom);
                                const shifted = L.point(target.x - hOffset, target.y - vOffset);
                                map.panTo(map.unproject(shifted, zoom), { animate: true, duration: 0.3 });
                            }, 50);
                            return;
                        }
                    }
                }

                // No highlighted entry — pan to keep visible content stable
                if (delta !== 0) {
                    const center = map.getCenter();
                    const zoom = map.getZoom();
                    const centerPoint = map.project(center, zoom);
                    const newCenterPoint = L.point(centerPoint.x - delta / 2, centerPoint.y);
                    const newCenter = map.unproject(newCenterPoint, zoom);

                    setTimeout(() => {
                        map.panTo(newCenter, { animate: true, duration: 0.3 });
                    }, 50);
                }
            } else {
                // Hide diary - close sliders first, then hide diary after slider animation completes
                const searchSlider = document.getElementById('searchResultsSlider');
                const eventSlider = document.getElementById('eventSlider');
                const hasOpenSlider = (searchSlider && searchSlider.classList.contains('open')) ||
                                      (eventSlider && eventSlider.classList.contains('open'));

                // Close sliders first
                if (searchSlider && searchSlider.classList.contains('open')) {
                    closeSearchResults();
                }
                if (eventSlider && eventSlider.classList.contains('open')) {
                    closeEventSlider();
                }
                if (photoSliderOpen) {
                    closePhotoSlider();
                }

                // Function to hide diary
                const hideDiary = () => {
                    diaryFloat.style.display = 'none';
                    if (toggleBtn) {
                        toggleBtn.innerHTML = '&times;';
                        toggleBtn.title = 'Hide diary';
                    }
                    if (floatToggle) {
                        floatToggle.style.display = 'flex';
                    }

                    // Calculate delta (negative since diary is closing)
                    const newWidth = 0;
                    const delta = newWidth - oldWidth;

                    // Update margin tracking only (no automatic refit)
                    NavigationController.updateViewportMargins({ left: 0, sliderLeft: 0 }, { noRefit: true });

                    // Pan map to keep visible content stable
                    if (delta !== 0) {
                        const center = map.getCenter();
                        const zoom = map.getZoom();
                        const centerPoint = map.project(center, zoom);
                        const newCenterPoint = L.point(centerPoint.x - delta / 2, centerPoint.y);
                        const newCenter = map.unproject(newCenterPoint, zoom);

                        setTimeout(() => {
                            map.panTo(newCenter, { animate: true, duration: 0.3 });
                        }, 0);
                    }
                };

                // If slider was open, wait for its animation to complete before hiding diary
                if (hasOpenSlider) {
                    setTimeout(hideDiary, 350); // Slider transition is 0.3s
                } else {
                    hideDiary();
                }
            }
            
            // Reposition replay controller if visible
            setTimeout(() => {
                const replayControllerEl = document.getElementById('replayController');
                if (replayControllerEl && replayControllerEl.style.display === 'flex') {
                    if (window.positionReplayController) window.positionReplayController();
                }
            }, 50);
        }


        // ===== REPLAY CONTROLLER INITIALIZATION =====
        // Replay system extracted to replay.js (Build 693)
        // Note: Uses getter for map because map is created later in initializeMapPanel()
        if (window.replayController) {
            window.replayController.init({
                getMap: () => map,  // Getter because map is created asynchronously
                getGeneratedDiaries: () => generatedDiaries,  // Getter to handle reassignment
                getCurrentDayKey: () => currentDayKey,
                getMapPadding: getMapPadding,
                clearMapLayers: clearMapLayers,
                showDayMap: showDayMap,
                calculateDistance: calculateDistance,
                calculateDistanceMeters: calculateDistanceMeters,
                getPointTime: getPointTime,
                cancelMeasurement: cancelMeasurement
            });
        }
        
        
        // Keyboard navigation for diary panel
        document.addEventListener('keydown', function(e) {
            const diaryPanel = document.querySelector('.diary-panel');
            if (!diaryPanel) {
                return;
            }
            
            // Only handle keys if focus isn't in an input, or inside a component
            // with its own key handling (e.g. photo viewer)
            const activeElement = document.activeElement;
            if (activeElement && (activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA')) {
                return;
            }
            if (activeElement && activeElement.closest('#photoViewer')) {
                return;
            }
            
            // Spacebar toggles play/pause during replay
            if (e.key === ' ' && window.replayState && window.replayState.active) {
                e.preventDefault();
                if (window.replayTogglePlay) window.replayTogglePlay();
                return;
            }

            // Spacebar hold: temporarily hide photo markers to reveal location markers
            if (e.key === ' ' && photoMarkerLayer && map && map.hasLayer(photoMarkerLayer)) {
                e.preventDefault();
                map.removeLayer(photoMarkerLayer);
                return;
            }
            
            // Check if search slider has focus for up/down navigation
            const slider = document.getElementById('searchResultsSlider');
            const sliderHasFocus = slider && (slider.contains(activeElement) || activeElement === slider);
            
            if (sliderHasFocus && slider.classList.contains('open')) {
                // Handle up/down within search results
                if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault();
                    const delta = e.key === 'ArrowDown' ? 1 : -1;
                    const currentActive = document.querySelector('.search-result-item.active');
                    let currentIndex = currentActive ? parseInt(currentActive.dataset.index) : -1;
                    let newIndex = currentIndex + delta;
                    
                    const items = document.querySelectorAll('.search-result-item');
                    if (items.length === 0) return;
                    
                    // Clamp to valid range
                    newIndex = Math.max(0, Math.min(newIndex, items.length - 1));
                    
                    if (newIndex !== currentIndex) {
                        navigateToSearchResultByIndex(newIndex);
                        // Scroll item into view in slider
                        const newItem = document.querySelector(`.search-result-item[data-index="${newIndex}"]`);
                        if (newItem) {
                            newItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        }
                    }
                    return;
                }
                // Escape closes slider
                if (e.key === 'Escape') {
                    e.preventDefault();
                    closeSearchResults();
                    return;
                }
            }
            
            const scrollAmount = diaryPanel.clientHeight * 0.8; // 80% of visible height
            
            // Check for modifier keys (Shift, Cmd, Ctrl, or Windows key)
            const hasModifier = e.shiftKey || e.metaKey || e.ctrlKey;
            
            // In location view mode, arrow keys navigate between locations
            if (window.isLocationViewMode && window.isLocationViewMode()) {
                switch(e.key) {
                    case 'ArrowUp':
                    case 'ArrowLeft':
                        e.preventDefault();
                        if (window.navigateLocationList) window.navigateLocationList(-1);
                        break;
                    case 'ArrowDown':
                    case 'ArrowRight':
                        e.preventDefault();
                        if (window.navigateLocationList) window.navigateLocationList(1);
                        break;
                    case 'Home':
                        e.preventDefault();
                        if (window.navigateLocationList) window.navigateLocationList('first');
                        break;
                    case 'End':
                        e.preventDefault();
                        if (window.navigateLocationList) window.navigateLocationList('last');
                        break;
                    case 'Enter':
                    case ' ':
                        e.preventDefault();
                        if (window.toggleCurrentLocationVisits) window.toggleCurrentLocationVisits();
                        break;
                    case 'PageDown':
                        e.preventDefault();
                        diaryPanel.scrollBy({ top: scrollAmount, behavior: 'smooth' });
                        break;
                    case 'PageUp':
                        e.preventDefault();
                        diaryPanel.scrollBy({ top: -scrollAmount, behavior: 'smooth' });
                        break;
                }
                return;
            }
            
            switch(e.key) {
                case 'ArrowLeft':
                    e.preventDefault();
                    cancelPendingPopup();
                    if (hasModifier) {
                        // Shift/Cmd/Ctrl + Left Arrow → Previous Month
                        NavigationController.navigateMonth(-1);
                    } else {
                        // Left Arrow alone → Previous Day (via controller)
                        NavigationController.navigateBy(-1, 'day');
                    }
                    break;
                    
                case 'ArrowRight':
                    e.preventDefault();
                    cancelPendingPopup();
                    if (hasModifier) {
                        // Shift/Cmd/Ctrl + Right Arrow → Next Month
                        NavigationController.navigateMonth(1);
                    } else {
                        // Right Arrow alone → Next Day (via controller)
                        NavigationController.navigateBy(1, 'day');
                    }
                    break;
                    
                case 'ArrowUp':
                    e.preventDefault();
                    cancelPendingPopup(); // Cancel any pending popup when navigating
                    if (e.altKey) {
                        // Option + Up Arrow → First Entry (same as Home)
                        NavigationController.goToFirst();
                    } else {
                        // Up Arrow alone → Previous Entry (via controller, uses data model)
                        NavigationController.navigateBy(-1, 'entry');
                    }
                    break;

                case 'ArrowDown':
                    e.preventDefault();
                    cancelPendingPopup(); // Cancel any pending popup when navigating
                    if (e.altKey) {
                        // Option + Down Arrow → Last Entry (same as End)
                        NavigationController.goToLast();
                    } else {
                        // Down Arrow alone → Next Entry (via controller, uses data model)
                        NavigationController.navigateBy(1, 'entry');
                    }
                    break;
                    
                case 'PageDown':
                    e.preventDefault();
                    diaryPanel.scrollBy({ top: scrollAmount, behavior: 'smooth' });
                    break;
                    
                case 'PageUp':
                    e.preventDefault();
                    diaryPanel.scrollBy({ top: -scrollAmount, behavior: 'smooth' });
                    break;
                    
                case 'Home':
                    e.preventDefault();
                    cancelPendingPopup();
                    NavigationController.goToFirst();
                    break;
                    
                case 'End':
                    e.preventDefault();
                    cancelPendingPopup();
                    NavigationController.goToLast();
                    break;
            }
        });

        // Spacebar release: restore photo markers
        document.addEventListener('keyup', function(e) {
            if (e.key === ' ' && photoMarkerLayer && map && !map.hasLayer(photoMarkerLayer)) {
                map.addLayer(photoMarkerLayer);
            }
        });

        // Make diary panel resizable
        function initializeDiaryResize() {
            const diaryFloat = document.querySelector('.diary-float');
            const resizeHandle = document.getElementById('diaryResizeHandle');
            
            if (!diaryFloat || !resizeHandle) return;
            
            // Set initial max width constraint (30% of screen, but no more than 50%)
            const initialWidth = diaryFloat.offsetWidth;
            const maxWidth = window.innerWidth * 0.5;
            if (initialWidth > maxWidth) {
                diaryFloat.style.width = maxWidth + 'px';
            }
            
            let isResizing = false;
            let startX = 0;
            let startWidth = 0;
            
            resizeHandle.addEventListener('mousedown', function(e) {
                isResizing = true;
                startX = e.clientX;
                startWidth = diaryFloat.offsetWidth;
                
                // Prevent text selection while resizing
                e.preventDefault();
                document.body.style.userSelect = 'none';
            });
            
            document.addEventListener('mousemove', function(e) {
                if (!isResizing) return;
                
                const deltaX = e.clientX - startX;
                const newWidth = startWidth + deltaX;
                
                // Enforce min and max width
                const minWidth = 420;
                const maxWidth = window.innerWidth * 0.5; // Max 50% of screen
                const clampedWidth = Math.max(minWidth, Math.min(newWidth, maxWidth));
                
                // Update diary width
                diaryFloat.style.width = clampedWidth + 'px';

                // Reposition photo gallery if open
                if (photoSliderOpen) {
                    positionPhotoSlider();
                }

                // Invalidate map size so it adjusts to new space
                if (map) {
                    map.invalidateSize();
                }
            });
            
            document.addEventListener('mouseup', function(e) {
                if (isResizing) {
                    isResizing = false;
                    document.body.style.userSelect = '';
                    
                    // Update NavigationController with new diary width
                    const newWidth = diaryFloat.offsetWidth || 0;
                    NavigationController.updateViewportMargins({ left: newWidth }, { delay: 50 });
                }
            });
        }
        
        // Diary font size adjustment — uses scale steps for proportional sizing
        // Scale factors: 0.80, 0.87, 0.93, 1.0 (default), 1.07, 1.20, 1.33, 1.47
        const FONT_SCALE_STEPS = [0.80, 0.87, 0.93, 1.0, 1.07, 1.20, 1.33, 1.47];
        const DEFAULT_FONT_SCALE_INDEX = 3; // 1.0x default

        // Base sizes from CSS (at scale 1.0)
        const BASE_BODY_FONT = 16;    // inherited body font
        const BASE_H1_FONT = 32;
        const BASE_H2_FONT = 24;
        const BASE_LINE_HEIGHT = 1.6;

        function applyDiaryFontScale(scaleIndex) {
            const markdownBody = document.getElementById('markdownContent');
            if (!markdownBody) return;

            const scale = FONT_SCALE_STEPS[scaleIndex];
            const bodySize = Math.round(BASE_BODY_FONT * scale);
            const h1Size = Math.round(BASE_H1_FONT * scale);
            const h2Size = Math.round(BASE_H2_FONT * scale);
            // Line height grows slightly with larger text for readability
            const lineHeight = (BASE_LINE_HEIGHT + (scale - 1) * 0.15).toFixed(2);

            markdownBody.style.fontSize = bodySize + 'px';
            markdownBody.style.lineHeight = lineHeight;

            // Apply to headings within markdown body
            markdownBody.querySelectorAll('h1').forEach(h => {
                h.style.fontSize = h1Size + 'px';
            });
            markdownBody.querySelectorAll('h2').forEach(h => {
                h.style.fontSize = h2Size + 'px';
            });
        }

        function adjustDiaryFontSize(direction) {
            const markdownBody = document.getElementById('markdownContent');
            if (!markdownBody) return;

            let currentIndex = parseInt(localStorage.getItem('arcDiaryFontScaleIndex') || DEFAULT_FONT_SCALE_INDEX);
            let newIndex = currentIndex + direction;
            newIndex = Math.max(0, Math.min(newIndex, FONT_SCALE_STEPS.length - 1));

            if (newIndex === currentIndex) return; // Already at min/max

            applyDiaryFontScale(newIndex);
            localStorage.setItem('arcDiaryFontScaleIndex', String(newIndex));
        }

        // Expose globally for onclick
        window.adjustDiaryFontSize = adjustDiaryFontSize;

        function restoreDiaryFontSize() {
            const savedIndex = parseInt(localStorage.getItem('arcDiaryFontScaleIndex'));
            if (!isNaN(savedIndex) && savedIndex >= 0 && savedIndex < FONT_SCALE_STEPS.length && savedIndex !== DEFAULT_FONT_SCALE_INDEX) {
                applyDiaryFontScale(savedIndex);
            }

            // Watch for content changes so new headings get scaled too
            const markdownBody = document.getElementById('markdownContent');
            if (markdownBody) {
                const observer = new MutationObserver(() => {
                    const idx = parseInt(localStorage.getItem('arcDiaryFontScaleIndex'));
                    if (!isNaN(idx) && idx !== DEFAULT_FONT_SCALE_INDEX) {
                        applyDiaryFontScale(idx);
                    }
                });
                observer.observe(markdownBody, { childList: true });
            }
        }

        // Responsive diary header - hide title then nav buttons as width decreases
        function initializeResponsiveDiaryHeader() {
            const diaryFloat = document.querySelector('.diary-float');
            const diaryTitleGroup = document.querySelector('.diary-title-group');
            const diaryNavGroup = document.getElementById('diaryNavGroup');
            
            if (!diaryFloat || !diaryTitleGroup || !diaryNavGroup) return;
            
            // Create a ResizeObserver to watch diary width changes
            const resizeObserver = new ResizeObserver(entries => {
                for (const entry of entries) {
                    const width = entry.contentRect.width;
                    
                    // Hide title group (title + build) when width < 600px (BEFORE Print/Download/Close buttons get cut off)
                    if (width < 600) {
                        diaryTitleGroup.style.display = 'none';
                    } else {
                        diaryTitleGroup.style.display = '';
                    }
                    
                    // Hide nav buttons when width < 500px (gives checkboxes more room)
                    if (width < 500) {
                        diaryNavGroup.style.display = 'none';
                    } else {
                        diaryNavGroup.style.display = '';
                    }
                    
                    // Reposition search slider if open
                    const slider = document.getElementById('searchResultsSlider');
                    if (slider && slider.classList.contains('open')) {
                        positionSearchSlider();
                    }
                }
            });
            
            resizeObserver.observe(diaryFloat);
        }
        
        function initializeFocusHandling() {
            const diaryFloat = document.querySelector('.diary-float');
            const mapContainer = document.getElementById('mapContainer');
            const slider = document.getElementById('searchResultsSlider');
            
            if (!diaryFloat || !mapContainer) return;
            
            // Track which panel was last focused
            let diaryHasFocus = true; // Start with diary focused
            
            // Add tabindex to make elements focusable
            if (!mapContainer.hasAttribute('tabindex')) {
                mapContainer.setAttribute('tabindex', '0');
            }
            if (!diaryFloat.hasAttribute('tabindex')) {
                diaryFloat.setAttribute('tabindex', '0');
            }
            
            // Helper function to update transparency
            function updateTransparency(mapFocused) {
                const sliderEl = document.getElementById('searchResultsSlider');
                const eventSliderEl = document.getElementById('eventSlider');

                if (mapFocused) {
                    diaryFloat.classList.add('unfocused');
                    if (sliderEl) sliderEl.classList.add('unfocused');
                    if (eventSliderEl) eventSliderEl.classList.add('unfocused');

                    // Get the dynamic opacity value based on current map style
                    const contentOpacity = parseFloat(diaryFloat.dataset.unfocusedOpacity) || 0.05;
                    const diaryPanel = diaryFloat.querySelector('.diary-panel');
                    const diaryHeader = diaryFloat.querySelector('.diary-header');
                    if (diaryPanel) {
                        diaryPanel.style.background = getThemeRGBA(contentOpacity);
                    }
                    // Header should match panel transparency
                    if (diaryHeader) {
                        diaryHeader.style.background = getThemeRGBA(contentOpacity);
                    }
                    // Apply same opacity to search slider
                    if (sliderEl) {
                        sliderEl.style.background = getThemeRGBA(contentOpacity);
                        const sliderHeader = sliderEl.querySelector('.search-results-header');
                        if (sliderHeader) {
                            sliderHeader.style.background = getThemeHeaderRGBA(contentOpacity);
                        }
                    }
                    // Apply same opacity to event slider
                    if (eventSliderEl) {
                        eventSliderEl.style.background = getThemeRGBA(contentOpacity);
                        const eventSliderHeader = eventSliderEl.querySelector('.event-slider-header');
                        if (eventSliderHeader) {
                            eventSliderHeader.style.background = getThemeHeaderRGBA(contentOpacity);
                        }
                    }
                    // Note: Map titlebar transparency does NOT change on focus - only via slider control
                } else {
                    diaryFloat.classList.remove('unfocused');
                    if (sliderEl) sliderEl.classList.remove('unfocused');
                    if (eventSliderEl) eventSliderEl.classList.remove('unfocused');

                    // Restore default focused opacity (0.95)
                    const diaryPanel = diaryFloat.querySelector('.diary-panel');
                    const diaryHeader = diaryFloat.querySelector('.diary-header');
                    if (diaryPanel) {
                        diaryPanel.style.background = ''; // Remove inline style, use CSS default (0.95)
                    }
                    if (diaryHeader) {
                        diaryHeader.style.background = ''; // Remove inline style, use CSS default (0.95)
                    }
                    // Restore search slider opacity
                    if (sliderEl) {
                        sliderEl.style.background = '';
                        const sliderHeader = sliderEl.querySelector('.search-results-header');
                        if (sliderHeader) {
                            sliderHeader.style.background = '';
                        }
                    }
                    // Restore event slider opacity
                    if (eventSliderEl) {
                        eventSliderEl.style.background = '';
                        const eventSliderHeader = eventSliderEl.querySelector('.event-slider-header');
                        if (eventSliderHeader) {
                            eventSliderHeader.style.background = '';
                        }
                    }
                    // Note: Map titlebar stays at its current transparency
                }
            }

            // Diary panel focus/click handlers
            diaryFloat.addEventListener('mousedown', () => {
                diaryHasFocus = true;
                updateTransparency(false);
            });

            // Event slider focus/click handler - restores focus to both slider and diary
            const eventSliderEl = document.getElementById('eventSlider');
            if (eventSliderEl) {
                eventSliderEl.addEventListener('mousedown', () => {
                    diaryHasFocus = true;
                    updateTransparency(false);
                });
            }
            
            diaryFloat.addEventListener('focus', () => {
                diaryHasFocus = true;
                updateTransparency(false);
            }, true); // Use capture to catch focus on child elements
            
            // Slider focus/click handlers - slider focus restores both diary and slider
            if (slider) {
                slider.addEventListener('mousedown', () => {
                    diaryHasFocus = true;
                    updateTransparency(false);
                });
                
                slider.addEventListener('focus', () => {
                    diaryHasFocus = true;
                    updateTransparency(false);
                }, true);
            }
            
            // Flag to prevent map handlers from unfocusing diary when clicking markers
            let preventMapUnfocus = false;
            
            // Map container focus/click handlers
            mapContainer.addEventListener('mousedown', () => {
                if (preventMapUnfocus) {
                    return; // Don't reset here - click handler will also need to check
                }
                diaryHasFocus = false;
                updateTransparency(true);
            });
            
            mapContainer.addEventListener('focus', () => {
                diaryHasFocus = false;
                updateTransparency(true);
            }, true); // Use capture to catch focus on child elements
            
            // Detect clicks on map controls and child elements
            mapContainer.addEventListener('click', (e) => {
                if (preventMapUnfocus) {
                    preventMapUnfocus = false; // Reset after click (last event in sequence)
                    return;
                }
                // Any click in the map area should give it focus
                diaryHasFocus = false;
                updateTransparency(true);
            });
            
            // Delegated click handler for map popup favorite buttons (avoids inline onclick with untrusted labels)
            mapContainer.addEventListener('click', (e) => {
                const favBtn = e.target.closest('.popup-fav-btn');
                if (favBtn) {
                    e.stopPropagation();
                    toggleFavoriteFromPopup(
                        favBtn.dataset.favLabel,
                        parseFloat(favBtn.dataset.favLat),
                        parseFloat(favBtn.dataset.favLng),
                        parseFloat(favBtn.dataset.favAlt)
                    );
                }
            });

            // Also detect when scrolling/interacting with diary content
            const diaryContent = diaryFloat.querySelector('#markdownContent');
            if (diaryContent) {
                diaryContent.addEventListener('mousedown', () => {
                    diaryHasFocus = true;
                    updateTransparency(false);
                });
            }
            
            // Expose focusDiary for use by location view markers
            window.focusDiary = function() {
                preventMapUnfocus = true;
                diaryHasFocus = true;
                updateTransparency(false);
            };
        }
        
        // Helper function to pan map to center a location in the visible area (accounting for diary)
        function panToWithDiaryOffset(lat, lng, zoom = null, animate = true) {
            logDebug(`📍 panToWithDiaryOffset: lat=${lat}, lng=${lng}, zoom=${zoom}, animate=${animate}`);
            // Delegate to NavigationController which owns viewport margin state
            NavigationController.panToLocation(lat, lng, zoom, animate);
        }
        
        // Helper function to refit map bounds with or without diary padding
        function refitMapBounds(withDiaryPadding) {
            const diaryFloat = document.querySelector('.diary-float');
            
            if (mapMode === 'month' && allRouteSegments.length > 0) {
                const bounds = [];
                allRouteSegments.forEach(({ segment }) => {
                    if (segment && segment.getLatLngs) {
                        const latlngs = segment.getLatLngs();
                        latlngs.forEach(ll => bounds.push([ll.lat, ll.lng]));
                    }
                });
                if (bounds.length >= 2) {
                    if (withDiaryPadding) {
                        const padding = getMapPadding();
                        debugFitBounds(bounds, { 
                            paddingTopLeft: padding.paddingTopLeft,
                            paddingBottomRight: padding.paddingBottomRight
                        }, 'refitMapBounds-month-diary');
                    } else {
                        // No diary padding, but still account for title bar (8px margin + 72px height + 15px gap = 95px)
                        debugFitBounds(bounds, { 
                            paddingTopLeft: [30, 125],  // 30 left, 125 top (30 base + 95 for title bar area)
                            paddingBottomRight: [30, 30]
                        }, 'refitMapBounds-month-nodiary');
                    }
                }
            } else if (mapMode === 'day') {
                const bounds = [];
                
                if (clusterGroup) {
                    clusterGroup.eachLayer(layer => {
                        if (layer.getLatLng) {
                            const ll = layer.getLatLng();
                            bounds.push([ll.lat, ll.lng]);
                        }
                    });
                }
                
                if (dayRoutePolyline) {
                    dayRoutePolyline.eachLayer(layer => {
                        if (layer.getLatLngs) {
                            const latlngs = layer.getLatLngs();
                            latlngs.forEach(ll => bounds.push([ll.lat, ll.lng]));
                        }
                    });
                }
                
                if (bounds.length >= 2) {
                    if (withDiaryPadding) {
                        const padding = getMapPadding();
                        debugFitBounds(bounds, { 
                            paddingTopLeft: padding.paddingTopLeft,
                            paddingBottomRight: padding.paddingBottomRight
                        }, 'refitMapBounds-day-diary');
                    } else {
                        // No diary padding, but still account for title bar (8px margin + 72px height + 15px gap = 95px)
                        debugFitBounds(bounds, { 
                            paddingTopLeft: [30, 125],  // 30 left, 125 top (30 base + 95 for title bar area)
                            paddingBottomRight: [30, 30]
                        }, 'refitMapBounds-day-nodiary');
                    }
                }
            }
            
            if (map) {
                map.invalidateSize();
            }
        }
        
        function showMonthMap() {
            if (!currentMonth || !generatedDiaries[currentMonth]) return;

            // If elevation panel is visible, auto-select first day instead of showing month view
            // This ensures elevation data is available when navigating between months/years
            if (elevationPanelVisible) {
                const diary = generatedDiaries[currentMonth];
                const routesByDay = diary.routesByDay || {};
                const allDays = Object.keys(routesByDay).sort();
                if (allDays.length > 0) {
                    showDayMap(allDays[0]);
                    // Also update day navigation state
                    currentDayIndex = 0;
                    highlightAndScrollToDay(allDays[0]);
                    updateDayNavButtons();
                    return;
                }
            }

            // FIRST: Clear any existing layers to prevent flash of old content at wrong scale
            clearMapLayers();

            const diary = generatedDiaries[currentMonth];
            const routesByDay = diary.routesByDay || {};

            // Combine all routes from all days
            const allRoutes = [];
            const allDays = Object.keys(routesByDay).sort();

            // Set mode
            mapMode = 'month';
            currentDayKey = null;
            
            // Reset day index to indicate we're viewing the whole month
            currentDayIndex = -1;
            
            // Update title
            const [year, month] = currentMonth.split('-');
            const monthName = new Date(year, month - 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
            document.getElementById('mapPanelTitle').textContent = `All routes — ${monthName}`;

            // Show controls
            document.getElementById('toolsBtn').style.display = 'block';
            document.getElementById('mapSaveBtn').style.display = 'block';
            updateMapStyleOptions(); // Update options based on Mapbox availability

            // Populate activity filters
            const activities = getUniqueActivitiesFromRoutes(routesByDay);
            populateActivityFilters(activities);
            
            // Check all filters (without triggering map update to avoid double-draw)
            checkAllActivityFilters();
            
            if (allDays.length === 0) {
                // No route data, show placeholder
                document.getElementById('mapPanelTitle').textContent = `No routes — ${monthName}`;
                // Don't reset to world view - keep current map position
                // User can manually pan/zoom if needed
                return;
            }
            
            // Collect all routes
            for (const dayKey of allDays) {
                const dayRoutes = routesByDay[dayKey];
                if (dayRoutes && dayRoutes.length > 0) {
                    const routesWithDay = dayRoutes.map(point => ({
                        ...point,
                        dayKey: dayKey
                    }));
                    allRoutes.push(...routesWithDay);
                }
            }
            
            if (allRoutes.length < 2) {
                return;
            }

            // Ensure map has correct size before drawing
            if (map) {
                map.invalidateSize();
            }

            // Draw all routes
            drawColorCodedRoute(allRoutes);
            
            // Fit map to show all routes
            if (dayRoutePolyline) {
                // Filter to valid coordinates only
                const bounds = allRoutes
                    .filter(p => p.lat !== undefined && p.lng !== undefined &&
                                 isFinite(p.lat) && isFinite(p.lng) &&
                                 p.lat >= -90 && p.lat <= 90 &&
                                 p.lng >= -180 && p.lng <= 180)
                    .map(p => [p.lat, p.lng]);
                if (bounds.length >= 2) {
                    // Add padding to keep routes visible next to diary and stats panels
                    const padding = getMapPadding();
                    debugFitBounds(bounds, { 
                        paddingTopLeft: padding.paddingTopLeft,
                        paddingBottomRight: padding.paddingBottomRight,
                        animate: false  // Disable animation to prevent visual glitch
                    }, 'showMonthMap');
                }
            }
            
            // Auto-show stats panel when map first loads
            setTimeout(() => {
                updateStatsForCurrentView();
            }, 250);
        }
        
        function showDayMap(dayKey, targetLat = null, targetLng = null, skipFit = false) {
            logDebug(`🗺️ showDayMap(${dayKey}, target=${targetLat},${targetLng}, skipFit=${skipFit})`);
            // Guard: map must be initialized
            if (!map) {
                logWarn(`showDayMap: map not initialized yet, deferring`);
                return;
            }
            
            if (!currentMonth || !generatedDiaries[currentMonth]) {
                logError(`showDayMap failed: currentMonth=${currentMonth}, has diary=${!!generatedDiaries[currentMonth]}`);
                return;
            }

            // Sanitise target coordinates — NaN means no GPS data
            if (targetLat !== null && (isNaN(targetLat) || isNaN(targetLng))) {
                targetLat = null;
                targetLng = null;
            }

            const diary = generatedDiaries[currentMonth];
            const locs = diary.locationsByDay?.[dayKey] || [];
            const routeData = diary.routesByDay?.[dayKey];

            logDebug(`📍 showDayMap(${dayKey}): ${locs.length} locations, ${routeData?.length || 0} route points, target=${targetLat},${targetLng}`);

            // Need either locations OR routes to show anything
            if (locs.length === 0 && (!routeData || routeData.length < 2)) {
                logWarn(`showDayMap: No GPS data for ${dayKey}`);
                return;
            }

            
            // If we're already showing this day, and the user clicked a specific location again,
            // do NOT rebuild the map or refit bounds (that causes the zoom-out toggle).
            if (mapMode === 'day' && currentDayKey === dayKey && clusterGroup && targetLat !== null) {
                // Close any open popup so it doesn't interfere with the pan animation
                map.closePopup();

                // Find closest marker BEFORE unspiderfying — markers hold their
                // canonical LatLng even while in spider-leg positions.
                let targetMarker = null;
                let bestD2 = Infinity;
                let markerCount = 0;

                clusterGroup.eachLayer(layer => {
                    if (layer && layer.getLatLng) {
                        markerCount++;
                        const ll = layer.getLatLng();
                        const dLat = ll.lat - targetLat;
                        const dLng = ll.lng - targetLng;
                        const d2 = dLat * dLat + dLng * dLng;
                        if (d2 < bestD2) {
                            bestD2 = d2;
                            targetMarker = layer;
                        }
                    }
                });

                logDebug(`🔍 Fast path: markers=${markerCount}, bestD2=${bestD2}`);

                // Collapse any spiderfied cluster now that we've found our target
                if (clusterGroup.unspiderfy) clusterGroup.unspiderfy();

                // Reject match if closest marker is too far (~110m threshold)
                const MAX_MATCH_D2 = 0.001 * 0.001;
                if (!targetMarker || bestD2 > MAX_MATCH_D2) {
                    logDebug(`⚠️ Fast path: no close marker — using diary coordinates`);
                    panToWithDiaryOffset(targetLat, targetLng, Math.max(15, map.getZoom()));
                    return;
                }

                const ll = targetMarker.getLatLng();

                // Pan to marker, then handle cluster/popup after animation completes.
                // Use Leaflet's moveend event instead of fixed timeouts — animation
                // duration varies (0.4–1.5s) so timeouts often fire too early.
                const targetZoom = Math.max(15, map.getZoom());
                panToWithDiaryOffset(ll.lat, ll.lng, targetZoom);

                const revealMarker = () => {
                    if (!clusterGroup) return;
                    const vp = clusterGroup.getVisibleParent(targetMarker);
                    if (vp && vp !== targetMarker && vp.spiderfy) {
                        vp.spiderfy();
                        openPopupDelayed(targetMarker, 300);
                    } else {
                        openPopupDelayed(targetMarker, 50);
                    }
                };

                // Wait for pan/zoom animation to finish before revealing marker.
                // Use moveend event with a safety timeout in case the event doesn't fire
                // (e.g., map already at target position, or animation skipped).
                let revealed = false;
                const safeReveal = () => {
                    if (revealed) return;
                    revealed = true;
                    revealMarker();
                };
                map.once('moveend', safeReveal);
                setTimeout(safeReveal, 1600);
                return;
            }

            // FIRST: Clear any existing layers to prevent flash of old content at wrong scale
            clearMapLayers();

// Set mode and current day
            mapMode = 'day';
            currentDayKey = dayKey;
            
            // Set currentDayIndex based on currentDayKey so stats panel shows correct day
            const days = getDaysInCurrentMonth();
            currentDayIndex = days.indexOf(dayKey);
            
            // Update title (Use backticks for template literal)
            document.getElementById('mapPanelTitle').textContent = `All locations — ${formatDate(dayKey)}`;

            // Show controls
            document.getElementById('toolsBtn').style.display = 'block';
            document.getElementById('mapSaveBtn').style.display = 'block';
            updateMapStyleOptions(); // Update options based on Mapbox availability

            // Populate activity filters
            if (routeData) {
                const activities = getUniqueActivitiesFromRoutes(routeData);
                populateActivityFilters(activities);
            }
            
            // Check all filters (without triggering map update to avoid double-draw)
            checkAllActivityFilters();

            // Ensure map has correct size before adding markers
            map.invalidateSize();

            // Draw colour-coded route FIRST (so it appears under markers)
            // NOTE: Always pass fit: false here - showDayMap handles fitBounds itself
            // to include both markers AND route points in comprehensive bounds
            if (routeData && routeData.length > 1) {
                drawColorCodedRoute(routeData, { fit: false });
            }

            // Add marker clustering (drawn AFTER routes, so markers appear on top)
            markerLayer = L.layerGroup().addTo(map);
            
            clusterGroup = L.markerClusterGroup({
                iconCreateFunction: function (cluster) {
                    const children = cluster.getAllChildMarkers();
                    const anyNote = children.some(m => !!m.options._hasNote);
                    const count = cluster.getChildCount();
                    const cls = anyNote ? 'marker-cluster-note' : 'marker-cluster-nonote';
                    return L.divIcon({
                        html: `<div><span>${count}</span></div>`,
                        className: `marker-cluster ${cls}`,
                        iconSize: L.point(40, 40)
                    });
                }
            });

            markerLayer.addLayer(clusterGroup);

            // Add all pins
            const bounds = [];
            let targetMarker = null;
            
            // Clear previous circle markers tracking
            allCircleMarkers = [];

            // Robust target matching: pick the closest marker to the clicked coordinates (tolerant to rounding)
            let bestTargetMarker = null;
            let bestTargetD2 = Infinity;
            
            // Get current zoom level for marker sizing
            const currentZoom = map.getZoom();

            for (const p of locs) {
                // Guard against clusterGroup being cleared by concurrent operations
                if (!clusterGroup) {
                    logWarn('showDayMap: clusterGroup cleared during marker creation');
                    break;
                }
                
                const label = p.location || 'Unknown Location';
                
                // Arc Timeline style: blue circle marker with white border
                // Note markers get a gold border as a subtle visual hint
                const hasNote = !!p.hasNote;
                const mm = L.circleMarker([p.lat, p.lng], {
                    radius: getMarkerRadius(currentZoom),
                    fillColor: hasNote ? '#93b8f4' : '#4285F4',  // Lighter blue for notes, signature blue for others
                    color: '#FFFFFF',
                    weight: 3,
                    opacity: 1,
                    fillOpacity: 1,
                    pane: 'circleMarkerPane',
                    _hasNote: hasNote
                });
                
                // Track marker for zoom updates
                allCircleMarkers.push(mm);
                
                // Create popup content
                const isFav = isFavorite(p.lat, p.lng);
                const starIcon = isFav ? '★' : '☆';
                const starColor = isFav ? '#FFD700' : '#ccc';
                const starText = isFav ? 'Favorited' : 'Add to Favorites';

                // --- Popup layout ---
                // Title
                let popupContent = `<div class="arc-popup" style="min-width: 200px; max-width: 300px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">`;
                popupContent += `<div style="font-weight: 600; font-size: 14px; line-height: 1.35; color: #1a1a1a; margin-bottom: 4px; word-wrap: break-word;">${escapeHtml(label)}</div>`;

                // Subtitle line: altitude + note indicator
                const subtitleParts = [];
                if (p.altitude !== null && p.altitude !== undefined) {
                    subtitleParts.push(`↑ ${Math.round(p.altitude)}m`);
                }
                if (hasNote) {
                    subtitleParts.push('✎ note');
                }
                if (subtitleParts.length) {
                    popupContent += `<div style="font-size: 12px; color: #888; margin-bottom: 8px;">${subtitleParts.join(' · ')}</div>`;
                } else {
                    popupContent += `<div style="margin-bottom: 6px;"></div>`;
                }

                // Note text — both truncated and full versions included;
                // popupopen handler toggles based on diary panel state
                if (p.noteText) {
                    const NOTE_TRUNCATE = 120;
                    const escaped = escapeHtml(p.noteText);
                    const needsTruncation = p.noteText.length > NOTE_TRUNCATE;
                    const fullHtml = escaped.replace(/\n/g, '<br>');

                    if (needsTruncation) {
                        let truncAt = p.noteText.lastIndexOf(' ', NOTE_TRUNCATE);
                        if (truncAt < NOTE_TRUNCATE * 0.6) truncAt = NOTE_TRUNCATE;
                        const shortText = escapeHtml(p.noteText.substring(0, truncAt)).replace(/\n/g, '<br>');
                        popupContent += `
                            <a href="#" class="popup-note" style="display:block; background: #fafaf6; border-left: 3px solid #c9a84c; padding: 7px 10px; margin-bottom: 8px; border-radius: 0 4px 4px 0; font-size: 12px; line-height: 1.5; color: #555; text-decoration: none; cursor: pointer;"
                               onclick="var f=this.querySelector('.note-full'),s=this.querySelector('.note-short'),e=this.querySelector('.note-expand');if(f.style.display==='none'){f.style.display='block';s.style.display='none';e.textContent='▲ less';}else{f.style.display='none';s.style.display='block';e.textContent='▼ more…';}if(window._arcPanToFitPopup)setTimeout(window._arcPanToFitPopup,50);return false;">
                                <span class="note-short">${shortText}…</span>
                                <span class="note-full" style="display:none">${fullHtml}</span>
                                <span class="note-expand" style="display:block; font-size: 11px; color: #a08030; margin-top: 3px;">▼ more…</span>
                            </a>`;
                    } else {
                        popupContent += `
                            <div class="popup-note" style="background: #fafaf6; border-left: 3px solid #c9a84c; padding: 7px 10px; margin-bottom: 8px; border-radius: 0 4px 4px 0; font-size: 12px; line-height: 1.5; color: #555;">
                                ${fullHtml}
                            </div>`;
                    }
                }

                // Divider before meta
                popupContent += `<div style="border-top: 1px solid #eee; margin: 0 -2px 8px;"></div>`;

                // Coordinates + Street View in a compact row
                const streetViewUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${p.lat},${p.lng}`;
                popupContent += `<div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">`;
                popupContent += `<span style="font-size: 10px; color: #aaa; letter-spacing: 0.02em;">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</span>`;
                popupContent += `<a href="${streetViewUrl}" target="_blank" style="display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: #4285F4; text-decoration: none; padding: 2px 7px; background: #f0f7ff; border-radius: 3px;">
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M12 14c-4 0-6 2-6 4v2h12v-2c0-2-2-4-6-4z"/></svg>
                    Street View</a>`;
                popupContent += `</div>`;

                // Star button
                popupContent += `
                    <button class="popup-fav-btn"
                        data-fav-label="${escapeHtml(label)}" data-fav-lat="${p.lat}" data-fav-lng="${p.lng}" data-fav-alt="${p.altitude}"
                        style="width: 100%; padding: 5px 10px; background: ${isFav ? '#FFF9E6' : '#f7f7f7'}; border: 1px solid ${isFav ? '#FFD700' : '#e0e0e0'}; border-radius: 5px; cursor: pointer; font-size: 12px; color: #444; display: flex; align-items: center; justify-content: center; gap: 5px; transition: all 0.2s;"
                        onmouseover="this.style.background='${isFav ? '#FFF3CC' : '#eee'}'"
                        onmouseout="this.style.background='${isFav ? '#FFF9E6' : '#f7f7f7'}'"
                        title="${isFav ? 'Remove from favorites' : 'Add to favorites'}"
                    ><span style="font-size: 15px; color: ${safeColor(starColor)};">${starIcon}</span> ${starText}</button>
                </div>`;

                mm.bindPopup(popupContent, { autoPan: false, maxWidth: 320, className: 'arc-popup-wrap' });

                // Add click handler to highlight diary entry
                mm.on('click', function() {
                    // If location has no note and filter hides it, reset filter to show all
                    if (!hasNote && isNotesOnlyFilter()) {
                        resetDiaryFilter();
                        applyDiaryViewFilter('all');

                        // Wait for diary to refresh before highlighting
                        setTimeout(() => {
                            NavigationController.selectEntryFromMap(p.lat, p.lng, dayKey);
                        }, 100);
                    } else {
                        NavigationController.selectEntryFromMap(p.lat, p.lng, dayKey);
                    }
                });
                
                clusterGroup.addLayer(mm);
                bounds.push([p.lat, p.lng]);
                // Track closest marker to the clicked coordinates (more reliable than exact float comparison)
                if (targetLat !== null && targetLng !== null) {
                    const dLat = p.lat - targetLat;
                    const dLng = p.lng - targetLng;
                    const d2 = dLat * dLat + dLng * dLng;
                    if (d2 < bestTargetD2) {
                        bestTargetD2 = d2;
                        bestTargetMarker = mm;
                    }
                }
            }

            // Add photo markers to their own layer (separate from location clusters)
            addPhotoMapMarkers(dayKey);

            // Update photo gallery if open (close it if media is hidden)
            const viewFilter = getDiaryViewFilter();
            if (viewFilter === 'hide-media' || viewFilter === 'notes') {
                if (photoSliderOpen) closePhotoSlider();
            } else if (photoSliderOpen) {
                openPhotoSlider(dayKey);
            }

            // Resolve clicked target marker — only accept if within ~110m of diary coordinates
            const MAX_MATCH_D2 = 0.001 * 0.001;
            if (targetLat !== null && targetLng !== null && bestTargetMarker && bestTargetD2 <= MAX_MATCH_D2) {
                targetMarker = bestTargetMarker;
            } else if (targetLat !== null && targetLng !== null && bestTargetMarker) {
                logDebug(`⚠️ Slow path: nearest marker ${Math.sqrt(bestTargetD2).toFixed(6)}° away — using diary coordinates`);
            }

            // Fit bounds / focus logic (skip if caller will handle fitting)
            // If user clicked a location but no pin matched, zoom to diary coordinates directly
            // Never zoom out when user clicked a specific location
            const locationZoom = Math.max(15, map.getZoom());

            if (!skipFit && !targetMarker && targetLat !== null && targetLng !== null) {
                logDebug(`🗺️ Slow path: no matching pin — zooming to diary coords`);
                panToWithDiaryOffset(targetLat, targetLng, locationZoom);
            } else if (!skipFit && targetMarker) {
                // When a specific location was clicked, focus immediately on it (don't start zoomed-out)
                const ll = targetMarker.getLatLng();
                panToWithDiaryOffset(ll.lat, ll.lng, locationZoom);

                // Ensure it is visible even if inside a cluster, then open the popup.
                // Use moveend event instead of fixed timeout — animation duration varies.
                let revealedSlow = false;
                const revealMarkerSlow = () => {
                    if (revealedSlow) return;
                    revealedSlow = true;
                    if (!clusterGroup) return;
                    const visibleParent = clusterGroup.getVisibleParent(targetMarker);
                    if (visibleParent && visibleParent !== targetMarker) {
                        if (visibleParent.spiderfy) {
                            visibleParent.spiderfy();
                        }
                        openPopupDelayed(targetMarker, 300);
                    } else {
                        openPopupDelayed(targetMarker);
                    }
                };
                map.once('moveend', revealMarkerSlow);
                setTimeout(revealMarkerSlow, 1600);
            } else if (!skipFit && bounds.length >= 2) {
                // Calculate comprehensive bounds including BOTH markers AND polyline points
                const allBounds = [...bounds]; // Start with marker locations
                
                // Add all route points to bounds (polylines may extend beyond marker locations)
                // Filter to valid coordinates only (lat: -90 to 90, lng: -180 to 180)
                if (routeData && routeData.length > 0) {
                    for (const point of routeData) {
                        if (point.lat !== undefined && point.lng !== undefined &&
                            isFinite(point.lat) && isFinite(point.lng) &&
                            point.lat >= -90 && point.lat <= 90 &&
                            point.lng >= -180 && point.lng <= 180) {
                            allBounds.push([point.lat, point.lng]);
                        }
                    }
                }
                
                // Add padding to keep routes visible (not hidden under diary and stats panels)
                const padding = getMapPadding();
                debugFitBounds(allBounds, {
                    paddingTopLeft: padding.paddingTopLeft,
                    paddingBottomRight: padding.paddingBottomRight,
                    animate: false  // Disable animation to prevent visual glitch
                }, 'showDayMap');
            } else if (!skipFit && bounds.length === 1) {
                panToWithDiaryOffset(bounds[0][0], bounds[0][1], 15);
            } else if (!skipFit && routeData && routeData.length >= 2) {
                // No markers but have route data - fit to route
                // Filter to valid coordinates only
                const routeBounds = routeData
                    .filter(p => p.lat !== undefined && p.lng !== undefined &&
                                 isFinite(p.lat) && isFinite(p.lng) &&
                                 p.lat >= -90 && p.lat <= 90 &&
                                 p.lng >= -180 && p.lng <= 180)
                    .map(p => [p.lat, p.lng]);
                if (routeBounds.length >= 2) {
                    const padding = getMapPadding();
                    debugFitBounds(routeBounds, { 
                        paddingTopLeft: padding.paddingTopLeft,
                        paddingBottomRight: padding.paddingBottomRight,
                        animate: false
                    }, 'showDayMap-routeOnly');
                }
            }
            
            // Update stats panel for current day
            setTimeout(() => {
                updateStatsForCurrentView();
            }, 250);
            
            // If replay controller is visible, update it for this day
            const replayControllerEl = document.getElementById('replayController');
            if (replayControllerEl && replayControllerEl.style.display === 'flex') {
                if (window.replayState) window.replayState.selectedDayKey = dayKey;
                if (window.updateReplayDateDisplay) window.updateReplayDateDisplay(dayKey);
                if (window.loadReplayDay) window.loadReplayDay(dayKey);
                if (window.positionReplayController) window.positionReplayController();
            }
        }

        function showActivityRoutePopup(dayKey, activityStartTime) {
            // If we're already on the day map, check if the activity is filtered out
            if (mapMode === 'day' && currentDayKey === dayKey) {
                // First determine which activity type this is
                const activityType = getActivityTypeFromTime(dayKey, activityStartTime);
                
                if (activityType) {
                    // Check if this activity is currently filtered out
                    const checkbox = document.querySelector(`.activity-filter[data-activity="${activityType}"]`);
                    if (checkbox && !checkbox.checked) {
                        // Re-enable this activity type
                        checkbox.checked = true;
                        // Redraw routes to include this activity
                        updateMapRoutes();
                        // Wait for routes to be drawn, then highlight
                        setTimeout(() => {
                            highlightAndShowRouteByTime(activityStartTime);
                        }, 100);
                        return;
                    }
                }
                
                highlightAndShowRouteByTime(activityStartTime);
                return;
            }
            
            // First find the matching route to get its center point
            // We need to calculate this from the day's route data before opening the map
            const diary = generatedDiaries[getDiaryKeyForDay(dayKey)];
            
            if (!diary || !diary.routesByDay || !diary.routesByDay[dayKey]) {
                showDayMap(dayKey, null, null);
                return;
            }
            
            // Find the route segment matching this start time from the raw route data
            const dayRoutes = diary.routesByDay[dayKey];
            const centerPoint = findRouteCenterByTime(dayRoutes, activityStartTime);
            
            if (centerPoint) {
                // Open day map but skip initial fit - let highlightAndShowRouteByTime handle it
                showDayMap(dayKey, null, null, true);  // skipFit = true
                
                // After map loads, highlight the route (this does the proper fit)
                setTimeout(() => {
                    highlightAndShowRouteByTime(activityStartTime);
                }, 300);
            } else {
                showDayMap(dayKey, null, null);
            }
        }
        
        function getActivityTypeFromTime(dayKey, targetStartTime) {
            // Find the activity type by searching route data for this time
            const diary = generatedDiaries[getDiaryKeyForDay(dayKey)];
            if (!diary || !diary.routesByDay || !diary.routesByDay[dayKey]) {
                return null;
            }
            
            const dayRoutes = diary.routesByDay[dayKey];
            const TIME_TOLERANCE = 2 * 60 * 1000; // 2 minutes
            
            for (const point of dayRoutes) {
                const pointTime = getPointTime(point);
                if (pointTime === null) continue;
                
                const timeDiff = Math.abs(pointTime - targetStartTime);
                if (timeDiff < TIME_TOLERANCE && point.activityType) {
                    return point.activityType;
                }
            }
            
            return null;
        }
        
        function highlightAndShowRouteByTime(activityStartTime) {
            // Find the route segment that matches this activity's start time
            const matchingSegment = findRouteSegmentByTime(activityStartTime);
            
            if (matchingSegment && matchingSegment.segment) {
                // Calculate bounds of the route for proper zoom
                const bounds = L.latLngBounds(matchingSegment.points.map(p => [p.lat, p.lng]));
                
                // Use centralized padding from NavigationController
                const padding = getMapPadding();
                
                debugFitBounds(bounds, {
                    paddingTopLeft: padding.paddingTopLeft,
                    paddingBottomRight: padding.paddingBottomRight,
                    maxZoom: 18
                }, 'highlightAndShowRouteByTime');
                
                // Dim other segments and reset to original colors
                allRouteSegments.forEach(seg => {
                    seg.segment.setStyle({ 
                        opacity: 0.2, 
                        weight: 7,
                        color: seg.color  // Reset to original color
                    });
                    seg.border.setStyle({ opacity: 0.2, weight: 10 });
                    seg.segment._isHighlighted = false;
                    seg.border._isHighlighted = false;
                });
                
                // Highlight this segment with bright color for better feedback
                const segmentColor = matchingSegment.color || getActivityColor(matchingSegment.segment.options.activityType);
                const brightColor = lightenColor(segmentColor, 0.3);  // Make 30% brighter
                
                matchingSegment.segment._isHighlighted = true;
                matchingSegment.border._isHighlighted = true;
                
                // Close any existing popups before showing new one
                map.closePopup();
                
                // Show segment immediately (animation removed - use replay controller for animated playback)
                matchingSegment.border.setStyle({ opacity: 1, weight: 12 });
                matchingSegment.segment.setStyle({ 
                    opacity: 1, 
                    weight: 10,
                    color: brightColor
                });
                
                // Open the popup with delay
                openPopupDelayed(matchingSegment.segment, 300);
            }
        }
        
        function findRouteCenterByTime(routePoints, targetStartTime) {
            // Find route points that match the activity start time
            const TIME_TOLERANCE = 2 * 60 * 1000; // 2 minutes
            
            // Get locations for checking if visits occurred during gaps
            const dayKey = routePoints[0]?.dayKey;
            const monthKey = dayKey ? dayKey.substring(0, 7) : null;
            const dayLocations = (monthKey && dayKey && generatedDiaries[monthKey]?.locationsByDay?.[dayKey]) || [];
            
            let segmentPoints = [];
            let targetActivityType = null;
            let lastPointTime = null;
            
            for (const point of routePoints) {
                const pointTime = getPointTime(point);
                if (pointTime === null) continue;
                
                // Check if this is the start of our target segment
                const timeDiff = Math.abs(pointTime - targetStartTime);
                if (timeDiff < TIME_TOLERANCE && segmentPoints.length === 0) {
                    // Found the start of our segment
                    segmentPoints.push(point);
                    targetActivityType = point.activityType;
                    lastPointTime = pointTime;
                } else if (segmentPoints.length > 0) {
                    // We're collecting points for this segment
                    // Stop when activity type changes
                    if (point.activityType !== targetActivityType) {
                        break;
                    }
                    
                    // Check if there's a location visit in the gap
                    let visitInGap = false;
                    if (lastPointTime !== null) {
                        const gapStart = lastPointTime;
                        const gapEnd = pointTime;
                        
                        for (const loc of dayLocations) {
                            const visitStart = loc.startDate ? new Date(loc.startDate).getTime() : null;
                            const visitEnd = loc.endDate ? new Date(loc.endDate).getTime() : null;
                            
                            if (visitStart !== null && visitEnd !== null) {
                                if (visitStart < gapEnd && visitEnd > gapStart) {
                                    visitInGap = true;
                                    break;
                                }
                            }
                        }
                    }
                    
                    if (visitInGap) {
                        // End of segment - location visit in gap
                        break;
                    }
                    
                    segmentPoints.push(point);
                    lastPointTime = pointTime;
                }
            }
            
            if (segmentPoints.length > 0) {
                return calculateRouteCenter(segmentPoints);
            }
            
            return null;
        }
        
        function getDiaryKeyForDay(dayKey) {
            // Convert day key (2025-12-04) to month key (2025-12)
            const parts = dayKey.split('-');
            return `${parts[0]}-${parts[1]}`;
        }
        
        function findRouteSegmentByTime(targetStartTime) {
            // Search through all route segments to find one with matching start time
            const TIME_TOLERANCE = 2 * 60 * 1000; // 2 minutes tolerance
            
            for (const segObj of allRouteSegments) {
                const segment = segObj.segment;
                const latlngs = segment.getLatLngs();
                
                // Get the segment's start time from the first point
                if (latlngs.length > 0) {
                    // We need to find the corresponding route point with time data
                    // This is stored when the segment was created
                    if (segment._routePoints && segment._routePoints.length > 0) {
                        const firstPoint = segment._routePoints[0];
                        const segmentStartTime = getPointTime(firstPoint);
                        
                        if (segmentStartTime !== null) {
                            const timeDiff = Math.abs(segmentStartTime - targetStartTime);
                            
                            if (timeDiff < TIME_TOLERANCE) {
                                return {
                                    segment: segment,
                                    border: segObj.border,
                                    points: segment._routePoints,
                                    color: segObj.color  // Include color for bright highlighting
                                };
                            }
                        }
                    }
                }
            }
            
            return null;
        }
        
        function calculateRouteCenter(points) {
            if (!points || points.length === 0) return null;
            
            // Calculate the geographic center (average lat/lng)
            let sumLat = 0;
            let sumLng = 0;
            let count = 0;
            
            for (const point of points) {
                if (point.lat && point.lng) {
                    sumLat += point.lat;
                    sumLng += point.lng;
                    count++;
                }
            }
            
            if (count === 0) return null;
            
            return {
                lat: sumLat / count,
                lng: sumLng / count
            };
        }
        
        
        function clearMapLayers() {
            clusterGroup = null;
            if (markerLayer) {
                map.removeLayer(markerLayer);
                markerLayer = null;
            }
            if (photoMarkerLayer) {
                try { map.removeLayer(photoMarkerLayer); } catch (e) { /* ignore */ }
                photoMarkerLayer = null;
            }
            clearDayRoute();
        }
        
        function clearDayRoute() {
            if (!map) return;
            if (dayRoutePolyline) {
                map.removeLayer(dayRoutePolyline);
                dayRoutePolyline = null;
            }
            allRouteSegments = [];
        }

        // Expose map functions for external tools (map-tools.js)
        window.clearMapLayers = clearMapLayers;
        window.showDayMap = showDayMap;

        function drawColorCodedRoute(routePoints, options = {}) {
            if (!map || !routePoints || routePoints.length < 2) return;
            
            const shouldFit = (options.fit !== false);
            let currentActivity = null;
            let currentSegment = [];
            let lastPointTime = null;
            let lastTimelineItemId = null;
            const allDrawnBounds = [];
            
            // Get locations for checking if visits occurred during gaps
            const dayKey = routePoints[0]?.dayKey;
            const monthKey = dayKey ? dayKey.substring(0, 7) : null;
            const dayLocations = (monthKey && dayKey && generatedDiaries[monthKey]?.locationsByDay?.[dayKey]) || [];
            
            for (let i = 0; i < routePoints.length; i++) {
                const point = routePoints[i];
                const activity = (point.activityType || 'unknown').toLowerCase();
                const pointTime = getPointTime(point);
                
                // Determine if we should start a new segment
                let shouldStartNewSegment = false;
                const pointTimelineItemId = point.timelineItemId || null;
                
                if (activity !== currentActivity) {
                    // Different activity type - always split
                    shouldStartNewSegment = true;
                } else if (lastTimelineItemId && pointTimelineItemId && pointTimelineItemId !== lastTimelineItemId) {
                    // Prefer explicit timeline item boundaries when available.
                    shouldStartNewSegment = true;
                } else if (lastPointTime !== null && pointTime !== null && currentSegment.length > 0) {
                    // Same activity type - check if there's a location visit in the gap
                    const gapStart = lastPointTime;
                    const gapEnd = pointTime;
                    
                    // Check if any location visit occurred during this gap
                    for (const loc of dayLocations) {
                        const visitStart = loc.startDate ? new Date(loc.startDate).getTime() : null;
                        const visitEnd = loc.endDate ? new Date(loc.endDate).getTime() : null;
                        
                        if (visitStart !== null && visitEnd !== null) {
                            // Visit overlaps with gap if visit started before gap ended AND visit ended after gap started
                            if (visitStart < gapEnd && visitEnd > gapStart) {
                                if (activity === 'walking') {
                                    logDebug(`🚶 Splitting walking due to visit: ${loc.location || 'unknown'}`);
                                }
                                shouldStartNewSegment = true;
                                break;
                            }
                        }
                    }
                }
                
                if (shouldStartNewSegment) {
                    if (currentSegment.length >= 2) {
                        const bounds = drawActivitySegment(currentSegment, currentActivity);
                        if (bounds) allDrawnBounds.push(...bounds);
                    } else if (currentSegment.length === 1 && currentActivity === 'walking') {
                        logDebug(`🚶 Walking segment NOT drawn: only ${currentSegment.length} point(s)`);
                    }
                    currentActivity = activity;
                    currentSegment = [point];
                } else {
                    currentSegment.push(point);
                }
                
                // Update last point time
                if (pointTime !== null) {
                    lastPointTime = pointTime;
                }
                lastTimelineItemId = pointTimelineItemId;
            }
            
            if (currentSegment.length >= 2) {
                const bounds = drawActivitySegment(currentSegment, currentActivity);
                if (bounds) allDrawnBounds.push(...bounds);
            } else if (currentSegment.length === 1 && currentActivity === 'walking') {
                logDebug(`🚶 Final walking segment NOT drawn: only ${currentSegment.length} point(s)`);
            }
            
            // If we have any route points at all, make sure we fit to ALL of them (not just drawn segments)
            if (shouldFit) {
                if (allDrawnBounds.length >= 2) {
                    // Use the bounds from drawn segments
                    const padding = getMapPadding();
                    debugFitBounds(allDrawnBounds, { 
                        paddingTopLeft: padding.paddingTopLeft,
                        paddingBottomRight: padding.paddingBottomRight,
                        animate: false
                    }, 'drawDayRoutes-drawnBounds');
                } else if (routePoints.length >= 2) {
                    // Fallback: if no segments were drawn (filtered out), use all route points
                    const allPoints = routePoints.map(p => [p.lat, p.lng]);
                    const padding = getMapPadding();
                    debugFitBounds(allPoints, { 
                        paddingTopLeft: padding.paddingTopLeft,
                        paddingBottomRight: padding.paddingBottomRight,
                        animate: false
                    }, 'drawDayRoutes-allPoints');
                }
            }
        }
        
        function drawActivitySegment(points, activity) {
            if (!points || points.length < 2) return null;
            
            const activityType = getActivityFilterType(activity);

            // Stationary isn’t a “path” — don’t render it as a route segment
            if (activityType === 'stationary') return null;

            const filterCheckbox = document.querySelector(`.activity-filter[data-activity="${activityType}"]`);
            if (filterCheckbox && !filterCheckbox.checked) {
                return null;
            }
            
            const color = getActivityColor(activityType);
            // Filter to valid coordinates only
            const validPoints = points.filter(p => 
                p.lat !== undefined && p.lng !== undefined &&
                isFinite(p.lat) && isFinite(p.lng) &&
                p.lat >= -90 && p.lat <= 90 &&
                p.lng >= -180 && p.lng <= 180
            );
            if (validPoints.length < 2) return null;
            
            const latlngs = validPoints.map(p => [p.lat, p.lng]);
            
            const border = L.polyline(latlngs, {
                color: '#ffffff',
                weight: 10,
                opacity: 0.8
            });
            
            const segment = L.polyline(latlngs, {
                color: color,
                weight: 7,
                opacity: 1
            });
            
            const shouldShowPopup = (mapMode === 'month' && validPoints[0].dayKey) || (mapMode === 'day' && currentDayKey);
            
            if (shouldShowPopup) {
                const dayKey = (mapMode === 'month' ? validPoints[0].dayKey : currentDayKey);
                const date = new Date(dayKey);
                const dateStr = date.toLocaleDateString('en-US', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                });
                
                const activityLabel = activity ? activity.charAt(0).toUpperCase() + activity.slice(1) : 'Unknown';
                
                let distanceText = '';
                if (validPoints.length >= 2) {
                    let totalDistance = 0;
                    for (let i = 1; i < validPoints.length; i++) {
                        const p1 = validPoints[i - 1];
                        const p2 = validPoints[i];
                        if (p1.lat && p1.lng && p2.lat && p2.lng) {
                            totalDistance += calculateDistance(p1.lat, p1.lng, p2.lat, p2.lng);
                        }
                    }
                    
                    if (totalDistance >= 1000) {
                        distanceText = ` • ${(totalDistance / 1000).toFixed(1)} km`;
                    } else if (totalDistance > 0) {
                        distanceText = ` • ${Math.round(totalDistance)} m`;
                    }
                }
                
                let durationText = '';
                const tStart = getPointTime(validPoints[0]);
                const tEnd = getPointTime(validPoints[validPoints.length - 1]);
                if (tStart != null && tEnd != null && tEnd > tStart) {
                    durationText = formatRouteTime(tEnd - tStart);
                }
                
                // Calculate elevation gain for this segment
                let elevationGainText = '';
                if (validPoints.length >= 2) {
                    const altitudes = validPoints
                        .map(p => p.altitude)  // Route points have 'altitude' property
                        .filter(alt => alt != null && !isNaN(alt));
                    
                    if (altitudes.length >= 2) {
                        let gain = 0;
                        for (let i = 1; i < altitudes.length; i++) {
                            const change = altitudes[i] - altitudes[i - 1];
                            if (change > 0) {
                                gain += change;
                            }
                        }
                        if (gain > 0) {
                            elevationGainText = `↑ ${Math.round(gain)}m`;
                        }
                    }
                }
                
                // Build popup content
                // Line 1: Date
                // Line 2: Start time - End time • Activity
                // Line 3: Distance • Duration
                let line2 = '';
                if (tStart != null && tEnd != null) {
                    const startTime = formatTime(new Date(tStart));
                    const endTime = formatTime(new Date(tEnd));
                    line2 = `${startTime} - ${endTime} • ${activityLabel}`;
                } else {
                    line2 = activityLabel;
                }
                
                let line3Parts = [];
                if (distanceText) {
                    line3Parts.push(distanceText.replace(' • ', '')); // Remove leading bullet from distance
                }
                if (durationText) {
                    line3Parts.push(durationText);
                }
                // Calculate average speed
                if (tStart != null && tEnd != null && tEnd > tStart && validPoints.length >= 2) {
                    let totalDistance = 0;
                    for (let i = 1; i < validPoints.length; i++) {
                        const p1 = validPoints[i - 1];
                        const p2 = validPoints[i];
                        if (p1.lat && p1.lng && p2.lat && p2.lng) {
                            totalDistance += calculateDistance(p1.lat, p1.lng, p2.lat, p2.lng);
                        }
                    }
                    if (totalDistance > 0) {
                        const durationHours = (tEnd - tStart) / (1000 * 3600);
                        const speedKph = (totalDistance / 1000) / durationHours;
                        if (speedKph >= 0.1) {
                            line3Parts.push(`${speedKph.toFixed(1)} km/h`);
                        }
                    }
                }
                if (elevationGainText) {
                    line3Parts.push(elevationGainText);
                }
                const line3 = line3Parts.join(' • ');
                
                const currentZoom = Math.round(map.getZoom() * 10) / 10;
                const popupContent = `<strong>${dateStr}</strong><br>${line2}${line3 ? '<br>' + line3 : ''}<div class="popup-zoom" style="margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.2); font-size: 11px; opacity: 0.7;">Zoom: ${currentZoom}</div>`;
                segment.bindPopup(popupContent);
                border.bindPopup(popupContent);
                
                if (mapMode === 'month' && points[0].dayKey) {
                    segment._isHighlighted = false;
                    border._isHighlighted = false;
                    
                    const highlightSegment = function(e) {
                        const zoomToSegment = e && e.originalEvent && e.originalEvent.altKey;
                        
                        // Auto-reset filter if needed (similar to location behavior)
                        const firstPoint = points[0];

                        // If filter hides this entry, reset to show all
                        if (isNotesOnlyFilter()) {
                            resetDiaryFilter();
                            applyDiaryViewFilter('all');
                            // Wait for diary to refresh before highlighting
                            setTimeout(() => {
                                performHighlight(zoomToSegment);
                            }, 100);
                            return; // Exit early, will highlight after refresh
                        }
                        
                        performHighlight(zoomToSegment);
                    };
                    
                        const performHighlight = function(zoomToSegment = false) {
                        allRouteSegments.forEach(seg => {
                            seg.segment.setStyle({ 
                                opacity: 0.2, 
                                weight: 7,
                                color: seg.color  // Reset to original color
                            });
                            seg.border.setStyle({ opacity: 0.2, weight: 10 });
                            seg.segment._isHighlighted = false;
                            seg.border._isHighlighted = false;
                        });
                        
                        // Highlight this segment with increased weight AND brighter color
                        const brightColor = lightenColor(color, 0.3);  // Make 30% brighter
                        segment.setStyle({ 
                            opacity: 1, 
                            weight: 10,
                            color: brightColor  // Brighter version of activity color
                        });
                        border.setStyle({ opacity: 1, weight: 12 });
                        segment._isHighlighted = true;
                        border._isHighlighted = true;
                        
                        // Zoom to this segment's bounds if Option/Alt key held
                        if (zoomToSegment && validPoints && validPoints.length >= 2) {
                            const bounds = L.latLngBounds(validPoints.map(p => [p.lat, p.lng]));
                            const padding = getMapPadding();
                            debugFitBounds(bounds, {
                                paddingTopLeft: padding.paddingTopLeft,
                                paddingBottomRight: padding.paddingBottomRight,
                                maxZoom: 18
                            }, 'segmentClick-monthMode');
                        }
                        
                        // Scroll diary to the day and highlight the specific activity entry
                        const dayKey = (mapMode === 'month' ? validPoints[0].dayKey : currentDayKey);
                        
                        if (dayKey) {
                            scrollToDiaryDay(dayKey);
                            
                            // Find and highlight the diary entry for this activity
                            // Use the start time and activity type to match
                            if (tStart != null && validPoints[0]) {
                                highlightDiaryEntryByTime(dayKey, tStart, activity);
                            }
                        }

                        hideProfileSelection();
                        // Sync elevation/speed panel to this segment
                        selectedProfileSegmentPoints = validPoints;
                        selectedProfileSegmentColor = color;
                        if (elevationPanelVisible) updateElevationChart();
                    };
                    
                    segment.on('click', highlightSegment);
                    border.on('click', highlightSegment);
                    
                    segment.on('mouseover', function() {
                        if (!this._isHighlighted) this.setStyle({ opacity: 0.4, weight: 8 });
                    });
                    segment.on('mouseout', function() {
                        if (!this._isHighlighted) {
                            const anyHighlighted = allRouteSegments.some(seg => seg.segment._isHighlighted);
                            this.setStyle({ 
                                opacity: anyHighlighted ? 0.2 : 1, 
                                weight: 7,
                                color: color  // Reset to original color
                            });
                        }
                    });
                    
                    border.on('mouseover', function() {
                        if (!this._isHighlighted) this.setStyle({ opacity: 0.4, weight: 11 });
                    });
                    border.on('mouseout', function() {
                        if (!this._isHighlighted) {
                            const anyHighlighted = allRouteSegments.some(seg => seg.segment._isHighlighted);
                            this.setStyle({ opacity: anyHighlighted ? 0.2 : 0.8, weight: 10 });
                        }
                    });
                } else if (mapMode === 'day' && currentDayKey) {
                    // Add click handler for day mode to scroll and highlight the activity
                    segment._isHighlighted = false;
                    border._isHighlighted = false;
                    
                    const scrollToDay = function(e) {
                        const zoomToSegment = e && e.originalEvent && e.originalEvent.altKey;
                        
                        // Auto-reset filter if needed
                        if (isNotesOnlyFilter()) {
                            resetDiaryFilter();
                            applyDiaryViewFilter('all');
                            // Wait for diary to refresh before highlighting
                            setTimeout(() => {
                                performDayHighlight(zoomToSegment);
                            }, 100);
                            return;
                        }
                        
                        performDayHighlight(zoomToSegment);
                    };
                    
                    const performDayHighlight = function(zoomToSegment = false) {
                        // Dim all segments and reset colors
                        allRouteSegments.forEach(seg => {
                            seg.segment.setStyle({ 
                                opacity: 0.3, 
                                weight: 7,
                                color: seg.color  // Reset to original color
                            });
                            seg.border.setStyle({ opacity: 0.3, weight: 10 });
                            seg.segment._isHighlighted = false;
                            seg.border._isHighlighted = false;
                        });
                        
                        // Highlight this segment with brighter color
                        const brightColor = lightenColor(color, 0.3);
                        segment.setStyle({ 
                            opacity: 1, 
                            weight: 10,
                            color: brightColor
                        });
                        border.setStyle({ opacity: 1, weight: 12 });
                        segment._isHighlighted = true;
                        border._isHighlighted = true;
                        
                        // Zoom to this segment's bounds if Option/Alt key held
                        if (zoomToSegment && validPoints && validPoints.length >= 2) {
                            const bounds = L.latLngBounds(validPoints.map(p => [p.lat, p.lng]));
                            const padding = getMapPadding();
                            debugFitBounds(bounds, {
                                paddingTopLeft: padding.paddingTopLeft,
                                paddingBottomRight: padding.paddingBottomRight,
                                maxZoom: 18
                            }, 'segmentClick-dayMode');
                        }
                        
                        if (currentDayKey) {
                            // Keep keyboard day navigation aligned with the day clicked on the map
                            const allDays = getDaysInCurrentMonth();
                            const idx = allDays.indexOf(currentDayKey);
                            if (idx !== -1) currentDayIndex = idx;

scrollToDiaryDay(currentDayKey);
                            
                            // Highlight the specific activity entry
                            if (tStart != null) {
                                highlightDiaryEntryByTime(currentDayKey, tStart, activity);
                            }
                        }

                        hideProfileSelection();
                        // Sync elevation/speed panel to this segment
                        selectedProfileSegmentPoints = validPoints;
                        selectedProfileSegmentColor = color;
                        if (elevationPanelVisible) updateElevationChart();
                    };
                    
                    segment.on('click', scrollToDay);
                    border.on('click', scrollToDay);
                    
                    // Add hover effects for day mode
                    segment.on('mouseover', function() {
                        if (!this._isHighlighted) this.setStyle({ opacity: 0.6, weight: 8 });
                    });
                    segment.on('mouseout', function() {
                        if (!this._isHighlighted) {
                            const anyHighlighted = allRouteSegments.some(seg => seg.segment._isHighlighted);
                            this.setStyle({ 
                                opacity: anyHighlighted ? 0.3 : 1, 
                                weight: 7,
                                color: color
                            });
                        }
                    });
                    
                    border.on('mouseover', function() {
                        if (!this._isHighlighted) this.setStyle({ opacity: 0.6, weight: 11 });
                    });
                    border.on('mouseout', function() {
                        if (!this._isHighlighted) {
                            const anyHighlighted = allRouteSegments.some(seg => seg.segment._isHighlighted);
                            this.setStyle({ opacity: anyHighlighted ? 0.3 : 0.8, weight: 10 });
                        }
                    });
                }
            }
            
            if (!dayRoutePolyline) {
                dayRoutePolyline = L.layerGroup().addTo(map);
            }
            dayRoutePolyline.addLayer(border);
            dayRoutePolyline.addLayer(segment);
            
            // Store route points with the segment for later matching (when clicking diary entries)
            segment._routePoints = validPoints;
            border._routePoints = validPoints;
            
            // Store in allRouteSegments for both month and day modes
            if (validPoints[0].dayKey && mapMode === 'month') {
                allRouteSegments.push({ segment, border, color, points: validPoints });
            } else if (mapMode === 'day') {
                allRouteSegments.push({ segment, border, color, points: validPoints });
            }
            
            return latlngs;
        }
        
        // Hide/show diary routes (used by location search routing)
        function hideDiaryRoutes() {
            if (dayRoutePolyline && map.hasLayer(dayRoutePolyline)) {
                map.removeLayer(dayRoutePolyline);
            }
            if (markerLayer && map.hasLayer(markerLayer)) {
                map.removeLayer(markerLayer);
            }
            if (clusterGroup && map.hasLayer(clusterGroup)) {
                map.removeLayer(clusterGroup);
            }
            if (photoMarkerLayer && map.hasLayer(photoMarkerLayer)) {
                map.removeLayer(photoMarkerLayer);
            }
        }

        function showDiaryRoutes() {
            const searchPopup = document.getElementById('searchPopup');
            if (searchPopup && searchPopup.style.display === 'block') {
                return; // Keep routes hidden while route search is open
            }
            if (dayRoutePolyline && !map.hasLayer(dayRoutePolyline)) {
                map.addLayer(dayRoutePolyline);
            }
            if (markerLayer && !map.hasLayer(markerLayer)) {
                map.addLayer(markerLayer);
            }
            if (clusterGroup && !map.hasLayer(clusterGroup)) {
                map.addLayer(clusterGroup);
            }
            if (photoMarkerLayer && !map.hasLayer(photoMarkerLayer)) {
                map.addLayer(photoMarkerLayer);
            }
        }
        
        function getActivityColor(activityType) {
            const colors = {
                'stationary': '#7A3CFC',
                'walking': '#12A656',
                'hiking': '#0E8444',
                'running': '#EB781B',
                'cycling': '#039FD4',
                'car': '#4E5268',
                'bus': '#4056B5',
                'motorcycle': '#E35641',
                'scooter': '#E07B67',
                'airplane': '#8E1DD2',
                'boat': '#3B71F6',
                'train': '#AA9131',
                'skateboarding': '#18A1B1',
                'inlineSkating': '#D85582',
                'snowboarding': '#4884AE',
                'skiing': '#26398B',
                'horseback': '#8B408C',
                'surfing': '#D85582',
                'tractor': '#2D2F3E',
                'tuktuk': '#B4831D',
                'unknown': '#808080'
            };
            
            if (window.ArcSprites && window.ArcSprites.get(activityType)) {
                return window.ArcSprites.getRouteColour(activityType);
            }
            return colors[activityType] || '#808080';
        }

        function lightenColor(hexColor, percent) {
            // Convert hex to RGB
            const hex = hexColor.replace('#', '');
            const r = parseInt(hex.substring(0, 2), 16);
            const g = parseInt(hex.substring(2, 4), 16);
            const b = parseInt(hex.substring(4, 6), 16);
            
            // Lighten by moving towards white
            const nr = Math.min(255, Math.round(r + (255 - r) * percent));
            const ng = Math.min(255, Math.round(g + (255 - g) * percent));
            const nb = Math.min(255, Math.round(b + (255 - b) * percent));
            
            // Convert back to hex
            const toHex = (n) => {
                const hex = n.toString(16);
                return hex.length === 1 ? '0' + hex : hex;
            };
            
            return `#${toHex(nr)}${toHex(ng)}${toHex(nb)}`;
        }
        
        function getActivityLabel(activityType) {
            const labels = {
                'stationary': 'Stationary',
                'walking': 'Walking',
                'hiking': 'Hiking',
                'running': 'Running',
                'cycling': 'Cycling/Water',
                'car': 'Car/Taxi',
                'bus': 'Bus',
                'motorcycle': 'Motorcycle',
                'scooter': 'Scooter',
                'airplane': 'Airplane',
                'boat': 'Boat',
                'train': 'Rail Transport',
                'skateboarding': 'Skateboarding',
                'inlineSkating': 'Inline Skating',
                'snowboarding': 'Snowboarding',
                'skiing': 'Skiing',
                'horseback': 'Horseback',
                'surfing': 'Surfing',
                'tractor': 'Tractor',
                'tuktuk': 'Tuk-tuk',
                'unknown': 'Other'
            };
            
            return labels[activityType] || 'Other';
        }
        
        function getActivityIcon(activityType) {
            const icons = {
                'stationary': '📍',
                'walking': '🚶',
                'hiking': '🥾',
                'running': '🏃',
                'cycling': '🚴',
                'car': '🚗',
                'bus': '🚌',
                'motorcycle': '🏍️',
                'scooter': '🛵',
                'airplane': '✈️',
                'boat': '⛴️',
                'train': '🚆',
                'skateboarding': '🛹',
                'inlineSkating': '⛸️',
                'snowboarding': '🏂',
                'skiing': '⛷️',
                'horseback': '🐴',
                'surfing': '🏄',
                'tractor': '🚜',
                'tuktuk': '🛺',
                'unknown': '❓'
            };
            
            if (window.ArcSprites && window.ArcSprites.get(activityType)) {
                return window.ArcSprites.getEmoji(activityType);
            }
            return icons[activityType] || '';
        }

        function getUniqueActivitiesFromRoutes(routeData) {
            const activitySet = new Set();
            
            if (Array.isArray(routeData)) {
                routeData.forEach(point => {
                    if (point.activityType) {
                        const filterType = getActivityFilterType(point.activityType);
                        if (filterType !== 'stationary') {
                            activitySet.add(filterType);
                        }
                    }
                });
            } else {
                Object.values(routeData).forEach(dayRoutes => {
                    if (Array.isArray(dayRoutes)) {
                        dayRoutes.forEach(point => {
                            if (point.activityType) {
                                const filterType = getActivityFilterType(point.activityType);
                                if (filterType !== 'stationary') {
                                    activitySet.add(filterType);
                                }
                            }
                        });
                    }
                });
            }
            
            const activities = Array.from(activitySet).sort();
            return activities;
        }
        
        function populateActivityFilters(activities) {
            const filterBody = document.querySelector('.filter-modal-body');
            if (!filterBody) return;
            
            const currentStates = {};
            filterBody.querySelectorAll('.activity-filter').forEach(checkbox => {
                currentStates[checkbox.dataset.activity] = checkbox.checked;
            });
            
            let html = `
                <label style="display: flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; margin-bottom: 14px; font-weight: 600;">
                    <input type="checkbox" id="selectAllActivities" checked onchange="toggleAllActivities()">
                    Select All
                </label>
                <div style="border-top: 1px solid #e0e0e0; padding-top: 14px;">
            `;
            
            activities.forEach(activityType => {
                const color = getActivityColor(activityType);
                const label = getActivityLabel(activityType);
                const isChecked = currentStates[activityType] !== undefined ? currentStates[activityType] : true;
                html += `
                    <label style="display: flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; margin-bottom: 12px;">
                        <input type="checkbox" class="activity-filter" data-activity="${activityType}" ${isChecked ? 'checked' : ''} onchange="logDebug('🔔 Checkbox onchange: ${activityType}', this.checked); updateMapRoutes()">
                        <span style="color: ${color}; font-weight: bold; font-size: 16px;">●</span> ${label}
                    </label>
                `;
            });
            
            html += '</div>';
            filterBody.innerHTML = html;
        }
        
        function filterToActivity(activityType, event) {
            // Prevent accidental clicks when stats panel just appeared under mouse cursor
            const currentTime = Date.now();
            const timeSinceShowPanel = currentTime - lastStatsPanelShowTime;
            
            if (timeSinceShowPanel < 200) {
                return;
            }
            
            // Get all activity filter checkboxes
            const checkboxes = document.querySelectorAll('.activity-filter');
            
            // Check if modifier key is pressed (Shift, Ctrl, Cmd/Meta)
            const isMultiSelect = event && (event.shiftKey || event.ctrlKey || event.metaKey);
            
            if (isMultiSelect) {
                // Multi-select mode: toggle this activity
                checkboxes.forEach(checkbox => {
                    if (checkbox.dataset.activity === activityType) {
                        checkbox.checked = !checkbox.checked;
                    }
                });
                
                // If nothing is checked, check everything (avoid empty state)
                const anyChecked = Array.from(checkboxes).some(cb => cb.checked);
                if (!anyChecked) {
                    checkboxes.forEach(checkbox => {
                        checkbox.checked = true;
                    });
                }
            } else {
                // Single-select mode: check if we're already filtering to just this activity
                let currentlyFiltered = true;
                let checkedCount = 0;
                
                checkboxes.forEach(checkbox => {
                    const isThisActivity = checkbox.dataset.activity === activityType;
                    if (checkbox.checked) checkedCount++;
                    if (!isThisActivity && checkbox.checked) currentlyFiltered = false;
                });
                
                // If already filtered to just this activity, show all activities
                if (currentlyFiltered && checkedCount === 1) {
                    // Show all
                    checkboxes.forEach(checkbox => {
                        checkbox.checked = true;
                    });
                } else {
                    // Filter to just this activity
                    checkboxes.forEach(checkbox => {
                        checkbox.checked = (checkbox.dataset.activity === activityType);
                    });
                }
            }
            
            // Update visual feedback: dim unselected tiles
            updateStatsTileVisuals();
            
            // Update the map to show the filtered routes
            updateMapRoutes();
        }
        
        function updateStatsTileVisuals() {
            // Get which activities are currently selected
            const selectedActivities = new Set();
            document.querySelectorAll('.activity-filter').forEach(checkbox => {
                if (checkbox.checked) {
                    selectedActivities.add(checkbox.dataset.activity);
                }
            });
            
            // Check if all are selected
            const allSelected = document.querySelectorAll('.activity-filter').length === selectedActivities.size;
            
            // Update tile visual states
            document.querySelectorAll('.stats-tile').forEach(tile => {
                const tileActivity = tile.dataset.activity;
                const isSelected = selectedActivities.has(tileActivity);
                
                if (allSelected) {
                    // All selected = none dimmed
                    tile.classList.remove('dimmed');
                } else if (isSelected) {
                    // This activity is selected = not dimmed
                    tile.classList.remove('dimmed');
                } else {
                    // This activity is not selected = dimmed
                    tile.classList.add('dimmed');
                }
            });
        }
        
        function restoreAllActivities() {
            // Check all activity filter checkboxes
            document.querySelectorAll('.activity-filter').forEach(checkbox => {
                checkbox.checked = true;
            });
            
            // Check the "Select All" checkbox
            const selectAllCheckbox = document.getElementById('selectAllActivities');
            if (selectAllCheckbox) {
                selectAllCheckbox.checked = true;
            }
            
            // Remove dimmed class from all tiles
            document.querySelectorAll('.stats-tile').forEach(tile => {
                tile.classList.remove('dimmed');
            });
            
            // Update the map to show all routes
            updateMapRoutes();
        }
        
        // Global flag to prevent updateMapRoutes from running during programmatic changes
        let suppressMapUpdates = false;
        let lastStatsPanelShowTime = 0; // Timestamp to prevent accidental tile clicks
        
        function checkAllActivityFilters() {
            // Just check all checkboxes without updating map
            // Used when initializing day/month views to avoid double-drawing
            suppressMapUpdates = true;  // Prevent onchange events from triggering map updates
            
            const checkboxes = document.querySelectorAll('.activity-filter');
            checkboxes.forEach(checkbox => {
                checkbox.checked = true;
            });
            
            const selectAllCheckbox = document.getElementById('selectAllActivities');
            if (selectAllCheckbox) {
                selectAllCheckbox.checked = true;
            }
            
            document.querySelectorAll('.stats-tile').forEach(tile => {
                tile.classList.remove('dimmed');
            });
            
            suppressMapUpdates = false;  // Re-enable map updates
        }
        
        function updateMapRoutes() {
            // Skip if we're suppressing updates (during programmatic checkbox changes)
            if (suppressMapUpdates) {
                return;
            }
            
            clearDayRoute();
            
            if (mapMode === 'day' && currentDayKey) {
                const diary = generatedDiaries[currentMonth];
                const routeData = diary?.routesByDay?.[currentDayKey];
                
                if (routeData && routeData.length > 1) {
                    drawColorCodedRoute(routeData);
                }
            } else if (mapMode === 'month' && currentMonth) {
                const diary = generatedDiaries[currentMonth];
                const routesByDay = diary?.routesByDay || {};
                
                const allRoutes = [];
                const allDays = Object.keys(routesByDay).sort();
                
                for (const dayKey of allDays) {
                    const dayRoutes = routesByDay[dayKey];
                    if (dayRoutes && dayRoutes.length > 0) {
                        const routesWithDay = dayRoutes.map(point => ({
                            ...point,
                            dayKey: dayKey
                        }));
                        allRoutes.push(...routesWithDay);
                    }
                }
                
                if (allRoutes.length > 1) {
                    drawColorCodedRoute(allRoutes);
                }
            }
            
            // Sync "Select All" checkbox state based on individual activity checkboxes
            const selectAllCheckbox = document.getElementById('selectAllActivities');
            if (selectAllCheckbox) {
                const activityCheckboxes = document.querySelectorAll('.activity-filter');
                const allChecked = Array.from(activityCheckboxes).every(cb => cb.checked);
                selectAllCheckbox.checked = allChecked;
            }
            
            // Update stats tile visual feedback to match current filter state
            updateStatsTileVisuals();
        }
        
        function getPointTime(p) {
            if (!p) return null;
            if (p.t == null) return null;
            if (typeof p.t === 'number') return p.t;
            const parsed = Date.parse(p.t);
            return isNaN(parsed) ? null : parsed;
        }
        
        // calculateDistance — now in arc-utils.js (bridged at top of utils section)

        function formatRouteTime(ms) {
            const totalSeconds = Math.floor(ms / 1000);
            const hours = Math.floor(totalSeconds / 3600);
            const minutes = Math.floor((totalSeconds % 3600) / 60);
            const seconds = totalSeconds % 60;
            
            let displayMinutes = minutes;
            if (seconds >= 30) {
                displayMinutes += 1;
                if (displayMinutes >= 60) {
                    displayMinutes = 0;
                }
            }
            
            if (hours > 0) {
                return `${hours}h ${displayMinutes}m`;
            }
            return `${displayMinutes}m`;
        }
        
        function getTileLayer(style) {
            const mapboxToken = localStorage.getItem('arc_mapbox_token');
            
            // Mapbox styles (when token available)
            if (mapboxToken) {
                const mapboxStyles = {
                    street: { style: 'streets-v12', maxZoom: 20 },
                    outdoors: { style: 'outdoors-v12', maxZoom: 20 },
                    satellite: { style: 'satellite-streets-v12', maxZoom: 20 }
                };
                
                if (mapboxStyles[style]) {
                    const config = mapboxStyles[style];
                    return L.tileLayer(`https://api.mapbox.com/styles/v1/mapbox/${config.style}/tiles/{z}/{x}/{y}?access_token=${mapboxToken}`, {
                        attribution: '© Mapbox © OpenStreetMap',
                        maxZoom: config.maxZoom,
                        tileSize: 512,
                        zoomOffset: -1,
                        crossOrigin: 'anonymous'
                    });
                }
                
                // CyclOSM even with Mapbox (specialized)
                if (style === 'cycle') {
                    return L.tileLayer('https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png', {
                        attribution: '© OpenStreetMap contributors, CyclOSM',
                        maxZoom: 20,
                        crossOrigin: 'anonymous'
                    });
                }
            }
            
            // Street without Mapbox: CARTO Light if the user saved a CARTO key
            // (CARTO now requires one — keyless tiles render as "API KEY REQUIRED")
            const cartoKey = localStorage.getItem('arc_carto_key');
            if (cartoKey && style !== 'satellite' && style !== 'cycle') {
                return L.tileLayer(`https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoKey)}`, {
                    attribution: '© OpenStreetMap contributors © CARTO',
                    maxZoom: 19,
                    crossOrigin: 'anonymous'
                });
            }

            // Free fallback options (no key needed)
            // Street uses Esri World Street Map — needs no key, sends CORS
            // headers, and works from file:// (no Referer required).
            const tileLayers = {
                street: {
                    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
                    attribution: '© Esri, HERE, Garmin, © OpenStreetMap contributors',
                    maxZoom: 19
                },
                cycle: {
                    url: 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
                    attribution: '© OpenStreetMap contributors, CyclOSM',
                    maxZoom: 20
                },
                satellite: {
                    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
                    attribution: '© Esri, Maxar, Earthstar Geographics',
                    maxZoom: 19
                }
            };
            
            const config = tileLayers[style] || tileLayers.street;
            return L.tileLayer(config.url, {
                attribution: config.attribution,
                maxZoom: config.maxZoom,
                crossOrigin: 'anonymous'
            });
        }
        
        function changeMapStyle() {
            // Legacy — delegate to selectMapStyle with current style
            if (!map) return;
            selectMapStyle(currentMapStyle);
        }

        function selectMapStyle(style) {
            if (!map) return;

            // Update the tile layer
            if (currentTileLayer) map.removeLayer(currentTileLayer);
            currentMapStyle = style;
            currentTileLayer = getTileLayer(style);
            currentTileLayer.addTo(map);

            // Boost satellite tile brightness — Mapbox satellite imagery is darker than Apple Maps
            const tilePane = map.getPane('tilePane');
            if (tilePane) {
                tilePane.classList.toggle('satellite-boost', style === 'satellite');
            }

            // White background beneath tiles — visible when tile opacity is reduced
            const mapEl = map.getContainer();
            mapEl.style.background = '#ffffff';

            // Update active state in tools dropdown
            document.querySelectorAll('.tools-style-item').forEach(item => {
                item.classList.toggle('active', item.dataset.style === style);
            });

            // Update transparency and close dropdown
            if (typeof updateDiaryTransparencyForMapStyle === 'function') updateDiaryTransparencyForMapStyle(style);
            if (typeof updateStatsTransparency === 'function') updateStatsTransparency();
            closeToolsDropdown();

            // Restore saved tile opacity for this map style
            applyTileOpacityForCurrentStyle();
        }

        // ── Tile opacity slider ──
        function setTileOpacity(percentage) {
            percentage = Math.max(10, Math.min(100, Number(percentage)));
            if (currentTileLayer) {
                currentTileLayer.setOpacity(percentage / 100);
            }
            localStorage.setItem('tileOpacity-' + currentMapStyle, percentage);
            const slider = document.getElementById('tileOpacitySlider');
            if (slider && Number(slider.value) !== percentage) slider.value = percentage;
        }

        function applyTileOpacityForCurrentStyle() {
            const saved = localStorage.getItem('tileOpacity-' + currentMapStyle);
            const pct = saved !== null ? Number(saved) : 100;
            const slider = document.getElementById('tileOpacitySlider');
            if (slider) slider.value = pct;
            if (currentTileLayer) {
                currentTileLayer.setOpacity(pct / 100);
            }
        }

        // Update map style options in tools dropdown based on Mapbox availability
        function updateMapStyleOptions() {
            const menu = document.getElementById('toolsDropdownMenu');
            if (!menu) return;

            const mapboxToken = localStorage.getItem('arc_mapbox_token');

            // Remove any previously-injected Mapbox-only style items
            menu.querySelectorAll('.tools-style-item[data-mapbox-only]').forEach(el => el.remove());

            if (mapboxToken) {
                // Find the first divider (after the style section) to insert before it
                const firstDivider = menu.querySelector('.tools-dropdown-divider');
                if (firstDivider) {
                    const mapboxStyles = [
                        { style: 'outdoors', icon: '🏔️', label: 'Outdoors' }
                    ];
                    mapboxStyles.forEach(s => {
                        // Only add if not already present
                        if (!menu.querySelector(`.tools-style-item[data-style="${s.style}"]`)) {
                            const item = document.createElement('div');
                            item.className = 'tools-dropdown-item tools-style-item';
                            item.dataset.style = s.style;
                            item.dataset.mapboxOnly = 'true';
                            item.onclick = () => selectMapStyle(s.style);
                            item.innerHTML = `<span class="tools-dropdown-icon">${s.icon}</span><span>${s.label}</span>`;
                            firstDivider.insertAdjacentElement('beforebegin', item);
                        }
                    });
                }
            } else {
                // If Mapbox token removed, also remove Mapbox-only items already cleaned above
                // and reset to street if current style is Mapbox-only
                if (['dark', 'outdoors'].includes(currentMapStyle)) {
                    selectMapStyle('street');
                }
            }

            // Update active highlight
            document.querySelectorAll('.tools-style-item').forEach(item => {
                item.classList.toggle('active', item.dataset.style === currentMapStyle);
            });
        }
        
        // Listen for Mapbox token changes (from analysis.html settings)
        window.addEventListener('storage', (e) => {
            if (e.key === 'arc_mapbox_token') {
                updateMapStyleOptions();
            }
            if (e.key === 'arc_carto_key') {
                changeMapStyle(); // rebuild tiles with/without CARTO (no-op if no map yet)
            }
        });
        
        function updateDiaryTransparencyForMapStyle(mapStyle) {
            const diaryFloat = document.querySelector('.diary-float');
            if (!diaryFloat) return;
            
            const slider = document.getElementById('transparencySlider');
            let contentOpacity;
            
            // Check if there's a saved custom value for this specific map style
            const savedValue = localStorage.getItem(`diaryTransparency-${mapStyle}`);
            
            if (savedValue !== null) {
                // Use saved custom value for this map style
                contentOpacity = parseFloat(savedValue) / 100;
                if (slider) {
                    slider.dataset.customValue = contentOpacity;
                }
            } else {
                // Use default values based on map type
                // Clear custom value flag since we're using defaults
                if (slider) {
                    delete slider.dataset.customValue;
                }
                
                switch(mapStyle) {
                    case 'street':
                        contentOpacity = 0.05; // 5% for street map
                        break;
                    case 'dark':
                        contentOpacity = 0.10; // 10% for dark map
                        break;
                    case 'outdoors':
                        contentOpacity = 0.10; // 10% for outdoors map
                        break;
                    case 'cycle':
                        contentOpacity = 0.15; // 15% for cycle map
                        break;
                    case 'satellite':
                        contentOpacity = 0.30; // 30% for satellite map
                        break;
                    default:
                        contentOpacity = 0.05;
                }
            }
            
            // Store the opacity value as a data attribute so CSS can use it
            diaryFloat.dataset.unfocusedOpacity = contentOpacity;
            
            // Update slider position if slider exists
            // IMPORTANT: Set a flag to prevent updateTransparencyValue from setting customValue
            if (slider) {
                const sliderValue = Math.round(contentOpacity * 100);
                
                // Set flag to prevent oninput from marking this as custom
                slider.dataset.programmaticUpdate = 'true';
                slider.value = sliderValue;
                delete slider.dataset.programmaticUpdate;
                
                const valueDisplay = document.getElementById('transparencyValue');
                if (valueDisplay) {
                    valueDisplay.textContent = sliderValue + '%';
                }
            }
            
            // If currently unfocused, apply the new opacity immediately
            const diaryPanel = diaryFloat.querySelector('.diary-panel');
            const diaryHeader = diaryFloat.querySelector('.diary-header');
            const mapHeader = document.querySelector('.modal-header');
            
            if (diaryFloat.classList.contains('unfocused')) {
                if (diaryPanel) {
                    diaryPanel.style.background = `rgba(255, 255, 255, ${contentOpacity})`;
                }
                // Header should match panel transparency
                if (diaryHeader) {
                    diaryHeader.style.background = `rgba(255, 255, 255, ${contentOpacity})`;
                }
            }
            
            // ALWAYS update map titlebar transparency (not just when unfocused)
            // This ensures it uses the saved value when first loaded
            if (mapHeader) {
                mapHeader.style.background = `rgba(255, 255, 255, ${contentOpacity})`;
            }
        }
        
        
        // ========== Credits Modal ==========

        function showCredits() {
            // Card-based layout with categories
            const categories = [
                {
                    title: 'Libraries',
                    icon: '📚',
                    items: [
                        { name: 'Leaflet', desc: 'Interactive maps', license: 'BSD-2', url: 'https://leafletjs.com/' },
                        { name: 'Leaflet.markercluster', desc: 'Marker clustering', license: 'MIT', url: 'https://github.com/Leaflet/Leaflet.markercluster' },
                        { name: 'Leaflet.heat', desc: 'Heatmap layer', license: 'BSD-2', url: 'https://github.com/Leaflet/Leaflet.heat' },
                        { name: 'Chart.js', desc: 'Charts & graphs', license: 'MIT', url: 'https://www.chartjs.org/' },
                        { name: 'chartjs-plugin-zoom', desc: 'Chart zoom & pan', license: 'MIT', url: 'https://github.com/chartjs/chartjs-plugin-zoom' },
                        { name: 'chartjs-plugin-annotation', desc: 'Chart annotations', license: 'MIT', url: 'https://github.com/chartjs/chartjs-plugin-annotation' },
                        { name: 'Hammer.js', desc: 'Touch gestures', license: 'MIT', url: 'https://hammerjs.github.io/' },
                        { name: 'Pako', desc: 'Compression', license: 'MIT', url: 'https://github.com/nodeca/pako' },
                        { name: 'Marked', desc: 'Markdown parser', license: 'MIT', url: 'https://marked.js.org/' },
                        { name: 'DOMPurify', desc: 'HTML sanitisation', license: 'Apache-2', url: 'https://github.com/cure53/DOMPurify' },
                        { name: 'html2canvas', desc: 'Screenshot export', license: 'MIT', url: 'https://html2canvas.hertzen.com/' },
                        { name: 'jsPDF', desc: 'PDF export', license: 'MIT', url: 'https://github.com/parallax/jsPDF' }
                    ]
                },
                {
                    title: 'Map Tiles',
                    icon: '🗺️',
                    items: [
                        { name: 'Mapbox', desc: 'Premium tiles & geocoding', url: 'https://www.mapbox.com/' },
                        { name: 'CARTO', desc: 'Street map tiles (with your key)', url: 'https://carto.com/' },
                        { name: 'CyclOSM', desc: 'Cycle map tiles', url: 'https://www.cyclosm.org/' },
                        { name: 'Esri', desc: 'Street map & satellite imagery', url: 'https://www.esri.com/' }
                    ]
                },
                {
                    title: 'Services',
                    icon: '🌐',
                    items: [
                        { name: 'OpenStreetMap', desc: 'Map data', license: 'ODbL', url: 'https://www.openstreetmap.org/' },
                        { name: 'Nominatim', desc: 'Geocoding', url: 'https://nominatim.org/' },
                        { name: 'OSRM', desc: 'Routing engine', url: 'https://project-osrm.org/' },
                        { name: 'Open-Elevation', desc: 'Elevation data', url: 'https://open-elevation.com/' }
                    ]
                },
                {
                    title: 'Photo Server',
                    icon: '📷',
                    items: [
                        { name: 'Express', desc: 'HTTP server', license: 'MIT', url: 'https://expressjs.com/' },
                        { name: 'Sharp', desc: 'Image processing', license: 'Apache-2', url: 'https://sharp.pixelplumbing.com/' },
                        { name: 'better-sqlite3', desc: 'Photos database', license: 'MIT', url: 'https://github.com/WiseLibs/better-sqlite3' }
                    ]
                },
                {
                    title: 'Data & Tools',
                    icon: '🛠️',
                    items: [
                        { name: 'Arc Timeline', desc: 'iOS location history', url: 'https://www.bigpaua.com/arcapp' },
                        { name: 'Claude Code', desc: 'AI pair programming', url: 'https://claude.ai/claude-code' }
                    ]
                }
            ];

            const renderCategory = (cat) => {
                const itemsHtml = cat.items.map(item => {
                    const license = item.license ? `<span style="background: #f0f0f0; color: #666; font-size: 10px; padding: 2px 6px; border-radius: 4px; margin-left: 6px;">${item.license}</span>` : '';
                    const link = item.url ? `<a href="${item.url}" target="_blank" rel="noopener" style="color: #007AFF; text-decoration: none; font-weight: 500;">${item.name}</a>` : `<span style="font-weight: 500;">${item.name}</span>`;
                    return `<div style="display: flex; align-items: center; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #f5f5f5;">
                        <div>${link}${license}</div>
                        <div style="color: #86868b; font-size: 13px;">${item.desc}</div>
                    </div>`;
                }).join('');

                return `
                    <div style="margin-bottom: 20px;">
                        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
                            <span style="font-size: 18px;">${cat.icon}</span>
                            <span style="font-weight: 600; color: #1d1d1f;">${cat.title}</span>
                        </div>
                        <div style="background: #fafafa; border-radius: 10px; padding: 4px 12px;">
                            ${itemsHtml}
                        </div>
                    </div>
                `;
            };

            const creditsHtml = `
                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; width: 420px; max-height: 70vh; overflow-y: auto;">
                    ${categories.map(renderCategory).join('')}
                    <div style="margin-top: 16px; padding-top: 16px; border-top: 1px solid #e5e5e5; text-align: center; color: #86868b; font-size: 12px;">
                        Arc Timeline Diary Reader © 2025–2026 Gordon Williams<br>
                        <span style="color: #007AFF;">MIT License</span>
                    </div>
                </div>
            `;

            // Create modal
            const modal = document.createElement('div');
            modal.id = 'creditsModal';
            modal.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 100000;';
            modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

            const content = document.createElement('div');
            content.style.cssText = 'background: white; padding: 24px; border-radius: 16px; box-shadow: 0 10px 40px rgba(0,0,0,0.3); position: relative;';
            content.innerHTML = `
                <button onclick="this.closest('#creditsModal').remove()" style="position: absolute; top: 12px; right: 12px; background: rgba(0,0,0,0.06); border: none; width: 28px; height: 28px; border-radius: 50%; cursor: pointer; font-size: 16px; display: flex; align-items: center; justify-content: center;">×</button>
                <h2 style="margin: 0 0 20px 0; color: #1d1d1f; font-size: 22px;">Acknowledgements</h2>
                ${creditsHtml}
            `;

            modal.appendChild(content);
            document.body.appendChild(modal);

            // Close on Escape
            const closeOnEsc = (e) => {
                if (e.key === 'Escape') {
                    modal.remove();
                    document.removeEventListener('keydown', closeOnEsc);
                }
            };
            document.addEventListener('keydown', closeOnEsc);
        }
        
        function toggleTransparencySlider() {
            const popup = document.getElementById('transparencySliderPopup');
            if (!popup) return;

            // Close other popups if open
            const searchPopup = document.getElementById('searchPopup');
            if (searchPopup && searchPopup.style.display === 'block') {
                closeSearchPopup();
            }

            if (popup.style.display === 'none' || popup.style.display === '') {
                // Reset position to CSS default (centered via transform)
                popup.style.left = '';
                popup.style.top = '';
                popup.style.transform = '';

                // Show popup (CSS will center it)
                popup.style.display = 'block';

                // Immediately unfocus diary so user can see the transparency effect
                const diaryFloat = document.querySelector('.diary-float');
                if (diaryFloat && !diaryFloat.classList.contains('unfocused')) {
                    diaryFloat.classList.add('unfocused');
                }

                // Always initialize slider with current opacity value
                const slider = document.getElementById('transparencySlider');
                if (slider && diaryFloat) {
                    const currentOpacity = parseFloat(diaryFloat.dataset.unfocusedOpacity) || 0.05;

                    // Set flag to prevent oninput from marking this as custom
                    slider.dataset.programmaticUpdate = 'true';
                    slider.value = Math.round(currentOpacity * 100);
                    delete slider.dataset.programmaticUpdate;

                    // Update the display
                    const valueDisplay = document.getElementById('transparencyValue');
                    if (valueDisplay) {
                        valueDisplay.textContent = slider.value + '%';
                    }
                }
            } else {
                // Hide popup
                closeTransparencyPopup();
            }
        }
        
        function updateTransparencyValue() {
            const slider = document.getElementById('transparencySlider');
            const valueDisplay = document.getElementById('transparencyValue');
            const diaryFloat = document.querySelector('.diary-float');
            const mapHeader = document.querySelector('.modal-header');
            
            if (!slider || !valueDisplay || !diaryFloat) return;
            
            const percentage = slider.value;
            valueDisplay.textContent = percentage + '%';
            
            // Only mark as custom value if this is a user interaction (not programmatic)
            if (!slider.dataset.programmaticUpdate) {
                const opacity = parseFloat(percentage) / 100;
                slider.dataset.customValue = opacity;
            }
            
            // Update the stored opacity
            const opacity = parseFloat(percentage) / 100;
            diaryFloat.dataset.unfocusedOpacity = opacity;
            
            // Force diary to unfocused state to show transparency live
            if (!diaryFloat.classList.contains('unfocused')) {
                diaryFloat.classList.add('unfocused');
            }
            
            // Apply the transparency immediately to diary
            const diaryPanel = diaryFloat.querySelector('.diary-panel');
            const diaryHeader = diaryFloat.querySelector('.diary-header');
            const dark = isDarkThemeActive();
            const base = dark ? '44, 44, 46' : '255, 255, 255';
            const effectiveOpacity = dark ? Math.max(opacity, 0.5) : opacity;
            if (diaryPanel) {
                diaryPanel.style.background = `rgba(${base}, ${effectiveOpacity})`;
            }
            // Header should match panel transparency
            if (diaryHeader) {
                diaryHeader.style.background = `rgba(${base}, ${effectiveOpacity})`;
            }

            // Apply the same transparency to map titlebar live
            if (mapHeader) {
                mapHeader.style.background = `rgba(${base}, ${effectiveOpacity})`;
            }
            
            // Update stats panel transparency to match
            updateStatsTransparency();

            // Update elevation panel transparency to match
            applyElevationPanelTransparency();
        }

        function applyElevationPanelTransparency() {
            const panel = document.getElementById('elevationPanel');
            const diaryFloat = document.querySelector('.diary-float');
            if (!panel) return;

            // Get current diary transparency
            const opacity = diaryFloat ? parseFloat(diaryFloat.dataset.unfocusedOpacity) || 0.05 : 0.05;

            // Apply to elevation panel background
            panel.style.background = getThemeRGBA(opacity);
        }

        function saveTransparencySetting() {
            const slider = document.getElementById('transparencySlider');
            if (!slider) return;
            
            const percentage = slider.value;
            
            // Save to localStorage with map style key
            localStorage.setItem(`diaryTransparency-${currentMapStyle}`, percentage);
            
            // Close the popup
            const popup = document.getElementById('transparencySliderPopup');
            if (popup) {
                popup.style.display = 'none';
            }
        }
        
        function resetTransparencySetting() {
            const slider = document.getElementById('transparencySlider');
            const diaryFloat = document.querySelector('.diary-float');
            if (!slider || !diaryFloat) return;
            
            // Get default opacity for current map style
            let defaultOpacity;
            switch(currentMapStyle) {
                case 'street':
                    defaultOpacity = 0.05; // 5%
                    break;
                case 'cycle':
                    defaultOpacity = 0.15; // 15%
                    break;
                case 'satellite':
                    defaultOpacity = 0.30; // 30%
                    break;
                default:
                    defaultOpacity = 0.05;
            }
            
            // Remove saved custom value for this map style
            localStorage.removeItem(`diaryTransparency-${currentMapStyle}`);
            
            // Clear custom value flag
            delete slider.dataset.customValue;
            
            // Set slider to default value (with programmaticUpdate flag to prevent marking as custom)
            const defaultPercentage = Math.round(defaultOpacity * 100);
            slider.dataset.programmaticUpdate = 'true';
            slider.value = defaultPercentage;
            delete slider.dataset.programmaticUpdate;
            
            // Update display
            const valueDisplay = document.getElementById('transparencyValue');
            if (valueDisplay) {
                valueDisplay.textContent = defaultPercentage + '%';
            }
            
            // Apply to diary
            diaryFloat.dataset.unfocusedOpacity = defaultOpacity;
            const diaryPanel = diaryFloat.querySelector('.diary-panel');
            const diaryHeader = diaryFloat.querySelector('.diary-header');
            const mapHeader = document.querySelector('.modal-header');
            
            if (diaryPanel) {
                diaryPanel.style.background = getThemeRGBA(defaultOpacity);
            }
            // Header should match panel transparency
            if (diaryHeader) {
                diaryHeader.style.background = getThemeRGBA(defaultOpacity);
            }
            // Map titlebar should also match
            if (mapHeader) {
                mapHeader.style.background = getThemeRGBA(defaultOpacity);
            }
            
            // Update stats panel transparency to match
            updateStatsTransparency();
            
            // Close the popup
            const popup = document.getElementById('transparencySliderPopup');
            if (popup) {
                popup.style.display = 'none';
            }
        }
        
        function loadTransparencySetting() {
            // Migrate old global transparency setting to per-map-style storage
            const oldSavedValue = localStorage.getItem('diaryTransparency');
            if (oldSavedValue !== null) {
                // Migrate to new system: apply old value to all map styles
                localStorage.setItem('diaryTransparency-street', oldSavedValue);
                localStorage.setItem('diaryTransparency-cycle', oldSavedValue);
                localStorage.setItem('diaryTransparency-satellite', oldSavedValue);
                
                // Remove old key
                localStorage.removeItem('diaryTransparency');
            }
        }
        
        // Close transparency slider when clicking outside
        document.addEventListener('click', function(e) {
            const popup = document.getElementById('transparencySliderPopup');
            const btn = document.getElementById('transparencyBtn');
            if (popup && btn && popup.style.display === 'block') {
                if (!popup.contains(e.target) && !btn.contains(e.target)) {
                    popup.style.display = 'none';
                    btn.classList.remove('popup-open');
                }
            }
            
            // Also close animation popup when clicking outside
            const animPopup = document.getElementById('animationSettingsPopup');
            const animBtn = document.getElementById('animationBtn');
            if (animPopup && animBtn && animPopup.style.display === 'block') {
                if (!animPopup.contains(e.target) && !animBtn.contains(e.target)) {
                    animPopup.style.display = 'none';
                    animBtn.classList.remove('popup-open');
                }
            }
            
            // Also close search popup when clicking outside
            const searchPopup = document.getElementById('searchPopup');
            const searchBtn = document.getElementById('searchBtn');
            if (searchPopup && searchBtn && searchPopup.style.display === 'block') {
                if (!searchPopup.contains(e.target) && !searchBtn.contains(e.target)) {
                    searchPopup.style.display = 'none';
                    searchBtn.classList.remove('popup-open');
                }
            }
        });
        
        
        function makeDiaryModalDraggable() {
            const modal = document.querySelector('.modal-dialog');
            const header = document.querySelector('.modal-header');
            
            if (!modal || !header || header.dataset.draggableInit) return;
            
            let isDragging = false;
            let startX, startY;
            let startLeft, startTop;
            
            header.addEventListener('mousedown', dragStart);
            document.addEventListener('mousemove', drag);
            document.addEventListener('mouseup', dragEnd);
            
            function dragStart(e) {
                if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') {
                    return;
                }
                
                isDragging = true;
                startX = e.clientX;
                startY = e.clientY;
                startLeft = modal.offsetLeft;
                startTop = modal.offsetTop;
            }
            
            function drag(e) {
                if (isDragging) {
                    e.preventDefault();
                    
                    const deltaX = e.clientX - startX;
                    const deltaY = e.clientY - startY;
                    
                    modal.style.left = (startLeft + deltaX) + 'px';
                    modal.style.top = (startTop + deltaY) + 'px';
                }
            }
            
            function dragEnd(e) {
                isDragging = false;
            }
            
            header.dataset.draggableInit = 'true';
        }
        
        function monitorMapResize() {
            const mapContainer = document.getElementById('mapContainer');
            if (!mapContainer) return;

            if (mapResizeObserver) mapResizeObserver.disconnect();

            mapResizeObserver = new ResizeObserver(() => {
                if (map) {
                    map.invalidateSize();
                }
            });
            
            mapResizeObserver.observe(mapContainer);
        }
        
        function toggleAllActivities() {
            const selectAll = document.getElementById('selectAllActivities');
            const checkboxes = document.querySelectorAll('.activity-filter');
            
            checkboxes.forEach(checkbox => {
                checkbox.checked = selectAll.checked;
            });
            
            updateMapRoutes();
        }
        
        function toggleMapFilters() {
            const filterModal = document.getElementById('filterModal');
            const filterBackdrop = document.getElementById('filterModalBackdrop');
            
            if (filterModal && filterBackdrop) {
                if (filterModal.style.display === 'none' || !filterModal.style.display) {
                    filterModal.style.display = 'block';
                    filterBackdrop.style.display = 'block';
                    filterModal.style.transform = 'translate(-50%, -50%)';
                    
                    if (!filterModal.dataset.draggableInit) {
                        makeFilterModalDraggable();
                        filterModal.dataset.draggableInit = 'true';
                    }
                } else {
                    filterModal.style.display = 'none';
                    filterBackdrop.style.display = 'none';
                }
            }
        }
        
        function closeFilterModal() {
            const filterModal = document.getElementById('filterModal');
            const filterBackdrop = document.getElementById('filterModalBackdrop');
            
            if (filterModal) filterModal.style.display = 'none';
            if (filterBackdrop) filterBackdrop.style.display = 'none';
        }
        
        function makeFilterModalDraggable() {
            const modal = document.getElementById('filterModal');
            const header = modal?.querySelector('.filter-modal-header');
            
            if (!modal || !header) return;
            
            let isDragging = false;
            let currentX;
            let currentY;
            let initialX;
            let initialY;
            let xOffset = 0;
            let yOffset = 0;
            
            header.addEventListener('mousedown', dragStart);
            document.addEventListener('mousemove', drag);
            document.addEventListener('mouseup', dragEnd);
            
            function dragStart(e) {
                initialX = e.clientX - xOffset;
                initialY = e.clientY - yOffset;
                
                if (e.target === header || header.contains(e.target)) {
                    isDragging = true;
                }
            }
            
            function drag(e) {
                if (isDragging) {
                    e.preventDefault();
                    
                    currentX = e.clientX - initialX;
                    currentY = e.clientY - initialY;
                    
                    xOffset = currentX;
                    yOffset = currentY;
                    
                    modal.style.transform = `translate(calc(-50% + ${currentX}px), calc(-50% + ${currentY}px))`;
                }
            }
            
            function dragEnd(e) {
                initialX = currentX;
                initialY = currentY;
                isDragging = false;
            }
        }

        // ========== TOOLS DROPDOWN ==========

        let toolsDropdownOpen = false;

        function toggleToolsDropdown() {
            const menu = document.getElementById('toolsDropdownMenu');
            const btn = document.getElementById('toolsBtn');
            if (!menu) return;

            toolsDropdownOpen = !toolsDropdownOpen;

            if (toolsDropdownOpen) {
                menu.classList.add('open');
                if (btn) btn.classList.add('popup-open');

                // Close dropdown when clicking outside
                setTimeout(() => {
                    document.addEventListener('click', closeToolsDropdownOnClickOutside);
                }, 0);
            } else {
                menu.classList.remove('open');
                if (btn) btn.classList.remove('popup-open');
                document.removeEventListener('click', closeToolsDropdownOnClickOutside);
            }
        }

        function closeToolsDropdownOnClickOutside(e) {
            const menu = document.getElementById('toolsDropdownMenu');
            const btn = document.getElementById('toolsBtn');
            if (!menu || !btn) return;

            if (!menu.contains(e.target) && !btn.contains(e.target)) {
                toolsDropdownOpen = false;
                menu.classList.remove('open');
                btn.classList.remove('popup-open');
                document.removeEventListener('click', closeToolsDropdownOnClickOutside);
            }
        }

        function closeToolsDropdown() {
            const menu = document.getElementById('toolsDropdownMenu');
            const btn = document.getElementById('toolsBtn');
            toolsDropdownOpen = false;
            if (menu) menu.classList.remove('open');
            if (btn) btn.classList.remove('popup-open');
            document.removeEventListener('click', closeToolsDropdownOnClickOutside);
        }

        function selectToolFromDropdown(tool) {
            closeToolsDropdown();

            switch (tool) {
                case 'search':
                    activateLocationSearch();
                    break;
                case 'measure':
                    // toggleMeasureTool is defined in map-tools.js
                    if (window.toggleMeasureTool) window.toggleMeasureTool();
                    break;
                case 'elevation':
                    toggleElevationPanel();
                    break;
                case 'transparency':
                    toggleTransparencySlider();
                    break;
                case 'animation':
                    // Close elevation panel if open (mutually exclusive)
                    if (elevationPanelVisible) {
                        closeElevationPanel();
                    }
                    // toggleReplayController is defined in replay.js
                    if (window.toggleReplayController) window.toggleReplayController();
                    break;
                case 'filter':
                    toggleMapFilters();
                    break;
                case 'photos':
                    togglePhotoSlider();
                    break;
            }
        }

        // Route search functions are now in map-tools.js

        function closeTransparencyPopup() {
            const popup = document.getElementById('transparencySliderPopup');
            if (popup) popup.style.display = 'none';
        }

        // Draggable modal functionality
        let dragState = { active: false, modalId: null, startX: 0, startY: 0, modalStartX: 0, modalStartY: 0 };

        function startDragModal(e, modalId) {
            const modal = document.getElementById(modalId);
            if (!modal) return;

            // Don't start drag if clicking the close button
            if (e.target.classList.contains('modal-close')) return;

            e.preventDefault();
            e.stopPropagation();

            // Get the current visual position (works whether CSS centered or already dragged)
            const rect = modal.getBoundingClientRect();

            // Convert from CSS transform centering to explicit positioning
            modal.style.left = rect.left + 'px';
            modal.style.top = rect.top + 'px';
            modal.style.transform = 'none';

            dragState.active = true;
            dragState.modalId = modalId;
            dragState.startX = e.clientX;
            dragState.startY = e.clientY;
            dragState.modalStartX = rect.left;
            dragState.modalStartY = rect.top;

            document.addEventListener('mousemove', dragModal, true);
            document.addEventListener('mouseup', stopDragModal, true);
        }

        function dragModal(e) {
            if (!dragState.active) return;

            e.preventDefault();
            e.stopPropagation();

            const modal = document.getElementById(dragState.modalId);
            if (!modal) return;

            const dx = e.clientX - dragState.startX;
            const dy = e.clientY - dragState.startY;

            modal.style.left = (dragState.modalStartX + dx) + 'px';
            modal.style.top = (dragState.modalStartY + dy) + 'px';
        }

        function stopDragModal(e) {
            if (e) {
                e.preventDefault();
                e.stopPropagation();
            }
            dragState.active = false;
            document.removeEventListener('mousemove', dragModal, true);
            document.removeEventListener('mouseup', stopDragModal, true);
        }

        // ========== ELEVATION PANEL ==========

        let elevationPanelVisible = false;
        let elevationMarker = null;
        let elevationChartData = null;
        let speedChartData = null;
        let elevationProfileMode = 'elevation';
        let selectedProfileSegmentPoints = null;
        let selectedProfileSegmentColor = null;
        let _elevationPanelDragGuardAttached = false;
        let _isProfileSelecting = false;
        let _profileSelectStartX = 0;
        let _profileSelectEndX = 0;
        let _profileSelectionRange = null; // { startDist, endDist }
        let _elevationMoveEndHandler = null;
        let speedOutlierFilterEnabled = true;

        function toggleElevationPanel() {
            if (elevationPanelVisible) {
                closeElevationPanel();
            } else {
                openElevationPanel();
            }
        }

        function setElevationProfile(mode) {
            const nextMode = mode === 'speed' ? 'speed' : 'elevation';
            if (elevationProfileMode === nextMode) return;
            elevationProfileMode = nextMode;
            hideProfileSelection();
            updateElevationTabs();
            updateElevationChart();
        }

        function updateElevationTabs() {
            const tabs = document.querySelectorAll('.elevation-tab');
            const speedTab = document.querySelector('.elevation-tab[data-profile="speed"]');
            const routeSearchActive = !!window.routeSearchLayer;
            if (routeSearchActive && elevationProfileMode === 'speed') {
                elevationProfileMode = 'elevation';
            }
            tabs.forEach(tab => {
                const profile = tab.dataset.profile;
                if (profile === 'speed') {
                    if (speedTab) {
                        speedTab.disabled = routeSearchActive;
                        speedTab.classList.toggle('disabled', routeSearchActive);
                    }
                }
                if (profile === elevationProfileMode) {
                    tab.classList.add('active');
                } else {
                    tab.classList.remove('active');
                }
            });
            const panel = document.getElementById('elevationPanel');
            if (panel) panel.dataset.mode = elevationProfileMode;
            updateProfileSelectionStats();
        }

        function initSpeedOutlierToggle() {
            const stored = localStorage.getItem('arc_speed_filter_enabled');
            speedOutlierFilterEnabled = stored ? stored === 'true' : true;
            const toggle = document.getElementById('speedOutlierToggle');
            if (toggle) {
                toggle.checked = speedOutlierFilterEnabled;
                toggle.addEventListener('change', () => {
                    speedOutlierFilterEnabled = toggle.checked;
                    localStorage.setItem('arc_speed_filter_enabled', String(speedOutlierFilterEnabled));
                    if (elevationPanelVisible) {
                        updateElevationChart();
                    }
                });
            }
        }

        function openElevationPanel() {
            // Close animation player if open (mutually exclusive)
            // Only close if it's actually visible
            const replayController = document.getElementById('replayController');
            if (replayController && replayController.style.display !== 'none' && replayController.style.display !== '') {
                if (typeof closeReplayController === 'function') {
                    closeReplayController();
                }
            }

            const panel = document.getElementById('elevationPanel');
            if (!panel) return;

            elevationPanelVisible = true;
            panel.style.display = 'block';
            panel.classList.add('unfocused');

            // Shift floating controls above elevation panel
            const zoomFloat = document.getElementById('mapZoomFloat');
            if (zoomFloat) zoomFloat.classList.add('shifted-up');
            const opacityFloat = document.getElementById('tileOpacityFloat');
            if (opacityFloat) opacityFloat.classList.add('shifted-up');

            updateElevationTabs();
            attachElevationPanelDragGuard();
            initSpeedOutlierToggle();
            attachElevationPanelDblClickGuard();

            // Apply current diary transparency to elevation panel
            applyElevationPanelTransparency();

            // Position panel in safe space
            positionElevationPanel();

            // If no day selected yet, default to first day of current month
            if (!currentDayKey) {
                const days = getDaysInCurrentMonth();
                if (days.length > 0) {
                    if (window.NavigationController && typeof NavigationController.selectDay === 'function') {
                        NavigationController.selectDay(days[0], { preserveRouteSearch: true });
                    } else {
                        showDayMap(days[0]);
                    }
                }
            }

            // Register bottom margin with NavigationController so map content avoids the panel
            // Panel is ~236px tall + 20px bottom margin
            // Allow refit so map adjusts to show content above the panel
            NavigationController.updateViewportMargins({ bottom: 260 }, { delay: 100 });

            // Update chart with visible routes
            updateElevationChart();

            // Refit map bounds to respect the new panel margins
            if (window.routeSearchLayer && map && window.routeSearchLayer.getBounds) {
                const padding = (window.NavigationController && window.NavigationController.mapPadding)
                    ? window.NavigationController.mapPadding
                    : { paddingTopLeft: [50, 50], paddingBottomRight: [50, 50] };
                setTimeout(() => {
                    map.fitBounds(window.routeSearchLayer.getBounds(), {
                        paddingTopLeft: padding.paddingTopLeft,
                        paddingBottomRight: padding.paddingBottomRight
                    });
                }, 120);
            } else {
                setTimeout(() => refitMapBounds(true), 120);
            }

            // Listen for map move events to update chart
            if (map) {
                _elevationMoveEndHandler = () => {
                    hideProfileSelection();
                    updateElevationChart();
                };
                map.on('moveend', _elevationMoveEndHandler);
            }

            window.addEventListener('resize', handleElevationPanelResize);
        }

        function positionElevationPanel() {
            const panel = document.getElementById('elevationPanel');
            if (!panel) return;

            // Get current margins from NavigationController
            const margins = NavigationController.margins;
            const buffer = 30; // Gap between panel edges and obstructions (larger for visual spacing)

            // Calculate left position: diary width + slider width + buffer
            const leftPos = margins.left + margins.sliderLeft + buffer;

            // Calculate right position: stats width + buffer
            const rightPos = margins.right + buffer;

            panel.style.left = leftPos + 'px';
            panel.style.right = rightPos + 'px';
        }

        function closeElevationPanel() {
            const panel = document.getElementById('elevationPanel');
            if (!panel) return;

            elevationPanelVisible = false;
            panel.style.display = 'none';

            // Restore floating controls position
            const zoomFloat = document.getElementById('mapZoomFloat');
            if (zoomFloat) zoomFloat.classList.remove('shifted-up');
            const opacityFloat = document.getElementById('tileOpacityFloat');
            if (opacityFloat) opacityFloat.classList.remove('shifted-up');

            if (panel._draggingDisabledByPanel && map && map.dragging) {
                map.dragging.enable();
                panel._draggingDisabledByPanel = false;
            }

            hideProfileSelection();

            // Clear bottom margin from NavigationController
            // Allow refit so map can reclaim the space
            NavigationController.updateViewportMargins({ bottom: 0 }, { delay: 100 });

            // Remove elevation marker from map
            hideElevationMapMarker();

            // Stop listening for map moves
            if (map) {
                if (_elevationMoveEndHandler) {
                    map.off('moveend', _elevationMoveEndHandler);
                    _elevationMoveEndHandler = null;
                }
            }

            window.removeEventListener('resize', handleElevationPanelResize);
        }

        function handleElevationPanelResize() {
            if (!elevationPanelVisible) return;
            updateElevationChart();
            refreshProfileSelectionOverlay();
        }

        function attachElevationPanelDragGuard() {
            const panel = document.getElementById('elevationPanel');
            if (!panel || _elevationPanelDragGuardAttached) return;

            let draggingWasEnabled = false;

            const disableMapDrag = () => {
                if (!map || !map.dragging) return;
                draggingWasEnabled = map.dragging.enabled();
                if (draggingWasEnabled) {
                    map.dragging.disable();
                    panel._draggingDisabledByPanel = true;
                }
            };

            const enableMapDrag = () => {
                if (!map || !map.dragging) return;
                if (draggingWasEnabled && panel._draggingDisabledByPanel) {
                    map.dragging.enable();
                    panel._draggingDisabledByPanel = false;
                }
            };

            panel.addEventListener('mouseenter', disableMapDrag);
            panel.addEventListener('mouseleave', enableMapDrag);
            panel.addEventListener('touchstart', disableMapDrag, { passive: true });
            panel.addEventListener('touchend', enableMapDrag, { passive: true });
            panel.addEventListener('mousedown', (e) => {
                if (e.button === 0) {
                    e.stopPropagation();
                }
            });
            panel.addEventListener('click', (e) => {
                e.stopPropagation();
            });

            _elevationPanelDragGuardAttached = true;
        }

        function attachElevationPanelDblClickGuard() {
            const panel = document.getElementById('elevationPanel');
            if (!panel || panel._dblclickGuardAttached) return;
            panel.addEventListener('dblclick', (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
            panel._dblclickGuardAttached = true;
        }

        function updateElevationChart() {
            const canvas = document.getElementById('elevationCanvas');
            const noDataEl = document.getElementById('elevationNoData');
            if (!canvas || !map) return;

            const ctx = canvas.getContext('2d');
            const bounds = map.getBounds();
            const mode = elevationProfileMode;

            function showNoData(message) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                if (noDataEl) {
                    noDataEl.textContent = message;
                    noDataEl.style.display = 'block';
                }
                canvas.style.display = 'none';
            }

            function renderActiveProfile() {
                if (mode === 'speed') {
                    if (speedChartData && speedChartData.length > 0) {
                        if (noDataEl) noDataEl.style.display = 'none';
                        canvas.style.display = 'block';
                        renderSpeedChart(ctx, canvas, speedChartData);
                        updateProfileSelectionStats();
                        refreshProfileSelectionOverlay();
                    } else {
                        showNoData('No speed data for visible routes');
                        updateProfileSelectionStats();
                    }
                    return;
                }

                if (elevationChartData && elevationChartData.length > 0) {
                    if (noDataEl) noDataEl.style.display = 'none';
                    canvas.style.display = 'block';
                    renderElevationChart(ctx, canvas, elevationChartData);
                    updateProfileSelectionStats();
                    refreshProfileSelectionOverlay();
                } else {
                    showNoData('No elevation data for visible routes');
                    updateProfileSelectionStats();
                }
            }

            // Prefer a selected segment when user clicks a polyline
            if (selectedProfileSegmentPoints && selectedProfileSegmentPoints.length >= 2) {
                const basePoints = buildProfileBasePoints(selectedProfileSegmentPoints, selectedProfileSegmentColor);
                elevationChartData = basePoints.filter(p => p.altitude != null);
                speedChartData = buildSpeedDataFromElevation(basePoints);
                renderActiveProfile();
                return;
            }

            // Check for route search elevation data first
            const routeSearchElevation = window.routeSearchState?.elevationData;
            if (routeSearchElevation && routeSearchElevation.length > 0 && window.routeSearchLayer) {
                // Route search is active with elevation data - use it
                const elevationPoints = routeSearchElevation.map((pt, idx, arr) => {
                    // Calculate cumulative distance
                    let distance = 0;
                    if (idx > 0) {
                        for (let i = 1; i <= idx; i++) {
                            const prev = arr[i - 1];
                            const curr = arr[i];
                            distance += haversineDistanceKm(prev.lat, prev.lng, curr.lat, curr.lng);
                        }
                    }
                    return {
                        lat: pt.lat,
                        lng: pt.lng,
                        altitude: pt.elevation,
                        distance: distance,
                        color: '#667eea',  // Route search color
                        activityType: 'driving',
                        segmentId: 0
                    };
                });

                elevationChartData = elevationPoints;
                speedChartData = buildSpeedDataFromElevation(elevationPoints);

                renderActiveProfile();
                return;
            }

            // Check if we're in day mode - elevation only works for specific days
            if (mapMode !== 'day' || !currentDayKey) {
                elevationChartData = null;
                speedChartData = null;
                const msg = mode === 'speed'
                    ? 'Select a specific day to view speed profile'
                    : 'Select a specific day to view elevation profile';
                showNoData(msg);
                updateProfileSelectionStats();
                return;
            }

            // Get visible routes with elevation data
            const visibleElevationData = getVisibleElevationData(bounds);

            if (visibleElevationData.length === 0) {
                elevationChartData = null;
                speedChartData = null;
                renderActiveProfile();
                return;
            }

            elevationChartData = visibleElevationData;
            speedChartData = buildSpeedDataFromElevation(visibleElevationData);

            renderActiveProfile();
        }

        function getVisibleElevationData(bounds) {
            // Collect elevation points from visible route segments
            const elevationPoints = [];

            if (!allRouteSegments || allRouteSegments.length === 0) return elevationPoints;

            allRouteSegments.forEach((segObj, segIdx) => {
                const { segment, points, color } = segObj;
                if (!segment || !points || points.length === 0) return;

                // Check if any part of this route is visible
                const latlngs = segment.getLatLngs();
                const routeVisible = latlngs.some(ll => bounds.contains(ll));

                if (routeVisible) {
                    // Extract points with altitude that are within bounds
                    points.forEach(point => {
                        if (point.altitude !== undefined && point.altitude !== null) {
                            const latlng = L.latLng(point.lat, point.lng);
                            if (bounds.contains(latlng)) {
                                const activityType = (point.activityType || 'unknown').toLowerCase();
                                elevationPoints.push({
                                    lat: point.lat,
                                    lng: point.lng,
                                    altitude: point.altitude,
                                    activityType: activityType,
                                    color: color,
                                    timestamp: point.timestamp,
                                    segmentId: segIdx
                                });
                            }
                        }
                    });
                }
            });

            // Sort by timestamp if available
            elevationPoints.sort((a, b) => {
                if (a.timestamp && b.timestamp) {
                    return new Date(a.timestamp) - new Date(b.timestamp);
                }
                return 0;
            });

            // Calculate cumulative distance
            let cumulativeDistance = 0;
            for (let i = 0; i < elevationPoints.length; i++) {
                if (i > 0) {
                    const prev = elevationPoints[i - 1];
                    const curr = elevationPoints[i];
                    const segmentDist = haversineDistanceKm(prev.lat, prev.lng, curr.lat, curr.lng);
                    cumulativeDistance += segmentDist;
                }
                elevationPoints[i].distance = cumulativeDistance;
            }

            return elevationPoints;
        }

        function buildProfileBasePoints(points, colorOverride = null) {
            if (!Array.isArray(points) || points.length < 2) return [];

            const basePoints = [];
            let cumulativeDistance = 0;

            for (let i = 0; i < points.length; i++) {
                if (i > 0) {
                    const prev = points[i - 1];
                    const curr = points[i];
                    const segmentDist = haversineDistanceKm(prev.lat, prev.lng, curr.lat, curr.lng);
                    cumulativeDistance += segmentDist;
                }

                const p = points[i];
                basePoints.push({
                    lat: p.lat,
                    lng: p.lng,
                    altitude: p.altitude,
                    distance: cumulativeDistance,
                    color: colorOverride || p.color,
                    activityType: p.activityType || 'unknown',
                    timestamp: p.timestamp,
                    segmentId: p.segmentId ?? 0
                });
            }

            return basePoints;
        }

        function hideProfileSelection() {
            const selectionEl = document.getElementById('elevationSelection');
            if (selectionEl) selectionEl.style.display = 'none';
            _profileSelectionRange = null;
            updateProfileSelectionStats();
        }

        function setStatValue(key, value) {
            const el = document.querySelector(`.elevation-stat-tag[data-stat="${key}"]`);
            if (el) el.textContent = value;
        }

        function updateProfileSelectionStats() {
            const mode = elevationProfileMode;
            const data = mode === 'speed' ? speedChartData : elevationChartData;
            if (!Array.isArray(data) || data.length === 0) {
                setStatValue('dist', 'Dist --');
                setStatValue('dur', 'Dur --');
                setStatValue('min', 'Min --');
                setStatValue('med', 'Med --');
                setStatValue('avg', 'Avg --');
                setStatValue('max', 'Max --');
                setStatValue('gain', 'Gain --');
                setStatValue('diff', 'Δ --');
                return;
            }

            const startDist = _profileSelectionRange
                ? Math.min(_profileSelectionRange.startDist, _profileSelectionRange.endDist)
                : 0;
            const endDist = _profileSelectionRange
                ? Math.max(_profileSelectionRange.startDist, _profileSelectionRange.endDist)
                : (data[data.length - 1]?.distance || 0);
            const selected = data.filter(p => p.distance >= startDist && p.distance <= endDist);
            if (selected.length === 0) {
                setStatValue('dist', 'Dist --');
                setStatValue('dur', 'Dur --');
                setStatValue('min', 'Min --');
                setStatValue('med', 'Med --');
                setStatValue('avg', 'Avg --');
                setStatValue('max', 'Max --');
                setStatValue('gain', 'Gain --');
                setStatValue('diff', 'Δ --');
                return;
            }

            const distanceKm = Math.max(0, endDist - startDist);
            let durationText = '';
            const tStart = selected[0].timestamp ? Date.parse(selected[0].timestamp) : null;
            const tEnd = selected[selected.length - 1].timestamp ? Date.parse(selected[selected.length - 1].timestamp) : null;
            if (Number.isFinite(tStart) && Number.isFinite(tEnd) && tEnd > tStart) {
                durationText = formatRouteTime(tEnd - tStart);
            }

            if (mode === 'speed') {
                const speeds = selected.map(p => p.speedKmh).filter(v => Number.isFinite(v));
                if (speeds.length === 0) {
                    setStatValue('dist', 'Dist --');
                    setStatValue('dur', 'Dur --');
                    setStatValue('min', 'Min --');
                    setStatValue('med', 'Med --');
                    setStatValue('avg', 'Avg --');
                    setStatValue('max', 'Max --');
                    setStatValue('gain', '');
                    setStatValue('diff', '');
                    return;
                }
                const max = Math.max(...speeds);
                const min = Math.min(...speeds);
                const avg = speeds.reduce((a, b) => a + b, 0) / speeds.length;
                const sorted = speeds.slice().sort((a, b) => a - b);
                const mid = Math.floor(sorted.length / 2);
                const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;

                setStatValue('dist', `Dist ${distanceKm.toFixed(distanceKm < 1 ? 2 : 1)}km`);
                setStatValue('dur', durationText ? `Dur ${durationText}` : 'Dur --');
                setStatValue('min', `Min ${min.toFixed(1)}`);
                setStatValue('med', `Med ${median.toFixed(1)}`);
                setStatValue('avg', `Avg ${avg.toFixed(1)}`);
                setStatValue('max', `Max ${max.toFixed(1)} km/h`);
                setStatValue('gain', '');
                setStatValue('diff', '');
                return;
            }

            const elevations = selected.map(p => p.altitude).filter(v => Number.isFinite(v));
            if (elevations.length === 0) {
                setStatValue('dist', 'Dist --');
                setStatValue('dur', 'Dur --');
                setStatValue('min', 'Min --');
                setStatValue('med', 'Med --');
                setStatValue('avg', 'Avg --');
                setStatValue('max', 'Max --');
                setStatValue('gain', 'Gain --');
                setStatValue('diff', 'Δ --');
                return;
            }
            const max = Math.max(...elevations);
            const min = Math.min(...elevations);
            const avg = elevations.reduce((a, b) => a + b, 0) / elevations.length;
            const diff = max - min;
            let gain = 0;
            for (let i = 1; i < selected.length; i++) {
                const prevAlt = selected[i - 1].altitude;
                const currAlt = selected[i].altitude;
                const sameSegment = (selected[i - 1].segmentId ?? null) === (selected[i].segmentId ?? null);
                if (sameSegment && Number.isFinite(prevAlt) && Number.isFinite(currAlt)) {
                    const delta = currAlt - prevAlt;
                    if (delta > 0) gain += delta;
                }
            }

            setStatValue('dist', `Dist ${distanceKm.toFixed(distanceKm < 1 ? 2 : 1)}km`);
            setStatValue('dur', durationText ? `Dur ${durationText}` : 'Dur --');
            setStatValue('min', `Min ${Math.round(min)}m`);
            setStatValue('med', '');
            setStatValue('avg', `Avg ${Math.round(avg)}m`);
            setStatValue('max', `Max ${Math.round(max)}m`);
            setStatValue('gain', `Gain ${Math.round(gain)}m`);
            setStatValue('diff', `Δ ${Math.round(diff)}m`);
        }

        function refreshProfileSelectionOverlay() {
            const canvas = document.getElementById('elevationCanvas');
            if (!canvas || !canvas._chartInfo || !_profileSelectionRange) return;
            if (typeof canvas._updateSelectionOverlayFromRange === 'function') {
                canvas._updateSelectionOverlayFromRange(canvas._chartInfo);
            }
        }

        function buildSpeedDataFromElevation(points) {
            if (!Array.isArray(points) || points.length < 2) return [];

            const speedPoints = [];
            for (let i = 1; i < points.length; i++) {
                const prev = points[i - 1];
                const curr = points[i];
                if (!prev || !curr) continue;
                if (!prev.timestamp || !curr.timestamp) continue;

                const t1 = Date.parse(prev.timestamp);
                const t2 = Date.parse(curr.timestamp);
                if (!Number.isFinite(t1) || !Number.isFinite(t2)) continue;

                const dtSec = (t2 - t1) / 1000;
                if (!(dtSec > 0 && dtSec < 3600)) continue;

                const distKm = Math.max(0, (curr.distance ?? 0) - (prev.distance ?? 0));
                const speedKmh = (distKm / dtSec) * 3600;

                speedPoints.push({
                    lat: curr.lat,
                    lng: curr.lng,
                    distance: curr.distance ?? 0,
                    speedKmh,
                    color: curr.color,
                    activityType: curr.activityType,
                    timestamp: curr.timestamp
                });
            }

            if (!speedOutlierFilterEnabled) return speedPoints;
            return filterSpeedOutliers(speedPoints, 5, 3.5);
        }

        function median(values) {
            if (!values.length) return 0;
            const sorted = values.slice().sort((a, b) => a - b);
            const mid = Math.floor(sorted.length / 2);
            return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
        }

        function filterSpeedOutliers(points, windowSize = 5, madThreshold = 3.5) {
            const result = points.map(p => ({ ...p }));
            const speeds = points.map(p => p.speedKmh);

            function accelThreshold(activityType) {
                const act = (activityType || '').toLowerCase();
                if (act.includes('walk')) return 1.5;      // m/s^2
                if (act.includes('cycl') || act.includes('bike')) return 3.0;
                if (act.includes('car') || act.includes('auto') || act.includes('drive')) return 6.0;
                return 4.0;
            }

            for (let i = 0; i < points.length; i++) {
                const start = Math.max(0, i - windowSize);
                const end = Math.min(points.length - 1, i + windowSize);
                const window = [];
                for (let j = start; j <= end; j++) {
                    const v = speeds[j];
                    if (Number.isFinite(v)) window.push(v);
                }
                if (window.length < 3) continue;

                const med = median(window);
                const deviations = window.map(v => Math.abs(v - med));
                const mad = median(deviations);

                const speed = speeds[i];
                if (!Number.isFinite(speed)) continue;

                const diff = Math.abs(speed - med);
                let isOutlier = false;

                if (mad > 0) {
                    isOutlier = diff > madThreshold * mad;
                } else {
                    const fallback = Math.max(1, med * 0.3);
                    isOutlier = diff > fallback;
                }

                if (i > 0) {
                    const prev = points[i - 1];
                    if (prev && prev.timestamp && points[i].timestamp) {
                        const t1 = Date.parse(prev.timestamp);
                        const t2 = Date.parse(points[i].timestamp);
                        if (Number.isFinite(t1) && Number.isFinite(t2) && t2 > t1) {
                            const dtSec = (t2 - t1) / 1000;
                            const v1 = (prev.speedKmh || 0) / 3.6;
                            const v2 = (speed || 0) / 3.6;
                            const accel = Math.abs(v2 - v1) / dtSec;
                            if (accel > accelThreshold(points[i].activityType)) {
                                isOutlier = true;
                            }
                        }
                    }
                }

                if (isOutlier) {
                    result[i].speedKmh = med;
                }
            }

            return result;
        }

        function haversineDistanceKm(lat1, lng1, lat2, lng2) {
            const R = 6371; // Earth's radius in km
            const dLat = (lat2 - lat1) * Math.PI / 180;
            const dLng = (lng2 - lng1) * Math.PI / 180;
            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                      Math.sin(dLng / 2) * Math.sin(dLng / 2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            return R * c;
        }

        function hexToRgba(hex, alpha) {
            // Convert hex color to rgba with specified alpha
            // Handle both #RGB and #RRGGBB formats
            let r, g, b;
            hex = hex.replace('#', '');
            if (hex.length === 3) {
                r = parseInt(hex[0] + hex[0], 16);
                g = parseInt(hex[1] + hex[1], 16);
                b = parseInt(hex[2] + hex[2], 16);
            } else {
                r = parseInt(hex.substring(0, 2), 16);
                g = parseInt(hex.substring(2, 4), 16);
                b = parseInt(hex.substring(4, 6), 16);
            }
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }

        function renderElevationChart(ctx, canvas, data) {
            // Get device pixel ratio for retina display
            const dpr = window.devicePixelRatio || 1;
            const rect = canvas.getBoundingClientRect();

            // Set canvas size accounting for retina
            canvas.width = rect.width * dpr;
            canvas.height = rect.height * dpr;
            ctx.scale(dpr, dpr);

            const width = rect.width;
            const height = rect.height;
            const padding = { top: 16, right: 15, bottom: 25, left: 60 };
            const chartWidth = width - padding.left - padding.right;
            const chartHeight = height - padding.top - padding.bottom;

            // Clear canvas
            ctx.clearRect(0, 0, width, height);

            // Find min/max values
            const altitudes = data.map(d => d.altitude);
            const minAlt = Math.min(...altitudes);
            const maxAlt = Math.max(...altitudes);
            const maxDist = data[data.length - 1]?.distance || 0;

            // Add padding to altitude range (asymmetric for below/above sea level)
            const altRange = maxAlt - minAlt || 1;
            const altPadding = altRange * 0.1;
            const negPadding = minAlt < 0 ? Math.abs(minAlt) * 0.1 : altPadding;
            const posPadding = maxAlt > 0 ? maxAlt * 0.1 : altPadding;
            const yMin = minAlt < 0 ? (minAlt - negPadding) : Math.max(0, minAlt - altPadding);
            const yMax = maxAlt + posPadding;

            // Scale functions
            const xScale = (dist) => padding.left + (dist / maxDist) * chartWidth;
            const yScale = (alt) => padding.top + chartHeight - ((alt - yMin) / (yMax - yMin)) * chartHeight;

            // Store scale info for tooltip
            canvas._chartInfo = {
                padding, chartWidth, chartHeight, xScale, yScale,
                maxDist, yMin, yMax, data, mode: 'elevation'
            };

            // Draw grid lines
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.1)';
            ctx.lineWidth = 1;

            // Horizontal grid lines (altitude) with "nice" step sizes
            const range = yMax - yMin;
            const rawStep = range / 4;
            const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep || 1)));
            const normalized = rawStep / pow10;
            const niceSteps = [5, 10, 20, 50, 100];
            const nice = niceSteps.find(s => s >= normalized) || 100;
            const step = nice * pow10;
            // Keep major ticks inside the drawable range to avoid clipped top labels.
            const yStart = Math.ceil(yMin / step) * step;
            const yEnd = Math.floor(yMax / step) * step;

            for (let altVal = yStart; altVal <= yEnd; altVal += step) {
                const y = yScale(altVal);
                ctx.beginPath();
                ctx.moveTo(padding.left, y);
                ctx.lineTo(width - padding.right, y);
                ctx.stroke();

                // Y-axis labels
                ctx.fillStyle = '#86868b';
                ctx.font = '10px -apple-system, sans-serif';
                ctx.textAlign = 'right';
                ctx.textBaseline = 'middle';
                ctx.fillText(`${Math.round(altVal)}m`, padding.left - 5, y);
            }

            // Draw subtle zero line if elevations include negative values
            if (yMin < 0 && yMax > 0) {
                const zeroY = yScale(0);
                ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(padding.left, zeroY);
                ctx.lineTo(width - padding.right, zeroY);
                ctx.stroke();
                ctx.strokeStyle = 'rgba(0, 0, 0, 0.1)';
                ctx.lineWidth = 1;

                // Ensure 0 is labeled on the y-axis
                ctx.fillStyle = '#86868b';
                ctx.font = '10px -apple-system, sans-serif';
                ctx.textAlign = 'right';
                ctx.textBaseline = 'middle';
                ctx.fillText('0m', padding.left - 5, zeroY);
            }

            // X-axis labels
            const xTicks = 5;
            for (let i = 0; i <= xTicks; i++) {
                const dist = (maxDist / xTicks) * i;
                const x = xScale(dist);

                ctx.fillStyle = '#86868b';
                ctx.font = '10px -apple-system, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'alphabetic';
                const label = dist < 1 ? `${(dist * 1000).toFixed(0)}m` : `${dist.toFixed(1)}km`;
                ctx.fillText(label, x, height - 5);
            }

            // Draw filled area under line segments with activity colors
            if (data.length > 1) {
                const bottomY = height - padding.bottom;

                for (let i = 1; i < data.length; i++) {
                    const prev = data[i - 1];
                    const curr = data[i];

                    // Create gradient for this segment using the activity color
                    const segColor = curr.color || '#007aff';
                    const gradient = ctx.createLinearGradient(0, padding.top, 0, bottomY);
                    gradient.addColorStop(0, hexToRgba(segColor, 0.4));
                    gradient.addColorStop(1, hexToRgba(segColor, 0.08));

                    // Draw filled trapezoid for this segment
                    ctx.beginPath();
                    ctx.moveTo(xScale(prev.distance), yScale(prev.altitude));
                    ctx.lineTo(xScale(curr.distance), yScale(curr.altitude));
                    ctx.lineTo(xScale(curr.distance), bottomY);
                    ctx.lineTo(xScale(prev.distance), bottomY);
                    ctx.closePath();
                    ctx.fillStyle = gradient;
                    ctx.fill();
                }
            }

            // Draw line segments with activity colors
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            for (let i = 1; i < data.length; i++) {
                const prev = data[i - 1];
                const curr = data[i];

                ctx.beginPath();
                ctx.strokeStyle = curr.color;
                ctx.moveTo(xScale(prev.distance), yScale(prev.altitude));
                ctx.lineTo(xScale(curr.distance), yScale(curr.altitude));
                ctx.stroke();
            }

            // Set up mouse event handlers
            setupElevationCanvasEvents(canvas);
        }

        function renderSpeedChart(ctx, canvas, data) {
            // Get device pixel ratio for retina display
            const dpr = window.devicePixelRatio || 1;
            const rect = canvas.getBoundingClientRect();

            // Set canvas size accounting for retina
            canvas.width = rect.width * dpr;
            canvas.height = rect.height * dpr;
            ctx.scale(dpr, dpr);

            const width = rect.width;
            const height = rect.height;
            const basePadding = { top: 16, right: 15, bottom: 25, left: 45 };
            const chartHeight = height - basePadding.top - basePadding.bottom;

            // Clear canvas
            ctx.clearRect(0, 0, width, height);

            // Find min/max values
            const speeds = data.map(d => d.speedKmh);
            const minSpeed = Math.min(...speeds, 0);
            const maxSpeed = Math.max(...speeds, 1);
            const maxDist = data[data.length - 1]?.distance || 0;

            // Add padding to speed range
            const speedRange = maxSpeed - minSpeed || 1;
            const speedPadding = speedRange * 0.1;
            const yMin = Math.max(0, minSpeed - speedPadding);
            const yMax = maxSpeed + speedPadding;

            // Horizontal grid lines (speed) with "nice" step sizes
            const range = yMax - yMin;
            const rawStep = range / 4;
            const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep || 1)));
            const normalized = rawStep / pow10;
            const niceSteps = [2, 5, 10, 20];
            const nice = niceSteps.find(s => s >= normalized) || 20;
            const step = nice * pow10;
            // Keep major ticks inside the drawable range to avoid clipped top labels.
            const yStart = Math.ceil(yMin / step) * step;
            const yEnd = Math.floor(yMax / step) * step;

            // Dynamic left gutter for large speed labels (e.g., 1000+ km/h).
            ctx.font = '10px -apple-system, sans-serif';
            let maxYLabelWidth = 0;
            for (let speedVal = yStart; speedVal <= yEnd; speedVal += step) {
                const label = step < 1 ? speedVal.toFixed(1) : Math.round(speedVal).toString();
                const text = `${label}km/h`;
                maxYLabelWidth = Math.max(maxYLabelWidth, ctx.measureText(text).width);
            }
            const padding = {
                ...basePadding,
                left: Math.max(basePadding.left, Math.ceil(maxYLabelWidth) + 10)
            };
            const chartWidth = width - padding.left - padding.right;
            // Scale functions
            const xScale = (dist) => padding.left + (dist / maxDist) * chartWidth;
            const yScale = (speed) => padding.top + chartHeight - ((speed - yMin) / (yMax - yMin)) * chartHeight;

            // Store scale info for tooltip
            canvas._chartInfo = {
                padding, chartWidth, chartHeight, xScale, yScale,
                maxDist, yMin, yMax, data, mode: 'speed'
            };

            // Draw grid lines
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.1)';
            ctx.lineWidth = 1;

            for (let speedVal = yStart; speedVal <= yEnd; speedVal += step) {
                const y = yScale(speedVal);
                ctx.beginPath();
                ctx.moveTo(padding.left, y);
                ctx.lineTo(width - padding.right, y);
                ctx.stroke();

                // Y-axis labels
                ctx.fillStyle = '#86868b';
                ctx.font = '10px -apple-system, sans-serif';
                ctx.textAlign = 'right';
                ctx.textBaseline = 'middle';
                const label = step < 1 ? speedVal.toFixed(1) : Math.round(speedVal).toString();
                ctx.fillText(`${label}km/h`, padding.left - 5, y);
            }

            // X-axis labels
            const xTicks = 5;
            for (let i = 0; i <= xTicks; i++) {
                const dist = (maxDist / xTicks) * i;
                const x = xScale(dist);

                ctx.fillStyle = '#86868b';
                ctx.font = '10px -apple-system, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'alphabetic';
                const label = dist < 1 ? `${(dist * 1000).toFixed(0)}m` : `${dist.toFixed(1)}km`;
                ctx.fillText(label, x, height - 5);
            }

            // Draw filled area under line segments with activity colors
            if (data.length > 1) {
                const bottomY = height - padding.bottom;

                for (let i = 1; i < data.length; i++) {
                    const prev = data[i - 1];
                    const curr = data[i];

                    // Create gradient for this segment using the activity color
                    const segColor = curr.color || '#34c759';
                    const gradient = ctx.createLinearGradient(0, padding.top, 0, bottomY);
                    gradient.addColorStop(0, hexToRgba(segColor, 0.35));
                    gradient.addColorStop(1, hexToRgba(segColor, 0.08));

                    // Draw filled trapezoid for this segment
                    ctx.beginPath();
                    ctx.moveTo(xScale(prev.distance), yScale(prev.speedKmh));
                    ctx.lineTo(xScale(curr.distance), yScale(curr.speedKmh));
                    ctx.lineTo(xScale(curr.distance), bottomY);
                    ctx.lineTo(xScale(prev.distance), bottomY);
                    ctx.closePath();
                    ctx.fillStyle = gradient;
                    ctx.fill();
                }
            }

            // Draw line segments with activity colors
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            for (let i = 1; i < data.length; i++) {
                const prev = data[i - 1];
                const curr = data[i];

                ctx.beginPath();
                ctx.strokeStyle = curr.color || '#34c759';
                ctx.moveTo(xScale(prev.distance), yScale(prev.speedKmh));
                ctx.lineTo(xScale(curr.distance), yScale(curr.speedKmh));
                ctx.stroke();
            }

            // Set up mouse event handlers
            setupElevationCanvasEvents(canvas);
        }

        function setupElevationCanvasEvents(canvas) {
            // Remove existing handlers
            canvas.onmousemove = null;
            canvas.onmouseleave = null;
            canvas.onmousedown = null;
            canvas.onmouseup = null;

            const cursor = document.getElementById('elevationCursor');

            function clamp(val, min, max) {
                return Math.max(min, Math.min(max, val));
            }

            function updateSelectionOverlay(chartInfo, startX, endX) {
                const selectionEl = document.getElementById('elevationSelection');
                if (!selectionEl || !chartInfo) return;

                const leftX = Math.min(startX, endX);
                const rightX = Math.max(startX, endX);

                const contentPaddingLeft = 16;
                const contentPaddingTop = 12;

                selectionEl.style.left = (leftX + contentPaddingLeft) + 'px';
                selectionEl.style.top = (chartInfo.padding.top + contentPaddingTop) + 'px';
                selectionEl.style.width = Math.max(1, rightX - leftX) + 'px';
                selectionEl.style.height = chartInfo.chartHeight + 'px';
                selectionEl.style.display = 'block';
            }

            function updateSelectionRange(chartInfo, startX, endX) {
                if (!chartInfo) return;
                const { padding, chartWidth, maxDist } = chartInfo;
                const startDist = ((startX - padding.left) / chartWidth) * maxDist;
                const endDist = ((endX - padding.left) / chartWidth) * maxDist;
                _profileSelectionRange = {
                    startDist: clamp(startDist, 0, maxDist),
                    endDist: clamp(endDist, 0, maxDist)
                };
            }

            function findNearestPointByDistance(data, dist) {
                if (!Array.isArray(data) || data.length === 0) return null;
                let nearest = data[0];
                let minDiff = Math.abs(data[0].distance - dist);
                for (let i = 1; i < data.length; i++) {
                    const diff = Math.abs(data[i].distance - dist);
                    if (diff < minDiff) {
                        minDiff = diff;
                        nearest = data[i];
                    }
                }
                return nearest;
            }

            function updateSelectionOverlayFromRange(chartInfo) {
                if (!chartInfo || !_profileSelectionRange) return;
                const { padding, chartWidth, maxDist } = chartInfo;
                if (maxDist <= 0) return;

                const startX = padding.left + (Math.min(_profileSelectionRange.startDist, _profileSelectionRange.endDist) / maxDist) * chartWidth;
                const endX = padding.left + (Math.max(_profileSelectionRange.startDist, _profileSelectionRange.endDist) / maxDist) * chartWidth;
                updateSelectionOverlay(chartInfo, startX, endX);
            }

            canvas.onmousedown = (e) => {
                if (!canvas._chartInfo) return;
                const rect = canvas.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const { padding, chartWidth } = canvas._chartInfo;
                if (x < padding.left || x > padding.left + chartWidth) return;

                _isProfileSelecting = true;
                _profileSelectStartX = x;
                _profileSelectEndX = x;
                hideElevationTooltip();
                hideElevationCursor();

                updateSelectionRange(canvas._chartInfo, _profileSelectStartX, _profileSelectEndX);
                updateSelectionOverlay(canvas._chartInfo, _profileSelectStartX, _profileSelectEndX);
                updateProfileSelectionStats();
            };

            canvas.onmousemove = (e) => {
                if (!canvas._chartInfo) return;

                const rect = canvas.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                const { padding, chartWidth, chartHeight, maxDist, data, mode } = canvas._chartInfo;

                // Check if mouse is in chart area
                if (x < padding.left || x > padding.left + chartWidth) {
                    if (_isProfileSelecting) return;
                    hideElevationTooltip();
                    hideElevationMapMarker();
                    hideElevationCursor();
                    return;
                }

                if (_isProfileSelecting) {
                    _profileSelectEndX = x;
                    updateSelectionRange(canvas._chartInfo, _profileSelectStartX, _profileSelectEndX);
                    updateSelectionOverlay(canvas._chartInfo, _profileSelectStartX, _profileSelectEndX);
                    updateProfileSelectionStats();
                    const dist = ((x - padding.left) / chartWidth) * maxDist;
                    const nearest = findNearestPointByDistance(data, dist);
                    if (nearest) showElevationMapMarker(nearest.lat, nearest.lng);
                    return;
                }

                // Find distance at cursor position
                const dist = ((x - padding.left) / chartWidth) * maxDist;

                // Find nearest data point
                let nearest = data[0];
                let minDiff = Math.abs(data[0].distance - dist);

                for (let i = 1; i < data.length; i++) {
                    const diff = Math.abs(data[i].distance - dist);
                    if (diff < minDiff) {
                        minDiff = diff;
                        nearest = data[i];
                    }
                }

                let grade = null;
                if (mode === 'elevation') {
                    const idx = data.indexOf(nearest);
                    if (idx > 0) {
                        const prev = data[idx - 1];
                        const distDiff = (nearest.distance - prev.distance) * 1000; // in meters
                        if (distDiff > 0) {
                            const altDiff = nearest.altitude - prev.altitude;
                            grade = (altDiff / distDiff) * 100;
                        }
                    }
                }

                // Show cursor line from chart top to 0m baseline
                showElevationCursor(x, padding.top, chartHeight);

                // Show tooltip
                showProfileTooltip(e.clientX, e.clientY, nearest, mode, grade);

                // Show marker on map
                showElevationMapMarker(nearest.lat, nearest.lng);
            };

            canvas.onmouseup = (e) => {
                if (!_isProfileSelecting || !canvas._chartInfo) return;
                _isProfileSelecting = false;

                const rect = canvas.getBoundingClientRect();
                const x = e.clientX - rect.left;
                _profileSelectEndX = x;

                const dragWidth = Math.abs(_profileSelectEndX - _profileSelectStartX);
                if (dragWidth < 4) {
                    hideProfileSelection();
                    updateProfileSelectionStats();
                    return;
                }

                updateSelectionRange(canvas._chartInfo, _profileSelectStartX, _profileSelectEndX);
                updateSelectionOverlay(canvas._chartInfo, _profileSelectStartX, _profileSelectEndX);
                updateProfileSelectionStats();
            };

            canvas.onmouseleave = () => {
                if (_isProfileSelecting) {
                    _isProfileSelecting = false;
                }
                hideElevationTooltip();
                hideElevationMapMarker();
                hideElevationCursor();
            };

            canvas._updateSelectionOverlayFromRange = updateSelectionOverlayFromRange;
        }

        function showElevationCursor(x, chartTop, chartHeight) {
            const cursor = document.getElementById('elevationCursor');
            if (!cursor) return;

            // x is mouse position relative to canvas
            // Canvas is inside .elevation-content which has 16px left padding and 12px top padding
            // Cursor is positioned relative to .elevation-content, so we need to add the padding offsets
            const contentPaddingLeft = 16;
            const contentPaddingTop = 12;
            cursor.style.left = (x + contentPaddingLeft) + 'px';
            cursor.style.top = (chartTop + contentPaddingTop) + 'px';
            cursor.style.height = chartHeight + 'px';
            cursor.style.display = 'block';
        }

        function hideElevationCursor() {
            const cursor = document.getElementById('elevationCursor');
            if (cursor) {
                cursor.style.display = 'none';
            }
        }

        function showProfileTooltip(clientX, clientY, point, mode, grade) {
            const tooltip = document.getElementById('elevationTooltip');
            const valueEl = document.getElementById('elevationTooltipValue');
            if (!tooltip || !valueEl) return;

            const distStr = point.distance < 1
                ? `${(point.distance * 1000).toFixed(0)}m`
                : `${point.distance.toFixed(2)}km`;

            let html = '';
            if (mode === 'speed') {
                html = `<div><strong>${point.speedKmh.toFixed(1)} km/h</strong> at ${distStr}</div>`;
            } else {
                html = `<div><strong>${Math.round(point.altitude)}m</strong> at ${distStr}</div>`;
                if (grade !== null) {
                    const gradeStr = grade >= 0 ? `+${grade.toFixed(1)}%` : `${grade.toFixed(1)}%`;
                    html += `<div style="font-size: 11px; opacity: 0.8;">Grade: ${gradeStr}</div>`;
                }
            }

            valueEl.innerHTML = html;
            tooltip.style.display = 'block';

            // Position tooltip away from cursor, flipping to left side if near right edge
            const panel = document.getElementById('elevationPanel');
            if (panel) {
                const panelRect = panel.getBoundingClientRect();
                const tooltipWidth = tooltip.offsetWidth || 120; // Estimate if not yet rendered
                const cursorXInPanel = clientX - panelRect.left;
                const spaceOnRight = panelRect.width - cursorXInPanel;
                const tooltipOffset = 25; // Distance from cursor line

                // If not enough space on right, position to the left of cursor
                if (spaceOnRight < tooltipWidth + tooltipOffset + 10) {
                    tooltip.style.left = `${cursorXInPanel - tooltipWidth - tooltipOffset}px`;
                } else {
                    tooltip.style.left = `${cursorXInPanel + tooltipOffset}px`;
                }
                tooltip.style.top = `${clientY - panelRect.top - 40}px`;
            }
        }

        function hideElevationTooltip() {
            const tooltip = document.getElementById('elevationTooltip');
            if (tooltip) tooltip.style.display = 'none';
        }

        function showElevationMapMarker(lat, lng) {
            if (!map) return;

            if (elevationMarker) {
                elevationMarker.setLatLng([lat, lng]);
            } else {
                const icon = L.divIcon({
                    className: 'elevation-marker',
                    iconSize: [28, 28],
                    iconAnchor: [14, 14]
                });
                elevationMarker = L.marker([lat, lng], { icon: icon, zIndexOffset: 1000 }).addTo(map);
            }
        }

        function hideElevationMapMarker() {
            if (elevationMarker && map) {
                map.removeLayer(elevationMarker);
                elevationMarker = null;
            }
        }

        async function saveMapAsImage() {
            const mapSaveBtn = document.getElementById('mapSaveBtn');
            const mapPanelTitle = (document.getElementById('mapPanelTitle')?.textContent || 'map').trim();

            if (!map) return;

            const sleep = (ms) => new Promise(r => setTimeout(r, ms));

            function safeFilename(s) {
                return (s || 'map')
                    .replace(/\s+/g, ' ')
                    .trim()
                    .replace(/[^a-z0-9]+/gi, '_')
                    .replace(/^_+|_+$/g, '')
                    .toLowerCase() || 'map';
            }

            async function ensureScript(src, testFn, timeoutMs = 15000, integrity = null) {
                if (testFn()) return;

                const existing = Array.from(document.scripts).find(s => s.src === src);
                if (existing) {
                    const start = Date.now();
                    while (!testFn()) {
                        if (Date.now() - start > timeoutMs) throw new Error(`Timeout loading ${src}`);
                        await sleep(50);
                    }
                    return;
                }

                await new Promise((resolve, reject) => {
                    const s = document.createElement('script');
                    s.src = src;
                    s.async = true;
                    if (integrity) {
                        s.integrity = integrity;
                        s.crossOrigin = 'anonymous';
                    }
                    s.onload = resolve;
                    s.onerror = reject;
                    document.head.appendChild(s);
                });

                const start = Date.now();
                while (!testFn()) {
                    if (Date.now() - start > timeoutMs) throw new Error(`Timeout initialising ${src}`);
                    await sleep(50);
                }
            }

            async function waitForTileLayerLoad(timeoutMs = 9000) {
                try {
                    map.invalidateSize({ animate: false });
                } catch {
                    map.invalidateSize();
                }

                if (currentTileLayer && typeof currentTileLayer.once === 'function') {
                    await new Promise((resolve) => {
                        const timer = setTimeout(resolve, timeoutMs);
                        currentTileLayer.once('load', () => {
                            clearTimeout(timer);
                            resolve();
                        });
                    });
                }

                await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
                await sleep(600);
            }

            function downloadDataUrl(dataUrl, baseName) {
                const a = document.createElement('a');
                a.href = dataUrl;
                a.download = `${baseName}.jpg`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            }

            const prevBtnText = mapSaveBtn?.textContent;
            if (mapSaveBtn) {
                mapSaveBtn.disabled = true;
                mapSaveBtn.textContent = 'Saving...';
            }

            const mapContainer = document.getElementById('mapContainer');
            const diaryFloat = document.querySelector('.diary-float');
            const restore = {};

            try {
                await ensureScript(
                    'https://cdnjs.cloudflare.com/ajax/libs/dom-to-image/2.6.0/dom-to-image.min.js',
                    () => typeof window.domtoimage !== 'undefined',
                    15000,
                    'sha384-zESinL+vR3OR5XGFqKjneclbVKOL8SfP+fKKO3K9BHAaPtboci56Vu3g5flevHk9'
                );

                // Temporarily hide diary for clean capture
                // (only if diary is currently visible)
                const diaryWasVisible = diaryFloat && diaryFloat.style.display !== 'none';
                const statsFloat = document.getElementById('statsFloat');
                const statsWasVisible = statsFloat && statsFloat.style.display === 'flex';
                
                if (diaryFloat && diaryWasVisible) {
                    restore.diaryDisplay = diaryFloat.style.display;
                    diaryFloat.style.display = 'none';
                }
                
                if (statsFloat && statsWasVisible) {
                    restore.statsDisplay = statsFloat.style.display;
                    statsFloat.style.display = 'none';
                }
                
                // Refit without diary/stats padding if we have routes/markers
                if (diaryWasVisible || statsWasVisible) {
                    if (mapMode === 'month' && allRouteSegments.length > 0) {
                        const bounds = [];
                        allRouteSegments.forEach(({ segment }) => {
                            if (segment && segment.getLatLngs) {
                                const latlngs = segment.getLatLngs();
                                latlngs.forEach(ll => bounds.push([ll.lat, ll.lng]));
                            }
                        });
                        if (bounds.length >= 2) {
                            // Account for title bar (8px margin + 72px height + 15px gap = 95px)
                            map.fitBounds(bounds, { 
                                paddingTopLeft: [30, 125],  // 30 left, 125 top (30 base + 95 for title bar area)
                                paddingBottomRight: [30, 30]
                            });
                        }
                    } else if (mapMode === 'day') {
                        const bounds = [];
                        
                        if (clusterGroup) {
                            clusterGroup.eachLayer(layer => {
                                if (layer.getLatLng) {
                                    const ll = layer.getLatLng();
                                    bounds.push([ll.lat, ll.lng]);
                                }
                            });
                        }
                        
                        if (dayRoutePolyline) {
                            dayRoutePolyline.eachLayer(layer => {
                                if (layer.getLatLngs) {
                                    const latlngs = layer.getLatLngs();
                                    latlngs.forEach(ll => bounds.push([ll.lat, ll.lng]));
                                }
                            });
                        }
                        
                        if (bounds.length >= 2) {
                            // Account for title bar (8px margin + 72px height + 15px gap = 95px)
                            map.fitBounds(bounds, { 
                                paddingTopLeft: [30, 125],  // 30 left, 125 top (30 base + 95 for title bar area)
                                paddingBottomRight: [30, 30]
                            });
                        }
                    }
                    
                    map.invalidateSize({ animate: false });
                    await sleep(100);
                }

                await waitForTileLayerLoad();

                const zoomControls = mapContainer.querySelector('.leaflet-control-zoom');
                const attribControls = mapContainer.querySelector('.leaflet-control-attribution');
                if (zoomControls) { restore.zoomDisplay = zoomControls.style.display; zoomControls.style.display = 'none'; }
                if (attribControls) { restore.attribDisplay = attribControls.style.display; attribControls.style.display = 'none'; }

                await sleep(200); // Extra time for rendering

                const baseName = safeFilename(mapPanelTitle);
                const target = mapContainer;

                const w = target.clientWidth || target.offsetWidth;
                const h = target.clientHeight || target.offsetHeight;

                if (!w || !h) {
                    throw new Error('Invalid map container dimensions');
                }

                const dataUrl = await window.domtoimage.toJpeg(target, {
                    quality: 0.92,
                    bgcolor: '#ffffff',
                    width: w,
                    height: h,
                    style: {
                        transform: 'none'
                    },
                    filter: (node) => {
                        if (!(node instanceof Element)) return true;
                        if (node.classList.contains('leaflet-control-container')) return false;
                        if (node.classList.contains('diary-float')) return false;
                        if (node.classList.contains('map-zoom-float')) return false;
                        if (node.classList.contains('tile-opacity-float')) return false;
                        return true;
                    }
                });

                if (!dataUrl || !dataUrl.startsWith('data:image')) {
                    throw new Error('Failed to generate image data');
                }

                downloadDataUrl(dataUrl, baseName);

            } catch (err) {
                logError('saveMapAsImage failed:', err);
                const errorMsg = err.message || err.toString();
                alert(`Failed to save map image: ${errorMsg}\n\nIf you are using Satellite view, the tile server may be blocking canvas export (CORS). Try Street/Cycle view and retry.`);
            } finally {
                const zoomControls = mapContainer.querySelector('.leaflet-control-zoom');
                const attribControls = mapContainer.querySelector('.leaflet-control-attribution');
                if (zoomControls) zoomControls.style.display = restore.zoomDisplay ?? '';
                if (attribControls) attribControls.style.display = restore.attribDisplay ?? '';

                // Restore diary and stats panels if they were visible before
                if (diaryFloat && restore.diaryDisplay !== undefined) {
                    diaryFloat.style.display = restore.diaryDisplay;
                }
                
                if (statsFloat && restore.statsDisplay !== undefined) {
                    statsFloat.style.display = restore.statsDisplay;
                }
                
                // Refit bounds with padding after restoration
                if ((restore.diaryDisplay !== undefined) || (restore.statsDisplay !== undefined)) {
                    setTimeout(() => {
                        refitMapBounds(true);
                    }, 100);
                }

                monitorMapResize();
                try { map.invalidateSize({ animate: false }); } catch { map.invalidateSize(); }

                if (mapSaveBtn) {
                    mapSaveBtn.disabled = false;
                    mapSaveBtn.textContent = prevBtnText || 'Save';
                }
            }
        }
        
        function printDiary() {
            window.print();
        }
        
        // Handle print styling - clear inline width constraints
        let savedDiaryWidth = null;
        window.addEventListener('beforeprint', () => {
            const diaryFloat = document.querySelector('.diary-float');
            if (diaryFloat) {
                savedDiaryWidth = diaryFloat.style.width;
                diaryFloat.style.width = '';
            }
        });
        
        window.addEventListener('afterprint', () => {
            const diaryFloat = document.querySelector('.diary-float');
            if (diaryFloat && savedDiaryWidth) {
                diaryFloat.style.width = savedDiaryWidth;
            }
        });
        
        function downloadCurrentMonth() {
            if (!currentMonth || !generatedDiaries[currentMonth]) return;
            
            const diary = generatedDiaries[currentMonth];
            const blob = new Blob([diary.markdown], { type: 'text/markdown' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `diary-${currentMonth}.md`;
            a.click();
            URL.revokeObjectURL(url);
        }

        function openExportModal() {
            const overlay = document.getElementById('exportModalOverlay');
            if (!overlay) return;
            const startInput = document.getElementById('exportStart');
            const endInput = document.getElementById('exportEnd');
            const jsonCheckbox = document.getElementById('exportJson');
            const gpxCheckbox = document.getElementById('exportGpx');
            const progress = document.getElementById('exportProgress');
            const progressFill = document.getElementById('exportProgressFill');
            const progressText = document.getElementById('exportProgressText');

            if (jsonCheckbox) jsonCheckbox.checked = true;
            if (gpxCheckbox) gpxCheckbox.checked = true;

            const dayKey = (window.NavigationController && window.NavigationController.dayKey) || currentDayKey;
            if (startInput) startInput.value = dayKey || '';
            if (endInput) endInput.value = dayKey || '';

            if (progress) progress.style.display = 'none';
            if (progressFill) progressFill.style.width = '0%';
            if (progressFill) progressFill.textContent = '0%';
            if (progressText) progressText.textContent = '';

            overlay.style.display = 'flex';
        }
        window.openExportModal = openExportModal;

        function closeExportModal() {
            const overlay = document.getElementById('exportModalOverlay');
            if (overlay) overlay.style.display = 'none';
        }
        window.closeExportModal = closeExportModal;

        function getDateRangeDayKeys(allDays, start, end) {
            if (!start && !end) return [];
            const startKey = start || end;
            const endKey = end || start;
            return allDays.filter(dk => dk >= startKey && dk <= endKey);
        }

        function updateExportProgress(current, total, dayKey) {
            const progress = document.getElementById('exportProgress');
            const progressFill = document.getElementById('exportProgressFill');
            const progressText = document.getElementById('exportProgressText');
            if (!progress || !progressFill || !progressText) return;
            progress.style.display = 'block';
            const pct = total === 0 ? 0 : Math.round((current / total) * 100);
            progressFill.style.width = `${pct}%`;
            progressFill.textContent = `${pct}%`;
            progressText.textContent = dayKey ? `Exporting ${dayKey} (${current}/${total})` : `${current}/${total}`;
        }

        async function exportDayJson(dayKey) {
            const record = await getDayFromDB(dayKey);
            if (!record || !record.data) return null;
            const exportData = getSanitizedDayDataForExport(record.data);
            const json = JSON.stringify(exportData, null, 2);
            return { name: `arc-timeline-${dayKey}.json`, blob: new Blob([json], { type: 'application/json' }) };
        }

        function formatGpxTime(value) {
            if (!value) return null;
            if (typeof value === 'string') {
                if (/[+-]\d{2}:\d{2}$/.test(value) || /Z$/.test(value)) return value;
                const parsed = Date.parse(value);
                if (!isNaN(parsed)) return new Date(parsed).toISOString();
                return null;
            }
            if (typeof value === 'number') return new Date(value).toISOString();
            return null;
        }

        function getTimelineItemsForGpx(dayData) {
            const items = Array.isArray(dayData?.timelineItems) ? dayData.timelineItems : [];
            if (items.length === 0) return [];

            // Reuse import/display dedupe logic so GPX doesn't include known duplicate artifacts.
            const deduped = filterGhostItems(items);

            // Extra safety: drop exact duplicate item IDs in export output.
            const seenIds = new Set();
            return deduped.filter(item => {
                const stableId = item.itemId || `${item.startDate || ''}|${item.endDate || ''}|${item.isVisit ? 'visit' : 'activity'}|${item.activityType || ''}`;
                if (seenIds.has(stableId)) return false;
                seenIds.add(stableId);
                return true;
            });
        }

        function getSanitizedDayDataForExport(dayData) {
            if (!dayData || typeof dayData !== 'object') return dayData;
            const timelineItems = getTimelineItemsForGpx(dayData);
            return { ...dayData, timelineItems };
        }

        function buildGpxFromDayData(dayKey, dayData) {
            const gpxHeader = `<?xml version="1.0" encoding="utf-8" standalone="no"?>\n` +
                `<gpx creator="Arc App" version="1.1" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n`;
            const gpxFooter = `</gpx>\n`;

            const wptXml = [];
            const timelineItems = getTimelineItemsForGpx(dayData);
            const tracks = extractTracksFromData({ ...dayData, timelineItems });

            for (const item of timelineItems) {
                if (!item || !item.isVisit) continue;
                const center = item.center || item.place?.center;
                const lat = center?.latitude ?? center?.lat;
                const lng = center?.longitude ?? center?.lng;
                if (lat == null || lng == null) continue;
                const name = item.place?.name || item.locationName || item.placeName || 'Unknown';
                const time = formatGpxTime(item.startDate);
                const ele = center?.altitude ?? center?.alt;
                wptXml.push(`  <wpt lat="${lat}" lon="${lng}">` +
                    `${time ? `<time>${time}</time>` : ''}` +
                    `${ele != null ? `<ele>${ele}</ele>` : ''}` +
                    `<name>${name}</name>` +
                    `</wpt>`);
            }

            if (!tracks || tracks.length === 0) return gpxHeader + wptXml.join('\n') + '\n' + gpxFooter;

            const grouped = new Map();
            for (const track of tracks) {
                const name = track.activityType || 'activity';
                if (!grouped.has(name)) grouped.set(name, []);
                grouped.get(name).push(track);
            }

            const trackXml = [];
            for (const [name, group] of grouped.entries()) {
                trackXml.push(`  <trk>`);
                trackXml.push(`    <type>${name}</type>`);
                for (const track of group) {
                    trackXml.push('    <trkseg>');
                    for (const p of track.points || []) {
                        if (p.lat == null || p.lng == null) continue;
                        const ele = p.alt ?? p.altitude ?? p.elevation;
                        const t = formatGpxTime(p.t ?? p.timestamp ?? p.date);
                        trackXml.push(`      <trkpt lat="${p.lat}" lon="${p.lng}">` +
                            `${ele != null ? `<ele>${ele}</ele>` : ''}` +
                            `${t ? `<time>${t}</time>` : ''}` +
                            `</trkpt>`);
                    }
                    trackXml.push('    </trkseg>');
                }
                trackXml.push('  </trk>');
            }

            return gpxHeader + wptXml.join('\n') + '\n' + trackXml.join('\n') + '\n' + gpxFooter;
        }

        async function exportDayGpx(dayKey) {
            const record = await getDayFromDB(dayKey);
            if (!record || !record.data) return null;
            const exportData = getSanitizedDayDataForExport(record.data);
            const gpx = buildGpxFromDayData(dayKey, exportData);
            return { name: `arc-timeline-${dayKey}.gpx`, blob: new Blob([gpx], { type: 'application/gpx+xml' }) };
        }

        async function saveBlobs(blobs) {
            if (blobs.length === 0) return;
            if (window.showDirectoryPicker && blobs.length > 1) {
                const dirHandle = await window.showDirectoryPicker();
                for (const file of blobs) {
                    const handle = await dirHandle.getFileHandle(file.name, { create: true });
                    const writable = await handle.createWritable();
                    await writable.write(file.blob);
                    await writable.close();
                }
                return;
            }
            for (const file of blobs) {
                await saveBlobToFile(file.blob, file.name, [
                    { description: 'File', accept: { '*/*': [`.${file.name.split('.').pop()}`] } }
                ]);
            }
        }

        async function startExport() {
            const jsonCheckbox = document.getElementById('exportJson');
            const gpxCheckbox = document.getElementById('exportGpx');
            const startInput = document.getElementById('exportStart');
            const endInput = document.getElementById('exportEnd');

            const doJson = jsonCheckbox?.checked;
            const doGpx = gpxCheckbox?.checked;
            if (!doJson && !doGpx) {
                alert('Select JSON and/or GPX');
                return;
            }

            const start = startInput?.value || '';
            const end = endInput?.value || '';

            // Enforce 30-day maximum range
            if (start && end) {
                const rangeDays = Math.round((new Date(end) - new Date(start)) / 86400000);
                if (rangeDays > 30) {
                    alert(`Date range is ${rangeDays} days. Maximum export range is 30 days.`);
                    return;
                }
            }

            const allDays = await getAllDayKeysFromDB();
            let dayKeys = [];

            if (!start && !end) {
                const dayKey = (window.NavigationController && window.NavigationController.dayKey) || currentDayKey;
                if (!dayKey) {
                    alert('Select a day or range');
                    return;
                }
                dayKeys = [dayKey];
            } else {
                dayKeys = getDateRangeDayKeys(allDays, start, end);
            }

            if (dayKeys.length === 0) {
                alert('No days found for export');
                return;
            }

            const blobs = [];
            let processed = 0;
            for (const dayKey of dayKeys) {
                if (doJson) {
                    const jsonFile = await exportDayJson(dayKey);
                    if (jsonFile) blobs.push(jsonFile);
                }
                if (doGpx) {
                    const gpxFile = await exportDayGpx(dayKey);
                    if (gpxFile) blobs.push(gpxFile);
                }
                processed += 1;
                updateExportProgress(processed, dayKeys.length, dayKey);
            }

            await saveBlobs(blobs);
            closeExportModal();
        }
        window.startExport = startExport;
        async function saveBlobToFile(blob, suggestedName, types) {
            if (window.showSaveFilePicker) {
                const handle = await window.showSaveFilePicker({
                    suggestedName,
                    types
                });
                const writable = await handle.createWritable();
                await writable.write(blob);
                await writable.close();
                return;
            }
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = suggestedName;
            a.click();
            URL.revokeObjectURL(url);
        }

        function buildGpxForDayRoutes(dayKey, dayRoutes) {
            const gpxHeader = `<?xml version="1.0" encoding="UTF-8"?>\n` +
                `<gpx version="1.1" creator="Arc Timeline Diary Reader" xmlns="http://www.topografix.com/GPX/1/1">\n` +
                `  <metadata><name>${dayKey}</name></metadata>\n`;
            const gpxFooter = `</gpx>\n`;

            if (!dayRoutes || dayRoutes.length === 0) return gpxHeader + gpxFooter;

            const tracksByType = new Map();
            for (const pt of dayRoutes) {
                const type = pt.activityType || 'Unknown';
                if (!tracksByType.has(type)) tracksByType.set(type, []);
                tracksByType.get(type).push(pt);
            }

            const segmentsByType = new Map();
            for (const [type, points] of tracksByType) {
                const segments = [];
                let current = [];
                let lastType = null;
                for (const pt of points) {
                    if (lastType !== null && pt.activityType !== lastType) {
                        if (current.length) segments.push(current);
                        current = [];
                    }
                    current.push(pt);
                    lastType = pt.activityType;
                }
                if (current.length) segments.push(current);
                segmentsByType.set(type, segments);
            }

            const trackXml = [];
            for (const [type, segments] of segmentsByType) {
                trackXml.push(`  <trk><name>${type}</name>`);
                for (const seg of segments) {
                    trackXml.push('    <trkseg>');
                    for (const p of seg) {
                        if (p.lat == null || p.lng == null) continue;
                        const ele = p.alt ?? p.altitude ?? p.elevation;
                        const t = getPointTime(p);
                        trackXml.push(`      <trkpt lat="${p.lat}" lon="${p.lng}">` +
                            `${ele != null ? `<ele>${ele}</ele>` : ''}` +
                            `${t ? `<time>${new Date(t).toISOString()}</time>` : ''}` +
                            `</trkpt>`);
                    }
                    trackXml.push('    </trkseg>');
                }
                trackXml.push('  </trk>');
            }

            return gpxHeader + trackXml.join('\n') + '\n' + gpxFooter;
        }

        
        // Search functions
        function handleSearchKeyup(event) {
            const query = searchInput.value.trim();
            const findBtn = document.getElementById('findBtn');
            const clearSearchBtn = document.getElementById('clearSearchBtn');
            
            // Clear cache if query changed
            if (query !== window.lastSearchQuery) {
                window.lastSearchQuery = null;
            }
            
            // Show/hide Find button based on input
            if (query.length >= 2) {
                // Tag search: #new, #updated, #event, #event Name
                if (query.startsWith('#')) {
                    findBtn.style.display = 'inline-block';
                    searchCount.textContent = '🏷️ Tag search (Enter to find)';
                    if (event.key === 'Enter') {
                        performFindSearch();
                    }
                } else {
                // Check if it's a date - dates navigate immediately
                const dateKey = parseDateQuery(query);
                if (dateKey) {
                    findBtn.style.display = 'none';
                    // Date search - execute immediately
                    if (event.key === 'Enter') {
                        performDateSearch(dateKey);
                    } else {
                        // Show date preview in search count
                        const date = new Date(dateKey + 'T00:00:00');
                        const displayDate = date.toLocaleDateString('en-AU', { 
                            weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' 
                        });
                        searchCount.textContent = `📅 ${displayDate} (Enter to go)`;
                    }
                } else {
                    findBtn.style.display = 'inline-block';
                    searchCount.textContent = '';
                    // Enter key triggers Find
                    if (event.key === 'Enter') {
                        performFindSearch();
                    }
                }
                } // end else (non-tag branch)
                clearSearchBtn.style.display = 'inline-block';
            } else {
                findBtn.style.display = 'none';
                clearSearchBtn.style.display = query.length > 0 ? 'inline-block' : 'none';
                searchCount.textContent = '';
            }
        }
        
        // Perform date navigation
        async function performDateSearch(dateKey) {
            const monthKey = dateKey.substring(0, 7);
            
            // Check if month exists in our data
            if (!monthKeys.includes(monthKey)) {
                if (monthKeys.length > 0) {
                    const firstMonth = monthKeys[0];
                    const lastMonth = monthKeys[monthKeys.length - 1];
                    if (monthKey < firstMonth || monthKey > lastMonth) {
                        searchCount.textContent = `Outside data range`;
                    } else {
                        searchCount.textContent = 'No data for this month';
                    }
                }
                return;
            }
            
            // Load month if needed
            if (!generatedDiaries[monthKey]) {
                await loadMonthFromDatabase(monthKey);
            }
            
            const diary = generatedDiaries[monthKey];
            const dayExists = diary?.monthData?.days?.[dateKey];
            
            if (!dayExists) {
                searchCount.textContent = `No data for ${dateKey}`;
                return;
            }
            
            // Clear search and navigate
            searchInput.value = '';
            document.getElementById('findBtn').style.display = 'none';
            document.getElementById('clearSearchBtn').style.display = 'none';
            searchCount.textContent = '';
            
            await navigateToDate(monthKey, dateKey);
        }
        
        // Main Find search function (called by Find button or Enter)
        async function performFindSearch() {
            const query = searchInput.value.trim();
            if (query.length < 2) return;

            // Close event slider if open
            const eventSlider = document.getElementById('eventSlider');
            if (eventSlider && eventSlider.classList.contains('open')) {
                closeEventSlider();
            }

            // Close photo gallery if open — search results need the reading space
            if (photoSliderOpen) closePhotoSlider();

            // Check for tag search (#new, #updated, #event)
            if (query.startsWith('#')) {
                performTagSearch(query);
                return;
            }

            // Check for date first
            const dateKey = parseDateQuery(query);
            if (dateKey) {
                performDateSearch(dateKey);
                return;
            }
            
            // Check if we have cached results for this exact query
            if (window.lastSearchQuery === query && window.currentSearchMatches && window.currentSearchMatches.length > 0) {
                // Just reopen the slider with existing results
                const slider = document.getElementById('searchResultsSlider');
                const resultsList = document.getElementById('searchResultsList');
                const resultsTitle = document.getElementById('searchResultsTitle');
                const container = document.getElementById('diaryContentContainer');
                
                positionSearchSlider();
                slider.classList.add('open');
                if (container) container.classList.add('slider-open');
                updateMapPaddingForSlider(true);
                
                resultsTitle.textContent = `${window.currentSearchMatches.length}${window.currentSearchMatches.length >= 100 ? '+' : ''} results`;
                return;
            }
            
            const MAX_RESULTS = 100;
            const matches = [];
            const queryLower = query.toLowerCase();
            
            if (!db) {
                searchCount.textContent = 'No database';
                return;
            }
            
            // Open slider immediately to show progress
            const slider = document.getElementById('searchResultsSlider');
            const resultsList = document.getElementById('searchResultsList');
            const resultsTitle = document.getElementById('searchResultsTitle');
            const container = document.getElementById('diaryContentContainer');
            
            // Set up search state for stopping
            window.searchAborted = false;
            
            resultsTitle.textContent = 'Searching...';
            resultsList.innerHTML = `<div class="search-progress" id="searchProgress">
                <div class="search-progress-bar-container">
                    <div class="search-progress-bar" id="searchProgressBar" style="width: 0%"></div>
                </div>
                <div class="search-progress-text" id="searchProgressText">0 found</div>
                <button class="btn-stop-search" onclick="window.searchAborted = true; this.textContent = 'Stopping...'">Stop</button>
            </div>`;
            
            // Position slider to the right of diary-float
            positionSearchSlider();
            slider.classList.add('open');
            if (container) container.classList.add('slider-open');
            updateMapPaddingForSlider(true);
            
            // Store for navigation during search
            window.currentSearchMatches = matches;
            window.currentSearchQuery = query;
            
            const highlightRegex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
            
            // Get total count for progress (fast)
            let totalDays = 0;
            try {
                totalDays = await new Promise((resolve, reject) => {
                    const tx = db.transaction(['days'], 'readonly');
                    const store = tx.objectStore('days');
                    const req = store.count();
                    req.onsuccess = () => resolve(req.result || 0);
                    req.onerror = () => reject(req.error);
                });
            } catch (e) {
                totalDays = 1000; // Fallback estimate
            }
            
            let processedDays = 0;
            let lastRenderedCount = 0;
            let lastUIUpdate = Date.now();
            const UI_UPDATE_INTERVAL = 100; // ms between UI updates
            
            // Use cursor to iterate through days (single transaction, low memory)
            await new Promise((resolve, reject) => {
                const tx = db.transaction(['days'], 'readonly');
                const store = tx.objectStore('days');
                const req = store.openCursor(null, 'prev'); // Reverse chronological
                
                req.onsuccess = (event) => {
                    const cursor = event.target.result;
                    
                    // Check termination conditions
                    if (!cursor || matches.length >= MAX_RESULTS || window.searchAborted) {
                        resolve();
                        return;
                    }
                    
                    const dayRecord = cursor.value;
                    const dayKey = cursor.key;
                    processedDays++;
                    
                    // Process this day's data (synchronous - no await)
                    if (dayRecord?.data?.timelineItems) {
                        const monthKey = dayKey.substring(0, 7);
                        const data = dayRecord.data;
                        
                        for (const item of data.timelineItems) {
                            if (matches.length >= MAX_RESULTS) break;
                            
                            // Build location name
                            let locationName = item.displayName || item.customTitle || '';
                            
                            const placeId = item?.place?.placeId || item?.place?.id || item?.placeId || item?.placeUUID;
                            if (!locationName && placeId && placesById && placesById[String(placeId)]) {
                                locationName = placesById[String(placeId)];
                            }
                            
                            if (!locationName) {
                                locationName = item.place?.name || 
                                              item.place?.customTitle ||
                                              item.streetAddress ||
                                              (item.isVisit ? 'Visit' : (item.activityType || 'Activity'));
                            }

                            // Keep search labels consistent with diary rendering:
                            // trip without GPS samples and no manual override is a "Data Gap".
                            let activityType = item.activityType || '';
                            if (!item.isVisit) {
                                const hasNoGpsSamples = !Array.isArray(item.samples) || item.samples.length === 0;
                                if (hasNoGpsSamples && !item.manualActivityType) {
                                    locationName = 'Data Gap';
                                    activityType = '';
                                }
                            }
                            const searchText = `${locationName} ${activityType}`.toLowerCase();
                            
                            // Use indexOf for faster matching
                            if (searchText.indexOf(queryLower) !== -1) {
                                matches.push({
                                    monthKey,
                                    dayKey,
                                    time: item.startDate ? new Date(item.startDate).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' }) : '',
                                    type: item.isVisit ? 'visit' : 'activity',
                                    name: locationName,
                                    text: locationName,
                                    inNote: false,
                                    startTime: item.startDate,
                                    lat: item.center?.latitude || item.place?.center?.latitude,
                                    lng: item.center?.longitude || item.place?.center?.longitude
                                });
                            }
                            
                            // Search notes
                            const notes = item.notes;
                            if (notes && matches.length < MAX_RESULTS) {
                                let notesArray = [];
                                if (typeof notes === 'string' && notes.trim()) {
                                    notesArray = [{ body: notes, date: item.startDate }];
                                } else if (Array.isArray(notes)) {
                                    notesArray = notes;
                                } else if (typeof notes === 'object' && notes.body) {
                                    notesArray = [notes];
                                }
                                
                                for (const note of notesArray) {
                                    if (matches.length >= MAX_RESULTS) break;
                                    
                                    const noteBody = (typeof note === 'string') ? note : (note.body || note.text || '');
                                    if (noteBody && noteBody.toLowerCase().indexOf(queryLower) !== -1) {
                                        matches.push({
                                            monthKey,
                                            dayKey,
                                            time: (note.date || item.startDate) ? new Date(note.date || item.startDate).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' }) : '',
                                            type: 'note',
                                            name: locationName,
                                            text: noteBody,
                                            inNote: true,
                                            startTime: note.date || item.startDate,
                                            lat: item.center?.latitude || item.place?.center?.latitude,
                                            lng: item.center?.longitude || item.place?.center?.longitude
                                        });
                                    }
                                }
                            }
                        }
                    }
                    
                    // Update UI periodically (time-based, not count-based)
                    const now = Date.now();
                    if (now - lastUIUpdate > UI_UPDATE_INTERVAL) {
                        lastUIUpdate = now;
                        
                        const progressBar = document.getElementById('searchProgressBar');
                        const progressText = document.getElementById('searchProgressText');
                        if (progressBar && totalDays > 0) {
                            const pct = Math.round((processedDays / totalDays) * 100);
                            progressBar.style.width = Math.min(pct, 100) + '%';
                        }
                        if (progressText) {
                            progressText.textContent = `${matches.length} found`;
                        }
                        
                        // Render new matches
                        if (matches.length > lastRenderedCount) {
                            appendSearchResults(matches, lastRenderedCount, highlightRegex);
                            lastRenderedCount = matches.length;
                        }
                    }
                    
                    // Continue to next record
                    cursor.continue();
                };
                
                req.onerror = () => reject(req.error);
            });
            
            // Remove progress element
            const progressEl = document.getElementById('searchProgress');
            if (progressEl) progressEl.remove();

            // Sort matches in reverse chronological order (newest first)
            matches.sort((a, b) => b.dayKey.localeCompare(a.dayKey));

            // Clear and re-render all results in sorted order
            resultsList.innerHTML = '';
            appendSearchResults(matches, 0, highlightRegex);

            // Final status
            const wasAborted = window.searchAborted;
            window.searchAborted = false;

            if (matches.length === 0) {
                searchCount.textContent = 'No matches found';
                resultsTitle.textContent = 'No results';
                resultsList.replaceChildren();
                const empty = document.createElement('div');
                empty.className = 'search-results-empty';
                empty.textContent = `No matches found for "${query}"`;
                resultsList.appendChild(empty);
                return;
            }
            
            const isTruncated = matches.length >= MAX_RESULTS;
            if (wasAborted) {
                resultsTitle.textContent = `${matches.length} results (stopped)`;
                searchCount.textContent = `${matches.length} matches (stopped)`;
            } else if (isTruncated) {
                resultsTitle.textContent = `${MAX_RESULTS}+ results`;
                searchCount.textContent = `${MAX_RESULTS}+ matches - narrow your search`;
                // Add warning at top
                const warning = document.createElement('div');
                warning.className = 'search-results-warning';
                warning.textContent = `⚠️ Showing first ${MAX_RESULTS} results. Narrow your search.`;
                resultsList.insertBefore(warning, resultsList.firstChild);
            } else {
                resultsTitle.textContent = `${matches.length} results`;
                searchCount.textContent = `${matches.length} matches`;
            }
            
            // Show nav buttons
            const prevSearchBtn = document.getElementById('prevSearchBtn');
            const nextSearchBtn = document.getElementById('nextSearchBtn');
            if (prevSearchBtn) { prevSearchBtn.style.display = 'inline-block'; prevSearchBtn.disabled = false; }
            if (nextSearchBtn) { nextSearchBtn.style.display = 'inline-block'; nextSearchBtn.disabled = false; }
            
            updateMapPaddingForSlider(true);
            
            // Cache search query for reopening
            window.lastSearchQuery = query;
            
            // Make slider focusable for keyboard navigation
            const sliderEl = document.getElementById('searchResultsSlider');
            if (sliderEl) {
                sliderEl.tabIndex = 0;
                sliderEl.focus();
            }
        }

        // Tag search: #new, #updated, #event, #event <name>
        async function performTagSearch(query) {
            const tag = query.substring(1).trim().toLowerCase();
            const spaceIdx = tag.indexOf(' ');
            const tagName = spaceIdx > 0 ? tag.substring(0, spaceIdx) : tag;
            const tagArg = spaceIdx > 0 ? tag.substring(spaceIdx + 1).trim() : '';

            // Build lookup sets for O(1) matching
            const addedSet = new Set(importAddedDays);
            const updatedSet = new Set(importUpdatedDays);

            // Determine match function
            let matchDay;
            let tagLabel;
            if (tagName === 'new') {
                matchDay = (dayKey) => addedSet.has(dayKey) ? 'NEW' : null;
                tagLabel = 'NEW';
            } else if (tagName === 'updated') {
                matchDay = (dayKey) => updatedSet.has(dayKey) ? 'UPDATED' : null;
                tagLabel = 'UPDATED';
            } else if (tagName === 'event') {
                matchDay = (dayKey) => {
                    const evts = getEventsForDay(dayKey);
                    if (evts.length === 0) return null;
                    if (tagArg) {
                        const match = evts.find(e => e.name.toLowerCase().includes(tagArg));
                        return match ? match.name : null;
                    }
                    return evts.map(e => e.name).join(', ');
                };
                tagLabel = tagArg ? `EVENT: ${tagArg}` : 'EVENT';
            } else {
                searchCount.textContent = 'Unknown tag: #' + tagName;
                return;
            }

            const MAX_RESULTS = 100;
            const matches = [];

            // Open slider with progress
            const slider = document.getElementById('searchResultsSlider');
            const resultsList = document.getElementById('searchResultsList');
            const resultsTitle = document.getElementById('searchResultsTitle');
            const container = document.getElementById('diaryContentContainer');

            window.searchAborted = false;
            resultsTitle.textContent = `Searching #${tagName}...`;
            resultsList.innerHTML = `<div class="search-progress" id="searchProgress">
                <div class="search-progress-bar-container">
                    <div class="search-progress-bar" id="searchProgressBar" style="width: 0%"></div>
                </div>
                <div class="search-progress-text" id="searchProgressText">0 found</div>
                <button class="btn-stop-search" onclick="window.searchAborted = true; this.textContent = 'Stopping...'">Stop</button>
            </div>`;

            positionSearchSlider();
            slider.classList.add('open');
            if (container) container.classList.add('slider-open');
            updateMapPaddingForSlider(true);

            window.currentSearchMatches = matches;
            window.currentSearchQuery = query;
            window.lastSearchQuery = query;

            // Count days for progress
            let totalDays = 0;
            try {
                totalDays = await new Promise((resolve, reject) => {
                    const tx = db.transaction(['days'], 'readonly');
                    const req = tx.objectStore('days').count();
                    req.onsuccess = () => resolve(req.result || 0);
                    req.onerror = () => reject(req.error);
                });
            } catch (e) { totalDays = 1000; }

            let processedDays = 0;
            let lastRenderedCount = 0;
            let lastUIUpdate = Date.now();

            // Iterate days via cursor (reverse chronological)
            await new Promise((resolve) => {
                const tx = db.transaction(['days'], 'readonly');
                const req = tx.objectStore('days').openCursor(null, 'prev');

                req.onsuccess = (event) => {
                    const cursor = event.target.result;
                    if (!cursor || matches.length >= MAX_RESULTS || window.searchAborted) {
                        resolve();
                        return;
                    }

                    const dayKey = cursor.key;
                    processedDays++;

                    const label = matchDay(dayKey);
                    if (label) {
                        const monthKey = dayKey.substring(0, 7);
                        const date = new Date(dayKey + 'T00:00:00');
                        const dayTitle = date.toLocaleDateString('en-AU', {
                            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
                        });
                        matches.push({
                            monthKey,
                            dayKey,
                            time: '',
                            type: 'tag',
                            name: label,
                            text: dayTitle,
                            inNote: false,
                            startTime: dayKey + 'T00:00:00'
                        });
                    }

                    // Update UI periodically
                    const now = Date.now();
                    if (now - lastUIUpdate > 100) {
                        lastUIUpdate = now;
                        const bar = document.getElementById('searchProgressBar');
                        const txt = document.getElementById('searchProgressText');
                        if (bar && totalDays > 0) bar.style.width = Math.min(Math.round((processedDays / totalDays) * 100), 100) + '%';
                        if (txt) txt.textContent = `${matches.length} found`;
                        if (matches.length > lastRenderedCount) {
                            appendSearchResults(matches, lastRenderedCount, null);
                            lastRenderedCount = matches.length;
                        }
                    }

                    cursor.continue();
                };
                req.onerror = () => resolve();
            });

            // Final render
            if (matches.length > lastRenderedCount) {
                appendSearchResults(matches, lastRenderedCount, null);
            }

            // Remove progress bar
            const progress = document.getElementById('searchProgress');
            if (progress) progress.remove();

            resultsTitle.textContent = matches.length === 0 ? 'No results' :
                `${matches.length}${matches.length >= MAX_RESULTS ? '+' : ''} results`;

            if (matches.length === 0) {
                resultsList.textContent = '';
                const noResult = document.createElement('div');
                noResult.className = 'search-result-item';
                noResult.style.cssText = 'text-align:center;color:#888;';
                noResult.textContent = `No days with #${tagName} tag`;
                resultsList.appendChild(noResult);
            }

            searchCount.textContent = `${matches.length} ${tagLabel}`;
        }

        function buildHighlightedFragment(text, regex, highlightClass = '', tagName = 'mark') {
            const fragment = document.createDocumentFragment();
            const rawText = String(text ?? '');
            if (!(regex instanceof RegExp) || !rawText) {
                fragment.appendChild(document.createTextNode(rawText));
                return fragment;
            }

            const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
            const safeRegex = new RegExp(regex.source, flags);
            let lastIndex = 0;
            let match;

            while ((match = safeRegex.exec(rawText)) !== null) {
                const matchedText = match[0];
                if (!matchedText) {
                    safeRegex.lastIndex += 1;
                    continue;
                }

                if (match.index > lastIndex) {
                    fragment.appendChild(document.createTextNode(rawText.slice(lastIndex, match.index)));
                }

                const highlight = document.createElement(tagName);
                if (highlightClass) highlight.className = highlightClass;
                highlight.textContent = matchedText;
                fragment.appendChild(highlight);
                lastIndex = match.index + matchedText.length;
            }

            if (lastIndex < rawText.length) {
                fragment.appendChild(document.createTextNode(rawText.slice(lastIndex)));
            }

            return fragment;
        }
        
        // Append new search results to the list (for progressive rendering)
        function appendSearchResults(matches, startIndex, highlightRegex) {
            const resultsList = document.getElementById('searchResultsList');
            if (!resultsList) return;
            
            const query = window.currentSearchQuery || '';
            
            for (let i = startIndex; i < matches.length; i++) {
                const match = matches[i];
                const date = new Date(match.dayKey + 'T00:00:00');
                const dateStr = date.toLocaleDateString('en-AU', { 
                    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' 
                });
                
                let displayText = match.text;
                if (displayText.length > 80) {
                    const matchPos = displayText.toLowerCase().indexOf(query.toLowerCase());
                    if (matchPos > 30) {
                        displayText = '...' + displayText.substring(matchPos - 20);
                    }
                    if (displayText.length > 80) {
                        displayText = displayText.substring(0, 77) + '...';
                    }
                }
                const icon = match.type === 'tag' ? '🏷️' : match.type === 'note' ? '📝' : (match.type === 'visit' ? '📍' : '🚶');
                
                const div = document.createElement('div');
                div.className = 'search-result-item';
                div.dataset.index = i;
                div.addEventListener('click', () => navigateToSearchResultByIndex(i));

                const dateEl = document.createElement('div');
                dateEl.className = 'search-result-date';
                dateEl.textContent = dateStr;

                const timeEl = document.createElement('div');
                timeEl.className = 'search-result-time';
                timeEl.textContent = `${match.time} ${icon} ${match.name}`;

                const textEl = document.createElement('div');
                textEl.className = 'search-result-text';
                textEl.appendChild(buildHighlightedFragment(displayText, highlightRegex, '', 'mark'));

                div.appendChild(dateEl);
                div.appendChild(timeEl);
                div.appendChild(textEl);
                
                resultsList.appendChild(div);
            }
        }
        
        // Update slider content with search results (after search completes)
        function showSearchResultsContent(matches, query, isTruncated) {
            const resultsList = document.getElementById('searchResultsList');
            const resultsTitle = document.getElementById('searchResultsTitle');
            
            const MAX_RESULTS = 100;
            resultsTitle.textContent = isTruncated ? `${MAX_RESULTS}+ results` : `${matches.length} results`;
            
            const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');

            resultsList.replaceChildren();
            if (isTruncated) {
                const warning = document.createElement('div');
                warning.className = 'search-results-warning';
                warning.textContent = `⚠️ Showing first ${MAX_RESULTS} results. Narrow your search.`;
                resultsList.appendChild(warning);
            }

            appendSearchResults(matches, 0, regex);
            
            // Store for navigation
            window.currentSearchMatches = matches;
            window.currentSearchQuery = query;
            
            // Show nav buttons
            const prevSearchBtn = document.getElementById('prevSearchBtn');
            const nextSearchBtn = document.getElementById('nextSearchBtn');
            if (prevSearchBtn) { prevSearchBtn.style.display = 'inline-block'; prevSearchBtn.disabled = false; }
            if (nextSearchBtn) { nextSearchBtn.style.display = 'inline-block'; nextSearchBtn.disabled = false; }
            
            updateMapPaddingForSlider(true);
        }
        
        // Parse various date formats and return YYYY-MM-DD or null
        function parseDateQuery(query) {
            if (!query) return null;

            const trimmed = query.trim();
            if (!trimmed) return null;

            // Never auto-jump on a bare year fragment (prevents "20" -> 2020 while typing)
            if (/^\d{1,4}$/.test(trimmed)) return null;

            // Try various date patterns (supports 4-digit year, plus 2-digit year when the full date is present)
            const patterns = [
                // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (4 or 2 digit year)
                /^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2}|\d{4})$/,
                // YYYY-MM-DD or YYYY/MM/DD (4 digit year only)
                /^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/,
                // DD MMM YYYY/YY (e.g., 27 Sep 2025, 27-Sep-25)
                /^(\d{1,2})[\s\-]?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s\-]?(\d{2}|\d{4})$/i,
                // MMM DD YYYY/YY (e.g., Sep 27 25)
                /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s\-]?(\d{1,2})[\s,\-]+(\d{2}|\d{4})$/i
            ];

            const monthNames = {
                'jan': '01', 'feb': '02', 'mar': '03', 'apr': '04',
                'may': '05', 'jun': '06', 'jul': '07', 'aug': '08',
                'sep': '09', 'oct': '10', 'nov': '11', 'dec': '12'
            };

            const expandYear = (yyOrYyyy) => {
                const y = String(yyOrYyyy);
                if (y.length === 4) return y;

                // 2-digit year windowing:
                // - default to 20xx for near-future years
                // - otherwise 19xx (helps older history)
                const yy = parseInt(y, 10);
                if (!Number.isFinite(yy)) return null;

                const now = new Date();
                const currentYY = now.getFullYear() % 100;
                const cutoff = (currentYY + 5) % 100;

                // If within [0..cutoff] (wrapping handled by simple rule), treat as 20xx.
                // Practical: in 2026, 00..31 => 2000..2031, otherwise 1900..1999.
                if (yy <= cutoff) return String(2000 + yy);
                return String(1900 + yy);
            };

            // Pattern 1: DD/MM/YYYY or DD/MM/YY
            let match = trimmed.match(patterns[0]);
            if (match) {
                const day = match[1].padStart(2, '0');
                const month = match[2].padStart(2, '0');
                const year = expandYear(match[3]);
                if (!year) return null;
                return `${year}-${month}-${day}`;
            }

            // Pattern 2: YYYY-MM-DD
            match = trimmed.match(patterns[1]);
            if (match) {
                const year = match[1];
                const month = match[2].padStart(2, '0');
                const day = match[3].padStart(2, '0');
                return `${year}-${month}-${day}`;
            }

            // Pattern 3: DD MMM YYYY/YY
            match = trimmed.match(patterns[2]);
            if (match) {
                const day = match[1].padStart(2, '0');
                const month = monthNames[match[2].toLowerCase().substring(0, 3)];
                const year = expandYear(match[3]);
                if (!year) return null;
                return `${year}-${month}-${day}`;
            }

            // Pattern 4: MMM DD YYYY/YY
            match = trimmed.match(patterns[3]);
            if (match) {
                const month = monthNames[match[1].toLowerCase().substring(0, 3)];
                const day = match[2].padStart(2, '0');
                const year = expandYear(match[3]);
                if (!year) return null;
                return `${year}-${month}-${day}`;
            }

            return null;
        }
        
        // Navigate to a specific date
        async function navigateToDate(monthKey, dayKey) {
            // ALWAYS use loadAndDisplayMonth as the single pipeline for navigation
            // This ensures consistent behavior with Year/Month menu, keyboard nav, etc.
            await loadAndDisplayMonth(monthKey);
            
            // Find the day header and scroll to it, then show day map
            setTimeout(() => {
                const dayHeader = markdownContent.querySelector(`[data-day="${dayKey}"]`);
                if (dayHeader) {
                    const h2 = dayHeader.closest('h2');
                    if (h2) {
                        clearDayHighlights();
                        h2.classList.add('day-highlight');
                        h2.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        
                        // Update currentDayIndex for consistency
                        const allDays = getDaysInCurrentMonth();
                        currentDayIndex = allDays.indexOf(dayKey);
                        if (currentDayIndex === -1) currentDayIndex = 0;
                        
                        // Update currentLocationIndex to first entry of this day
                        const entries = getLocationsInCurrentMonth();
                        const firstEntryIndex = entries.findIndex(li => {
                            const locData = li.querySelector('.location-data');
                            return locData && locData.dataset.daykey === dayKey;
                        });
                        if (firstEntryIndex !== -1) {
                            currentLocationIndex = firstEntryIndex;
                        }
                        
                        // Show day map
                        showDayMap(dayKey, null, null);
                    }
                } else {
                    // Day not found in current view - may be filtered out
                    // Try resetting filter and refreshing
                    if (isNotesOnlyFilter()) {
                        resetDiaryFilter();
                        applyDiaryViewFilter('all');
                        // Try again after refresh
                        setTimeout(() => {
                            const dayHeader2 = markdownContent.querySelector(`[data-day="${dayKey}"]`);
                            if (dayHeader2) {
                                const h2 = dayHeader2.closest('h2');
                                if (h2) {
                                    clearDayHighlights();
                                    h2.classList.add('day-highlight');
                                    h2.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                    
                                    const allDays = getDaysInCurrentMonth();
                                    currentDayIndex = allDays.indexOf(dayKey);
                                    if (currentDayIndex === -1) currentDayIndex = 0;
                                    
                                    // Update currentLocationIndex to first entry of this day
                                    const entries = getLocationsInCurrentMonth();
                                    const firstEntryIndex = entries.findIndex(li => {
                                        const locData = li.querySelector('.location-data');
                                        return locData && locData.dataset.daykey === dayKey;
                                    });
                                    if (firstEntryIndex !== -1) {
                                        currentLocationIndex = firstEntryIndex;
                                    }
                                    
                                    showDayMap(dayKey, null, null);
                                }
                            }
                        }, 200);
                    }
                }
            }, 300); // Slightly longer delay to ensure diary is rendered
        }
        
        // Close search results slider
        function closeSearchResults() {
            const slider = document.getElementById('searchResultsSlider');
            const container = document.getElementById('diaryContentContainer');
            
            if (slider) slider.classList.remove('open');
            if (container) container.classList.remove('slider-open');
            
            // Clear active state
            document.querySelectorAll('.search-result-item.active').forEach(el => el.classList.remove('active'));
            
            // Update map padding and recenter
            updateMapPaddingForSlider(false);
        }
        
        // Position slider to the right of diary-float
        function positionSearchSlider() {
            const slider = document.getElementById('searchResultsSlider');
            const diaryFloat = document.querySelector('.diary-float');
            const modalHeader = document.querySelector('.modal-header');
            
            if (!slider || !diaryFloat) return;
            
            const diaryRect = diaryFloat.getBoundingClientRect();
            const headerBottom = modalHeader ? modalHeader.getBoundingClientRect().bottom + 15 : 0; // +15 margin
            
            // Ensure slider doesn't overlap modal header
            const sliderTop = Math.max(diaryRect.top, headerBottom);
            
            // Position slider slightly under diary (20px overlap) to hide corner gap
            // Since slider has lower z-index, diary's rounded corner covers the overlap
            slider.style.left = (diaryRect.right - 20) + 'px';
            slider.style.top = sliderTop + 'px';
            slider.style.bottom = (window.innerHeight - diaryRect.bottom) + 'px';
            slider.style.height = 'auto'; // Let top/bottom control height
        }
        
        // Reposition slider and update margins when window resizes
        window.addEventListener('resize', () => {
            const slider = document.getElementById('searchResultsSlider');
            if (slider && slider.classList.contains('open')) {
                positionSearchSlider();
            }

            // Also reposition event slider
            const eventSlider = document.getElementById('eventSlider');
            if (eventSlider && eventSlider.classList.contains('open')) {
                positionEventSlider();
            }

            // Also reposition photo slider
            if (photoSliderOpen) {
                positionPhotoSlider();
            }

            // Reposition replay controller if visible
            const replayControllerEl = document.getElementById('replayController');
            if (replayControllerEl && replayControllerEl.style.display === 'flex') {
                if (window.positionReplayController) window.positionReplayController();
            }

            // Update NavigationController margins on resize
            const diaryFloat = document.querySelector('.diary-float');
            const statsFloat = document.getElementById('statsFloat');
            if (diaryFloat && diaryFloat.style.display !== 'none') {
                const diaryWidth = diaryFloat.offsetWidth || 0;
                const statsWidth = (statsFloat && statsFloat.style.display !== 'none') ? (statsFloat.offsetWidth || 0) : 0;
                const sliderWidth = (slider && slider.classList.contains('open')) ? 280 : 0;
                NavigationController.updateViewportMargins({
                    left: diaryWidth,
                    right: statsWidth,
                    sliderLeft: sliderWidth
                }, { delay: 100 });
            }
        });


        // Handle hash-based navigation from analysis page (e.g. #nav=2024-01-15)
        // This is triggered by window.open from a user gesture, which brings this tab to front
        function handleNavHash() {
            const hash = location.hash;
            if (hash.startsWith('#nav=')) {
                const date = hash.substring(5); // YYYY-MM-DD
                if (date.length === 10) {
                    const monthKey = date.substring(0, 7);
                    navigateToDate(monthKey, date);
                }
                history.replaceState(null, '', location.pathname + location.search);
            } else if (hash === '#_focus') {
                history.replaceState(null, '', location.pathname + location.search);
            }
        }
        window.addEventListener('hashchange', handleNavHash);
        // Also check on load (in case window.open navigated here with a hash)
        if (location.hash.startsWith('#nav=')) handleNavHash();

        // Listen for navigation messages from analysis page via BroadcastChannel
        // This allows communication between independent browser windows/tabs
        const navChannel = new BroadcastChannel('arc-diary-nav');
        
        // State for location view mode
        let locationViewMode = false;
        // Expose for keyboard handler
        window.isLocationViewMode = () => locationViewMode;
        let savedDiaryState = null;
        
        navChannel.onmessage = async (event) => {
            if (event.data?.type === 'navigateToDate' && event.data?.date) {
                const date = event.data.date; // YYYY-MM-DD format
                const monthKey = date.substring(0, 7); // YYYY-MM
                
                // Send acknowledgment with base URL so analysis page can focus this window
                navChannel.postMessage({ type: 'navigateAck', date: date, href: location.href.split('#')[0] });

                await navigateToDate(monthKey, date);
                window.focus(); // Bring diary window to front
            } else if (event.data?.type === 'navigateToMonth' && event.data?.month) {
                const monthKey = event.data.month; // YYYY-MM format
                
                // Send acknowledgment back
                navChannel.postMessage({ type: 'navigateMonthAck', month: monthKey });
                
                await navigateToMonth(monthKey);
                window.focus(); // Bring diary window to front
            } else if (event.data?.type === 'showLocations' && event.data?.locations) {
                // Enter location view mode
                enterLocationViewMode(event.data.locations);
                window.focus(); // Bring diary window to front
            }
        };
        
        // Enter location view mode - shows selected locations on main map
        let locationViewLocations = null; // Store for interactions
        let locationMarkers = []; // Track location markers for interactions
        
        // Calculate distance between two coordinates in meters
        function haversineDistance(lat1, lng1, lat2, lng2) {
            const R = 6371000; // Earth's radius in meters
            const dLat = (lat2 - lat1) * Math.PI / 180;
            const dLng = (lng2 - lng1) * Math.PI / 180;
            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                      Math.sin(dLng / 2) * Math.sin(dLng / 2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            return R * c;
        }
        
        // Merge nearby locations (within 150m) into single locations
        function mergeNearbyLocations(locations) {
            const MERGE_THRESHOLD_M = 150;
            const locArray = Object.entries(locations);
            const merged = {};
            const used = new Set();
            
            for (let i = 0; i < locArray.length; i++) {
                if (used.has(i)) continue;
                
                const [locId, loc] = locArray[i];
                const cluster = [{ locId, loc }];
                used.add(i);
                
                // Find nearby locations
                for (let j = i + 1; j < locArray.length; j++) {
                    if (used.has(j)) continue;
                    
                    const [otherId, other] = locArray[j];
                    const dist = haversineDistance(loc.lat, loc.lng, other.lat, other.lng);
                    
                    if (dist <= MERGE_THRESHOLD_M) {
                        cluster.push({ locId: otherId, loc: other });
                        used.add(j);
                    }
                }
                
                if (cluster.length === 1) {
                    // No merge needed
                    merged[locId] = loc;
                } else {
                    // Merge cluster - combine visits from nearby locations
                    const allVisits = [];
                    const names = new Set();
                    let totalLat = 0, totalLng = 0;
                    
                    for (const { loc: l } of cluster) {
                        allVisits.push(...l.visits);
                        names.add(l.name.split(',')[0].trim()); // Base name without suburb
                        totalLat += l.lat;
                        totalLng += l.lng;
                    }
                    
                    // Sort visits by date descending (keep all visits, don't merge same-day)
                    allVisits.sort((a, b) => b.dayKey.localeCompare(a.dayKey));
                    
                    // Use centroid
                    const avgLat = totalLat / cluster.length;
                    const avgLng = totalLng / cluster.length;
                    
                    // Create merged location with first location's ID
                    const mergedName = Array.from(names)[0]; // Use first name (they should be same)
                    merged[locId] = {
                        name: mergedName,
                        lat: avgLat,
                        lng: avgLng,
                        visits: allVisits
                    };
                }
            }
            
            return merged;
        }
        
        function enterLocationViewMode(locations) {
            
            // Merge nearby locations before displaying
            const mergedLocations = mergeNearbyLocations(locations);
            
            // Store for interactions
            locationViewLocations = mergedLocations;
            
            // Save current state
            savedDiaryState = {
                monthKey: currentMonth,
                dayIndex: currentDayIndex,
                scrollTop: markdownContent?.scrollTop || 0,
                diaryTitle: document.getElementById('diaryTitle')?.textContent || '',
                diaryBuild: document.getElementById('diaryBuild')?.textContent || ''
            };
            
            locationViewMode = true;
            
            // Hide navigation and controls
            document.querySelector('.modal-controls')?.classList.add('location-view-hidden');
            document.getElementById('diaryNavGroup')?.classList.add('location-view-hidden');
            document.querySelector('.diary-search')?.classList.add('location-view-hidden');
            document.querySelector('.diary-checkboxes')?.classList.add('location-view-hidden');
            document.getElementById('statsFloat')?.classList.add('location-view-hidden');
            
            // Update viewport margins since stats panel is hidden
            NavigationController.updateViewportMargins({ right: 0 }, { delay: 0 });
            
            // Hide map controls that don't apply to location view (keep measure tool)
            document.getElementById('mapFilterBtn')?.classList.add('location-view-hidden');
            document.getElementById('animationBtn')?.classList.add('location-view-hidden');
            document.getElementById('transparencyBtn')?.classList.add('location-view-hidden');
            document.getElementById('mapSaveBtn')?.classList.add('location-view-hidden');
            // measureBtn stays visible for distance measurement
            
            // Update title to "Location View"
            const diaryTitle = document.getElementById('diaryTitle');
            if (diaryTitle) diaryTitle.textContent = 'Location View';
            
            const diaryBuild = document.getElementById('diaryBuild');
            if (diaryBuild) diaryBuild.textContent = '';
            
            // Add back button next to Print/Download (in diary-actions)
            const diaryActions = document.querySelector('.diary-actions');
            if (diaryActions && !document.getElementById('backToDiaryBtn')) {
                const backBtn = document.createElement('button');
                backBtn.id = 'backToDiaryBtn';
                backBtn.className = 'btn-diary-action btn-back-to-diary';
                backBtn.textContent = 'Back to Diary';
                backBtn.onclick = exitLocationViewMode;
                diaryActions.insertBefore(backBtn, diaryActions.firstChild);
            }
            
            // Generate location-focused content with subtitle header
            const markdown = generateLocationMarkdown(mergedLocations);
            if (markdownContent) {
                markdownContent.innerHTML = sanitizeHtml(markdown);
                markdownContent.scrollTop = 0;

                // Attach delegated click handlers for location panel elements
                // (DOMPurify strips inline onclick handlers, so we use data-attributes + delegation)
                if (!markdownContent._locationDelegateAttached) {
                    markdownContent._locationDelegateAttached = true;
                    markdownContent.addEventListener('click', function(e) {
                        const locName = e.target.closest('.location-name[data-loc-id]');
                        if (locName) {
                            showSingleLocation(locName.dataset.locId);
                            return;
                        }
                        const visitEl = e.target.closest('.location-visit[data-loc-id]');
                        if (visitEl) {
                            navigateToVisitDate(
                                visitEl.dataset.date,
                                parseFloat(visitEl.dataset.lat),
                                parseFloat(visitEl.dataset.lng),
                                visitEl.dataset.location
                            );
                            return;
                        }
                        const toggle = e.target.closest('.location-toggle');
                        if (toggle) {
                            toggleLocationVisits(toggle, e);
                            return;
                        }
                        const header = e.target.closest('.location-view-header');
                        if (header) {
                            showAllLocations();
                            return;
                        }
                    });
                }
            }
            
            // Clear existing map layers and show location markers
            showLocationMarkers(mergedLocations);
            
            // Geocode locations that don't have suburbs
            geocodeLocationsWithoutSuburbs(mergedLocations);
        }
        
        // Geocode locations that don't have suburbs and update display
        async function geocodeLocationsWithoutSuburbs(locations) {
            const GEOCODE_CACHE_KEY = 'arc_geocode_cache';
            
            // Get geocode cache
            let geocodeCache = {};
            try {
                geocodeCache = JSON.parse(localStorage.getItem(GEOCODE_CACHE_KEY) || '{}');
            } catch { }
            
            // Find locations needing geocoding (no comma in name = no suburb)
            const needsGeocoding = [];
            for (const [locId, loc] of Object.entries(locations)) {
                if (loc.lat && loc.lng && !loc.name.includes(',')) {
                    const cacheKey = `${loc.lat.toFixed(4)},${loc.lng.toFixed(4)}`;
                    const cachedSuburb = geocodeCache[cacheKey];
                    if (cachedSuburb) {
                        // Use cached value immediately
                        if (!loc.name.includes(cachedSuburb)) {
                            loc.name = `${loc.name}, ${cachedSuburb}`;
                            updateLocationNameInDOM(locId, loc.name);
                        }
                    } else {
                        needsGeocoding.push({ locId, loc, cacheKey });
                    }
                }
            }
            
            if (needsGeocoding.length === 0) return;
            
            // Check Mapbox token
            const mapboxToken = localStorage.getItem('mapbox_token');
            
            if (mapboxToken) {
                // Mapbox - can run in parallel (no rate limit)
                const promises = needsGeocoding.map(async ({ locId, loc, cacheKey }) => {
                    try {
                        const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${loc.lng},${loc.lat}.json?types=locality,neighborhood,place&limit=1&access_token=${mapboxToken}`;
                        const res = await fetch(url);
                        const data = await res.json();
                        if (data.features && data.features.length > 0) {
                            const feature = data.features[0];
                            let suburb = feature.text || '';
                            
                            // Check context for more specific locality
                            if (feature.context) {
                                for (const ctx of feature.context) {
                                    if (ctx.id?.startsWith('locality.') || ctx.id?.startsWith('neighborhood.')) {
                                        suburb = ctx.text;
                                        break;
                                    }
                                }
                            }
                            
                            // Only take first part if contains comma
                            if (suburb && suburb.includes(',')) {
                                suburb = suburb.split(',')[0].trim();
                            }
                            if (suburb) {
                                geocodeCache[cacheKey] = suburb;
                                if (!loc.name.includes(suburb)) {
                                    loc.name = `${loc.name}, ${suburb}`;
                                    updateLocationNameInDOM(locId, loc.name);
                                }
                            }
                        }
                    } catch (err) {
                        console.warn('Mapbox geocoding failed:', err);
                    }
                });
                
                await Promise.all(promises);
            } else {
                // Nominatim - must be sequential with rate limiting
                for (const { locId, loc, cacheKey } of needsGeocoding) {
                    try {
                        await new Promise(r => setTimeout(r, 1100));
                        const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${loc.lat}&lon=${loc.lng}&zoom=14`;
                        const res = await fetch(url, {
                            headers: { 'User-Agent': 'ArcTimelineDiaryReader/1.0' }
                        });
                        const data = await res.json();
                        const suburb = data.address?.suburb || data.address?.town || 
                                       data.address?.city || data.address?.village || null;
                        
                        if (suburb) {
                            geocodeCache[cacheKey] = suburb;
                            if (!loc.name.includes(suburb)) {
                                loc.name = `${loc.name}, ${suburb}`;
                                updateLocationNameInDOM(locId, loc.name);
                            }
                        }
                    } catch (err) {
                        console.warn('Nominatim geocoding failed:', err);
                    }
                }
            }
            
            // Save cache
            try {
                localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify(geocodeCache));
            } catch { }
        }
        
        // Update a location name in the DOM after geocoding
        function updateLocationNameInDOM(locId, newName) {
            const escapedLocId = CSS.escape(locId);
            
            // Update location header
            const section = document.querySelector(`.location-section[data-loc-id="${escapedLocId}"]`);
            if (section) {
                const nameEl = section.querySelector('.location-name');
                if (nameEl) nameEl.textContent = newName;
            }
            
            // Update subtitle header
            const titleEl = document.querySelector('.location-view-title');
            const othersEl = document.querySelector('.location-view-others');
            
            if (locationViewLocations) {
                const names = Object.values(locationViewLocations).map(l => l.name);
                if (titleEl && names[0]) titleEl.textContent = names[0];
                if (othersEl && names.length > 1) othersEl.textContent = names.slice(1).join(', ');
            }
            
            // Update marker tooltip
            const marker = locationMarkers.find(m => m._locId === locId);
            if (marker) {
                const loc = locationViewLocations[locId];
                if (loc) {
                    const visitCount = loc.visits.length;
                    marker.setTooltipContent(`${newName}<br>${visitCount} visit${visitCount !== 1 ? 's' : ''}`);
                }
            }
        }
        
        // Exit location view mode - restore diary state
        function exitLocationViewMode() {
            if (!locationViewMode || !savedDiaryState) return;
            
            locationViewMode = false;
            locationViewLocations = null;
            
            // Clear location view markers
            locationMarkers.forEach(m => map.removeLayer(m));
            locationMarkers = [];
            
            // Remove back button
            document.getElementById('backToDiaryBtn')?.remove();
            
            // Show hidden elements
            document.querySelector('.modal-controls')?.classList.remove('location-view-hidden');
            document.getElementById('diaryNavGroup')?.classList.remove('location-view-hidden');
            document.querySelector('.diary-search')?.classList.remove('location-view-hidden');
            document.querySelector('.diary-checkboxes')?.classList.remove('location-view-hidden');
            document.getElementById('statsFloat')?.classList.remove('location-view-hidden');
            
            // Restore viewport margins for stats panel
            const statsFloatEl = document.getElementById('statsFloat');
            const statsWidth = (statsFloatEl && statsFloatEl.style.display !== 'none') ? (statsFloatEl.offsetWidth || 0) : 0;
            NavigationController.updateViewportMargins({ right: statsWidth }, { delay: 0 });
            
            // Restore map controls (measureBtn was never hidden)
            document.getElementById('mapFilterBtn')?.classList.remove('location-view-hidden');
            document.getElementById('animationBtn')?.classList.remove('location-view-hidden');
            document.getElementById('transparencyBtn')?.classList.remove('location-view-hidden');
            document.getElementById('mapSaveBtn')?.classList.remove('location-view-hidden');
            
            // Restore title
            const diaryTitle = document.getElementById('diaryTitle');
            if (diaryTitle) diaryTitle.textContent = savedDiaryState.diaryTitle;
            
            const diaryBuild = document.getElementById('diaryBuild');
            if (diaryBuild) diaryBuild.textContent = savedDiaryState.diaryBuild;
            
            // Restore diary content
            if (savedDiaryState.monthKey && generatedDiaries[savedDiaryState.monthKey]) {
                // Capture values before async operation (savedDiaryState will be nulled)
                const restoreMonthKey = savedDiaryState.monthKey;
                const restoreDayIndex = savedDiaryState.dayIndex;
                const restoreScrollTop = savedDiaryState.scrollTop;
                
                loadAndDisplayMonth(restoreMonthKey).then(() => {
                    // Restore day selection
                    if (restoreDayIndex >= 0) {
                        currentDayIndex = restoreDayIndex;
                        highlightDay(currentDayIndex);
                    }
                    // Restore scroll position
                    if (markdownContent) {
                        markdownContent.scrollTop = restoreScrollTop;
                    }
                });
            }
            
            savedDiaryState = null;
        }
        
        // Navigate to a specific date from location view (exits location view)
        window.navigateToVisitDate = async function(dayKey, lat, lng, locationName) {
            // Exit location view mode first
            locationViewMode = false;
            locationViewLocations = null;
            
            // Clear location view markers
            locationMarkers.forEach(m => map.removeLayer(m));
            locationMarkers = [];
            
            // Remove back button
            document.getElementById('backToDiaryBtn')?.remove();
            
            // Show hidden elements
            document.querySelector('.modal-controls')?.classList.remove('location-view-hidden');
            document.getElementById('diaryNavGroup')?.classList.remove('location-view-hidden');
            document.querySelector('.diary-search')?.classList.remove('location-view-hidden');
            document.querySelector('.diary-checkboxes')?.classList.remove('location-view-hidden');
            document.getElementById('statsFloat')?.classList.remove('location-view-hidden');
            
            // Restore viewport margins for stats panel
            const statsFloatEl = document.getElementById('statsFloat');
            const statsWidthRestore = (statsFloatEl && statsFloatEl.style.display !== 'none') ? (statsFloatEl.offsetWidth || 0) : 0;
            NavigationController.updateViewportMargins({ right: statsWidthRestore }, { delay: 0 });
            
            // Restore map controls (measureBtn was never hidden)
            document.getElementById('mapFilterBtn')?.classList.remove('location-view-hidden');
            document.getElementById('animationBtn')?.classList.remove('location-view-hidden');
            document.getElementById('transparencyBtn')?.classList.remove('location-view-hidden');
            document.getElementById('mapSaveBtn')?.classList.remove('location-view-hidden');
            
            // Restore title format
            const diaryBuild = document.getElementById('diaryBuild');
            if (diaryBuild && savedDiaryState) {
                diaryBuild.textContent = savedDiaryState.diaryBuild;
            }
            
            savedDiaryState = null;
            
            // Navigate to the date first
            const monthKey = dayKey.substring(0, 7);
            await navigateToDate(monthKey, dayKey);
            
            // Then select the specific location entry if coordinates provided
            if (lat && lng) {
                setTimeout(() => {
                    NavigationController.selectEntryFromMap(lat, lng, dayKey);
                }, 100);
            }
        };
        
        // Zoom to a specific location on the map (stays in location view)
        window.zoomToLocation = function(locId) {
            if (!locationViewLocations || !locationViewLocations[locId]) {
                console.warn('zoomToLocation: location not found', locId);
                return;
            }
            
            const loc = locationViewLocations[locId];
            if (!loc.lat || !loc.lng) {
                console.warn('zoomToLocation: no coordinates', locId);
                return;
            }
            
            // Use NavigationController to zoom to location (respects viewport margins)
            NavigationController.panToLocation(loc.lat, loc.lng, 16, true);
            
            // Highlight this location section in the list (also sets start location for measure tool)
            highlightLocationSection(locId);
        };
        
        // Show only one location on map
        window.showSingleLocation = function(locId) {
            if (!locationViewLocations || !locationViewLocations[locId]) {
                console.warn('showSingleLocation: location not found', locId);
                return;
            }
            
            // Show just this location
            const singleLoc = { [locId]: locationViewLocations[locId] };
            showLocationMarkers(singleLoc, true);
            
            // Highlight this section (also sets start location for measure tool)
            highlightLocationSection(locId);
        };
        
        // Show all locations on map
        window.showAllLocations = function() {
            if (!locationViewLocations) return;
            showLocationMarkers(locationViewLocations, false);
            
            // Clear highlights
            document.querySelectorAll('.location-section.highlighted').forEach(el => {
                el.classList.remove('highlighted');
            });
        };
        
        // Toggle visibility of location visits list
        window.toggleLocationVisits = function(toggleEl, event) {
            event.stopPropagation();
            const section = toggleEl.closest('.location-section');
            if (!section) return;
            
            const visitsList = section.querySelector('.location-visits');
            if (!visitsList) return;
            
            const isCollapsed = visitsList.classList.contains('collapsed');
            if (isCollapsed) {
                visitsList.classList.remove('collapsed');
                toggleEl.classList.add('expanded');
            } else {
                visitsList.classList.add('collapsed');
                toggleEl.classList.remove('expanded');
            }
        };
        
        // Navigate between locations in the list
        window.navigateLocationList = function(direction) {
            const sections = Array.from(document.querySelectorAll('.location-section'));
            if (sections.length === 0) return;
            
            // Find currently highlighted section
            const currentIndex = sections.findIndex(s => s.classList.contains('highlighted'));
            
            let newIndex;
            if (direction === 'first') {
                newIndex = 0;
            } else if (direction === 'last') {
                newIndex = sections.length - 1;
            } else if (currentIndex === -1) {
                // No current selection - start from first or last based on direction
                newIndex = direction > 0 ? 0 : sections.length - 1;
            } else {
                newIndex = currentIndex + direction;
                // Clamp to valid range
                newIndex = Math.max(0, Math.min(sections.length - 1, newIndex));
            }
            
            const targetSection = sections[newIndex];
            if (!targetSection) return;
            
            // Get locId and highlight
            const locId = targetSection.dataset.locId;
            if (locId) {
                highlightLocationSection(locId);
                
                // Scroll section into view
                targetSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                
                // Also pan map to this location
                const lat = parseFloat(targetSection.dataset.lat);
                const lng = parseFloat(targetSection.dataset.lng);
                if (!isNaN(lat) && !isNaN(lng)) {
                    NavigationController.panToLocation(lat, lng, 16, true);
                }
            }
        };
        
        // Toggle visits for the currently highlighted location
        window.toggleCurrentLocationVisits = function() {
            const highlighted = document.querySelector('.location-section.highlighted');
            if (!highlighted) return;
            
            const toggle = highlighted.querySelector('.location-toggle');
            if (toggle) {
                toggleLocationVisits(toggle, { stopPropagation: () => {} });
            }
        };
        
        // Highlight a location section in the list and focus diary
        function highlightLocationSection(locId) {
            // Focus the diary panel using exposed function
            if (typeof window.focusDiary === 'function') {
                window.focusDiary();
            }
            
            // Clear existing highlights
            document.querySelectorAll('.location-section.highlighted').forEach(el => {
                el.classList.remove('highlighted');
            });
            
            // Add highlight to matching section (use CSS.escape for special characters in locId)
            const escapedLocId = CSS.escape(locId);
            const section = document.querySelector(`.location-section[data-loc-id="${escapedLocId}"]`);
            if (section) {
                section.classList.add('highlighted');
                section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }
        
        // Highlight a visit row
        function highlightVisitRow(locId, dayKey) {
            // Clear existing highlights
            document.querySelectorAll('.location-visit.highlighted').forEach(el => {
                el.classList.remove('highlighted');
            });
            
            // Add highlight to matching visit (use CSS.escape for special characters)
            const escapedLocId = CSS.escape(locId);
            const visit = document.querySelector(`.location-visit[data-loc-id="${escapedLocId}"][data-date="${dayKey}"]`);
            if (visit) {
                visit.classList.add('highlighted');
                visit.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }
        
        // Generate markdown for location visits
        function generateLocationMarkdown(locations) {
            // Build subtitle header: first location large, rest smaller
            const locationNames = Object.values(locations).map(l => escapeHtml(l.name));
            const firstLocation = locationNames[0] || '';
            const otherLocations = locationNames.slice(1);

            let subtitleHtml;
            if (otherLocations.length === 0) {
                subtitleHtml = `<div class="location-view-title">${firstLocation}</div>`;
            } else {
                const othersText = otherLocations.join(', ');
                subtitleHtml = `
                    <div class="location-view-title">${firstLocation}</div>
                    <div class="location-view-others">${othersText}</div>
                `;
            }

            let html = `<div class="location-view-header" title="Click to show all locations">
                ${subtitleHtml}
            </div>`;
            
            for (const [locId, loc] of Object.entries(locations)) {
                const visitCount = loc.visits.length;
                const totalDuration = loc.visits.reduce((sum, v) => sum + (v.duration || 0), 0);
                
                // Escape locId and name for safe HTML attribute injection
                const safeLocId = escapeHtml(locId);
                const safeName = escapeHtml(loc.name || '');

                // Start collapsed if more than 5 visits
                const startCollapsed = visitCount > 5;
                const collapsedClass = startCollapsed ? 'collapsed' : '';
                const chevronClass = startCollapsed ? '' : 'expanded';

                html += `<div class="location-section" data-loc-id="${safeLocId}" data-lat="${loc.lat}" data-lng="${loc.lng}">`;
                html += `<div class="location-header">`;
                html += `<h2 class="location-name" data-loc-id="${safeLocId}" title="Click to show only this location">${safeName}</h2>`;
                html += `</div>`;
                html += `<div class="location-summary">`;
                html += `<span class="location-toggle ${chevronClass}" title="Click to expand/collapse visits">▶</span>`;
                html += `<span class="location-stats">${visitCount} visit${visitCount !== 1 ? 's' : ''} • ${formatDurationCompact(totalDuration)} total</span>`;
                html += `</div>`;
                html += `<div class="location-visits ${collapsedClass}">`;

                for (const visit of loc.visits) {
                    const date = new Date(visit.dayKey + 'T00:00:00');
                    const dateStr = date.toLocaleDateString('en-US', {
                        weekday: 'short',
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric'
                    });
                    const timeStr = visit.firstVisit || '';
                    const durationStr = visit.duration ? formatDurationCompact(visit.duration) : '';

                    html += `<div class="location-visit" data-loc-id="${safeLocId}" data-date="${visit.dayKey}" data-lat="${loc.lat}" data-lng="${loc.lng}" data-location="${safeName}" title="Click to view in diary">`;
                    html += `<span class="visit-date">${dateStr}</span>`;
                    if (timeStr) html += `<span class="visit-time">${timeStr}</span>`;
                    if (durationStr) html += `<span class="visit-duration">${durationStr}</span>`;
                    html += `</div>`;
                }
                
                html += `</div></div>`;
            }
            
            return html;
        }
        
        // Format duration compactly
        function formatDurationCompact(seconds) {
            if (!seconds || seconds < 0) return '';
            const hrs = Math.floor(seconds / 3600);
            const mins = Math.round((seconds % 3600) / 60);
            if (hrs === 0) return `${mins}m`;
            if (mins === 0) return `${hrs}h`;
            return `${hrs}h ${mins}m`;
        }
        
        // Show location markers on map
        function showLocationMarkers(locations, isSingleLocation = false) {
            // Clear existing route layers and markers
            clearMapLayers();
            locationMarkers.forEach(m => map.removeLayer(m));
            locationMarkers = [];
            
            const coords = [];
            
            for (const [locId, loc] of Object.entries(locations)) {
                if (!loc.lat || !loc.lng) continue;
                
                coords.push([loc.lat, loc.lng]);
                
                // Create marker
                const marker = L.circleMarker([loc.lat, loc.lng], {
                    radius: 10,
                    fillColor: '#ff3b30',
                    color: '#fff',
                    weight: 2,
                    fillOpacity: 0.9
                }).addTo(map);
                
                // Store locId on marker for reference
                marker._locId = locId;
                locationMarkers.push(marker);
                
                // Add tooltip with name and visit count
                const visitCount = loc.visits.length;
                marker.bindTooltip(`${loc.name}<br>${visitCount} visit${visitCount !== 1 ? 's' : ''}`, {
                    permanent: false,
                    className: 'location-tooltip'
                });
                
                // Click to highlight location in diary list and focus diary
                marker.on('click', (e) => {
                    // Stop the event from propagating
                    L.DomEvent.stopPropagation(e);
                    L.DomEvent.preventDefault(e);
                    
                    // Highlight the location section
                    highlightLocationSection(locId);
                    
                    // Focus diary after a brief delay to override map container's mousedown handler
                    // The mousedown fires before click, so by now the diary might be unfocused
                    setTimeout(() => {
                        if (typeof window.focusDiary === 'function') {
                            window.focusDiary();
                        }
                    }, 0);
                });
            }
            
            // Fit bounds to show all markers using proper padding
            if (coords.length > 0) {
                if (isSingleLocation && coords.length === 1) {
                    // Single location - use NavigationController to center properly
                    NavigationController.panToLocation(coords[0][0], coords[0][1], 16, true);
                } else {
                    // Multiple locations - fit bounds with diary padding
                    const padding = getMapPadding();
                    const bounds = L.latLngBounds(coords);
                    map.fitBounds(bounds, {
                        paddingTopLeft: padding.paddingTopLeft,
                        paddingBottomRight: padding.paddingBottomRight
                    });
                }
            }
        }
        
        // Navigate to a month and show all routes (month map view)
        async function navigateToMonth(monthKey) {
            // Load the month
            await loadAndDisplayMonth(monthKey);
            
            // Clear any day highlights and show month map
            setTimeout(() => {
                currentDayIndex = -1;
                clearDayHighlights();
                showMonthMap();
                
                // Scroll to top to show month title
                markdownContent.scrollTop = 0;
                
                // Show month stats if available
                if (generatedDiaries[monthKey]?.monthData) {
                    const monthStats = calculateMonthlyActivityStats(generatedDiaries[monthKey].monthData);
                    if (monthStats && Object.keys(monthStats).length > 0) {
                        const [year, month] = monthKey.split('-');
                        const monthName = new Date(year, month - 1).toLocaleString('en-US', { month: 'long' });
                        showStatsPanel(monthStats, `${monthName} ${year}`);
                    }
                }
            }, 100);
        }
        
        // Update map padding when slider opens/closes
        function updateMapPaddingForSlider(sliderOpen) {
            const oldSliderWidth = NavigationController.margins?.sliderLeft || 0;
            let newSliderWidth = 0;
            if (sliderOpen) {
                const slider = document.getElementById('photoSlider');
                newSliderWidth = slider ? Math.max(slider.offsetWidth - 20, 0) : 280;
            }
            const delta = newSliderWidth - oldSliderWidth;
            
            // Update the margin tracking
            NavigationController.updateViewportMargins(
                { sliderLeft: newSliderWidth },
                { noRefit: true }  // Don't do automatic refit
            );
            
            // Pan map horizontally by half the delta (to keep target centered)
            // Only horizontal adjustment - don't touch vertical
            if (map && delta !== 0) {
                const center = map.getCenter();
                const zoom = map.getZoom();
                const centerPoint = map.project(center, zoom);
                // Shift by delta/2 to keep the visible center stable
                const newCenterPoint = L.point(centerPoint.x - delta / 2, centerPoint.y);
                const newCenter = map.unproject(newCenterPoint, zoom);
                
                setTimeout(() => {
                    map.panTo(newCenter, { animate: true, duration: 0.3 });
                }, sliderOpen ? 50 : 0);  // Small delay when opening to let CSS transition start
            }
        }
        
        // Navigate to search result by index (called from slider)
        async function navigateToSearchResultByIndex(index) {
            if (!window.currentSearchMatches || index < 0 || index >= window.currentSearchMatches.length) return;
            
            // Update active state in slider
            document.querySelectorAll('.search-result-item.active').forEach(el => el.classList.remove('active'));
            const item = document.querySelector(`.search-result-item[data-index="${index}"]`);
            if (item) item.classList.add('active');
            
            await navigateToSearchResult(window.currentSearchMatches[index], window.currentSearchQuery);
        }
        
        // Navigate to a specific search result
        async function navigateToSearchResult(match, query) {
            const dayKey = match.dayKey;
            const monthKey = match.monthKey;
            
            // Tag results: navigate to day directly
            if (match.type === 'tag') {
                navigateToDate(monthKey, dayKey);
                return;
            }

            // If match is in a note and filter hides it, reset filter first
            if (match.inNote && isNotesOnlyFilter()) {
                resetDiaryFilter();
                applyDiaryViewFilter('all');
                await new Promise(r => setTimeout(r, 100));
            }
            
            // Load month first if needed
            if (currentMonth !== monthKey) {
                await NavigationController.selectMonth(monthKey);
                await new Promise(r => setTimeout(r, 50)); // Brief delay for render
            }
            
            // Use lat/lng for navigation if available (works for visits)
            if (match.lat && match.lng) {
                NavigationController.selectEntryFromMap(match.lat, match.lng, dayKey);
                // Show on map
                showDayMap(dayKey, match.lat, match.lng);
            } else {
                // For activities without lat/lng, find by startTime
                const entries = getLocationsInCurrentMonth();
                let foundEntry = null;
                let foundIndex = -1;
                
                for (let i = 0; i < entries.length; i++) {
                    const entry = entries[i];
                    const locData = entry.querySelector('.location-data');
                    if (locData && locData.dataset.daykey === dayKey) {
                        // Match by start date
                        const entryStartDate = locData.dataset.startDate;
                        if (entryStartDate && match.startTime && entryStartDate === match.startTime) {
                            foundEntry = entry;
                            foundIndex = i;
                            break;
                        }
                    }
                }
                
                if (foundEntry) {
                    // Highlight and scroll to entry
                    currentLocationIndex = foundIndex;
                    clearDiaryHighlights();
                    clearDayHighlights();
                    foundEntry.classList.add('diary-highlight');
                    foundEntry.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    
                    // Show activity route on map
                    if (match.type === 'activity' && match.startTime) {
                        showActivityRoutePopup(dayKey, new Date(match.startTime).getTime());
                    } else {
                        showDayMap(dayKey, null, null);
                    }
                } else {
                    // Last resort: navigate to day
                    await NavigationController.selectEntry(null, dayKey, { source: 'search' });
                    showDayMap(dayKey, null, null);
                }
            }
        }
        
        // Highlight search query in current content
        function highlightQueryInContent(query) {
            if (!query || query.length < 2) return;
            
            // Store original if not already stored
            if (!originalContent) {
                originalContent = markdownContent.innerHTML;
            }
            
            const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
            
            // Walk text nodes and highlight
            const walker = document.createTreeWalker(
                markdownContent,
                NodeFilter.SHOW_TEXT,
                {
                    acceptNode: function(node) {
                        const parent = node.parentElement;
                        if (parent && (
                            parent.style.display === 'none' ||
                            parent.classList.contains('location-data') ||
                            parent.tagName === 'SCRIPT' ||
                            parent.tagName === 'STYLE' ||
                            parent.classList.contains('search-highlight')
                        )) {
                            return NodeFilter.FILTER_REJECT;
                        }
                        return NodeFilter.FILTER_ACCEPT;
                    }
                }
            );
            
            const nodesToReplace = [];
            let node;
            while (node = walker.nextNode()) {
                if (regex.test(node.textContent)) {
                    nodesToReplace.push(node);
                }
                regex.lastIndex = 0;
            }
            
            for (const textNode of nodesToReplace) {
                const fragment = buildHighlightedFragment(textNode.textContent, regex, 'search-highlight', 'mark');
                textNode.parentNode.replaceChild(fragment, textNode);
            }
            
            attachDiaryClickHandlers();
        }
        
        // Old function - kept for compatibility but modified
        async function navigateToSearchMatch(index) {
            // Legacy - redirect to new system
            if (window.currentSearchMatches && window.currentSearchMatches[index]) {
                await navigateToSearchResultByIndex(index);
            }
        }
        
        function highlightMatchesInCurrentMonth() {
            if (!searchInput.value || searchInput.value.length < 2) return;
            
            if (originalContent) {
                markdownContent.innerHTML = originalContent;
            } else {
                return;
            }
            
            const regex = new RegExp(searchInput.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
            
            const walker = document.createTreeWalker(
                markdownContent,
                NodeFilter.SHOW_TEXT,
                {
                    acceptNode: function(node) {
                        // Skip hidden elements
                        const parent = node.parentElement;
                        if (parent && (
                            parent.style.display === 'none' ||
                            parent.classList.contains('location-data')
                        )) {
                            return NodeFilter.FILTER_REJECT;
                        }
                        return NodeFilter.FILTER_ACCEPT;
                    }
                }
            );
            
            const nodesToReplace = [];
            let node;
            
            while (node = walker.nextNode()) {
                if (node.textContent.match(regex)) {
                    nodesToReplace.push(node);
                }
            }
            
            nodesToReplace.forEach(node => {
                const fragment = buildHighlightedFragment(node.textContent, regex, 'search-highlight', 'span');
                node.parentNode.replaceChild(fragment, node);
            });
            
            currentMonthMatches = Array.from(markdownContent.querySelectorAll('.search-highlight'));
            
            // Re-add event listeners (use shared function to avoid duplication)
            attachDiaryClickHandlers();

            let globalMatchesBeforeThisMonth = 0;
            const monthMatchCount = new Map();
            for (const match of allSearchMatches) {
                monthMatchCount.set(match.monthKey, (monthMatchCount.get(match.monthKey) || 0) + 1);
            }
            for (let i = 0; i < monthKeys.length; i++) {
                if (monthKeys[i] === currentMonth) break;
                globalMatchesBeforeThisMonth += monthMatchCount.get(monthKeys[i]) || 0;
            }
            
            const localIndex = currentSearchIndex - globalMatchesBeforeThisMonth;
            
            if (localIndex >= 0 && localIndex < currentMonthMatches.length) {
                currentMonthMatches.forEach((el, idx) => {
                    if (idx === localIndex) {
                        el.classList.remove('search-highlight');
                        el.classList.add('search-highlight-current');
                    }
                });
                
                const currentHighlight = currentMonthMatches[localIndex];
                currentHighlight.scrollIntoView({ behavior: 'smooth', block: 'center' });
                
                // Update map to show the location of the search match
                const listItem = currentHighlight.closest('li');
                if (listItem) {
                    const locationData = listItem.querySelector('.location-data');
                    if (locationData) {
                        // Found a location - show it on the map
                        const lat = parseFloat(locationData.dataset.lat);
                        const lng = parseFloat(locationData.dataset.lng);
                        const dayKey = locationData.dataset.daykey;
                        if (!isNaN(lat) && !isNaN(lng) && dayKey) {
                            showDayMap(dayKey, lat, lng);
                        }
                    }
                } else {
                    // Not in a location list item - try to find the day context
                    const dayMapTitle = currentHighlight.closest('.markdown-body').querySelector('.day-map-title[data-day]');
                    if (dayMapTitle) {
                        const dayKey = dayMapTitle.dataset.day;
                        if (dayKey) {
                            showDayMap(dayKey);
                        }
                    }
                }
            }
        }
        
        function navigateSearch(direction) {
            // Navigate through results in the slider
            if (!window.currentSearchMatches || window.currentSearchMatches.length === 0) return;
            
            currentSearchIndex += direction;
            
            if (currentSearchIndex >= window.currentSearchMatches.length) {
                currentSearchIndex = 0;
            } else if (currentSearchIndex < 0) {
                currentSearchIndex = window.currentSearchMatches.length - 1;
            }
            
            navigateToSearchResultByIndex(currentSearchIndex);
        }
        
        function clearSearch() {
            searchInput.value = '';
            clearSearchHighlights();
            allSearchMatches = [];
            window.currentSearchMatches = null;
            window.currentSearchQuery = null;
            window.lastSearchQuery = null; // Clear cache
            currentSearchIndex = -1;
            searchCount.textContent = '';
            
            // Hide new UI elements
            const findBtn = document.getElementById('findBtn');
            const clearSearchBtn = document.getElementById('clearSearchBtn');
            const prevSearchBtn = document.getElementById('prevSearchBtn');
            const nextSearchBtn = document.getElementById('nextSearchBtn');
            
            if (findBtn) findBtn.style.display = 'none';
            if (clearSearchBtn) clearSearchBtn.style.display = 'none';
            if (prevSearchBtn) prevSearchBtn.style.display = 'none';
            if (nextSearchBtn) nextSearchBtn.style.display = 'none';
            
            // Close slider
            closeSearchResults();
            
            hideSearchDropdown();
        }
        
        function clearSearchHighlights() {
            if (originalContent) {
                markdownContent.innerHTML = originalContent;
            }
            currentMonthMatches = [];
        }
        
        // Favorites dropdown functions
        let dropdownHideTimeout = null;
        
        function showSearchDropdown() {
            if (dropdownHideTimeout) {
                clearTimeout(dropdownHideTimeout);
                dropdownHideTimeout = null;
            }
            
            const dropdown = document.getElementById('searchDropdown');
            const searchValue = searchInput.value.trim();
            
            // Show favorites if search is empty or starts with star
            if (!searchValue || searchValue.startsWith('⭐')) {
                populateFavoritesList();
                dropdown.style.display = 'block';
                searchDropdownVisible = true;
            }
        }
        
        function hideSearchDropdownDelayed() {
            // Delay hiding to allow clicking on dropdown items
            dropdownHideTimeout = setTimeout(() => {
                hideSearchDropdown();
            }, 200);
        }
        
        function hideSearchDropdown() {
            const dropdown = document.getElementById('searchDropdown');
            dropdown.style.display = 'none';
            searchDropdownVisible = false;
        }
        
        function populateFavoritesList() {
            const favoritesList = document.getElementById('favoritesList');
            
            if (favorites.length === 0) {
                favoritesList.innerHTML = '<div class="search-dropdown-empty">No favorites yet. Star locations on the map to add them!</div>';
                return;
            }
            
            favoritesList.innerHTML = '';
            
            for (const fav of favorites) {
                const item = document.createElement('div');
                item.className = 'search-dropdown-item';
                item.onmousedown = (e) => {
                    e.preventDefault(); // Prevent input blur
                    jumpToFavorite(fav);
                };
                
                const content = document.createElement('div');
                content.style.flex = '1';
                
                const name = document.createElement('span');
                name.className = 'search-dropdown-item-name';
                name.textContent = fav.name;
                content.appendChild(name);
                
                if (fav.altitude !== null && fav.altitude !== undefined) {
                    const meta = document.createElement('span');
                    meta.className = 'search-dropdown-item-meta';
                    meta.textContent = `(${Math.round(fav.altitude)}m)`;
                    content.appendChild(meta);
                }
                
                const removeBtn = document.createElement('span');
                removeBtn.className = 'search-dropdown-item-remove';
                removeBtn.textContent = '✕';
                removeBtn.title = 'Remove favorite';
                removeBtn.onmousedown = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    removeFavorite(fav.lat, fav.lng);
                    populateFavoritesList();
                };
                
                item.appendChild(content);
                item.appendChild(removeBtn);
                favoritesList.appendChild(item);
            }
        }
        
        async function jumpToFavorite(fav) {
            logDebug(`⭐ Jumping to favorite: ${fav.name} (${fav.monthKey}, ${fav.dayKey})`);
            hideSearchDropdown();
            
            // Blur search input so keyboard navigation works
            if (searchInput) {
                searchInput.blur();
            }
            
            // Show loading indicator
            const searchCount = document.getElementById('searchCount');
            const originalText = searchCount.textContent;
            
            try {
                // If old favorite without month/day, search for it once and update
                if (!fav.monthKey || !fav.dayKey) {
                    logDebug(`🔍 Old favorite without location data, searching to update...`);
                    searchCount.textContent = 'Updating favorite...';
                    
                    // Search recent months first (most likely location)
                    for (let i = monthKeys.length - 1; i >= 0; i--) {
                        const monthKey = monthKeys[i];
                        const dayRecords = await getMonthDaysFromDB(monthKey);
                        
                        for (const dayRecord of dayRecords) {
                            const data = dayRecord.data;
                            if (!data || !data.timelineItems) continue;
                            
                            for (const item of data.timelineItems) {
                                if (!item.isVisit) continue;
                                
                                const lat = item.center?.latitude;
                                const lng = item.center?.longitude;
                                
                                if (!lat || !lng) continue;
                                
                                if (Math.abs(lat - fav.lat) < 0.0001 && Math.abs(lng - fav.lng) < 0.0001) {
                                    // Found it! Update the favorite
                                    fav.monthKey = dayRecord.monthKey;
                                    fav.dayKey = dayRecord.dayKey;
                                    saveFavorites();
                                    logDebug(`✅ Updated favorite with location: ${fav.monthKey}, ${fav.dayKey}`);
                                    
                                    // Ensure modal is open
                                    if (modalOverlay.style.display !== 'block') {
                                        await openDiaryReader(true);
                                        await new Promise(resolve => setTimeout(resolve, 150));
                                    }
                                    
                                    // Jump via NavigationController
                                    const entryId = `${fav.lat},${fav.lng}`;
                                    await NavigationController.selectEntry(entryId, fav.dayKey, {
                                        source: 'favorite',
                                        type: 'location',
                                        lat: fav.lat,
                                        lng: fav.lng
                                    });
                                    
                                    searchCount.textContent = originalText;
                                    return;
                                }
                            }
                        }
                        
                        // Update progress
                        searchCount.textContent = `Searching ${monthKeys.length - i}/${monthKeys.length}...`;
                        await new Promise(resolve => setTimeout(resolve, 0));
                    }
                    
                    // Not found
                    searchCount.textContent = originalText;
                    alert(`"${fav.name}" not found. It may have been removed from Arc Timeline data. Try removing and re-favoriting it.`);
                    return;
                }
                
                // Favorite has month/day - jump directly via NavigationController
                searchCount.textContent = 'Loading...';
                
                // Ensure modal is open
                if (modalOverlay.style.display !== 'block') {
                    await openDiaryReader(true);
                    await new Promise(resolve => setTimeout(resolve, 150));
                }
                
                // Single entry point for navigation
                const entryId = `${fav.lat},${fav.lng}`;
                await NavigationController.selectEntry(entryId, fav.dayKey, {
                    source: 'favorite',
                    type: 'location',
                    lat: fav.lat,
                    lng: fav.lng
                });
                
                searchCount.textContent = originalText;
                
            } catch (error) {
                searchCount.textContent = originalText;
                logError('Error in jumpToFavorite:', error);
                alert('Error jumping to favorite location.');
            }
        }
        
        // Toggle favorite from map popup (called via onclick in HTML)
        function toggleFavoriteFromPopup(name, lat, lng, altitude) {
            // Pass current month and day context when favoriting
            const wasAdded = toggleFavorite(name, lat, lng, altitude, currentMonth, currentDayKey);
            
            // Refresh the map to update star icons
            if (mapMode === 'day' && currentDayKey) {
                showDayMap(currentDayKey);
            } else if (mapMode === 'month') {
                showMonthMap();
            }
            
            logDebug(`⭐ ${wasAdded ? 'Added' : 'Removed'} favorite: ${name} (${currentMonth}, ${currentDayKey})`);
        }
        
        function showStatsPanel(stats, title) {
            // Record when stats panel is shown to prevent accidental tile clicks
            lastStatsPanelShowTime = Date.now();
            
            const statsFloat = document.getElementById('statsFloat');
            const statsTitle = document.getElementById('statsTitle');
            const statsTiles = document.getElementById('statsTiles');
            
            if (!statsFloat || !statsTitle || !statsTiles) return;
            if (!stats || Object.keys(stats).length === 0) return;
            
            // Update transparency based on current map style
            updateStatsTransparency();
            
            // Set title with intelligent line breaking for day names
            // If title contains comma (e.g., "Thursday, December 4"), split it for better wrapping
            if (title.includes(',')) {
                const parts = title.split(',');
                statsTitle.innerHTML = parts[0] + ',<br>' + parts.slice(1).join(',').trim();
            } else {
                statsTitle.textContent = title;
            }
            
            // Clear existing tiles
            statsTiles.innerHTML = '';
            
            // Sort activities
            const sortedActivities = Object.keys(stats).sort((a, b) => {
                const order = ['walking', 'cycling', 'car', 'automotive', 'motorcycle', 'scooter', 'airplane', 'boat', 'train', 'bus'];
                const indexA = order.indexOf(a);
                const indexB = order.indexOf(b);
                if (indexA !== -1 && indexB !== -1) return indexA - indexB;
                if (indexA !== -1) return -1;
                if (indexB !== -1) return 1;
                return a.localeCompare(b);
            });
            
            // Create tiles
            for (const activityType of sortedActivities) {
                const stat = stats[activityType];
                const icon = getActivityIcon(activityType);
                const color = getActivityColor(activityType);
                
                const distanceStr = formatDistance(stat.distance);
                const durationStr = formatDuration(stat.duration);
                const elevationStr = stat.elevationGain > 0 ? `↑ ${Math.round(stat.elevationGain)}m` : null;
                
                // Skip if no distance (only show activities with movement)
                if (!distanceStr) continue;
                
                const tile = document.createElement('div');
                tile.className = 'stats-tile';
                tile.style.background = color;
                tile.dataset.activity = activityType;  // Store activity type for click handler
                
                // Distance is primary (large), duration is secondary (smaller)
                tile.innerHTML = `
                    <div class="stats-tile-header">
                        <span class="stats-tile-icon">${icon}</span>
                        <span class="stats-tile-name">${capitalize(activityType)}</span>
                    </div>
                    ${distanceStr ? `<div class="stats-tile-distance">${distanceStr}</div>` : ''}
                    ${durationStr ? `<div class="stats-tile-duration">${durationStr}</div>` : ''}
                    ${elevationStr ? `<div class="stats-tile-elevation">${elevationStr}</div>` : ''}
                `;
                
                // Add click handler to filter routes by this activity
                tile.addEventListener('click', (e) => {
                    filterToActivity(activityType, e);
                });
                
                statsTiles.appendChild(tile);
            }
            
            // Show panel
            statsFloat.style.display = 'flex';
            
            // Update NavigationController with stats panel width after it's visible
            setTimeout(() => {
                const statsWidth = statsFloat.offsetWidth || 0;
                NavigationController.updateViewportMargins({ right: statsWidth }, { delay: 0 });
                
                // Reposition replay controller if visible
                const replayControllerEl = document.getElementById('replayController');
                if (replayControllerEl && replayControllerEl.style.display === 'flex') {
                    if (window.positionReplayController) window.positionReplayController();
                }
            }, 50);
        }

        function updateStatsTransparency() {
            const statsFloat = document.getElementById('statsFloat');
            if (!statsFloat) return;

            // Use the same opacity as the diary's unfocused state
            const diaryFloat = document.querySelector('.diary-float');
            if (diaryFloat) {
                const opacity = parseFloat(diaryFloat.dataset.unfocusedOpacity) || 0.05;
                const dark = isDarkThemeActive();
                if (dark) {
                    statsFloat.style.background = `rgba(44, 44, 46, ${Math.max(opacity, 0.5)})`;
                } else {
                    statsFloat.style.background = `rgba(255, 255, 255, ${opacity})`;
                }
            }
        }
        
        function updateStatsForCurrentView() {
            // Use NavigationController's authoritative dayKey instead of legacy currentDayIndex
            const selectedDayKey = NavigationController.dayKey;
            
            if (selectedDayKey) {
                // Show day stats for the selected day
                const monthKey = selectedDayKey.substring(0, 7);
                
                if (generatedDiaries[monthKey]?.monthData?.days?.[selectedDayKey]) {
                    const dayData = generatedDiaries[monthKey].monthData.days[selectedDayKey];
                    
                    // When Notes Only filter hides all entries for this day, fall back to month stats
                    if (isNotesOnlyFilter()) {
                        const visibleNotes = getFilteredNotesForDay(dayData, false, false);
                        if (visibleNotes.length === 0) {
                            showMonthStatsForCurrent();
                            return;
                        }
                    }

                    // Stats panel always shows the full day's activity summary
                    // (not filtered by diary view — the filter controls diary text, not stats)
                    const allNotes = getFilteredNotesForDay(dayData, true, true);
                    const dayStats = calculateDailyActivityStats(allNotes);
                    
                    if (dayStats && Object.keys(dayStats).length > 0) {
                        const date = new Date(selectedDayKey);
                        const dayName = date.toLocaleDateString('en-US', { 
                            weekday: 'long', 
                            month: 'long', 
                            day: 'numeric',
                            year: 'numeric'
                        });
                        showStatsPanel(dayStats, dayName);
                    } else {
                        // No stats for this day, show month stats instead
                        showMonthStatsForCurrent();
                    }
                } else {
                    // No day data, show month stats instead
                    showMonthStatsForCurrent();
                }
            } else {
                // No day selected, show month stats
                showMonthStatsForCurrent();
            }
        }
        
        function showMonthStatsForCurrent() {
            if (!currentMonth) return;
            
            if (generatedDiaries[currentMonth]?.monthData) {
                const monthStats = calculateMonthlyActivityStats(generatedDiaries[currentMonth].monthData);
                
                if (monthStats && Object.keys(monthStats).length > 0) {
                    const [year, month] = currentMonth.split('-');
                    const monthName = new Date(year, month - 1).toLocaleString('en-US', { month: 'long' });
                    showStatsPanel(monthStats, `${monthName} ${year}`);
                }
            }
        }
        
        function closeStatsPanel() {
            const statsFloat = document.getElementById('statsFloat');
            if (statsFloat) {
                statsFloat.style.display = 'none';
                // Update NavigationController to remove stats panel margin
                NavigationController.updateViewportMargins({ right: 0 }, { delay: 0 });
                
                // Reposition replay controller if visible
                setTimeout(() => {
                    const replayControllerEl = document.getElementById('replayController');
                    if (replayControllerEl && replayControllerEl.style.display === 'flex') {
                        if (window.positionReplayController) window.positionReplayController();
                    }
                }, 50);
            }
        }

        function capitalize(str) {
            return str.charAt(0).toUpperCase() + str.slice(1);
        }
        
        // ===== Apple Photos Integration =====

        let photoSliderOpen = false;
        let photoSliderDayKey = null;
        let viewerPhotos = [];
        let viewerIndex = 0;
        let externalViewerTab = null; // reference to external browser tab for photo viewing
        let photoViewerDaySyncToken = 0;
        let slideshowTimer = null;
        let slideshowPlaying = false;
        let slideshowSpeed = 5000;
        let showFilenameOverlay = false;
        let crossFadeFront = 'A'; // which <img> is currently in front: 'A' or 'B'
        let photoICloudBusyUntil = 0; // pause iCloud preflight HEADs after 503 bursts
        let photoICloudBusyLogAt = 0;

        // Ken Burns & slideshow transition settings
        let kenBurnsEnabled = true;
        let kenBurnsZoom = 1.12;          // scale factor 1.02–1.40
        let kenBurnsPan = 'random';       // 'random','lr','rl','ud','du','none'
        let slideshowTransition = 'crossfade'; // 'crossfade','slide','zoom','fade-black'
        let slideshowAutoFit = true;
        let kenBurnsAnimations = [];      // active Web Animation objects for cleanup
        let navDirection = 1;             // 1 = forward (next), -1 = backward (prev)
        let pendingVideoLoadTimer = null; // delayed video load after rapid navigation

        // Interactive zoom & pan state
        let viewerZoom = 1;
        let viewerPanX = 0;          // px offset from centre
        let viewerPanY = 0;
        let viewerDragging = false;
        let viewerDragStartX = 0;
        let viewerDragStartY = 0;
        let viewerDragPanX = 0;
        let viewerDragPanY = 0;
        const VIEWER_MAX_ZOOM = 10;
        const VIEWER_ZOOM_STEP = 1.15; // 15% per wheel tick

        // Apply current zoom/pan transform to the front image
        function applyViewerZoom() {
            const img = crossFadeFront === 'A'
                ? document.getElementById('photoViewerImg')
                : document.getElementById('photoViewerImgB');
            const body = img && img.closest('.photo-viewer-body');
            if (viewerZoom <= 1) {
                viewerZoom = 1;
                viewerPanX = 0;
                viewerPanY = 0;
                if (img) { img.style.transform = 'none'; img.style.transition = 'opacity 0.3s'; }
                if (body) body.classList.remove('viewer-zoomed');
                return;
            }
            if (img) {
                img.style.transition = 'none'; // no lag while zooming
                img.style.transform = `translate(${viewerPanX}px, ${viewerPanY}px) scale(${viewerZoom})`;
            }
            if (body) body.classList.add('viewer-zoomed');
        }

        // Reset zoom/pan to defaults on both images
        function resetViewerZoom() {
            viewerZoom = 1;
            viewerPanX = 0;
            viewerPanY = 0;
            viewerDragging = false;
            const imgA = document.getElementById('photoViewerImg');
            const imgB = document.getElementById('photoViewerImgB');
            if (imgA) { imgA.style.transform = 'none'; imgA.style.transition = 'opacity 0.3s'; }
            if (imgB) { imgB.style.transform = 'none'; imgB.style.transition = 'opacity 0.3s'; }
            const body = imgA && imgA.closest('.photo-viewer-body');
            if (body) body.classList.remove('viewer-zoomed');
        }

        // Clamp pan so the image can't be dragged entirely off-screen
        function clampViewerPan() {
            if (viewerZoom <= 1) { viewerPanX = 0; viewerPanY = 0; return; }
            const img = crossFadeFront === 'A'
                ? document.getElementById('photoViewerImg')
                : document.getElementById('photoViewerImgB');
            const body = img && img.closest('.photo-viewer-body');
            if (!body) return;
            // Scaled half-dimensions of the element (which fills the container)
            const hw = body.clientWidth * viewerZoom / 2;
            const hh = body.clientHeight * viewerZoom / 2;
            // Container half-dimensions
            const chw = body.clientWidth / 2;
            const chh = body.clientHeight / 2;
            // Allow panning until the image edge just reaches the container centre
            const maxPanX = Math.max(0, hw - chw);
            const maxPanY = Math.max(0, hh - chh);
            viewerPanX = Math.max(-maxPanX, Math.min(maxPanX, viewerPanX));
            viewerPanY = Math.max(-maxPanY, Math.min(maxPanY, viewerPanY));
        }

        // Inject photo thumbnail strips into rendered diary entries
        async function attachPhotoStrips() {
            if (!window.ArcPhotos) return;
            const count = await ArcPhotos.getPhotoCount();
            // Show/hide the photos button based on whether any photos exist
            // Check diary view filter — hide button and skip strips for 'notes' and 'hide-media'
            const filter = getDiaryViewFilter();
            const hideMedia = filter === 'notes' || filter === 'hide-media';
            const photosBtn = document.getElementById('photosBtn');
            if (photosBtn) photosBtn.style.display = (count > 0 && !hideMedia) ? '' : 'none';
            if (count === 0 || hideMedia) return;

            // Revoke any previously created ObjectURLs
            ArcPhotos.revokeUrls();

            const listItems = markdownContent.querySelectorAll('li');
            // Group entries by dayKey
            const dayEntries = new Map(); // dayKey → [{li, startDate, endDate, itemId}]
            for (const li of listItems) {
                const locData = li.querySelector('.location-data');
                if (!locData) continue;
                const dayKey = locData.dataset.daykey;
                if (!dayKey) continue;
                if (!dayEntries.has(dayKey)) dayEntries.set(dayKey, []);
                dayEntries.get(dayKey).push({
                    li,
                    startDate: locData.dataset.startDate || locData.dataset.date,
                    endDate: locData.dataset.endDate || locData.dataset.date,
                    itemId: `${locData.dataset.startDate || locData.dataset.date}_${locData.dataset.placeId || ''}`
                });
            }

            for (const [dayKey, entries] of dayEntries) {
                const photos = await ArcPhotos.getPhotosForDay(dayKey);
                if (photos.length === 0) continue;

                const matches = ArcPhotos.matchPhotosToTimeline(photos, entries.map(e => ({
                    startDate: e.startDate,
                    endDate: e.endDate,
                    itemId: e.itemId
                })));

                // Track which photos have been shown to avoid duplicates
                const shownPhotoIds = new Set();

                for (const entry of entries) {
                    // Skip if this <li> already has a photo strip
                    if (entry.li.querySelector('.diary-photo-strip')) continue;

                    const key = entry.itemId;
                    const rawMatched = matches.get(key);
                    if (!rawMatched || rawMatched.length === 0) continue;
                    // Filter to valid thumbnails and exclude already-shown photos
                    let matched = rawMatched.filter(p => p.thumbnail && p.thumbnail.size > 0 && !shownPhotoIds.has(p.id));
                    // 'videos' filter: only show video items
                    if (filter === 'videos') matched = matched.filter(p => p.type === 'video');
                    if (matched.length === 0) continue;
                    for (const p of matched) shownPhotoIds.add(p.id);

                    const strip = document.createElement('div');
                    strip.className = 'diary-photo-strip';
                    strip.dataset.daykey = dayKey;
                    // Store all photo IDs (including overflow) so highlight can find the right strip
                    strip.dataset.photoIds = matched.map(p => p.id).join(',');

                    const maxInline = 8;
                    const shown = matched.slice(0, maxInline);
                    for (const photo of shown) {
                        const url = ArcPhotos.getThumbnailUrl(photo);
                        let el;
                        if (url) {
                            el = document.createElement('img');
                            el.src = url;
                            el.alt = '';
                            el.draggable = false;
                        } else {
                            // iCloud placeholder — photo metadata exists but no local thumbnail
                            el = document.createElement('span');
                            el.className = 'diary-photo-icloud';
                            el.title = 'Photo in iCloud — not yet downloaded';
                            el.textContent = '\u2601'; // cloud symbol
                        }
                        el.className += (el.className ? ' ' : '') + 'diary-photo-thumb';
                        el.dataset.photoId = photo.id;
                        el.onclick = (e) => {
                            e.stopPropagation();
                            // Only switch day if it's different — avoids redundant map/scroll work
                            if (currentDayKey !== dayKey) {
                                // skipScroll: let highlightDiaryThumb scroll to the strip
                                // instead of highlightAndScrollToDay scrolling to the day header
                                NavigationController.selectDay(dayKey, { skipPhotoSync: true, skipScroll: true });
                            }
                            openPhotoViewer(photo.id, matched);
                        };
                        strip.appendChild(el);
                    }

                    if (matched.length > maxInline) {
                        const more = document.createElement('span');
                        more.className = 'diary-photo-more';
                        more.textContent = `+${matched.length - maxInline}`;
                        more.onclick = (e) => {
                            e.stopPropagation();
                            NavigationController.selectDay(dayKey);
                            openPhotoSlider(dayKey);
                        };
                        strip.appendChild(more);
                    }

                    entry.li.appendChild(strip);
                }
            }
        }

        // Auto-fetch photos from server for the current month (progressive display)
        // Called after diary renders — fetches enriched photos, caches them in IDB,
        // then re-renders photo strips if any new ones were added.
        async function autoFetchPhotosForMonth(monthKey) {
            if (!window.ArcPhotos?.fetchAndCacheMonthPhotos) return;
            if (!window.ArcPhotos.isServerAvailable()) return;

            try {
                const result = await ArcPhotos.fetchAndCacheMonthPhotos(monthKey);
                if (result.added > 0 && currentMonth === monthKey) {
                    logDebug(`📸 Auto-fetched ${result.added} photos for ${monthKey}, refreshing strips`);
                    await attachPhotoStrips();
                }

                // If enrichment is still running, retry once after a delay
                // to pick up photos that just finished enriching
                if (result.enrichmentRunning && currentMonth === monthKey) {
                    setTimeout(async () => {
                        if (currentMonth !== monthKey) return; // user navigated away
                        try {
                            const retry = await ArcPhotos.fetchAndCacheMonthPhotos(monthKey);
                            if (retry.added > 0 && currentMonth === monthKey) {
                                logDebug(`📸 Retry: ${retry.added} more photos for ${monthKey}`);
                                await attachPhotoStrips();
                            }
                        } catch (_) {}
                    }, 5000);
                }
            } catch (err) {
                logDebug(`📸 Auto-fetch failed for ${monthKey}: ${err.message}`);
            }
        }

        // Auto-fetch photos from server for a single day (day-level progressive display)
        // Called when the user selects a day — prioritises EXIF enrichment for that
        // specific day, then fetches and caches any newly-enriched photos.
        async function autoFetchPhotosForDay(dayKey) {
            if (!window.ArcPhotos?.fetchAndCacheDayPhotos) return;
            if (!window.ArcPhotos.isServerAvailable()) return;

            // 1. Request priority enrichment for this day
            if (window.ArcPhotos.requestDayEnrichment) {
                window.ArcPhotos.requestDayEnrichment(dayKey);
            }

            // 2. Fetch already-enriched photos for this day
            try {
                const result = await ArcPhotos.fetchAndCacheDayPhotos(dayKey);
                if (result.added > 0 && currentMonth === dayKey.slice(0, 7)) {
                    logDebug(`📸 Auto-fetched ${result.added} photos for day ${dayKey}, refreshing strips`);
                    await attachPhotoStrips();
                }

                // If enrichment is still running, retry once after a delay
                if (result.enrichmentRunning && currentMonth === dayKey.slice(0, 7)) {
                    setTimeout(async () => {
                        // Bail if user navigated away from this month or day
                        if (currentMonth !== dayKey.slice(0, 7)) return;
                        try {
                            const retry = await ArcPhotos.fetchAndCacheDayPhotos(dayKey);
                            if (retry.added > 0 && currentMonth === dayKey.slice(0, 7)) {
                                logDebug(`📸 Retry: ${retry.added} more photos for day ${dayKey}`);
                                await attachPhotoStrips();
                            }
                        } catch (_) {}
                    }, 3000); // 3s — shorter than month retry since day enrichment is faster
                }
            } catch (err) {
                logDebug(`📸 Auto-fetch failed for day ${dayKey}: ${err.message}`);
            }
        }

        // Photo Slider Panel (slides out from diary like event slider)
        function positionPhotoSlider() {
            const slider = document.getElementById('photoSlider');
            const diaryFloat = document.querySelector('.diary-float');
            const modalHeader = document.querySelector('.modal-header');
            if (!slider || !diaryFloat) return;

            const diaryRect = diaryFloat.getBoundingClientRect();
            const headerBottom = modalHeader ? modalHeader.getBoundingClientRect().bottom + 15 : 0;
            const sliderTop = Math.max(diaryRect.top, headerBottom);

            slider.style.left = (diaryRect.right - 20) + 'px';
            slider.style.top = sliderTop + 'px';
            slider.style.bottom = (window.innerHeight - diaryRect.bottom) + 'px';
            slider.style.height = 'auto';
        }

        async function openPhotoSlider(dayKey, { skipAutoFetch = false } = {}) {
            if (!window.ArcPhotos) return;
            const slider = document.getElementById('photoSlider');
            const grid = document.getElementById('photoSliderGrid');
            const title = document.getElementById('photoSliderTitle');
            if (!slider || !grid) return;

            // Close event slider if open
            if (typeof closeEventSlider === 'function') closeEventSlider();

            // Close search results if open — gallery needs the space
            closeSearchResults();

            const photos = await ArcPhotos.getPhotosForDay(dayKey);
            photoSliderDayKey = dayKey;
            photoSliderOpen = true;

            // Set initial short title — updatePhotoGridColumns will refine based on width
            const d = new Date(dayKey);
            title.textContent = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

            // Clear and populate grid
            grid.innerHTML = '';
            // Include all photos (with thumbnails or iCloud placeholders), respect diary view filter
            const filter = getDiaryViewFilter();
            let visiblePhotos = photos.filter(p => (p.thumbnail && p.thumbnail.size > 0) || p.icloud);
            if (filter === 'videos') visiblePhotos = visiblePhotos.filter(p => p.type === 'video');
            if (filter === 'hide-media' || filter === 'notes') visiblePhotos = [];
            visiblePhotos.sort((a, b) => new Date(a.date) - new Date(b.date));

            if (visiblePhotos.length === 0) {
                const emptyMsg = (filter === 'hide-media' || filter === 'notes')
                    ? '<div class="photo-slider-empty">Media hidden by filter</div>'
                    : filter === 'videos'
                        ? '<div class="photo-slider-empty">No videos for this day</div>'
                        : photos.length > 0
                            ? '<div class="photo-slider-empty">Photos not available (originals not downloaded)</div>'
                            : '<div class="photo-slider-empty">No photos for this day</div>';
                grid.innerHTML = emptyMsg;
            } else {
                for (const photo of visiblePhotos) {
                    const item = document.createElement('div');
                    item.className = 'photo-slider-item';
                    item.dataset.photoId = photo.id;
                    const url = ArcPhotos.getThumbnailUrl(photo);
                    if (url) {
                        item.style.backgroundImage = `url(${url})`;
                    } else if (photo.icloud) {
                        item.classList.add('photo-slider-icloud');
                        item.textContent = '\u2601';
                        item.title = 'In iCloud — not yet downloaded';
                    }
                    item.onclick = () => openPhotoViewer(photo.id, visiblePhotos);
                    // Video play icon overlay
                    if (photo.type === 'video') {
                        const playIcon = document.createElement('div');
                        playIcon.className = 'photo-slider-play-icon';
                        playIcon.textContent = '▶';
                        item.appendChild(playIcon);
                    }
                    grid.appendChild(item);
                }
            }

            // Restore saved width before opening
            const savedWidth = localStorage.getItem('arcPhotoSliderWidth');
            if (savedWidth) {
                const w = parseInt(savedWidth, 10);
                if (w >= 150 && w <= 500) {
                    slider.style.width = w + 'px';
                    updatePhotoGridColumns(w);
                } else {
                    updatePhotoGridColumns(300); // default width
                }
            } else {
                updatePhotoGridColumns(300); // default width
            }

            positionPhotoSlider();
            slider.classList.add('open');
            updateMapPaddingForSlider(true);

            // Re-apply gallery highlight for the current viewer photo.
            // When openPhotoSlider is triggered by showDayMap (async), the grid
            // is cleared and rebuilt after the viewer has already set its photo,
            // so highlightDiaryThumb's earlier attempt to find the gallery item
            // would have missed. Re-highlight now that the grid is populated.
            const viewerOverlay = document.getElementById('photoViewer');
            if (viewerOverlay && viewerOverlay.style.display !== 'none' && viewerPhotos[viewerIndex]) {
                const currentId = viewerPhotos[viewerIndex].id;
                const sliderItem = grid.querySelector(`.photo-slider-item[data-photo-id="${currentId}"]`);
                if (sliderItem) {
                    const prev = grid.querySelector('.photo-slider-item-active');
                    if (prev) prev.classList.remove('photo-slider-item-active');
                    sliderItem.classList.add('photo-slider-item-active');
                    const gridRect = grid.getBoundingClientRect();
                    const elRect = sliderItem.getBoundingClientRect();
                    const elCentre = (elRect.top - gridRect.top) + grid.scrollTop + (elRect.height / 2);
                    const target = elCentre - (grid.clientHeight / 2);
                    grid.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
                }
            }

            // Auto-fetch photos for this day from the server — if new photos arrive,
            // re-populate the slider grid so the user sees them without re-opening
            if (!skipAutoFetch && window.ArcPhotos?.fetchAndCacheDayPhotos && window.ArcPhotos.isServerAvailable()) {
                (async () => {
                    try {
                        const result = await ArcPhotos.fetchAndCacheDayPhotos(dayKey);
                        if (result.added > 0 && photoSliderOpen && photoSliderDayKey === dayKey) {
                            logDebug(`📸 Photo slider: ${result.added} new photos fetched for ${dayKey}, refreshing`);
                            await openPhotoSlider(dayKey, { skipAutoFetch: true });
                            await attachPhotoStrips(); // also refresh diary strips
                        }
                    } catch (_) {}
                })();
            }
        }

        function closePhotoSlider() {
            const slider = document.getElementById('photoSlider');
            if (slider) {
                slider.classList.remove('open');
                // Clear inline width/transition so CSS collapse animation works
                slider.style.width = '';
                slider.style.transition = '';
            }
            const grid = document.getElementById('photoSliderGrid');
            if (grid) grid.style.gridTemplateColumns = '';
            photoSliderOpen = false;
            updateMapPaddingForSlider(false);
        }

        function updatePhotoGridColumns(sliderWidth) {
            const grid = document.getElementById('photoSliderGrid');
            if (!grid) return;
            // Usable content width = total minus left padding (44px) and right padding (12px)
            const contentWidth = sliderWidth - 44 - 12;
            let columns;
            if (contentWidth < 160) columns = 1;
            else if (contentWidth < 240) columns = 2;
            else if (contentWidth < 340) columns = 3;
            else columns = 4;
            grid.style.gridTemplateColumns = `repeat(${columns}, 1fr)`;

            // Update title date format based on available space
            const title = document.getElementById('photoSliderTitle');
            if (title && photoSliderDayKey) {
                const d = new Date(photoSliderDayKey);
                if (columns >= 4) {
                    // Full: "March 2, 2026"
                    title.textContent = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
                } else if (columns >= 3) {
                    // Medium: "Mar 2, 2026"
                    title.textContent = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                } else {
                    // Short: "Mar 2"
                    title.textContent = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                }
            }
        }

        function initPhotoSliderResize() {
            const slider = document.getElementById('photoSlider');
            const handle = document.getElementById('photoSliderResizeHandle');
            if (!slider || !handle) return;

            let isResizing = false;
            let startX = 0;
            let startWidth = 0;

            handle.addEventListener('mousedown', function(e) {
                isResizing = true;
                startX = e.clientX;
                startWidth = slider.offsetWidth;
                e.preventDefault();
                document.body.style.userSelect = 'none';
                slider.style.transition = 'none'; // prevent lag during drag
            });

            document.addEventListener('mousemove', function(e) {
                if (!isResizing) return;
                const newWidth = startWidth + (e.clientX - startX);
                const clamped = Math.max(150, Math.min(newWidth, 500));
                slider.style.width = clamped + 'px';
                updatePhotoGridColumns(clamped);
            });

            document.addEventListener('mouseup', function() {
                if (isResizing) {
                    isResizing = false;
                    document.body.style.userSelect = '';
                    slider.style.transition = '';
                    // Save width
                    const w = slider.offsetWidth;
                    localStorage.setItem('arcPhotoSliderWidth', String(w));
                    // Update map padding
                    if (photoSliderOpen) {
                        updateMapPaddingForSlider(true);
                    }
                }
            });
        }

        function togglePhotoSlider() {
            if (photoSliderOpen) {
                closePhotoSlider();
            } else {
                // Try current day, previous slider day, or first visible day in diary
                let dayKey = currentDayKey || photoSliderDayKey;
                if (!dayKey) {
                    const firstLoc = document.querySelector('.location-data[data-daykey]');
                    if (firstLoc) dayKey = firstLoc.dataset.daykey;
                }
                if (dayKey) openPhotoSlider(dayKey);
            }
        }

        function togglePhotoMapMarkers() {
            if (!window.ArcPhotos) return;
            const current = ArcPhotos.showMapMarkers();
            ArcPhotos.setShowMapMarkers(!current);
            const toggle = document.getElementById('photoMapToggle');
            if (toggle) {
                toggle.textContent = !current ? '📍' : '📌';
                toggle.classList.toggle('active', !current);
            }
            if (currentDayKey) {
                showDayMap(currentDayKey);
            }
        }

        // Add photo markers to map (separate layer from location markers)
        async function addPhotoMapMarkers(dayKey) {
            if (!window.ArcPhotos || !ArcPhotos.showMapMarkers()) return;

            // Respect diary view filter — hide markers when media is hidden
            const filter = getDiaryViewFilter();
            if (filter === 'hide-media' || filter === 'notes') return;

            const photos = await ArcPhotos.getPhotosForDay(dayKey);

            // Guard: if the day changed while we were awaiting, discard results
            if (currentDayKey !== dayKey) return;

            let gpsPhotos = photos.filter(p => p.latitude && p.longitude && p.thumbnail && p.thumbnail.size > 0);
            if (filter === 'videos') gpsPhotos = gpsPhotos.filter(p => p.type === 'video');
            if (gpsPhotos.length === 0) return;

            // Clean up previous photo layer (in case it wasn't cleared by clearMapLayers)
            if (photoMarkerLayer) {
                try { map.removeLayer(photoMarkerLayer); } catch (e) { /* ignore */ }
                photoMarkerLayer = null;
            }

            // Use a simple layer group (not cluster) to avoid interfering with route polylines
            photoMarkerLayer = L.layerGroup();

            // Helper: find all photos near a given photo, within the marker icon radius at the current zoom
            function findNearbyPhotos(target, allPhotos) {
                // Marker icon is 36px; photos overlap when closer than ~36px on screen
                // Convert pixel distance to degrees using the map's current resolution
                const zoom = map.getZoom();
                const metersPerPixel = 40075016.686 * Math.cos(target.latitude * Math.PI / 180) / Math.pow(2, zoom + 8);
                const overlapMeters = metersPerPixel * 36; // marker width in metres at current zoom
                const threshold = overlapMeters / 111320; // convert metres to approximate degrees
                return allPhotos.filter(p =>
                    Math.abs(p.latitude - target.latitude) < threshold &&
                    Math.abs(p.longitude - target.longitude) < threshold
                );
            }

            // Helper: format photo info line
            function formatPhotoInfo(p) {
                const d = new Date(p.date);
                return `${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}${p.cameraModel ? ' · ' + p.cameraModel : ''}`;
            }

            // Build popup content for a photo marker, detecting nearby photos at the current zoom
            function buildPhotoPopup(photo, allPhotos) {
                const nearby = findNearbyPhotos(photo, allPhotos);
                let currentIdx = nearby.findIndex(p => p.id === photo.id);
                if (currentIdx === -1) currentIdx = 0;

                const container = document.createElement('div');
                container.className = 'photo-map-popup';
                const imgDiv = document.createElement('div');
                imgDiv.className = 'photo-popup-img';
                const infoDiv = document.createElement('div');
                infoDiv.className = 'photo-popup-info';
                infoDiv.textContent = formatPhotoInfo(nearby[currentIdx]);
                container.appendChild(imgDiv);
                container.appendChild(infoDiv);

                // Load initial thumbnail
                ArcPhotos.getPhotoById(nearby[currentIdx].id).then(p => {
                    if (p?.thumbnail) {
                        const url = ArcPhotos.getThumbnailUrl(p);
                        if (url) imgDiv.style.backgroundImage = `url(${url})`;
                    }
                });

                imgDiv.style.cursor = 'pointer';
                imgDiv.onclick = () => {
                    openPhotoViewer(nearby[currentIdx].id, allPhotos);
                };

                // Add prev/next nav if multiple photos overlap at this zoom
                if (nearby.length > 1) {
                    const navDiv = document.createElement('div');
                    navDiv.className = 'photo-popup-nav';
                    const prevBtn = document.createElement('button');
                    prevBtn.textContent = '‹';
                    prevBtn.title = 'Previous photo';
                    const counter = document.createElement('span');
                    counter.className = 'photo-popup-counter';
                    counter.textContent = `${currentIdx + 1} / ${nearby.length}`;
                    const nextBtn = document.createElement('button');
                    nextBtn.textContent = '›';
                    nextBtn.title = 'Next photo';
                    navDiv.appendChild(prevBtn);
                    navDiv.appendChild(counter);
                    navDiv.appendChild(nextBtn);
                    container.appendChild(navDiv);

                    const showPhoto = (idx) => {
                        currentIdx = idx;
                        const p = nearby[currentIdx];
                        infoDiv.textContent = formatPhotoInfo(p);
                        counter.textContent = `${currentIdx + 1} / ${nearby.length}`;
                        ArcPhotos.getPhotoById(p.id).then(full => {
                            if (full?.thumbnail) {
                                const url = ArcPhotos.getThumbnailUrl(full);
                                if (url) imgDiv.style.backgroundImage = `url(${url})`;
                            }
                        });
                    };

                    prevBtn.onclick = (e) => {
                        e.stopPropagation();
                        showPhoto(currentIdx <= 0 ? nearby.length - 1 : currentIdx - 1);
                    };
                    nextBtn.onclick = (e) => {
                        e.stopPropagation();
                        showPhoto(currentIdx >= nearby.length - 1 ? 0 : currentIdx + 1);
                    };
                }

                return container;
            }

            for (const photo of gpsPhotos) {
                const photoMarker = L.marker([photo.latitude, photo.longitude], {
                    icon: L.divIcon({
                        className: 'photo-map-marker',
                        html: `<div class="photo-map-thumb" data-photo-id="${photo.id}"></div>`,
                        iconSize: [36, 36],
                        iconAnchor: [18, 18]
                    }),
                    zIndexOffset: 1000 // photos on top of other markers
                });

                photoMarker.on('add', () => {
                    setTimeout(async () => {
                        const el = document.querySelector(`.photo-map-thumb[data-photo-id="${photo.id}"]`);
                        if (el) {
                            const p = await ArcPhotos.getPhotoById(photo.id);
                            if (p) {
                                const url = ArcPhotos.getThumbnailUrl(p);
                                if (url) el.style.backgroundImage = `url(${url})`;
                                if (p.type === 'video') el.classList.add('photo-map-thumb-video');
                            }
                        }
                    }, 50);
                });

                // Rebuild popup content each time it opens so nearby grouping reflects current zoom
                photoMarker.on('click', () => {
                    photoMarker.unbindPopup();
                    const content = buildPhotoPopup(photo, gpsPhotos);
                    photoMarker.bindPopup(content, { maxWidth: 220, className: 'photo-popup-wrap' }).openPopup();
                });

                // Bind an empty popup initially (Leaflet needs it for the popup infrastructure)
                photoMarker.bindPopup('', { maxWidth: 220, className: 'photo-popup-wrap' });
                photoMarkerLayer.addLayer(photoMarker);
            }

            // Final guard: check day hasn't changed during marker creation
            if (currentDayKey === dayKey) {
                map.addLayer(photoMarkerLayer);
            }
        }

        // Photo Viewer (non-modal panel over map, or external browser tab)
        function openPhotoViewer(photoId, photoList, options = {}) {
            const shouldFocus = options.focus !== false;
            viewerPhotos = photoList || [];
            viewerIndex = viewerPhotos.findIndex(p => p.id === photoId);
            if (viewerIndex === -1) viewerIndex = 0;

            // If an external browser tab is open, navigate it instead of opening inline
            if (externalViewerTab && !externalViewerTab.closed) {
                const photo = viewerPhotos[viewerIndex];
                if (photo) {
                    const url = getPhotoFullUrl(photo.id);
                    if (url) {
                        externalViewerTab = window.open(url, 'arcPhotoViewer');
                        return;
                    }
                }
            }

            const overlay = document.getElementById('photoViewer');
            if (!overlay) return;
            overlay.style.display = 'flex';

            // Restore saved size before showing content
            restoreViewerSize();

            // Restore filename overlay preference
            const savedFilename = localStorage.getItem('arcPhotoViewerShowFilename');
            showFilenameOverlay = savedFilename === '1';
            const fnBar = document.getElementById('photoViewerFilenameBar');
            const fnBtn = document.getElementById('photoViewerFilenameBtn');
            if (fnBtn) fnBtn.classList.toggle('active', showFilenameOverlay);

            // Restore EXIF panel preference
            const savedExif = localStorage.getItem('arcPhotoViewerShowExif');
            showExifPanel = savedExif === '1';
            const exifPanel = document.getElementById('photoViewerExif');
            const exifBtn = document.getElementById('photoViewerExifBtn');
            if (exifPanel) exifPanel.style.display = showExifPanel ? '' : 'none';
            if (exifBtn) exifBtn.classList.toggle('active', showExifPanel);

            // Hide filename strip when EXIF panel is open (EXIF already shows filename)
            if (fnBar) fnBar.style.display = (showFilenameOverlay && !showExifPanel) ? '' : 'none';

            // Restore slideshow speed preference
            const savedSpeed = localStorage.getItem('arcPhotoViewerSlideshowSpeed');
            if (savedSpeed) {
                slideshowSpeed = parseInt(savedSpeed, 10) || 5000;
            }

            // Restore Ken Burns / transition preferences
            const savedKB = localStorage.getItem('arcPhotoViewerKenBurns');
            if (savedKB !== null) kenBurnsEnabled = savedKB !== '0';
            const savedKBZoom = localStorage.getItem('arcPhotoViewerKBZoom');
            if (savedKBZoom) kenBurnsZoom = parseFloat(savedKBZoom) || 1.12;
            const savedKBPan = localStorage.getItem('arcPhotoViewerKBPan');
            if (savedKBPan) kenBurnsPan = savedKBPan;
            const savedTrans = localStorage.getItem('arcPhotoViewerTransition');
            if (savedTrans) slideshowTransition = savedTrans;
            const savedAutoFit = localStorage.getItem('arcPhotoViewerAutoFit');
            if (savedAutoFit !== null) slideshowAutoFit = savedAutoFit !== '0';

            showViewerPhoto();

            // Init draggable once
            const modal = document.getElementById('photoViewerModal');
            if (modal && !modal.dataset.draggableInit) {
                initPhotoViewerDrag(modal);
                // Detect CSS resize-handle drag and save new size
                modal.addEventListener('mouseup', () => saveViewerSize());
            }

            // Keyboard handler — bound to overlay so it only fires when viewer has focus.
            // Arrow keys on a focused <video> element seek the video (browser default),
            // so only navigate photos when the overlay itself has focus.
            if (!overlay._keyHandler) {
                overlay._keyHandler = (e) => {
                    if (e.key === 'Escape') {
                        // If settings popup is open, close it first
                        const popup = document.getElementById('slideshowSettingsPopup');
                        if (popup && popup.style.display !== 'none') {
                            closeSlideshowSettings();
                            return;
                        }
                        // If fullscreen, Escape exits fullscreen first (browser handles it);
                        // our fullscreenchange listener removes the maximized class.
                        // If not fullscreen, close the viewer.
                        if (!document.fullscreenElement) closePhotoViewer();
                        return;
                    }
                    // Let form controls and video handle their own keys
                    const tag = e.target && e.target.tagName;
                    if (tag === 'VIDEO') return;
                    if (e.key === 'ArrowLeft') { e.preventDefault(); navigatePhoto(-1); }
                    else if (e.key === 'ArrowRight') { e.preventDefault(); navigatePhoto(1); }
                    else if (e.key === ' ') { e.preventDefault(); toggleSlideshow(); }
                    else if ((e.key === '+' || e.key === '=') && !slideshowPlaying) {
                        e.preventDefault();
                        viewerZoom = Math.min(VIEWER_MAX_ZOOM, viewerZoom * VIEWER_ZOOM_STEP);
                        clampViewerPan(); applyViewerZoom();
                    }
                    else if (e.key === '-' && !slideshowPlaying) {
                        e.preventDefault();
                        const newZoom = viewerZoom / VIEWER_ZOOM_STEP;
                        viewerZoom = newZoom < 1.01 ? 1 : newZoom;
                        if (viewerZoom <= 1) { viewerPanX = 0; viewerPanY = 0; }
                        clampViewerPan(); applyViewerZoom();
                    }
                    else if (e.key === '0' && !slideshowPlaying) {
                        e.preventDefault(); resetViewerZoom();
                    }
                };
                overlay.addEventListener('keydown', overlay._keyHandler);
                // Re-focus overlay on click so arrow keys work after clicking nav buttons, etc.
                // (Clicks on <video> and form controls keep their own focus.)
                overlay.addEventListener('click', (e) => {
                    // Don't steal focus from form controls inside the settings popup
                    const popup = document.getElementById('slideshowSettingsPopup');
                    const inPopup = popup && popup.contains(e.target);
                    const tag = e.target.tagName;
                    if (tag !== 'VIDEO' && !inPopup) overlay.focus();
                    // Close settings popup when clicking on the photo body
                    if (popup && popup.style.display !== 'none' && !inPopup) {
                        const header = document.getElementById('photoViewerHeader');
                        if (!(header && header.contains(e.target))) {
                            closeSlideshowSettings();
                        }
                    }
                });

                // ── Zoom / pan event handlers ──
                const viewerBody = modal.querySelector('.photo-viewer-body');
                if (viewerBody && !viewerBody._zoomInit) {
                    viewerBody._zoomInit = true;

                    // Mouse wheel → zoom at cursor position
                    viewerBody.addEventListener('wheel', (e) => {
                        if (slideshowPlaying) return;
                        if (e.target.tagName === 'VIDEO') return;
                        e.preventDefault();
                        const rect = viewerBody.getBoundingClientRect();
                        const mx = e.clientX - rect.left - rect.width / 2;
                        const my = e.clientY - rect.top  - rect.height / 2;
                        const factor = e.deltaY < 0 ? VIEWER_ZOOM_STEP : 1 / VIEWER_ZOOM_STEP;
                        const newZoom = Math.min(VIEWER_MAX_ZOOM, Math.max(1, viewerZoom * factor));
                        if (newZoom === 1) {
                            viewerPanX = 0; viewerPanY = 0;
                        } else {
                            const ratio = newZoom / viewerZoom;
                            viewerPanX = mx - (mx - viewerPanX) * ratio;
                            viewerPanY = my - (my - viewerPanY) * ratio;
                        }
                        viewerZoom = newZoom;
                        clampViewerPan();
                        applyViewerZoom();
                    }, { passive: false });

                    // Double-click → toggle 1x ↔ 2x at click point
                    viewerBody.addEventListener('dblclick', (e) => {
                        if (slideshowPlaying) return;
                        if (e.target.tagName === 'VIDEO') return;
                        if (e.target.closest('.photo-viewer-nav')) return;
                        e.preventDefault();
                        if (viewerZoom > 1) {
                            // Reset to fit
                            viewerZoom = 1; viewerPanX = 0; viewerPanY = 0;
                        } else {
                            // Zoom to 2x at click point
                            const rect = viewerBody.getBoundingClientRect();
                            const mx = e.clientX - rect.left - rect.width / 2;
                            const my = e.clientY - rect.top  - rect.height / 2;
                            const newZoom = 2;
                            const ratio = newZoom / viewerZoom;
                            viewerPanX = mx - (mx - viewerPanX) * ratio;
                            viewerPanY = my - (my - viewerPanY) * ratio;
                            viewerZoom = newZoom;
                        }
                        clampViewerPan();
                        applyViewerZoom();
                    });

                    // Drag to pan (mouse)
                    viewerBody.addEventListener('mousedown', (e) => {
                        if (viewerZoom <= 1 || slideshowPlaying) return;
                        if (e.target.tagName === 'VIDEO') return;
                        if (e.target.closest('.photo-viewer-nav')) return;
                        if (e.button !== 0) return; // left button only
                        viewerDragging = true;
                        viewerDragStartX = e.clientX;
                        viewerDragStartY = e.clientY;
                        viewerDragPanX = viewerPanX;
                        viewerDragPanY = viewerPanY;
                        e.preventDefault();
                    });
                    viewerBody.addEventListener('mousemove', (e) => {
                        if (!viewerDragging) return;
                        viewerPanX = viewerDragPanX + (e.clientX - viewerDragStartX);
                        viewerPanY = viewerDragPanY + (e.clientY - viewerDragStartY);
                        clampViewerPan();
                        applyViewerZoom();
                    });
                    const endDrag = () => { viewerDragging = false; };
                    viewerBody.addEventListener('mouseup', endDrag);
                    viewerBody.addEventListener('mouseleave', endDrag);

                    // Touch: pinch-to-zoom + one-finger pan
                    let touchStartDist = 0;
                    let touchStartZoom = 1;
                    let touchStartMid = { x: 0, y: 0 };
                    let touchStartPan = { x: 0, y: 0 };
                    let touchIsPinch = false;

                    viewerBody.addEventListener('touchstart', (e) => {
                        if (slideshowPlaying) return;
                        if (e.touches.length === 2) {
                            // Pinch start
                            touchIsPinch = true;
                            const dx = e.touches[0].clientX - e.touches[1].clientX;
                            const dy = e.touches[0].clientY - e.touches[1].clientY;
                            touchStartDist = Math.hypot(dx, dy);
                            touchStartZoom = viewerZoom;
                            const rect = viewerBody.getBoundingClientRect();
                            touchStartMid = {
                                x: (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left - rect.width / 2,
                                y: (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top  - rect.height / 2
                            };
                            touchStartPan = { x: viewerPanX, y: viewerPanY };
                            e.preventDefault();
                        } else if (e.touches.length === 1 && viewerZoom > 1) {
                            // One-finger pan start
                            touchIsPinch = false;
                            viewerDragging = true;
                            viewerDragStartX = e.touches[0].clientX;
                            viewerDragStartY = e.touches[0].clientY;
                            viewerDragPanX = viewerPanX;
                            viewerDragPanY = viewerPanY;
                            e.preventDefault();
                        }
                    }, { passive: false });

                    viewerBody.addEventListener('touchmove', (e) => {
                        if (slideshowPlaying) return;
                        if (touchIsPinch && e.touches.length === 2) {
                            const dx = e.touches[0].clientX - e.touches[1].clientX;
                            const dy = e.touches[0].clientY - e.touches[1].clientY;
                            const dist = Math.hypot(dx, dy);
                            const scale = dist / touchStartDist;
                            const newZoom = Math.min(VIEWER_MAX_ZOOM, Math.max(1, touchStartZoom * scale));
                            const ratio = newZoom / touchStartZoom;
                            if (newZoom <= 1) {
                                viewerPanX = 0; viewerPanY = 0;
                            } else {
                                viewerPanX = touchStartMid.x - (touchStartMid.x - touchStartPan.x) * ratio;
                                viewerPanY = touchStartMid.y - (touchStartMid.y - touchStartPan.y) * ratio;
                            }
                            viewerZoom = newZoom;
                            clampViewerPan();
                            applyViewerZoom();
                            e.preventDefault();
                        } else if (viewerDragging && e.touches.length === 1) {
                            viewerPanX = viewerDragPanX + (e.touches[0].clientX - viewerDragStartX);
                            viewerPanY = viewerDragPanY + (e.touches[0].clientY - viewerDragStartY);
                            clampViewerPan();
                            applyViewerZoom();
                            e.preventDefault();
                        }
                    }, { passive: false });

                    viewerBody.addEventListener('touchend', (e) => {
                        if (e.touches.length < 2) touchIsPinch = false;
                        if (e.touches.length === 0) viewerDragging = false;
                    });
                }
            }

            // Focus only for explicit user opens; day-sync should not steal arrow-key focus.
            if (shouldFocus) {
                overlay.focus();
            }
        }

        async function syncPhotoViewerToDay(dayKey) {
            if (!window.ArcPhotos || !dayKey) return;
            const overlay = document.getElementById('photoViewer');
            if (!overlay || overlay.style.display === 'none') return; // viewer not open

            const token = ++photoViewerDaySyncToken;
            const photos = await ArcPhotos.getPhotosForDay(dayKey);
            if (token !== photoViewerDaySyncToken) return; // superseded by another day change
            if (!Array.isArray(photos) || photos.length === 0) return;

            // Keep items that have real thumbnails
            const renderable = photos.filter(p => p.thumbnail && p.thumbnail.size > 0);
            if (renderable.length === 0) return;
            renderable.sort((a, b) => new Date(a.date) - new Date(b.date));
            openPhotoViewer(renderable[0].id, renderable, { focus: false });
        }

        // Helper: get full-res URL for a photo ID
        function getPhotoFullUrl(photoId) {
            let url = ArcPhotos.getFullResUrl(photoId);
            if (!url) {
                const savedUrl = localStorage.getItem('arcPhotoServerUrl');
                if (savedUrl) url = `${savedUrl.replace(/\/+$/, '')}/api/full/${photoId}`;
            }
            return url;
        }

        function getPhotoPosterUrl(photoId) {
            const serverUrl = window.ArcPhotos && ArcPhotos.getServerUrl
                ? ArcPhotos.getServerUrl()
                : localStorage.getItem('arcPhotoServerUrl');
            if (!serverUrl) return null;
            return `${serverUrl.replace(/\/+$/, '')}/api/full/${photoId}?poster=1`;
        }

        function initPhotoViewerDrag(modal) {
            const header = document.getElementById('photoViewerHeader');
            if (!header) return;
            let isDragging = false;
            let startX, startY, startLeft, startTop;

            header.addEventListener('mousedown', (e) => {
                if (e.target.tagName === 'BUTTON') return;
                isDragging = true;
                startX = e.clientX;
                startY = e.clientY;
                const rect = modal.getBoundingClientRect();
                const parentRect = modal.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 };
                startLeft = rect.left - parentRect.left;
                startTop = rect.top - parentRect.top;
                // Kill any fitted/maximized transition before switching to
                // absolute positioning — otherwise clearing transform animates
                // visibly (the modal slides instead of snapping).
                modal.style.transition = 'none';
                modal.classList.remove('fitted');
                modal.style.transform = '';
                modal.style.position = 'absolute';
                modal.style.margin = '0';
                modal.style.left = startLeft + 'px';
                modal.style.top = startTop + 'px';
                // Re-enable transitions after the layout is committed
                requestAnimationFrame(() => { modal.style.transition = ''; });
                e.preventDefault();
            });
            document.addEventListener('mousemove', (e) => {
                if (!isDragging) return;
                e.preventDefault();
                modal.style.left = (startLeft + e.clientX - startX) + 'px';
                modal.style.top = (startTop + e.clientY - startY) + 'px';
            });
            document.addEventListener('mouseup', () => { isDragging = false; });
            modal.dataset.draggableInit = 'true';
        }

        function saveViewerSize() {
            const modal = document.getElementById('photoViewerModal');
            if (!modal) return;
            let state = 'default';
            if (modal.classList.contains('maximized')) state = 'maximized';
            else if (modal.classList.contains('fitted')) state = 'fitted';
            // For fitted state, use the inline-style target values instead of
            // getBoundingClientRect() which may return mid-transition dimensions.
            let width, height;
            if (state === 'fitted' && modal.style.width && modal.style.height) {
                width = modal.style.width;
                height = modal.style.height;
            } else {
                const rect = modal.getBoundingClientRect();
                width = Math.round(rect.width) + 'px';
                height = Math.round(rect.height) + 'px';
            }
            localStorage.setItem('arcPhotoViewerSize', JSON.stringify({
                width, height, state
            }));
        }

        function restoreViewerSize() {
            const modal = document.getElementById('photoViewerModal');
            if (!modal) return;
            const saved = localStorage.getItem('arcPhotoViewerSize');
            if (!saved) return;
            try {
                const { width, height, state } = JSON.parse(saved);
                modal.classList.remove('maximized', 'fitted');
                if (state === 'maximized') {
                    modal.classList.add('maximized');
                } else if (width && height) {
                    modal.style.width = width;
                    modal.style.height = height;
                    if (state === 'fitted') modal.classList.add('fitted');
                }
            } catch (e) { /* ignore corrupt data */ }
        }

        // Highlight the diary thumbnail and gallery slider item for the currently-viewed photo

        // Find the strip that owns a given photo ID (checks data-photo-ids, not just dayKey)
        function findStripForPhoto(photoId) {
            // First try direct thumbnail match (photos 1-8 are in the DOM)
            const thumb = markdownContent.querySelector(`.diary-photo-thumb[data-photo-id="${photoId}"]`);
            if (thumb) return { strip: thumb.closest('.diary-photo-strip'), thumb };
            // Overflow photo — search strips by their full photo ID list
            const allStrips = markdownContent.querySelectorAll('.diary-photo-strip[data-photo-ids]');
            for (const strip of allStrips) {
                const ids = strip.dataset.photoIds.split(',');
                if (ids.includes(String(photoId))) {
                    return { strip, thumb: null };
                }
            }
            return { strip: null, thumb: null };
        }

        // Saved strip scroll positions — restored when viewer closes
        const savedStripScrolls = new Map(); // strip element → original scrollLeft

        // Horizontally scroll a strip to centre a child element
        function scrollStripToChild(strip, el) {
            if (!strip || !el) return;
            // Save original scroll position on first interaction with this strip
            if (!savedStripScrolls.has(strip)) {
                savedStripScrolls.set(strip, strip.scrollLeft);
            }
            const stripRect = strip.getBoundingClientRect();
            const elRect = el.getBoundingClientRect();
            // Element's centre relative to strip's scroll content
            const elCentre = (elRect.left - stripRect.left) + strip.scrollLeft + (elRect.width / 2);
            const target = elCentre - (strip.clientWidth / 2);
            strip.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
        }

        // Vertically scroll the diary panel to reveal a highlighted photo strip
        function scrollDiaryToElement(el) {
            if (!el) return;
            const panel = document.getElementById('diaryPanel');
            if (!panel) return;
            const panelRect = panel.getBoundingClientRect();
            const elRect = el.getBoundingClientRect();
            // Already fully visible — nothing to do
            if (elRect.top >= panelRect.top && elRect.bottom <= panelRect.bottom) return;
            // Scroll so the strip is centred vertically in the diary panel
            const elCentre = (elRect.top - panelRect.top) + panel.scrollTop + (elRect.height / 2);
            const target = elCentre - (panel.clientHeight / 2);
            panel.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
        }

        function highlightDiaryThumb(photo) {
            // Remove previous highlights — diary strip thumbnails and "+more" badges
            const prevThumb = markdownContent.querySelector('.diary-photo-thumb-active');
            if (prevThumb) prevThumb.classList.remove('diary-photo-thumb-active');
            const prevMore = markdownContent.querySelector('.diary-photo-more-active');
            if (prevMore) {
                // Restore original "+N" text
                if (prevMore.dataset.originalText) {
                    prevMore.textContent = prevMore.dataset.originalText;
                    prevMore.style.backgroundImage = '';
                }
                prevMore.classList.remove('diary-photo-more-active');
            }
            // Remove previous highlights — gallery slider
            const prevSlider = document.querySelector('.photo-slider-item-active');
            if (prevSlider) prevSlider.classList.remove('photo-slider-item-active');

            if (!photo) {
                // Viewer closed — restore all strips to their original scroll positions
                for (const [strip, scrollLeft] of savedStripScrolls) {
                    strip.scrollTo({ left: scrollLeft, behavior: 'smooth' });
                }
                savedStripScrolls.clear();
                return;
            }

            const { strip, thumb } = findStripForPhoto(photo.id);

            if (thumb) {
                // Photo is in the visible 8 — highlight it and scroll strip horizontally
                thumb.classList.add('diary-photo-thumb-active');
                scrollStripToChild(strip, thumb);
                scrollDiaryToElement(strip);
            } else if (strip) {
                // Photo is in overflow — show its thumbnail in the "+more" badge
                const moreBtn = strip.querySelector('.diary-photo-more');
                if (moreBtn) {
                    if (!moreBtn.dataset.originalText) {
                        moreBtn.dataset.originalText = moreBtn.textContent;
                    }
                    const url = ArcPhotos.getThumbnailUrl(photo);
                    if (url) {
                        moreBtn.style.backgroundImage = `url(${url})`;
                        moreBtn.textContent = '';
                    }
                    moreBtn.classList.add('diary-photo-more-active');
                    scrollStripToChild(strip, moreBtn);
                    scrollDiaryToElement(strip);
                }
            }

            // Highlight gallery slider item and centre it in the gallery scroll
            const sliderItem = document.querySelector(`.photo-slider-item[data-photo-id="${photo.id}"]`);
            if (sliderItem) {
                sliderItem.classList.add('photo-slider-item-active');
                const grid = document.getElementById('photoSliderGrid');
                if (grid) {
                    const gridRect = grid.getBoundingClientRect();
                    const elRect = sliderItem.getBoundingClientRect();
                    const elCentre = (elRect.top - gridRect.top) + grid.scrollTop + (elRect.height / 2);
                    const target = elCentre - (grid.clientHeight / 2);
                    grid.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
                }
            }
        }

        function closePhotoViewer() {
            const overlay = document.getElementById('photoViewer');
            if (!overlay) return;
            setViewerLoading(false); // clean up spinner
            // Cancel any active iCloud polls
            icloudPollGeneration++;
            // Cancel any pending delayed video load
            if (pendingVideoLoadTimer) { clearTimeout(pendingVideoLoadTimer); pendingVideoLoadTimer = null; }
            // Exit fullscreen if active
            if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
            }
            // Clear thumbnail highlight
            highlightDiaryThumb(null);
            // Stop slideshow if playing
            if (slideshowPlaying) stopSlideshow();
            cancelAllKenBurns();
            resetViewerZoom();
            closeSlideshowSettings();
            // Reset cross-fade state
            crossFadeFront = 'A';
            const imgB = document.getElementById('photoViewerImgB');
            if (imgB) { imgB.style.display = 'none'; imgB.src = ''; imgB.style.opacity = '0'; }
            // Save size before resetting
            saveViewerSize();
            overlay.style.display = 'none';
            overlay.blur();
            // Pause any playing video and hide iCloud overlay
            const video = document.getElementById('photoViewerVideo');
            if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
            const icloudOverlay = document.getElementById('photoViewerICloudOverlay');
            if (icloudOverlay) icloudOverlay.style.display = 'none';
            // Reset modal position for next open
            const modal = document.getElementById('photoViewerModal');
            if (modal) {
                modal.style.position = '';
                modal.style.left = '';
                modal.style.top = '';
                modal.style.margin = '';
                modal.style.transform = '';
                modal.style.width = '';
                modal.style.height = '';
                modal.classList.remove('maximized', 'fitted');
            }
        }

        function togglePhotoViewerMaximize() {
            const overlay = document.getElementById('photoViewer');
            const modal = document.getElementById('photoViewerModal');
            if (!modal || !overlay) return;

            // If currently in fullscreen, exit
            if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
                return; // fullscreenchange handler will clean up the class
            }

            // Clear fitted state
            modal.classList.remove('fitted');
            modal.style.width = '';
            modal.style.height = '';
            modal.style.transform = '';

            // Request true fullscreen on the overlay
            modal.classList.add('maximized');
            modal.style.position = '';
            modal.style.left = '';
            modal.style.top = '';
            modal.style.margin = '';
            const el = overlay.requestFullscreen ? overlay :
                       overlay.webkitRequestFullscreen ? overlay : null;
            if (el) {
                (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch(() => {
                    // Fullscreen denied (e.g. file:// protocol) — keep CSS-only maximize
                });
            }
            saveViewerSize();
        }

        // Sync state when user exits fullscreen via Escape or browser UI
        document.addEventListener('fullscreenchange', () => {
            const overlay = document.getElementById('photoViewer');
            if (!document.fullscreenElement) {
                const modal = document.getElementById('photoViewerModal');
                if (modal) {
                    modal.classList.remove('maximized');
                    saveViewerSize();
                }
                if (overlay) overlay.classList.remove('fs-controls-visible');
                if (fsControlsTimer) { clearTimeout(fsControlsTimer); fsControlsTimer = null; }
            }
        });

        // Fullscreen controls auto-hide: show on mouse move, hide after idle.
        // Controls stay visible while the cursor is over the header or nav buttons.
        let fsControlsTimer = null;
        let fsMouseOverControls = false;

        function showFsControls() {
            const overlay = document.getElementById('photoViewer');
            if (!overlay || !document.fullscreenElement) return;
            overlay.classList.add('fs-controls-visible');
            scheduleFsHide();
        }

        function scheduleFsHide() {
            if (fsControlsTimer) clearTimeout(fsControlsTimer);
            fsControlsTimer = setTimeout(() => {
                if (fsMouseOverControls) {
                    // Cursor still over controls — postpone
                    scheduleFsHide();
                    return;
                }
                const overlay = document.getElementById('photoViewer');
                if (overlay) overlay.classList.remove('fs-controls-visible');
                fsControlsTimer = null;
            }, 2500);
        }

        document.addEventListener('mousemove', () => {
            if (document.fullscreenElement) showFsControls();
        });

        // Track whether cursor is over the header or nav buttons
        (function initFsHoverTracking() {
            const track = (el) => {
                if (!el) return;
                el.addEventListener('mouseenter', () => { fsMouseOverControls = true; });
                el.addEventListener('mouseleave', () => { fsMouseOverControls = false; });
            };
            // Wait for DOM — these elements exist from page load
            track(document.getElementById('photoViewerHeader'));
            document.querySelectorAll('.photo-viewer-nav').forEach(track);
        })();

        // Re-fit the viewer for newly loaded content when the user is in fitted
        // mode — stepping from a portrait photo to a landscape one (or vice
        // versa) would otherwise keep the previous photo's window shape until
        // the Fit button is pressed again.  Pass explicit dimensions when the
        // new content isn't in the front image yet (crossfade navigation).
        function refitViewerIfFitted(contentW, contentH) {
            const modal = document.getElementById('photoViewerModal');
            if (!modal || !modal.classList.contains('fitted')) return;
            if (document.fullscreenElement) return;
            if (slideshowPlaying) return; // slideshow manages its own window
            fitPhotoViewerToContent(contentW, contentH);
        }

        function fitPhotoViewerToContent(overrideW, overrideH) {
            const modal = document.getElementById('photoViewerModal');
            if (!modal) return;

            // Don't resize while in fullscreen
            if (document.fullscreenElement) return;

            // The Fit button always fits — it is not a toggle.  (The old
            // press-again-to-restore-default behaviour kept misfiring once
            // automatic re-fitting on photo change was added; use the maximize
            // button or resize the window manually to leave fitted mode.)

            // Exit maximized mode if active
            if (modal.classList.contains('maximized')) {
                modal.classList.remove('maximized');
            }

            // Get content dimensions — explicit override first (crossfade
            // navigation passes the incoming image's dimensions before it
            // becomes the front image), then whichever image is in front
            const video = document.getElementById('photoViewerVideo');
            const imgA = document.getElementById('photoViewerImg');
            const imgB = document.getElementById('photoViewerImgB');
            const img = crossFadeFront === 'A' ? imgA : imgB;
            let contentW = 0, contentH = 0;

            if (Number.isFinite(overrideW) && Number.isFinite(overrideH) && overrideW > 0 && overrideH > 0) {
                contentW = overrideW;
                contentH = overrideH;
            } else if (video && video.style.display !== 'none' && video.videoWidth) {
                contentW = video.videoWidth;
                contentH = video.videoHeight;
            } else if (img && img.naturalWidth) {
                contentW = img.naturalWidth;
                contentH = img.naturalHeight;
            } else if (imgA && imgA.naturalWidth) {
                // Fallback to imgA (e.g., before first transition)
                contentW = imgA.naturalWidth;
                contentH = imgA.naturalHeight;
            }

            if (!contentW || !contentH) return;

            const aspectRatio = contentW / contentH;

            // Get the header height for the calculation
            const header = document.getElementById('photoViewerHeader');
            const headerH = header ? header.offsetHeight : 40;

            // Determine available space by avoiding the diary panel and slide-outs
            // on the left, and the stats panel on the right.
            const pad = 20; // gap between photo viewer and panels
            const ww = window.innerWidth;
            const wh = window.innerHeight;

            // Left boundary — right edge of diary or any open slider
            let leftBound = 0;
            const diary = document.querySelector('.diary-float');
            if (diary && diary.offsetWidth > 0) {
                leftBound = diary.getBoundingClientRect().right;
            }
            // Slide-out panels (search results, photos, events) extend further right
            for (const sel of ['#searchResultsSlider', '#photoSlider', '#eventSlider']) {
                const el = document.querySelector(sel);
                if (el && el.classList.contains('open')) {
                    leftBound = Math.max(leftBound, el.getBoundingClientRect().right);
                }
            }

            // Right boundary — left edge of stats panel (if visible)
            let rightBound = ww;
            const stats = document.getElementById('statsFloat');
            if (stats && stats.style.display !== 'none' && stats.offsetWidth > 0) {
                rightBound = stats.getBoundingClientRect().left;
            }

            // Available space with padding
            const availW = Math.max(400, rightBound - leftBound - pad * 2);
            const availH = wh * 0.90;
            const bodyMaxH = availH - headerH;

            // Calculate optimal body size that fits the aspect ratio
            let bodyW, bodyH;
            if (bodyMaxH * aspectRatio <= availW) {
                // Height-limited: use full available height
                bodyH = bodyMaxH;
                bodyW = bodyH * aspectRatio;
            } else {
                // Width-limited: use full available width
                bodyW = availW;
                bodyH = bodyW / aspectRatio;
            }

            // Enforce minimums
            const modalW = Math.round(Math.max(400, bodyW));
            const modalH = Math.round(Math.max(300, bodyH + headerH));

            // Centre the modal in the available map area (between panels).
            // The overlay uses flex centering on the full viewport, so we
            // shift from viewport centre to the midpoint of the open area.
            const areaCenter = (leftBound + rightBound) / 2;
            const offsetX = Math.round(areaCenter - ww / 2);

            // Apply with transition
            modal.classList.add('fitted');
            modal.style.width = modalW + 'px';
            modal.style.height = modalH + 'px';

            // Position in the centre of the available map area
            modal.style.position = '';
            modal.style.left = '';
            modal.style.top = '';
            modal.style.margin = '';
            modal.style.transform = offsetX ? `translateX(${offsetX}px)` : '';
            saveViewerSize();
        }

        function flashNavButton(dir) {
            const btn = document.querySelector(dir < 0 ? '.photo-viewer-prev' : '.photo-viewer-next');
            if (!btn) return;
            // Restart animation by removing and re-adding the class
            btn.classList.remove('nav-flash');
            void btn.offsetWidth; // force reflow so the animation replays
            btn.classList.add('nav-flash');
        }

        function navigatePhoto(dir) {
            if (viewerPhotos.length === 0) return;
            flashNavButton(dir);
            if (slideshowPlaying) stopSlideshow();
            cancelAllKenBurns();
            resetViewerZoom();

            // Cancel any pending delayed video load from a previous navigation
            if (pendingVideoLoadTimer) {
                clearTimeout(pendingVideoLoadTimer);
                pendingVideoLoadTimer = null;
            }

            viewerIndex = (viewerIndex + dir + viewerPhotos.length) % viewerPhotos.length;
            navDirection = dir;

            // Hide iCloud overlay if it was showing from a previous video
            const icloudOvl = document.getElementById('photoViewerICloudOverlay');
            if (icloudOvl) icloudOvl.style.display = 'none';

            // Pause any playing video immediately so it doesn't keep playing behind the next image
            const video = document.getElementById('photoViewerVideo');
            if (video && video.style.display !== 'none') {
                video.pause();
                video.removeAttribute('src');
                video.load();
                video.style.display = 'none';
            }

            // Always use crossfade transition — for videos this shows the poster image,
            // giving instant visual feedback and letting the user flick past quickly.
            crossFadeToCurrentPhoto();

            // If landing on a video, schedule the actual video element load after a
            // short settle delay.  If the user navigates away before the timer fires
            // the load is cancelled, avoiding wasted network/decode work.
            const photo = viewerPhotos[viewerIndex];
            if (photo && photo.type === 'video') {
                const targetIdx = viewerIndex;
                pendingVideoLoadTimer = setTimeout(() => {
                    pendingVideoLoadTimer = null;
                    if (viewerIndex === targetIdx) {
                        loadVideoForCurrentPhoto(targetIdx);
                    }
                }, 600);
            }
        }

        function openPhotoInNewTab() {
            const photo = viewerPhotos[viewerIndex];
            if (!photo) return;
            let url = getPhotoFullUrl(photo.id);
            // Fallback to current viewer image
            if (!url) {
                const img = document.getElementById('photoViewerImg');
                if (img?.src) url = img.src;
            }
            if (url) {
                // Open in a named tab — subsequent clicks will reuse it
                externalViewerTab = window.open(url, 'arcPhotoViewer');
                // Close the inline viewer
                closePhotoViewer();
            }
        }

        async function showICloudDownloadOverlay(photo, videoEl, imgEl, targetIdx) {
            const overlay = document.getElementById('photoViewerICloudOverlay');
            const fill = document.getElementById('icloudProgressFill');
            const pctText = document.getElementById('icloudProgressText');
            const statusText = document.getElementById('icloudStatusText');
            if (!overlay) { console.warn('[iCloud] Overlay element not found in DOM'); return; }

            // Hide video — show placeholder photo behind the semi-transparent overlay
            videoEl.style.display = 'none';

            // Load derivative still image as backdrop (server is available — we just got a 202)
            // Stretch to fill viewer body — behind the blurred overlay it acts as a full-bleed background
            // ?poster=1 bypasses the iCloud fetch and serves the derivative JPEG at full resolution
            imgEl.style.display = '';
            imgEl.style.width = '100%';
            imgEl.style.height = '100%';
            imgEl.style.objectFit = 'cover';
            const serverUrl = ArcPhotos.getServerUrl();
            if (serverUrl) {
                const posterUrl = `${serverUrl}/api/full/${photo.id}?poster=1`;
                imgEl.onerror = () => {
                    // Poster failed (no derivative, or server not updated) — try thumbnail
                    imgEl.onerror = null;
                    imgEl.src = `${serverUrl}/api/thumbnail/${photo.id}`;
                };
                imgEl.src = posterUrl;
                imgEl.style.opacity = '1';
            }

            // Show overlay on top of the placeholder photo
            overlay.style.display = 'flex';
            fill.style.width = '0%';
            pctText.textContent = '0%';
            statusText.textContent = 'Downloading from iCloud\u2026';
            logDebug('[iCloud] Overlay shown with placeholder, polling for photo', photo.id);

            let result;
            const overlayTimeoutMs = 180000; // 3 minutes hard cap for viewer overlay
            let overlayTimeoutHandle = null;
            try {
                const requestPromise = ArcPhotos.requestICloudVideo(photo.id, (status) => {
                    if (viewerIndex !== targetIdx) return; // user navigated away
                    const pct = Math.round((status.progress || 0) * 100);
                    fill.style.width = pct + '%';
                    if (status.elapsed) {
                        pctText.textContent = `${pct}% \u2022 ${status.elapsed}s`;
                    } else {
                        pctText.textContent = `${pct}%`;
                    }
                    const isVid = photo.type === 'video';
                    if (status.status === 'copying' || status.status === 'done') {
                        statusText.textContent = isVid ? 'Saving video\u2026' : 'Saving photo\u2026';
                    } else if (status.status === 'exporting') {
                        statusText.textContent = isVid ? 'Exporting video\u2026' : 'Processing photo\u2026';
                    }
                });
                const timeoutPromise = new Promise((resolve) => {
                    overlayTimeoutHandle = setTimeout(() => {
                        resolve({ ready: false, error: 'iCloud download timed out in viewer' });
                    }, overlayTimeoutMs);
                });
                result = await Promise.race([requestPromise, timeoutPromise]);
            } catch (err) {
                console.error('[iCloud] requestICloudVideo error:', err);
                result = { ready: false, error: err.message };
            } finally {
                if (overlayTimeoutHandle) clearTimeout(overlayTimeoutHandle);
            }

            // Hide overlay but keep placeholder visible for crossfade
            overlay.style.display = 'none';
            imgEl.onerror = null;
            logDebug('[iCloud] Download result:', result);

            // User navigated away during download
            if (viewerIndex !== targetIdx) {
                imgEl.style.width = '';
                imgEl.style.height = '';
                imgEl.style.objectFit = '';
                return;
            }

            if (result && result.ready) {
                const isVid = photo.type === 'video';

                if (isVid) {
                    // VIDEO: crossfade from placeholder to video.
                    videoEl.style.position = 'absolute';
                    videoEl.style.top = '0';
                    videoEl.style.left = '0';
                    videoEl.style.display = 'block';
                    videoEl.style.opacity = '0'; // start invisible
                    const restoreVideoLayout = () => {
                        videoEl.style.position = '';
                        videoEl.style.top = '';
                        videoEl.style.left = '';
                        imgEl.style.display = 'none';
                        imgEl.style.width = '';
                        imgEl.style.height = '';
                        imgEl.style.objectFit = '';
                    };
                    videoEl.onerror = () => {
                        console.warn('[iCloud] Video element failed to play, falling back to image');
                        videoEl.style.display = 'none';
                        videoEl.style.position = '';
                        videoEl.style.top = '';
                        videoEl.style.left = '';
                        imgEl.style.width = '';
                        imgEl.style.height = '';
                        imgEl.style.objectFit = '';
                        const posterUrl = getPhotoPosterUrl(photo.id);
                        if (posterUrl) imgEl.src = posterUrl;
                        imgEl.style.opacity = '1';
                    };
                    videoEl.src = result.url;

                    // Wait for the first decoded frame before fading in
                    const startFade = () => {
                        videoEl.style.opacity = '1'; // CSS transition handles the fade
                        setTimeout(restoreVideoLayout, 600);
                    };
                    videoEl.onloadeddata = () => {
                        videoEl.onloadeddata = null;
                        if ('requestVideoFrameCallback' in videoEl) {
                            videoEl.requestVideoFrameCallback(startFade);
                        } else {
                            requestAnimationFrame(() => requestAnimationFrame(startFade));
                        }
                    };
                } else {
                    // PHOTO: crossfade from poster/thumbnail to full-res photo.
                    const fullImg = new Image();
                    fullImg.onload = () => {
                        if (viewerIndex !== targetIdx) return;
                        // Swap src to full-res — already at opacity 1 from the poster
                        imgEl.style.width = '';
                        imgEl.style.height = '';
                        imgEl.style.objectFit = '';
                        imgEl.src = result.url;
                        imgEl.style.opacity = '1';
                        logDebug('[iCloud] Photo loaded after iCloud download');
                    };
                    fullImg.onerror = () => {
                        // Full-res failed — poster/thumbnail stays visible
                        imgEl.style.width = '';
                        imgEl.style.height = '';
                        imgEl.style.objectFit = '';
                        console.warn('[iCloud] Full-res photo failed to load after download');
                    };
                    fullImg.src = result.url;
                }
            } else {
                // Download failed — restore normal img styling, placeholder stays visible
                imgEl.style.width = '';
                imgEl.style.height = '';
                imgEl.style.objectFit = '';
                console.warn('[iCloud] Download failed:', result?.error);
            }
        }

        /**
         * Show/hide the loading spinner and thumbnail preview in the photo viewer.
         * Called at the start of showViewerPhoto (show) and when the full-res image
         * loads or an error fallback fires (hide).
         *
         * The preview and spinner only appear after a short grace period (400ms).
         * If the full-res image loads before then, the user never sees either —
         * avoiding a distracting flash for fast loads (cached JPEGs, non-HEIC).
         */
        let _viewerLoadingTimer = null;

        function setViewerLoading(loading, photo) {
            const body = document.querySelector('.photo-viewer-body');
            const preview = document.getElementById('photoViewerPreview');
            if (!body) return;

            if (loading) {
                // Cancel any pending show from a previous call
                if (_viewerLoadingTimer) { clearTimeout(_viewerLoadingTimer); _viewerLoadingTimer = null; }

                // Delay showing spinner + preview so fast loads never flash them
                _viewerLoadingTimer = setTimeout(() => {
                    _viewerLoadingTimer = null;
                    // Re-check: full-res may have loaded during the grace period
                    const img = document.getElementById('photoViewerImg');
                    if (img && img.style.opacity === '1') return;

                    // Show spinner
                    if (!body.querySelector('.photo-viewer-loading')) {
                        const spinner = document.createElement('div');
                        spinner.className = 'photo-viewer-loading';
                        body.appendChild(spinner);
                    }

                    // Show blurred thumbnail preview if available
                    if (preview && photo) {
                        (async () => {
                            try {
                                const dbPhoto = await ArcPhotos.getPhotoById(photo.id);
                                if (dbPhoto?.thumbnail) {
                                    const thumbUrl = ArcPhotos.getThumbnailUrl(dbPhoto);
                                    if (thumbUrl) {
                                        preview.src = thumbUrl;
                                        preview.classList.add('visible');
                                    }
                                }
                            } catch (_) {}
                        })();
                    }
                }, 400);
            } else {
                // Cancel pending show — full-res arrived before grace period
                if (_viewerLoadingTimer) { clearTimeout(_viewerLoadingTimer); _viewerLoadingTimer = null; }

                // Remove spinner
                const existing = body.querySelector('.photo-viewer-loading');
                if (existing) existing.remove();

                // Hide preview
                if (preview) {
                    preview.classList.remove('visible');
                    preview.src = '';
                }
            }
        }

        async function showViewerPhoto() {
            icloudPollGeneration++; // Cancel any previous polls
            const photo = viewerPhotos[viewerIndex];
            if (!photo) return;
            const _perfT0 = PERF ? performance.now() : 0;
            resetViewerZoom();

            // Cancel any pending delayed video load from navigatePhoto
            if (pendingVideoLoadTimer) { clearTimeout(pendingVideoLoadTimer); pendingVideoLoadTimer = null; }

            // Highlight the matching diary thumbnail (or show in "+more" badge if beyond visible 8)
            highlightDiaryThumb(photo);

            const img = document.getElementById('photoViewerImg');
            const video = document.getElementById('photoViewerVideo');
            const info = document.getElementById('photoViewerInfo');
            if (!img) return;

            // Hide spinner whenever an image finishes loading (covers all code paths)
            // Pass the element's own dimensions to refit — this handler also fires
            // when crossfade navigation loads into imgA as the back buffer, and
            // measuring the front image there would re-fit to the OLD photo
            img.onload = () => {
                setViewerLoading(false);
                refitViewerIfFitted(img.naturalWidth, img.naturalHeight);
            };
            // Videos report their dimensions via loadedmetadata
            if (video) video.onloadedmetadata = () => refitViewerIfFitted(video.videoWidth, video.videoHeight);

            // Track which photo we're loading to prevent race conditions
            const targetIndex = viewerIndex;
            showingPosterFallback = false; // reset shared state

            // Pause any playing video when navigating away and hide iCloud overlay
            if (video) {
                video.pause();
                video.removeAttribute('src');
                video.load(); // reset
            }
            const icloudOvl = document.getElementById('photoViewerICloudOverlay');
            if (icloudOvl) icloudOvl.style.display = 'none';

            // Show loading spinner + thumbnail preview while full-res loads
            setViewerLoading(true, photo);

            // Toggle between photo and video display
            const isVideo = photo.type === 'video';

            if (isVideo && video) {
                // VIDEO: hide both elements initially — only show the right one when ready
                setViewerLoading(false); // no loading indicator for video
                img.style.display = 'none';
                video.style.display = 'none';
                // Hide cross-fade partner during normal navigation
                const imgB = document.getElementById('photoViewerImgB');
                if (imgB) { imgB.style.display = 'none'; imgB.src = ''; }

                const videoUrl = getPhotoFullUrl(photo.id);
                const posterUrl = getPhotoPosterUrl(photo.id);
                if (videoUrl) {
                    // Pre-flight check: is the video available or does it need iCloud download?
                    try {
                        const _perfVidHeadStart = PERF ? performance.now() : 0;
                        const checkResp = await fetch(videoUrl, { method: 'HEAD' });
                        if (PERF) {
                            const headMs = performance.now() - _perfVidHeadStart;
                            console.log(`[PERF] showViewerPhoto VIDEO HEAD preflight: ${headMs.toFixed(0)}ms (status=${checkResp.status}, id=${photo.id})`);
                        }
                        if (viewerIndex !== targetIndex) return; // user navigated away during fetch

                        // Some items are ZKIND=1 (video) in Apple Photos but the server
                        // only has a still image.  Detect via Content-Type and reclassify.
                        // Check status===200 specifically — 202 also satisfies .ok but
                        // has application/json content (iCloud download in progress).
                        const ct = checkResp.headers.get('Content-Type') || '';
                        if (checkResp.status === 200 && !ct.startsWith('video/')) {
                            photo.type = 'photo';
                            img.style.display = '';
                            img.src = videoUrl;  // server already returned the image
                            img.style.opacity = '1';
                        } else if (checkResp.status === 202) {
                            // Video needs iCloud download — show progress overlay (no video/img visible)
                            console.log(`[iCloud] Video needs download, showing overlay for ${photo.originalFilename || photo.filename}`);
                            showICloudDownloadOverlay(photo, video, img, targetIndex);
                            // Still set info bar (below) — fall through
                        } else if (checkResp.ok) {
                            // Video available — show and load normally
                            video.style.display = 'block';
                            video.onerror = () => {
                                video.style.display = 'none';
                                img.style.display = '';
                                if (posterUrl) img.src = posterUrl;
                                img.style.opacity = '1';
                            };
                            video.src = videoUrl;
                            video.style.opacity = '1';
                        } else {
                            // 404 or other error — fall back to still image
                            img.style.display = '';
                            if (posterUrl) img.src = posterUrl;
                            img.style.opacity = '1';
                        }
                    } catch (e) {
                        // Network error — try loading directly (works if server is just slow)
                        video.style.display = 'block';
                        video.onerror = () => {
                            video.style.display = 'none';
                            img.style.display = '';
                            if (posterUrl) img.src = posterUrl;
                            img.style.opacity = '1';
                        };
                        video.src = videoUrl;
                        video.style.opacity = '1';
                    }
                }
            } else {
                // PHOTO: show <img>, hide <video>
                if (video) video.style.display = 'none';
                img.style.display = '';
                const imgB = document.getElementById('photoViewerImgB');
                if (imgB) { imgB.style.display = 'none'; imgB.src = ''; }

                const fullUrl = getPhotoFullUrl(photo.id);
                const serverUrl = ArcPhotos.getServerUrl();
                const posterUrl = serverUrl ? `${serverUrl}/api/full/${photo.id}?poster=1` : null;
                img.style.opacity = '0';
                // Hide any previous unavailable message
                const unavailEl = document.getElementById('photoViewerUnavailable');
                if (unavailEl) unavailEl.style.display = 'none';
                const iCloudBusy = Date.now() < photoICloudBusyUntil;

                if (fullUrl) {
                    // Pre-flight check: is the photo available or does it need iCloud download?
                    try {
                        const _perfHeadStart = PERF ? performance.now() : 0;
                        const checkResp = await fetch(fullUrl, { method: 'HEAD' });
                        if (PERF) {
                            const headMs = performance.now() - _perfHeadStart;
                            const ext = photo.filename ? photo.filename.split('.').pop().toLowerCase() : '?';
                            console.log(`[PERF] showViewerPhoto HEAD preflight: ${headMs.toFixed(0)}ms (status=${checkResp.status}, ${ext}, id=${photo.id})`);
                        }
                        if (viewerIndex !== targetIndex) return;

                        const xFullRes = checkResp.headers.get('X-Full-Res');
                        if (checkResp.status === 202) {
                            // 202 = iCloud download started BUT no derivative exists
                            // (if derivative existed, server returns 200 + X-Full-Res header)
                            // Prefer IDB thumbnail; posterUrl would also fail
                            const dbPhoto = await ArcPhotos.getPhotoById(photo.id);
                            const thumbUrl = (dbPhoto?.thumbnail && viewerIndex === targetIndex)
                                ? ArcPhotos.getThumbnailUrl(dbPhoto) : null;
                            if (thumbUrl) {
                                img.src = thumbUrl;
                                img.style.opacity = '1';
                                showingPosterFallback = true;
                                const tag = document.getElementById('photoViewerPosterTag');
                                if (tag && photo.type !== 'video') tag.style.display = '';
                            } else if (posterUrl) {
                                // Last resort — poster might still work for some edge cases
                                img.src = posterUrl;
                                img.style.opacity = '1';
                                showingPosterFallback = true;
                            } else {
                                // Nothing available — show unavailable message
                                const unavailEl = document.getElementById('photoViewerUnavailable');
                                if (unavailEl) unavailEl.style.display = '';
                            }
                            console.log(`[iCloud] Download in progress (202), polling for ${photo.originalFilename || photo.filename}`);
                            // Poll until download completes
                            if (photo.type !== 'video') {
                                const myGen = icloudPollGeneration;
                                const pollPhotoId = photo.id;
                                const pollName = photo.originalFilename || photo.filename;
                                let pollCount = 0;
                                const maxPolls = 60;
                                const pollInterval = setInterval(async () => {
                                    if (icloudPollGeneration !== myGen) { clearInterval(pollInterval); return; }
                                    if (++pollCount > maxPolls) { clearInterval(pollInterval); return; }
                                    try {
                                        const pollResp = await fetch(fullUrl, { method: 'HEAD' });
                                        if (icloudPollGeneration !== myGen) { clearInterval(pollInterval); return; }
                                        const pollXFR = pollResp.headers.get('X-Full-Res');
                                        if (pollResp.status === 200 && !pollXFR) {
                                            clearInterval(pollInterval);
                                            const bustUrl = fullUrl + (fullUrl.includes('?') ? '&' : '?') + '_t=' + Date.now();
                                            const origImg = new Image();
                                            origImg.onload = () => {
                                                if (icloudPollGeneration !== myGen) return;
                                                img.src = bustUrl;
                                                showingPosterFallback = false;
                                                const tag = document.getElementById('photoViewerPosterTag');
                                                if (tag) tag.style.display = 'none';
                                                refreshDiaryThumbAfterICloud(pollPhotoId);
                                            };
                                            origImg.src = bustUrl;
                                        } else if (pollResp.status === 202) {
                                            // Still downloading — keep polling
                                        } else if (!pollResp.ok) {
                                            clearInterval(pollInterval);
                                        }
                                    } catch (_) {}
                                }, 3000);
                            }
                        } else if (checkResp.status === 503) {
                            // iCloud fetch queue is full (or helper unavailable). Show poster fallback immediately.
                            photoICloudBusyUntil = Date.now() + 30000; // 30s cooldown
                            if (posterUrl) {
                                img.src = posterUrl;
                                img.style.opacity = '1';
                                showingPosterFallback = true;
                            } else {
                                const dbPhoto = await ArcPhotos.getPhotoById(photo.id);
                                if (dbPhoto?.thumbnail && viewerIndex === targetIndex) {
                                    const thumbUrl = ArcPhotos.getThumbnailUrl(dbPhoto);
                                    if (thumbUrl) { img.src = thumbUrl; img.style.opacity = '1'; }
                                }
                            }
                            logDebug('[iCloud] /api/full returned 503, showing poster for photo', photo.id);
                        } else if (checkResp.ok && (xFullRes === 'downloading' || xFullRes === 'busy' || xFullRes === 'failed')) {
                            // Server is serving a derivative while iCloud download runs/failed.
                            // Show derivative immediately with iCloud Preview tag, then poll for the original.
                            // Use posterUrl (?poster=1) to reliably get the derivative image
                            // fullUrl could return 202 JSON if iCloud fetch is in-progress
                            const derivSrc = posterUrl || fullUrl;
                            const derivImg = new Image();
                            derivImg.onload = () => {
                                if (viewerIndex !== targetIndex) return;
                                img.src = derivSrc;
                                img.style.opacity = '1';
                                showingPosterFallback = true;
                                const tag = document.getElementById('photoViewerPosterTag');
                                if (tag && photo.type !== 'video') tag.style.display = '';
                            };
                            derivImg.onerror = async () => {
                                if (viewerIndex !== targetIndex) return;
                                // Fall back to IDB thumbnail
                                const dbPhoto = await ArcPhotos.getPhotoById(photo.id);
                                if (dbPhoto?.thumbnail && viewerIndex === targetIndex) {
                                    const thumbUrl = ArcPhotos.getThumbnailUrl(dbPhoto);
                                    if (thumbUrl) { img.src = thumbUrl; img.style.opacity = '1'; showingPosterFallback = true; }
                                }
                            };
                            derivImg.src = derivSrc;

                            // Poll for original to become available
                            // macOS Photos may continue downloading even after photo-fetch times out
                            {
                                const myGen2 = icloudPollGeneration;
                                const pollName2 = photo.originalFilename || photo.filename;
                                console.log(`[iCloud] Showing derivative (X-Full-Res: ${xFullRes}), polling for ${pollName2}`);
                                const pollPhotoId = photo.id;
                                let pollCount = 0;
                                const maxPolls = 60;
                                const pollInterval = setInterval(async () => {
                                    if (icloudPollGeneration !== myGen2) {
                                        clearInterval(pollInterval);
                                        return;
                                    }
                                    if (++pollCount > maxPolls) {
                                        clearInterval(pollInterval);
                                        return;
                                    }
                                    try {
                                        const pollResp = await fetch(fullUrl, { method: 'HEAD' });
                                        if (icloudPollGeneration !== myGen2) { clearInterval(pollInterval); return; }
                                        const pollXFR = pollResp.headers.get('X-Full-Res');
                                        if (pollResp.status === 200 && !pollXFR) {
                                            clearInterval(pollInterval);
                                            const bustUrl = fullUrl + (fullUrl.includes('?') ? '&' : '?') + '_t=' + Date.now();
                                            const origImg = new Image();
                                            origImg.onload = () => {
                                                if (icloudPollGeneration !== myGen2) return;
                                                img.src = bustUrl;
                                                showingPosterFallback = false;
                                                const tag = document.getElementById('photoViewerPosterTag');
                                                if (tag) tag.style.display = 'none';
                                                refreshDiaryThumbAfterICloud(pollPhotoId);
                                            };
                                            origImg.src = bustUrl;
                                        } else if (!pollResp.ok && pollResp.status !== 202) {
                                            clearInterval(pollInterval);
                                        }
                                    } catch (e) {
                                        console.log(`[iCloud] Poll network error for ${pollName2}:`, e.message);
                                    }
                                }, 3000);
                            }
                        } else if (checkResp.ok) {
                            // Photo available — load it
                            const _perfImgStart = PERF ? performance.now() : 0;
                            const fullImg = new Image();
                            fullImg.onload = () => {
                                if (viewerIndex !== targetIndex) return;
                                if (PERF) {
                                    const imgMs = performance.now() - _perfImgStart;
                                    const totalMs = performance.now() - _perfT0;
                                    const ext = photo.filename ? photo.filename.split('.').pop().toLowerCase() : '?';
                                    console.log(`[PERF] showViewerPhoto full-res load: ${imgMs.toFixed(0)}ms, TOTAL: ${totalMs.toFixed(0)}ms (${ext}, id=${photo.id})`);
                                    if (totalMs > 500) console.log(`[PERF] SLOW photo display: ${photo.originalFilename || photo.filename} took ${totalMs.toFixed(0)}ms`);
                                }
                                img.src = fullUrl;
                                img.style.opacity = '1';
                            };
                            fullImg.onerror = async () => {
                                if (viewerIndex !== targetIndex) return;
                                await showThumbOrUnavailable(photo, img, targetIndex);
                            };
                            fullImg.src = fullUrl;
                        } else {
                            // Server error — fall back to thumbnail
                            await showThumbOrUnavailable(photo, img, targetIndex);
                        }
                    } catch (e) {
                        // Network error — fall back to thumbnail
                        await showThumbOrUnavailable(photo, img, targetIndex);
                    }
                } else {
                    // No server — show thumbnail directly
                    await showThumbOrUnavailable(photo, img, targetIndex);
                }
            }

            // Show/hide iCloud preview tag
            const posterTag = document.getElementById('photoViewerPosterTag');
            if (posterTag) posterTag.style.display = (photo.type !== 'video' && showingPosterFallback) ? '' : 'none';

            // Info line
            if (info) {
                const d = new Date(photo.date);
                const dateStr = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
                const timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
                const camera = photo.cameraModel || '';
                const counter = viewerPhotos.length > 1 ? ` · ${viewerIndex + 1} / ${viewerPhotos.length}` : '';
                const sourceBadge = '';
                // Duration display for videos
                let durationStr = '';
                if (photo.type === 'video' && photo.duration) {
                    const mins = Math.floor(photo.duration / 60);
                    const secs = Math.floor(photo.duration % 60);
                    durationStr = ` · ${mins}:${secs.toString().padStart(2, '0')}`;
                }
                info.textContent = `${dateStr} ${timeStr}${camera ? ' · ' + camera : ''}${durationStr}${counter}${sourceBadge}`;
            }

            // Update prev/next visibility
            const prev = document.querySelector('.photo-viewer-prev');
            const next = document.querySelector('.photo-viewer-next');
            if (prev) prev.style.display = viewerPhotos.length > 1 ? 'flex' : 'none';
            if (next) next.style.display = viewerPhotos.length > 1 ? 'flex' : 'none';

            // Show/hide slideshow-related buttons
            const slideshowBtn = document.getElementById('photoViewerSlideshowBtn');
            const settingsBtn = document.getElementById('photoViewerSettingsBtn');
            if (slideshowBtn) slideshowBtn.style.display = viewerPhotos.length > 1 ? '' : 'none';
            if (settingsBtn) settingsBtn.style.display = viewerPhotos.length > 1 ? '' : 'none';

            // Update filename overlay and EXIF panel if visible
            updateFilenameBar();
            updateExifPanel();
        }

        // Photo import UI setup (start screen)
        async function setupPhotoImportUI() {
            if (!window.ArcPhotos) return;

            const connectBtn = document.getElementById('photoConnectBtn');
            const importBtn = document.getElementById('photoImportBtn');
            const repairBtn = document.getElementById('photoRepairBtn');
            const clearBtn = document.getElementById('photoClearBtn');
            const serverUrlInput = document.getElementById('photoServerUrl');
            const statusBadge = document.getElementById('photoStatusBadge');
            const importControls = document.getElementById('photoImportControls');
            const serverInfo = document.getElementById('photoServerInfo');
            const localStatus = document.getElementById('photoLocalStatus');

            // Restore saved server URL
            const savedUrl = ArcPhotos.getServerUrl();
            if (savedUrl && serverUrlInput) serverUrlInput.value = savedUrl;

            // Show local photo stats
            async function updateLocalStatus() {
                const stats = await ArcPhotos.getPhotoStats();
                if (stats && stats.count > 0) {
                    const first = new Date(stats.firstDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
                    const last = new Date(stats.lastDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
                    localStatus.textContent = `${stats.count.toLocaleString()} media imported · ${first} – ${last}`;
                    clearBtn.style.display = '';
                    if (repairBtn) repairBtn.style.display = '';
                    // Show photo buttons in diary toolbar
                    const menuItem = document.getElementById('photoGalleryMenuItem');
                    if (menuItem) menuItem.style.display = '';
                    const photosBtn = document.getElementById('photosBtn');
                    if (photosBtn) photosBtn.style.display = '';
                } else {
                    localStatus.textContent = 'No photos imported';
                    clearBtn.style.display = 'none';
                    if (repairBtn) repairBtn.style.display = 'none';
                }
            }
            await updateLocalStatus();

            // Auto-fill photo date range inputs from Arc diary coverage when blank.
            // Users can still override manually.
            async function initializePhotoDateRangeInputs() {
                const fromInput = document.getElementById('photoDateFrom');
                const toInput = document.getElementById('photoDateTo');
                if (!fromInput || !toInput) return;
                if ((fromInput.value && fromInput.value.trim()) || (toInput.value && toInput.value.trim())) return;

                try {
                    const dayKeys = await getAllDayKeysFromDB();
                    if (!Array.isArray(dayKeys) || dayKeys.length === 0) return;
                    const sorted = [...dayKeys].sort();
                    const earliestDay = sorted[0];
                    const today = new Date();
                    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                    fromInput.value = earliestDay;
                    toInput.value = todayKey;
                } catch (e) {
                    // Leave inputs unchanged if date bounds can't be determined.
                }
            }
            await initializePhotoDateRangeInputs();

            // Connect button — saved/active state pattern
            function setPhotoConnectedAppearance() {
                if (!connectBtn) return;
                connectBtn.textContent = 'Connected';
                connectBtn.style.cssText = 'width:auto; flex:none; padding:8px 12px; background:var(--bg-app); color:var(--text-secondary); border:none; border-radius:8px; font-size:13px; font-weight:600; white-space:nowrap; cursor:default;';
                connectBtn.disabled = true;
                if (serverUrlInput) serverUrlInput.style.opacity = '0.7';
            }
            function setPhotoDisconnectedAppearance() {
                if (!connectBtn) return;
                connectBtn.textContent = 'Connect';
                connectBtn.style.cssText = 'width:auto; flex:none; padding:10px 16px; background:var(--accent); color:white; border:none; border-radius:8px; font-size:13px; font-weight:600; white-space:nowrap; cursor:pointer;';
                connectBtn.disabled = false;
                if (serverUrlInput) serverUrlInput.style.opacity = '1';
            }

            if (connectBtn) {
                connectBtn.onclick = async () => {
                    const url = serverUrlInput?.value?.trim();
                    if (!url) return;
                    connectBtn.textContent = '...';
                    try {
                        const status = await ArcPhotos.checkServer(url);
                        statusBadge.textContent = 'Connected';
                        statusBadge.style.background = '#34C75920';
                        statusBadge.style.color = '#34C759';
                        serverInfo.textContent = `${status.photoCount.toLocaleString()} photos in library`;
                        importControls.style.display = '';
                        setPhotoConnectedAppearance();
                    } catch (e) {
                        statusBadge.textContent = 'Failed';
                        statusBadge.style.background = '#FF3B3020';
                        statusBadge.style.color = '#FF3B30';
                        importControls.style.display = 'none';
                        setPhotoDisconnectedAppearance();
                    }
                };
                // On focus, enable editing if currently connected
                if (serverUrlInput) {
                    serverUrlInput.onfocus = () => {
                        if (connectBtn.disabled) {
                            serverUrlInput.style.opacity = '1';
                            connectBtn.textContent = 'Connect';
                            connectBtn.style.cssText = 'width:auto; flex:none; padding:10px 16px; background:var(--accent); color:white; border:none; border-radius:8px; font-size:13px; font-weight:600; white-space:nowrap; cursor:pointer;';
                            connectBtn.disabled = false;
                        }
                    };
                    serverUrlInput.onblur = (e) => {
                        if (e.relatedTarget === connectBtn) return;
                        // Revert if still connected and URL unchanged
                        if (ArcPhotos.isServerAvailable() && serverUrlInput.value.trim() === ArcPhotos.getServerUrl()) {
                            setPhotoConnectedAppearance();
                        }
                    };
                }
            }

            // Import button
            if (importBtn) {
                importBtn.onclick = async () => {
                    importBtn.disabled = true;
                    importBtn.textContent = 'Importing...';
                    const progressBar = document.getElementById('photoImportProgress');
                    const progressFill = document.getElementById('photoProgressFill');
                    const progressText = document.getElementById('photoProgressText');
                    if (progressBar) progressBar.style.display = '';

                    try {
                        const fromDate = document.getElementById('photoDateFrom')?.value;
                        const toDate = document.getElementById('photoDateTo')?.value;
                        const today = new Date();
                        const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                        let importOpts = {};
                        if (fromDate && toDate) {
                            importOpts = { startDate: fromDate, endDate: toDate };
                        } else if (fromDate && !toDate) {
                            // Open-ended import from chosen start date through today.
                            importOpts = { startDate: fromDate, endDate: todayKey };
                        }
                        // If no explicit photo range is set, bound import to Arc diary coverage.
                        // This avoids importing years of unrelated legacy media before timeline data starts.
                        if (!importOpts.startDate || !importOpts.endDate) {
                            try {
                                const dayKeys = await getAllDayKeysFromDB();
                                if (Array.isArray(dayKeys) && dayKeys.length > 0) {
                                    const sorted = [...dayKeys].sort();
                                    const earliestDay = sorted[0];
                                    if (!importOpts.startDate) importOpts.startDate = earliestDay;
                                    if (!importOpts.endDate) importOpts.endDate = todayKey;
                                    console.log(`📷 Photo import auto-range: ${earliestDay} to ${todayKey}`);
                                }
                            } catch (e) {
                                // Fallback to existing import behavior if Arc day bounds are unavailable.
                            }
                        }
                        const result = await ArcPhotos.importPhotos((p) => {
                            if (progressFill) progressFill.style.width = `${p.percent || 0}%`;
                            if (progressText) {
                                if (p.message) {
                                    progressText.textContent = p.message;
                                } else if (p.phase === 'thumbnails') {
                                    progressText.textContent = `${(p.imported || 0).toLocaleString()} of ${(p.total || 0).toLocaleString()} media...`;
                                }
                            }
                        }, importOpts);
                        let doneMsg = `Done — ${result.imported} imported`;
                        if (result.skipped > 0) {
                            doneMsg += `, ${result.skipped} skipped`;
                            const sb = result.skipBreakdown;
                            if (sb && sb.noOriginal > 0) {
                                doneMsg += ` (${sb.noOriginal} not downloaded from iCloud)`;
                                if (Array.isArray(sb.unavailableSample) && sb.unavailableSample.length > 0) {
                                    console.log('Sample unavailable media (up to 20):');
                                    console.table(sb.unavailableSample);
                                }
                                if (sb.unavailableByType && Object.keys(sb.unavailableByType).length > 0) {
                                    console.log('Unavailable media by type:');
                                    console.table(sb.unavailableByType);
                                }
                                if (sb.unavailableByUtiTop && Object.keys(sb.unavailableByUtiTop).length > 0) {
                                    console.log('Unavailable media by UTI (top):');
                                    console.table(sb.unavailableByUtiTop);
                                }
                                if (sb.unavailableByType && Object.keys(sb.unavailableByType).length > 0) {
                                    const topType = Object.entries(sb.unavailableByType).sort((a, b) => b[1] - a[1])[0];
                                    if (topType && topType[1] > 0) {
                                        doneMsg += ` • top missing type: ${topType[0]} (${topType[1]})`;
                                    }
                                }
                            }
                        }
                        if (progressText) progressText.textContent = doneMsg;
                        // Reset bar on completion — green flash then fade out
                        if (progressFill) {
                            progressFill.style.width = '100%';
                            progressFill.style.background = 'linear-gradient(90deg, #34C759, #30D158)';
                            setTimeout(() => {
                                progressFill.style.transition = 'width 0.6s, opacity 0.6s';
                                progressFill.style.opacity = '0';
                                setTimeout(() => {
                                    progressFill.style.width = '0%';
                                    progressFill.style.opacity = '1';
                                    progressFill.style.background = '';
                                    progressFill.style.transition = 'width 0.3s';
                                }, 700);
                            }, 1500);
                        }
                        await updateLocalStatus();
                    } catch (e) {
                        if (progressText) progressText.textContent = `Error: ${e.message}`;
                        if (progressFill) {
                            progressFill.style.width = '0%';
                            progressFill.style.background = '';
                        }
                    }
                    importBtn.disabled = false;
                    importBtn.textContent = 'Import Photos';
                };
            }

            // Repair button — re-fetch missing/corrupt thumbnails
            if (repairBtn) {
                repairBtn.onclick = async () => {
                    repairBtn.disabled = true;
                    repairBtn.textContent = 'Repairing...';
                    const progressBar = document.getElementById('photoImportProgress');
                    const progressFill = document.getElementById('photoProgressFill');
                    const progressText = document.getElementById('photoProgressText');
                    if (progressBar) progressBar.style.display = '';

                    try {
                        // Reset server failure cache so previously failed photos get retried
                        await ArcPhotos.resetServerFailures();
                        const result = await ArcPhotos.repairThumbnails((p) => {
                            if (progressFill) progressFill.style.width = `${p.percent || 0}%`;
                            if (progressText) progressText.textContent = `Repaired ${p.repaired} of ${p.total}${p.failed ? ` (${p.failed} failed)` : ''}`;
                        });
                        let repairMsg = `Done — ${result.repaired} repaired, ${result.failed} failed`;
                        if (result.failed > 0 && result.repaired === 0) {
                            repairMsg += ' (originals likely not downloaded from iCloud)';
                        }
                        if (progressText) progressText.textContent = repairMsg;
                    } catch (e) {
                        if (progressText) progressText.textContent = `Error: ${e.message}`;
                    }
                    repairBtn.disabled = false;
                    repairBtn.textContent = 'Repair';
                };
            }

            // Clear button
            if (clearBtn) {
                clearBtn.onclick = async () => {
                    if (!confirm('Remove all imported photos from the browser database?')) return;
                    const origText = clearBtn.textContent;
                    clearBtn.disabled = true;
                    clearBtn.textContent = 'Clearing...';
                    try {
                        await ArcPhotos.clearPhotos((deleted, total) => {
                            clearBtn.textContent = `Clearing ${deleted.toLocaleString()} / ${total.toLocaleString()}`;
                        });
                    } catch (e) {
                        console.error('Photo clear error:', e);
                    }
                    clearBtn.disabled = false;
                    clearBtn.textContent = origText;
                    await updateLocalStatus();
                    const menuItem = document.getElementById('photoGalleryMenuItem');
                    if (menuItem) menuItem.style.display = 'none';
                    const photosBtn = document.getElementById('photosBtn');
                    if (photosBtn) photosBtn.style.display = 'none';
                };
            }

            // Auto-connect to photo server if a URL is saved
            const autoUrl = serverUrlInput?.value?.trim();
            if (autoUrl) {
                try {
                    const status = await ArcPhotos.checkServer(autoUrl);
                    if (statusBadge) {
                        statusBadge.textContent = 'Connected';
                        statusBadge.style.background = '#34C75920';
                        statusBadge.style.color = '#34C759';
                    }
                    if (serverInfo) serverInfo.textContent = `${status.photoCount.toLocaleString()} photos in library`;
                    if (importControls) importControls.style.display = '';
                    setPhotoConnectedAppearance();
                } catch (e) {
                    // Server not running — leave as "Not connected", no error shown
                }
            }
        }

        // --- Filename overlay ---

        function toggleFilenameOverlay() {
            showFilenameOverlay = !showFilenameOverlay;
            localStorage.setItem('arcPhotoViewerShowFilename', showFilenameOverlay ? '1' : '0');
            const bar = document.getElementById('photoViewerFilenameBar');
            const btn = document.getElementById('photoViewerFilenameBtn');
            // Don't show filename strip while EXIF panel is open (it already shows the filename)
            if (bar) bar.style.display = (showFilenameOverlay && !showExifPanel) ? '' : 'none';
            if (btn) btn.classList.toggle('active', showFilenameOverlay);
            if (showFilenameOverlay) updateFilenameBar();
        }

        function photoDisplayName(photo) {
            if (photo.title) return photo.title;
            // Prefer originalFilename (camera name like IMG_1234.HEIC) over
            // filename which can be an iCloud UUID
            const raw = photo.originalFilename || photo.filename || '';
            // If it looks like a UUID, don't show it
            if (/^[0-9A-F]{8}-[0-9A-F]{4}-/i.test(raw)) return '';
            return raw;
        }

        function updateFilenameBar() {
            const span = document.getElementById('photoViewerFilename');
            if (!span || !showFilenameOverlay) return;
            const photo = viewerPhotos[viewerIndex];
            if (!photo) { span.textContent = ''; return; }

            if (photo.title !== undefined) {
                // Title already known (fetched or confirmed absent)
                span.textContent = photoDisplayName(photo);
                return;
            }

            // Show clean filename immediately while fetching title from server
            span.textContent = photoDisplayName(photo);
            const serverUrl = window.ArcPhotos && ArcPhotos.getServerUrl();
            if (!serverUrl) { photo.title = null; return; }

            const photoId = photo.id;
            fetch(`${serverUrl}/api/photos/info/${photoId}`, { signal: AbortSignal.timeout(3000) })
                .then(r => r.ok ? r.json() : null)
                .then(info => {
                    photo.title = info && info.title ? info.title : null;
                    if (viewerPhotos[viewerIndex] === photo && showFilenameOverlay) {
                        span.textContent = photoDisplayName(photo);
                    }
                })
                .catch(() => { photo.title = null; });
        }

        // --- EXIF metadata panel ---

        let showExifPanel = localStorage.getItem('arcPhotoViewerShowExif') === '1';

        function toggleExifPanel() {
            showExifPanel = !showExifPanel;
            localStorage.setItem('arcPhotoViewerShowExif', showExifPanel ? '1' : '0');
            const panel = document.getElementById('photoViewerExif');
            const btn = document.getElementById('photoViewerExifBtn');
            const fnBar = document.getElementById('photoViewerFilenameBar');
            if (panel) panel.style.display = showExifPanel ? '' : 'none';
            if (btn) btn.classList.toggle('active', showExifPanel);
            if (showExifPanel) {
                // EXIF includes filename — hide the filename strip while EXIF is open
                if (fnBar && showFilenameOverlay) fnBar.style.display = 'none';
                updateExifPanel();
            } else {
                // Restore filename strip if it was enabled
                if (fnBar && showFilenameOverlay) fnBar.style.display = '';
            }
        }
        window.toggleExifPanel = toggleExifPanel;

        function updateExifPanel() {
            const panel = document.getElementById('photoViewerExif');
            if (!panel || !showExifPanel) return;
            const photo = viewerPhotos[viewerIndex];
            if (!photo) { panel.innerHTML = ''; return; }

            const rows = [];

            // Filename and ID
            const name = photo.originalFilename || photo.filename || '';
            if (name && !/^[0-9A-F]{8}-[0-9A-F]{4}-/i.test(name)) {
                rows.push(['File', name]);
            }
            if (photo.id) {
                rows.push(['ID', photo.id]);
            }

            // Date & time
            if (photo.date) {
                const d = new Date(photo.date);
                rows.push(['Date', d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })]);
                rows.push(['Time', d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })]);
            }

            // Camera
            const make = photo.cameraMake || '';
            const model = photo.cameraModel || '';
            if (make || model) {
                // Avoid duplication if model already contains make (e.g. "Apple iPhone 15 Pro")
                let camera = model;
                if (make && model && !model.toLowerCase().startsWith(make.toLowerCase())) {
                    camera = `${make} ${model}`;
                } else if (make && !model) {
                    camera = make;
                }
                rows.push(['Camera', camera]);
            }

            // Dimensions
            if (photo.width && photo.height) {
                const mp = ((photo.width * photo.height) / 1e6).toFixed(1);
                rows.push(['Size', `${photo.width} × ${photo.height}  (${mp} MP)`]);
            }

            // Type
            if (photo.type === 'video') {
                let typeStr = 'Video';
                if (photo.duration) {
                    const mins = Math.floor(photo.duration / 60);
                    const secs = Math.floor(photo.duration % 60);
                    typeStr += ` · ${mins}:${secs.toString().padStart(2, '0')}`;
                }
                rows.push(['Type', typeStr]);
            }

            // GPS
            if (photo.latitude != null && photo.longitude != null) {
                const lat = photo.latitude.toFixed(6);
                const lng = photo.longitude.toFixed(6);
                rows.push(['GPS', `${lat}, ${lng}`]);
            }

            // iCloud status
            if (photo.icloud) {
                rows.push(['Source', '☁ iCloud (no local original)']);
            }

            if (rows.length === 0) {
                panel.innerHTML = '<span style="color:rgba(255,255,255,0.4);">No metadata available</span>';
                return;
            }

            panel.innerHTML = '<table>' + rows.map(([label, value]) =>
                `<tr><td>${label}</td><td>${value}</td></tr>`
            ).join('') + '</table>';

            // Lazy-fetch extra info from server (title, cameraMake if missing)
            if (photo._exifFetched) return;
            const serverUrl = window.ArcPhotos && ArcPhotos.getServerUrl();
            if (!serverUrl) return;
            photo._exifFetched = true;
            fetch(`${serverUrl}/api/photos/info/${photo.id}`, { signal: AbortSignal.timeout(3000) })
                .then(r => r.ok ? r.json() : null)
                .then(info => {
                    if (!info) return;
                    // Merge in fields not yet on the photo object
                    if (info.title && !photo.title) photo.title = info.title;
                    if (info.cameraMake && !photo.cameraMake) photo.cameraMake = info.cameraMake;
                    if (info.cameraModel && !photo.cameraModel) photo.cameraModel = info.cameraModel;
                    if (info.width && !photo.width) photo.width = info.width;
                    if (info.height && !photo.height) photo.height = info.height;
                    if (info.originalFilename && !photo.originalFilename) photo.originalFilename = info.originalFilename;
                    // Re-render if still on the same photo
                    if (viewerPhotos[viewerIndex] === photo && showExifPanel) updateExifPanel();
                })
                .catch(() => {});
        }

        // --- Slideshow ---

        function toggleSlideshow() {
            if (slideshowPlaying) {
                stopSlideshow();
            } else {
                startSlideshow();
            }
        }

        function startSlideshow() {
            if (viewerPhotos.length <= 1) return;
            resetViewerZoom();
            // Cancel any pending delayed video load
            if (pendingVideoLoadTimer) { clearTimeout(pendingVideoLoadTimer); pendingVideoLoadTimer = null; }

            // Sort photos chronologically so slideshow order is predictable
            // (map popup opens can leave viewerPhotos in arbitrary order)
            const currentId = viewerPhotos[viewerIndex]?.id;
            viewerPhotos.sort((a, b) => new Date(a.date) - new Date(b.date));
            if (currentId != null) {
                const newIdx = viewerPhotos.findIndex(p => p.id === currentId);
                if (newIdx !== -1) viewerIndex = newIdx;
            }

            // Auto-fit viewer when slideshow starts (fit is idempotent — if the
            // window is already fitted this just re-asserts the same geometry)
            if (slideshowAutoFit && !document.fullscreenElement) {
                fitPhotoViewerToContent();
            }

            slideshowPlaying = true;
            const btn = document.getElementById('photoViewerSlideshowBtn');
            const speedBtn = document.getElementById('photoViewerSpeedBtn');
            if (btn) { btn.textContent = '\u23F8'; btn.classList.add('active'); } // ⏸
            if (speedBtn) { speedBtn.style.display = ''; speedBtn.textContent = (slideshowSpeed / 1000) + 's'; }

            // Ken Burns on the first displayed image is handled by the first
            // slideshowAdvance → crossFadeToCurrentPhoto transition.  Starting it
            // here would cause a jarring object-fit: contain → cover jump because
            // the image is already visible at its letterboxed size.

            slideshowTimer = setInterval(() => slideshowAdvance(), slideshowSpeed);
        }

        function stopSlideshow() {
            slideshowPlaying = false;
            if (slideshowTimer) { clearInterval(slideshowTimer); slideshowTimer = null; }
            const btn = document.getElementById('photoViewerSlideshowBtn');
            const speedBtn = document.getElementById('photoViewerSpeedBtn');
            if (btn) { btn.textContent = '\u25B6'; btn.classList.remove('active'); } // ▶
            if (speedBtn) speedBtn.style.display = 'none';
            cancelAllKenBurns();
            slideshowPreloaded = { index: -1, url: null };
        }

        function slideshowAdvance() {
            if (viewerPhotos.length === 0) return;
            // Find next non-video photo (skip videos)
            let nextIndex = viewerIndex;
            let attempts = 0;
            do {
                nextIndex = (nextIndex + 1) % viewerPhotos.length;
                attempts++;
                if (attempts > viewerPhotos.length) { stopSlideshow(); return; } // all videos
            } while (viewerPhotos[nextIndex].type === 'video');
            viewerIndex = nextIndex;
            navDirection = 1; // slideshow always advances forward
            crossFadeToCurrentPhoto();
        }

        // Preloaded image cache for slideshow look-ahead
        let slideshowPreloaded = { index: -1, url: null };

        // Poll generation — incremented on every navigation, cancels all previous polls
        let icloudPollGeneration = 0;
        let showingPosterFallback = false; // shared between showViewerPhoto and crossFadeToCurrentPhoto

        function crossFadeToCurrentPhoto() {
            // Cancel any in-flight iCloud polls from previous photos
            icloudPollGeneration++;
            const photo = viewerPhotos[viewerIndex];
            if (!photo) return;

            // Update diary/gallery highlights
            highlightDiaryThumb(photo);

            const imgA = document.getElementById('photoViewerImg');
            const imgB = document.getElementById('photoViewerImgB');
            const video = document.getElementById('photoViewerVideo');
            if (!imgA || !imgB) return;

            // Hide video if it was showing
            if (video) { video.pause(); video.style.display = 'none'; }

            const front = crossFadeFront === 'A' ? imgA : imgB;
            const back  = crossFadeFront === 'A' ? imgB : imgA;
            const targetIndex = viewerIndex;
            const fullUrl = getPhotoFullUrl(photo.id);
            const serverUrl = ArcPhotos.getServerUrl();
            const posterUrl = serverUrl ? `${serverUrl}/api/full/${photo.id}?poster=1` : null;

            const applyTransition = (url) => {
                if (viewerIndex !== targetIndex) return;
                // Set cover mode on incoming image before it becomes visible
                if (kenBurnsEnabled) back.classList.add('ken-burns-active');
                // Preload into an Image object first, only transition when fully decoded
                const ready = new Image();
                ready.onload = () => {
                    if (viewerIndex !== targetIndex) return;
                    back.src = url;
                    // Re-fit the viewer window for the incoming photo's shape
                    // (no-op unless the viewer is in fitted mode)
                    refitViewerIfFitted(ready.naturalWidth, ready.naturalHeight);
                    switch (slideshowTransition) {
                        case 'slide':      transitionSlide(front, back, targetIndex); break;
                        case 'zoom':       transitionZoom(front, back, targetIndex); break;
                        case 'fade-black': transitionFadeBlack(front, back, targetIndex); break;
                        default:           transitionCrossfade(front, back, targetIndex);
                    }
                    // Preload next slide in background
                    preloadNextSlide(targetIndex);
                };
                ready.onerror = async () => {
                    // URL failed to decode — try IDB thumbnail before giving up
                    if (viewerIndex !== targetIndex) return;
                    const thumbUrl = await fallbackThumbnailUrl(photo, targetIndex);
                    if (thumbUrl && viewerIndex === targetIndex) {
                        back.src = thumbUrl;
                        // Thumbnail dims may differ from the photo's — use metadata
                        refitViewerIfFitted(photo.width, photo.height);
                        switch (slideshowTransition) {
                            case 'slide':      transitionSlide(front, back, targetIndex); break;
                            case 'zoom':       transitionZoom(front, back, targetIndex); break;
                            case 'fade-black': transitionFadeBlack(front, back, targetIndex); break;
                            default:           transitionCrossfade(front, back, targetIndex);
                        }
                    } else if (viewerIndex === targetIndex) {
                        // Nothing to show — display unavailable overlay
                        const unavailEl = document.getElementById('photoViewerUnavailable');
                        if (unavailEl) unavailEl.style.display = '';
                    }
                };
                ready.src = url;
            };

            // Hide iCloud Preview tag by default — only re-shown if needsPoll
            {
                const tag = document.getElementById('photoViewerPosterTag');
                if (tag) tag.style.display = 'none';
                showingPosterFallback = false;
            }
            // Hide unavailable message from previous photo
            {
                const unavailEl = document.getElementById('photoViewerUnavailable');
                if (unavailEl) unavailEl.style.display = 'none';
            }

            // For video items, use poster URL directly — don't send the video URL
            // through resolvePhotoUrl which would try to preload it as an Image.
            if (photo.type === 'video') {
                if (posterUrl) {
                    applyTransition(posterUrl);
                } else {
                    // No server — try thumbnail from IndexedDB
                    fallbackThumbnailUrl(photo, targetIndex).then(url => {
                        if (url && viewerIndex === targetIndex) applyTransition(url);
                    });
                }
            } else if (slideshowPreloaded.index === targetIndex && slideshowPreloaded.url) {
                // Check if this slide was already preloaded
                applyTransition(slideshowPreloaded.url);
                slideshowPreloaded = { index: -1, url: null };
            } else {
                // Resolve the best URL, mirroring showViewerPhoto's iCloud-aware logic
                resolvePhotoUrl(photo, fullUrl, posterUrl, targetIndex).then(async result => {
                    // Handle both old string return and new {url, needsPoll} format
                    let url = typeof result === 'string' ? result : result?.url;
                    const needsPoll = typeof result === 'object' && result?.needsPoll;
                    // Fallback: if resolve returned null, try poster → thumbnail → unavailable
                    if (!url && viewerIndex === targetIndex) {
                        if (posterUrl) {
                            url = posterUrl;
                        } else {
                            url = await fallbackThumbnailUrl(photo, targetIndex);
                        }
                        if (!url) {
                            // Nothing to show — display unavailable message on front image
                            const unavailEl = document.getElementById('photoViewerUnavailable');
                            if (unavailEl) unavailEl.style.display = '';
                        }
                    }
                    if (url && viewerIndex === targetIndex) {
                        applyTransition(url);
                        // Show iCloud Preview tag for derivatives
                        if (needsPoll) {
                            showingPosterFallback = true;
                            const tag = document.getElementById('photoViewerPosterTag');
                            if (tag) tag.style.display = '';
                        } else {
                            showingPosterFallback = false;
                            const tag = document.getElementById('photoViewerPosterTag');
                            if (tag) tag.style.display = 'none';
                        }
                    }
                    // Poll for iCloud original to become available
                    if (needsPoll && fullUrl && photo.type !== 'video') {
                        const myGen = icloudPollGeneration;
                        const pollName = photo.originalFilename || photo.filename;
                        console.log(`[iCloud] Derivative shown, polling for ${pollName}`);
                        const pollPhotoId = photo.id;
                        let pollCount = 0;
                        const maxPolls = 60;
                        const pollInterval = setInterval(async () => {
                            // Generation check — any navigation cancels this poll
                            if (icloudPollGeneration !== myGen) {
                                clearInterval(pollInterval);
                                return;
                            }
                            if (++pollCount > maxPolls) {
                                clearInterval(pollInterval);
                                return;
                            }
                            try {
                                const pollResp = await fetch(fullUrl, { method: 'HEAD' });
                                if (icloudPollGeneration !== myGen) { clearInterval(pollInterval); return; }
                                const pollXFR = pollResp.headers.get('X-Full-Res');
                                if (pollResp.status === 200 && !pollXFR) {
                                    clearInterval(pollInterval);
                                    console.log(`[iCloud] Original ready! Swapping full-res for ${pollName}`);
                                    const bustUrl = fullUrl + (fullUrl.includes('?') ? '&' : '?') + '_t=' + Date.now();
                                    const origImg = new Image();
                                    origImg.onload = () => {
                                        // Final generation check — must still be on same photo
                                        if (icloudPollGeneration !== myGen) return;
                                        const curFront = crossFadeFront === 'A'
                                            ? document.getElementById('photoViewerImg')
                                            : document.getElementById('photoViewerImgB');
                                        if (curFront) curFront.src = bustUrl;
                                        showingPosterFallback = false;
                                        const tag = document.getElementById('photoViewerPosterTag');
                                        if (tag) tag.style.display = 'none';
                                        // Refresh IDB record and diary thumbnail
                                        refreshDiaryThumbAfterICloud(pollPhotoId);
                                    };
                                    origImg.onerror = () => {
                                        console.log(`[iCloud] Full-res load failed for ${pollName}`);
                                    };
                                    origImg.src = bustUrl;
                                } else if (!pollResp.ok && pollResp.status !== 202) {
                                    clearInterval(pollInterval);
                                    console.log(`[iCloud] Poll error for ${pollName}: status=${pollResp.status}`);
                                }
                                // 202, downloading, busy, failed → keep polling
                            } catch (e) {
                                console.log(`[iCloud] Poll network error for ${pollName}:`, e.message);
                            }
                        }, 3000);
                    }
                });
            }

            // Update info bar immediately
            const info = document.getElementById('photoViewerInfo');
            if (info) {
                const d = new Date(photo.date);
                const dateStr = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
                const timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
                const camera = photo.cameraModel || '';
                const counter = viewerPhotos.length > 1 ? ` \u00B7 ${viewerIndex + 1} / ${viewerPhotos.length}` : '';
                let durationStr = '';
                if (photo.type === 'video' && photo.duration) {
                    const mins = Math.floor(photo.duration / 60);
                    const secs = Math.floor(photo.duration % 60);
                    durationStr = ` \u00B7 ${mins}:${secs.toString().padStart(2, '0')}`;
                }
                info.textContent = `${dateStr} ${timeStr}${camera ? ' \u00B7 ' + camera : ''}${durationStr}${counter}`;
            }
            updateFilenameBar();
            updateExifPanel();
        }

        // Load the actual video element for the current photo after the poster is
        // already visible via crossFadeToCurrentPhoto.  Called on a timer from
        // navigatePhoto() so rapid flicking skips the video load entirely.
        function loadVideoForCurrentPhoto(targetIdx) {
            const photo = viewerPhotos[targetIdx];
            if (!photo || photo.type !== 'video') return;
            if (viewerIndex !== targetIdx) return;

            const video = document.getElementById('photoViewerVideo');
            const imgA = document.getElementById('photoViewerImg');
            const imgB = document.getElementById('photoViewerImgB');
            if (!video) return;

            const videoUrl = getPhotoFullUrl(photo.id);
            if (!videoUrl) return;

            // Pre-flight HEAD check (same as showViewerPhoto)
            fetch(videoUrl, { method: 'HEAD' }).then(resp => {
                if (viewerIndex !== targetIdx) return;

                // Some items are ZKIND=1 (video) in Apple Photos but the server
                // only has a still image (Live Photo, derivative-only, etc.).
                // Detect via Content-Type and reclassify so future interactions
                // treat the item as a photo (no video badge, no load attempts).
                // IMPORTANT: check status===200 specifically — 202 (iCloud download
                // in progress) also satisfies resp.ok but has application/json content.
                const ct = resp.headers.get('Content-Type') || '';
                if (resp.status === 200 && !ct.startsWith('video/')) {
                    photo.type = 'photo';
                    // Poster is already visible from crossFadeToCurrentPhoto — nothing else to do
                    return;
                }

                if (resp.status === 202) {
                    // Video needs iCloud download — hand off to the overlay system.
                    // Use the current front image element as the poster backdrop.
                    const frontImg = crossFadeFront === 'A' ? imgA : imgB;
                    showICloudDownloadOverlay(photo, video, frontImg, targetIdx);
                } else if (resp.ok) {
                    // Video available — fade it in over the poster image
                    video.style.display = 'block';
                    video.style.opacity = '0';
                    video.style.zIndex = '4'; // above both img layers
                    video.src = videoUrl;

                    const revealVideo = () => {
                        if (viewerIndex !== targetIdx) {
                            video.style.display = 'none';
                            video.style.zIndex = '';
                            return;
                        }
                        video.style.transition = 'opacity 0.3s';
                        video.style.opacity = '1';
                        setTimeout(() => {
                            video.style.zIndex = '';
                            video.style.transition = '';
                        }, 350);
                    };

                    video.onloadeddata = () => {
                        video.onloadeddata = null;
                        if ('requestVideoFrameCallback' in video) {
                            video.requestVideoFrameCallback(revealVideo);
                        } else {
                            requestAnimationFrame(() => requestAnimationFrame(revealVideo));
                        }
                    };
                    video.onerror = () => {
                        // Video failed to load — poster stays visible, no disruption
                        video.style.display = 'none';
                        video.style.zIndex = '';
                        video.onerror = null;
                    };
                }
                // Other statuses (404, 503) — poster stays visible, no action needed
            }).catch(() => {
                // Network error — poster stays visible
            });
        }

        // Resolve the best available URL for a photo (full → poster → thumbnail)
        // Mirrors the iCloud-aware logic from showViewerPhoto
        // Returns { url, needsPoll } so the caller can start polling for iCloud originals
        async function resolvePhotoUrl(photo, fullUrl, posterUrl, targetIndex) {
            const iCloudBusy = Date.now() < photoICloudBusyUntil;

            // Fast path: metadata says original is not local — use poster directly
            if (photo.noOriginal && posterUrl) { return { url: posterUrl, needsPoll: true }; }

            // iCloud busy cooldown — use poster to avoid 503 pressure
            if (iCloudBusy && posterUrl) { return { url: posterUrl, needsPoll: true }; }

            if (fullUrl) {
                try {
                    const resp = await fetch(fullUrl, { method: 'HEAD' });
                    if (viewerIndex !== targetIndex && targetIndex !== -1) { return { url: null, needsPoll: false }; }

                    const xFullRes = resp.headers.get('X-Full-Res');

                    if (resp.status === 202) {
                        // 202 = iCloud download started BUT no derivative was available
                        // (if derivative existed, server would have returned 200 + X-Full-Res)
                        // So posterUrl will also fail — prefer IDB thumbnail
                        const thumbUrl = await fallbackThumbnailUrl(photo, targetIndex);
                        const url = thumbUrl || posterUrl;
                        return { url, needsPoll: true };
                    }
                    if (resp.status === 503) {
                        // Queue full — cooldown + poster
                        photoICloudBusyUntil = Date.now() + 30000;
                        const url = posterUrl || await fallbackThumbnailUrl(photo, targetIndex);
                        return { url, needsPoll: true };
                    }
                    if (resp.ok && xFullRes) {
                        // Derivative served (downloading/busy/failed) — show poster and poll
                        return { url: posterUrl || fullUrl, needsPoll: true };
                    }
                    if (resp.ok) {
                        // Available — preload the full image to confirm it decodes
                        const url = await new Promise((resolve) => {
                            const img = new Image();
                            img.onload = () => { resolve(fullUrl); };
                            img.onerror = async () => {
                                // Full image failed to decode — try poster, then thumbnail
                                if (posterUrl) { resolve(posterUrl); return; }
                                resolve(await fallbackThumbnailUrl(photo, targetIndex));
                            };
                            img.src = fullUrl;
                        });
                        return { url, needsPoll: false };
                    }
                    // Other error — poster or thumbnail
                    const url = posterUrl || await fallbackThumbnailUrl(photo, targetIndex);
                    return { url, needsPoll: false };
                } catch (e) {
                    const url = posterUrl || await fallbackThumbnailUrl(photo, targetIndex);
                    return { url, needsPoll: false };
                }
            }
            // No server — thumbnail from IndexedDB
            const url = await fallbackThumbnailUrl(photo, targetIndex);
            return { url, needsPoll: false };
        }

        // After iCloud original is fetched, update IDB and replace the cloud placeholder thumb
        async function refreshDiaryThumbAfterICloud(photoId) {
            try {
                const ok = await ArcPhotos.refreshICloudPhoto(photoId);
                if (!ok) return;
                // Find the diary thumbnail element and replace the cloud icon with the real image
                const el = document.querySelector(`.diary-photo-thumb[data-photo-id="${photoId}"]`);
                if (el) {
                    const dbPhoto = await ArcPhotos.getPhotoById(photoId);
                    if (dbPhoto?.thumbnail) {
                        const url = ArcPhotos.getThumbnailUrl(dbPhoto);
                        if (url) {
                            const img = document.createElement('img');
                            img.src = url;
                            img.alt = '';
                            img.draggable = false;
                            img.className = el.className;
                            img.dataset.photoId = String(photoId);
                            img.onclick = el.onclick;
                            el.replaceWith(img);
                        }
                    }
                }
            } catch (e) {
                // Non-critical
            }
        }

        // Show thumbnail if available, otherwise show "not available" message
        async function showThumbOrUnavailable(photo, img, targetIndex) {
            if (viewerIndex !== targetIndex) return;
            const dbPhoto = await ArcPhotos.getPhotoById(photo.id);
            if (dbPhoto?.thumbnail && viewerIndex === targetIndex) {
                const thumbUrl = ArcPhotos.getThumbnailUrl(dbPhoto);
                if (thumbUrl) { img.src = thumbUrl; img.style.opacity = '1'; return; }
            }
            // No thumbnail available — show unavailable message
            img.style.opacity = '0';
            const el = document.getElementById('photoViewerUnavailable');
            if (el && viewerIndex === targetIndex) el.style.display = '';
        }

        async function fallbackThumbnailUrl(photo, targetIndex) {
            const dbPhoto = await ArcPhotos.getPhotoById(photo.id);
            if (dbPhoto?.thumbnail && (viewerIndex === targetIndex || targetIndex === -1)) {
                return ArcPhotos.getThumbnailUrl(dbPhoto) || null;
            }
            return null;
        }

        // Preload the next slideshow photo so it's ready when the timer fires
        function preloadNextSlide(currentIndex) {
            if (!slideshowPlaying || viewerPhotos.length < 2) return;
            let nextIdx = currentIndex;
            let attempts = 0;
            do {
                nextIdx = (nextIdx + 1) % viewerPhotos.length;
                attempts++;
                if (attempts > viewerPhotos.length) return;
            } while (viewerPhotos[nextIdx].type === 'video');

            const nextPhoto = viewerPhotos[nextIdx];
            const nextFullUrl = getPhotoFullUrl(nextPhoto.id);
            const serverUrl = ArcPhotos.getServerUrl();
            const nextPosterUrl = serverUrl ? `${serverUrl}/api/full/${nextPhoto.id}?poster=1` : null;

            // Resolve URL in background (targetIndex -1 = don't check viewerIndex)
            resolvePhotoUrl(nextPhoto, nextFullUrl, nextPosterUrl, -1).then(result => {
                const url = typeof result === 'string' ? result : result?.url;
                if (url) {
                    slideshowPreloaded = { index: nextIdx, url };
                    // Warm browser cache
                    const warm = new Image();
                    warm.src = url;
                }
            });
        }

        // ─── Transition implementations ─────────────────────

        function transitionFinalize(front, back, targetIndex) {
            if (viewerIndex !== targetIndex) return;
            // Clean up outgoing image (now hidden)
            cancelKenBurns(front);
            front.style.display = 'none';
            front.style.transition = 'opacity 0.3s';
            front.style.opacity = '1'; // reset for next use
            back.style.zIndex = '2';
            back.style.transition = 'opacity 0.3s';
            // Don't reset back.style.transform — the Web Animation overrides it while running
            crossFadeFront = crossFadeFront === 'A' ? 'B' : 'A';
        }

        function transitionCrossfade(front, back, targetIndex) {
            back.style.display = '';
            back.style.opacity = '0';
            back.style.zIndex = '3';
            back.style.transform = 'none';
            front.style.zIndex = '2';

            requestAnimationFrame(() => {
                back.style.transition = 'opacity 0.8s ease';
                back.style.opacity = '1';
                front.style.transition = 'opacity 0.8s ease';
                front.style.opacity = '0';
                startKenBurns(back);
                setTimeout(() => transitionFinalize(front, back, targetIndex), 850);
            });
        }

        function transitionSlide(front, back, targetIndex) {
            const fwd = navDirection >= 0; // forward: in from right, out to left
            back.style.display = '';
            back.style.opacity = '1';
            back.style.zIndex = '3';
            back.style.transition = 'none';
            back.style.transform = fwd ? 'translateX(100%)' : 'translateX(-100%)';
            front.style.zIndex = '2';
            front.style.transition = 'none';
            front.style.transform = 'translateX(0)';

            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    back.style.transition = 'transform 0.6s ease-in-out';
                    back.style.transform = 'translateX(0)';
                    front.style.transition = 'transform 0.6s ease-in-out';
                    front.style.transform = fwd ? 'translateX(-100%)' : 'translateX(100%)';
                    // Start Ken Burns after the slide completes
                    setTimeout(() => {
                        transitionFinalize(front, back, targetIndex);
                        startKenBurns(back);
                    }, 650);
                });
            });
        }

        function transitionZoom(front, back, targetIndex) {
            back.style.display = '';
            back.style.opacity = '0';
            back.style.zIndex = '3';
            back.style.transition = 'none';
            back.style.transform = 'scale(0.8)';
            front.style.zIndex = '2';

            requestAnimationFrame(() => {
                back.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
                back.style.opacity = '1';
                back.style.transform = 'scale(1)';
                front.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
                front.style.opacity = '0';
                front.style.transform = 'scale(1.2)';
                // Start Ken Burns after CSS zoom completes to avoid transform conflict
                setTimeout(() => {
                    transitionFinalize(front, back, targetIndex);
                    startKenBurns(back);
                }, 650);
            });
        }

        function transitionFadeBlack(front, back, targetIndex) {
            // Phase 1: fade front to black (body background is #000)
            front.style.transition = 'opacity 0.4s ease';
            front.style.opacity = '0';

            setTimeout(() => {
                if (viewerIndex !== targetIndex) return;
                // Phase 2: swap while both hidden — clean up outgoing
                cancelKenBurns(front);
                front.style.display = 'none';
                front.style.opacity = '1'; // reset for next use
                back.style.display = '';
                back.style.opacity = '0';
                back.style.zIndex = '2';
                back.style.transform = 'none';
                front.style.zIndex = '1';

                requestAnimationFrame(() => {
                    // Phase 3: fade in from black
                    back.style.transition = 'opacity 0.4s ease';
                    back.style.opacity = '1';
                    startKenBurns(back);
                    setTimeout(() => {
                        if (viewerIndex !== targetIndex) return;
                        front.style.transition = 'opacity 0.3s';
                        back.style.transition = 'opacity 0.3s';
                        crossFadeFront = crossFadeFront === 'A' ? 'B' : 'A';
                    }, 450);
                });
            }, 450);
        }

        const SLIDESHOW_SPEEDS = [3000, 5000, 8000, 12000];

        function cycleSlideshowSpeed() {
            const idx = SLIDESHOW_SPEEDS.indexOf(slideshowSpeed);
            slideshowSpeed = SLIDESHOW_SPEEDS[(idx + 1) % SLIDESHOW_SPEEDS.length];
            localStorage.setItem('arcPhotoViewerSlideshowSpeed', String(slideshowSpeed));
            const speedBtn = document.getElementById('photoViewerSpeedBtn');
            if (speedBtn) speedBtn.textContent = (slideshowSpeed / 1000) + 's';
            if (slideshowPlaying && slideshowTimer) {
                clearInterval(slideshowTimer);
                slideshowTimer = setInterval(() => slideshowAdvance(), slideshowSpeed);
            }
        }

        // ─── Ken Burns engine ───────────────────────────────

        function startKenBurns(img) {
            if (!img) return;
            cancelKenBurns(img);
            if (!kenBurnsEnabled || !slideshowPlaying) return;

            img.classList.add('ken-burns-active');
            const zoom = kenBurnsZoom;
            const mag = 6; // max pan percentage
            let from = [0, 0], to = [0, 0];
            const r = () => (Math.random() * 2 - 1) * mag;

            switch (kenBurnsPan) {
                case 'lr':   from = [-mag, 0]; to = [mag, 0]; break;
                case 'rl':   from = [mag, 0]; to = [-mag, 0]; break;
                case 'ud':   from = [0, -mag]; to = [0, mag]; break;
                case 'du':   from = [0, mag]; to = [0, -mag]; break;
                case 'none': break; // both stay [0,0]
                default:     from = [r(), r()]; to = [r(), r()];
            }

            // With object-fit:cover the image fills the frame, but translate(X%)
            // moves the element itself — we need enough scale bleed so the pan
            // never exposes the black container edge.
            // Math: (scale - 1) / 2 * 100 must be >= max |translate%| at that point.
            const margin = 1.5; // safety margin %
            const maxPanStart = Math.max(Math.abs(from[0]), Math.abs(from[1]));
            const maxPanEnd   = Math.max(Math.abs(to[0]),   Math.abs(to[1]));
            const scaleForStart = 1 + 2 * (maxPanStart + margin) / 100;
            const scaleForEnd   = (1 + 2 * (maxPanEnd + margin) / 100) / zoom;
            const baseScale = Math.max(scaleForStart, scaleForEnd, 1.0);

            const totalMs = Math.max(500, slideshowSpeed + 800);
            const anim = img.animate([
                { transform: `translate(${from[0]}%, ${from[1]}%) scale(${baseScale})` },
                { transform: `translate(${to[0]}%, ${to[1]}%) scale(${baseScale * zoom})` }
            ], { duration: totalMs, easing: 'linear', fill: 'forwards' });

            kenBurnsAnimations.push({ img, anim });
        }

        function cancelKenBurns(img) {
            if (!img) return;
            img.getAnimations().forEach(a => a.cancel());
            img.style.transform = 'none';
            img.classList.remove('ken-burns-active');
            kenBurnsAnimations = kenBurnsAnimations.filter(e => e.img !== img);
        }

        function cancelAllKenBurns() {
            for (const entry of kenBurnsAnimations) {
                try {
                    entry.anim.cancel();
                    entry.img.style.transform = 'none';
                    entry.img.classList.remove('ken-burns-active');
                } catch (_) {}
            }
            kenBurnsAnimations = [];
        }

        // ── Slideshow settings popup ──
        function toggleSlideshowSettings() {
            const popup = document.getElementById('slideshowSettingsPopup');
            if (!popup) return;
            if (popup.style.display !== 'none') {
                closeSlideshowSettings();
                return;
            }
            // Position near the gear button, clamped to viewport
            const btn = document.getElementById('photoViewerSettingsBtn');
            if (btn) {
                // Show off-screen briefly to measure
                popup.style.visibility = 'hidden';
                popup.style.display = '';
                popup.style.top = '0';
                popup.style.left = '0';
                popup.style.right = 'auto';
                const pW = popup.offsetWidth;
                const pH = popup.offsetHeight;
                popup.style.display = 'none';
                popup.style.visibility = '';

                const r = btn.getBoundingClientRect();
                const vw = window.innerWidth;
                const vh = window.innerHeight;
                const gap = 6;
                const margin = 8; // min distance from viewport edge

                // Vertical: prefer below the button, flip above if it overflows
                let top = r.bottom + gap;
                if (top + pH > vh - margin) {
                    top = r.top - gap - pH;
                }
                top = Math.max(margin, Math.min(top, vh - pH - margin));

                // Horizontal: prefer right-aligned with the button, shift left if needed
                let left = r.right - pW;
                if (left < margin) {
                    left = margin;
                }
                if (left + pW > vw - margin) {
                    left = vw - pW - margin;
                }

                popup.style.top = top + 'px';
                popup.style.left = left + 'px';
                popup.style.right = 'auto';
            }
            // Sync UI controls with current state
            const kbToggle = document.getElementById('kenBurnsToggle');
            if (kbToggle) kbToggle.checked = kenBurnsEnabled;
            const zoomRange = document.getElementById('kenBurnsZoomRange');
            if (zoomRange) zoomRange.value = kenBurnsZoom;
            const zoomVal = document.getElementById('kenBurnsZoomVal');
            if (zoomVal) zoomVal.textContent = kenBurnsZoom.toFixed(2) + '×';
            const panSelect = document.getElementById('kenBurnsPanSelect');
            if (panSelect) panSelect.value = kenBurnsPan;
            const transSelect = document.getElementById('slideshowTransitionSelect');
            if (transSelect) transSelect.value = slideshowTransition;
            const afToggle = document.getElementById('autoFitToggle');
            if (afToggle) afToggle.checked = slideshowAutoFit;
            updateKenBurnsSubOptions();
            popup.style.display = '';
        }

        function updateKenBurnsSubOptions() {
            const zoomRow = document.getElementById('kenBurnsZoomRow');
            const panRow = document.getElementById('kenBurnsPanRow');
            if (zoomRow) zoomRow.classList.toggle('disabled', !kenBurnsEnabled);
            if (panRow) panRow.classList.toggle('disabled', !kenBurnsEnabled);
        }

        function closeSlideshowSettings() {
            const popup = document.getElementById('slideshowSettingsPopup');
            if (popup) popup.style.display = 'none';
        }

        // Bind settings controls (called once during init)
        function initSlideshowSettings() {
            const kbToggle = document.getElementById('kenBurnsToggle');
            if (kbToggle) kbToggle.addEventListener('change', () => {
                kenBurnsEnabled = kbToggle.checked;
                localStorage.setItem('arcPhotoViewerKenBurns', kenBurnsEnabled ? '1' : '0');
                updateKenBurnsSubOptions();
            });

            const zoomRange = document.getElementById('kenBurnsZoomRange');
            const zoomVal = document.getElementById('kenBurnsZoomVal');
            if (zoomRange) zoomRange.addEventListener('input', () => {
                kenBurnsZoom = parseFloat(zoomRange.value);
                if (zoomVal) zoomVal.textContent = kenBurnsZoom.toFixed(2) + '×';
                localStorage.setItem('arcPhotoViewerKBZoom', kenBurnsZoom);
            });

            const panSelect = document.getElementById('kenBurnsPanSelect');
            if (panSelect) panSelect.addEventListener('change', () => {
                kenBurnsPan = panSelect.value;
                localStorage.setItem('arcPhotoViewerKBPan', kenBurnsPan);
            });

            const transSelect = document.getElementById('slideshowTransitionSelect');
            if (transSelect) transSelect.addEventListener('change', () => {
                slideshowTransition = transSelect.value;
                localStorage.setItem('arcPhotoViewerTransition', slideshowTransition);
            });

            const afToggle = document.getElementById('autoFitToggle');
            if (afToggle) afToggle.addEventListener('change', () => {
                slideshowAutoFit = afToggle.checked;
                localStorage.setItem('arcPhotoViewerAutoFit', slideshowAutoFit ? '1' : '0');
            });

        }

        // Initialize settings bindings
        initSlideshowSettings();

        // Expose photo functions to window for onclick handlers
        window.closePhotoSlider = closePhotoSlider;
        window.togglePhotoSlider = togglePhotoSlider;
        window.openPhotoSlider = openPhotoSlider;
        window.togglePhotoMapMarkers = togglePhotoMapMarkers;
        window.openPhotoViewer = openPhotoViewer;
        window.closePhotoViewer = closePhotoViewer;
        window.togglePhotoViewerMaximize = togglePhotoViewerMaximize;
        window.fitPhotoViewerToContent = fitPhotoViewerToContent;
        window.navigatePhoto = navigatePhoto;
        window.openPhotoInNewTab = openPhotoInNewTab;
        window.toggleFilenameOverlay = toggleFilenameOverlay;
        window.toggleSlideshow = toggleSlideshow;
        window.cycleSlideshowSpeed = cycleSlideshowSpeed;
        window.toggleSlideshowSettings = toggleSlideshowSettings;

		  function generateMarkdown(monthData, includeAllLocations = false, includeAllActivities = true) {

            const [year, month] = monthData.month.split('-');
            const monthName = new Date(year, month - 1).toLocaleString('en-US', { month: 'long' });
            
            const daysWithData = Object.keys(monthData.days).sort();
            
            // Also include empty days (days with DB records but no content)
            const emptyDays = monthData.emptyDays ? Array.from(monthData.emptyDays).sort() : [];
            
            // Combine for range calculation
            const allKnownDays = [...new Set([...daysWithData, ...emptyDays])].sort();
            
            // If no days with data or empty records, return just the header
            if (allKnownDays.length === 0) {
                return `# <span class="month-map-title" data-month="${monthData.month}" title="Click to show month statistics" style="cursor:pointer;">${monthName} ${year}</span>\n\n`;
            }
            
            const allDays = new Set();
            
            // Add all days with data (these will always be shown)
            daysWithData.forEach(d => allDays.add(d));
            // Also add empty days (with DB records but no content)
            emptyDays.forEach(d => allDays.add(d));
            
            // Only add missing day placeholders when showing all locations (not "Notes Only" mode)
            // Missing days are visual noise when filtering to just notes
            let missingDaysCount = 0;
            if (includeAllLocations) {
                // Generate all days from first to last known day
                // But cap at today's date for missing placeholders - don't show future days as "missing"
                const firstDay = allKnownDays[0];
                const lastKnownDay = allKnownDays[allKnownDays.length - 1];
                const today = new Date().toISOString().split('T')[0];
                
                // Add missing day placeholders only between first day and min(lastKnownDay, today)
                const lastDayForPlaceholders = lastKnownDay > today ? today : lastKnownDay;
                
                if (firstDay <= lastDayForPlaceholders) {
                    let currentDate = new Date(firstDay);
                    const endDate = new Date(lastDayForPlaceholders);
                    
                    while (currentDate <= endDate) {
                        allDays.add(currentDate.toISOString().split('T')[0]);
                        currentDate.setDate(currentDate.getDate() + 1);
                    }
                }
                
                // Count missing days (days without data)
                missingDaysCount = Array.from(allDays).filter(d => !monthData.days[d]).length;
            }
            
            // Convert to sorted array
            const sortedDays = Array.from(allDays).sort();
            
            // Build month heading with optional missing days note
            let missingNote = '';
            if (missingDaysCount > 0) {
                const dayWord = missingDaysCount === 1 ? 'day' : 'days';
                missingNote = ` <span class="missing-days-note">${missingDaysCount} ${dayWord} missing</span>`;
            }
            
            let md = `# <span class="month-map-title" data-month="${monthData.month}" title="Click to show month statistics" style="cursor:pointer;">${monthName} ${year}</span>${missingNote}\n\n`;
            
            for (const day of sortedDays) {
                const dayData = monthData.days[day];
                const date = new Date(day);
                const fullDayName = date.toLocaleDateString('en-US', { 
                    weekday: 'long', 
                    year: 'numeric', 
                    month: 'long', 
                    day: 'numeric' 
                });
                
                // If no data for this day, insert a placeholder (only in "show all" mode)
                if (!dayData) {
                    // This shouldn't happen in Notes Only mode since we don't add missing days
                    // But safeguard anyway
                    if (!includeAllLocations) {
                        continue;
                    }
                    // Check if this day has a DB record but no content (Arc crashed/nothing recorded)
                    const isEmptyDay = monthData.emptyDays?.has(day);
                    if (isEmptyDay) {
                        md += `## <span class="day-title-missing" data-day="${day}">${fullDayName}</span>\n\n`;
                        md += `*No data was recorded on this day*\n\n`;
                    } else {
                        md += `## <span class="day-title-missing" data-day="${day}">${fullDayName}</span>\n\n`;
                    }
                    continue;
                }
                
                // 1. Sort chronological first
                dayData.notes.sort((a, b) => new Date(a.date) - new Date(b.date));

                // 2. Filter items based on checkboxes
                // Separate filtering for locations (visits) and activities (routes)
                let visibleNotes = dayData.notes.filter(note => {
                    if (note.isVisit) {
                        // Location/visit filtering - only apply includeAllLocations
                        if (includeAllLocations) return true;
                        return (note.body && note.body.trim().length > 0);
                    } else {
                        // Activity/route filtering - apply both filters
                        // First check if activities should be shown at all
                        if (!includeAllActivities) {
                            // Only show activities with notes
                            return (note.body && note.body.trim().length > 0);
                        }
                        // If includeAllActivities is true, show all activities
                        return true;
                    }
                });
                
                // 3. Filter out activities that are inside location GPS radius
                // Get all visits (locations) with radius for this day
                const locationVisits = visibleNotes.filter(n => n.isVisit && n.radiusMeters && n.latitude && n.longitude);
                const MAX_VISIT_FILTER_RADIUS_M = 150; // Prevent oversized place radii from swallowing real trips
                
                if (locationVisits.length > 0) {
                    visibleNotes = visibleNotes.filter(note => {
                        // Keep all visits
                        if (note.isVisit) return true;
                        
                        // For activities, check if they're inside any location's radius
                        if (!note.latitude || !note.longitude) return true; // Keep if no coordinates

                        // Never suppress motorized/long-distance trips by visit radius.
                        const activityType = getActivityFilterType(note.activityType || '');
                        if (['car', 'bus', 'train', 'motorcycle', 'scooter', 'boat', 'airplane'].includes(activityType)) {
                            return true;
                        }
                        
                        // Check if activity is inside any location's radius
                        for (const visit of locationVisits) {
                            const distance = calculateDistance(
                                note.latitude, note.longitude,
                                visit.latitude, visit.longitude
                            );
                            const effectiveRadius = Math.min(Math.max(Number(visit.radiusMeters) || 50, 1), MAX_VISIT_FILTER_RADIUS_M);

                            // If activity distance is materially larger than radius, keep it.
                            if ((note.distance || 0) > effectiveRadius * 2) {
                                continue;
                            }
                            
                            // If activity is inside this location's radius, exclude it
                            if (distance <= effectiveRadius) {
                                return false;
                            }
                        }
                        
                        return true; // Keep activity if not inside any location
                    });
                }

                // Final display pass: collapse consecutive visits to the same location label.
                // This prevents duplicate adjacent location bullets after filtering/suppression.
                if (visibleNotes.length > 1) {
                    const collapsedNotes = [];
                    for (const note of visibleNotes) {
                        const prev = collapsedNotes.length > 0 ? collapsedNotes[collapsedNotes.length - 1] : null;
                        const canMerge =
                            prev &&
                            prev.isVisit &&
                            note.isVisit &&
                            String(prev.location || '').trim().toLowerCase() === String(note.location || '').trim().toLowerCase();

                        if (canMerge) {
                            const prevStartMs = prev.startDate ? new Date(prev.startDate).getTime() : null;
                            const prevEndMs = prev.endDate ? new Date(prev.endDate).getTime() : null;
                            const noteStartMs = note.startDate ? new Date(note.startDate).getTime() : null;
                            const noteEndMs = note.endDate ? new Date(note.endDate).getTime() : null;
                            const mergedStartMs = [prevStartMs, noteStartMs].filter(v => Number.isFinite(v)).reduce((a, b) => Math.min(a, b), Number.POSITIVE_INFINITY);
                            const mergedEndMs = [prevEndMs, noteEndMs].filter(v => Number.isFinite(v)).reduce((a, b) => Math.max(a, b), Number.NEGATIVE_INFINITY);

                            if (Number.isFinite(mergedStartMs)) prev.startDate = new Date(mergedStartMs).toISOString();
                            if (Number.isFinite(mergedEndMs)) prev.endDate = new Date(mergedEndMs).toISOString();
                            if (Number.isFinite(mergedStartMs) && Number.isFinite(mergedEndMs) && mergedEndMs >= mergedStartMs) {
                                prev.duration = (mergedEndMs - mergedStartMs) / 1000;
                            } else if ((prev.duration || 0) > 0 || (note.duration || 0) > 0) {
                                prev.duration = (prev.duration || 0) + (note.duration || 0);
                            }

                            const prevCount = (prev._mergedCount && prev._mergedCount > 1) ? prev._mergedCount : 1;
                            const noteCount = (note._mergedCount && note._mergedCount > 1) ? note._mergedCount : 1;
                            const totalCount = prevCount + noteCount;
                            if (totalCount > 1) {
                                prev._hasCollapsedSegments = true;
                                prev._mergedCount = totalCount;
                            }
                            prev._suppressedCount = (prev._suppressedCount || 0) + (note._suppressedCount || 0);

                            if (!prev.body && note.body) prev.body = note.body;
                            continue;
                        }

                        collapsedNotes.push(note);
                    }
                    visibleNotes = collapsedNotes;
                }

                // 3. If no items remain after filtering, skip day or show as missing
                if (visibleNotes.length === 0) {
                    // In "Notes Only" mode, just skip days without notes entirely
                    if (!includeAllLocations) {
                        continue;
                    }
                    // Otherwise show as missing day placeholder
                    md += `## <span class="day-title-missing" data-day="${day}">${fullDayName}</span>\n\n`;
                    continue;
                }

                // Check for locations - DB path uses 'locations', folder path uses 'pins'
                const dayHasLocations = (dayData.locations || dayData.pins || []).length > 0;
                const dayHasRoute = (dayData.tracks || []).length > 0;
                
                // Check if this day was added or updated in last import
                let importTag = '';
                if (importAddedDays.includes(day)) {
                    importTag = ' <span class="import-tag import-added" title="Added in last import">NEW</span>';
                } else if (importUpdatedDays.includes(day)) {
                    importTag = ' <span class="import-tag import-updated" title="Updated in last import">UPDATED</span>';
                }

                // Check if this day is part of any event
                let eventTag = '';
                const dayEvents = getEventsForDay(day);
                if (dayEvents.length > 0) {
                    const eventNames = dayEvents.map(e => e.name).join(', ');
                    const eventColor = dayEvents[0].color || '#9C27B0';
                    eventTag = ` <span class="import-tag event-tag" style="background: ${safeColor(eventColor)};" title="${escapeHtml(eventNames)}" onclick="openEventSlider('${dayEvents[0].eventId}')" data-event-id="${dayEvents[0].eventId}">EVENT</span>`;
                }

                if (dayHasLocations || dayHasRoute) {
                    md += `## <span class="day-map-title" data-day="${day}" title="Click to show day statistics" style="cursor:pointer;">${fullDayName}</span>${importTag}${eventTag}\n\n`;
                } else {
                    md += `## ${fullDayName}${importTag}${eventTag}\n\n`;
                }
                
                for (const note of visibleNotes) {
                    let bulletHeader = `${formatTime(note.date)}`;
                    
                    // Add location/activity name
                    bulletHeader += ` ${note.location}`;
                    
                    // Add altitude if available (for visits/locations)
                    if (note.isVisit && note.altitude !== null && note.altitude !== undefined) {
                        bulletHeader += ` (${Math.round(note.altitude)}m)`;
                    }
                    
                    const metrics = [];
                    if (note.isVisit && note.duration) {
                        // For visits: show duration only (how long they stayed)
                        const durationStr = formatDuration(note.duration);
                        if (durationStr) metrics.push(durationStr);
                    } else if (!note.isVisit) {
                        // For routes/activities: show distance, duration, and average speed
                        if (note.distance) {
                            const distanceStr = formatDistance(note.distance);
                            if (distanceStr) metrics.push(distanceStr);
                        }
                        if (note.duration) {
                            const durationStr = formatDuration(note.duration);
                            if (durationStr) metrics.push(durationStr);
                        }
                        // Calculate and show average speed (helps identify misclassified activities)
                        if (note.distance && note.duration && note.duration > 0) {
                            const speedKph = (note.distance / 1000) / (note.duration / 3600);
                            if (speedKph >= 0.1) {
                                metrics.push(`${speedKph.toFixed(1)} km/h`);
                            }
                        }
                    }
                    
                    if (metrics.length > 0) {
                        bulletHeader += ` • ${metrics.join(' • ')}`;
                    }
                    
                    // Only bold for visits (locations), not for activities
                    if (note.isVisit) {
                        bulletHeader = `**${bulletHeader}**`;
                    } else if (note.activityType) {
                        // For activities (routes), wrap entire line in color
                        const activityType = getActivityFilterType(note.activityType);
                        const color = getActivityColor(activityType);
                        bulletHeader = `<span style="color: ${safeColor(color)};">${bulletHeader}</span>`;
                    }
                    
                    if (note.latitude && note.longitude) {
                        const escapedLocation = escapeAttr(note.location);
                        // Create stable placeId from Arc's placeId or fallback to lat_lng
                        const placeId = note.placeId || `${note.latitude}_${note.longitude}`;
                        // Added data-daykey="${day}" and data-start-date/data-end-date for activities
                        const startDateAttr = note.startDate ? ` data-start-date="${note.startDate}"` : '';
                        const endDateAttr = note.endDate ? ` data-end-date="${note.endDate}"` : '';
                        const isVisitAttr = note.isVisit ? ' data-is-visit="true"' : '';
                        const typeAttr = note.isVisit ? '' : ' data-type="activity"';
                        const activityTypeAttr = note.activityType ? ` data-activity-type="${escapeAttr(note.activityType)}"` : '';
                        bulletHeader += `<span class="location-data" data-daykey="${day}" data-lat="${note.latitude}" data-lng="${note.longitude}" data-place-id="${placeId}" data-location="${escapedLocation}" data-date="${note.date}"${startDateAttr}${endDateAttr}${isVisitAttr}${typeAttr}${activityTypeAttr} style="display:none;"></span>`;
                        
                        // Show coalescing indicator when items were merged
                        if (note._hasCollapsedSegments && note._mergedCount > 1) {
                            bulletHeader += ` <span class="diary-tag diary-tag-merged" title="${note._mergedCount} visits merged">×${note._mergedCount}</span>`;
                        }
                        
                        // Show NO GPS tag for data gaps
                        if (note._dataGap) {
                            bulletHeader += ` <span class="diary-tag diary-tag-no-gps">NO GPS</span>`;
                        }
                    } else if (!note.isVisit && note.startDate) {
                        // For activities without coordinates, still add location-data with startDate for matching
                        const escapedLocation = escapeAttr(note.location);
                        // Create placeId from activity start time for activities without coordinates
                        const placeId = `activity_${note.startDate}`;
                        const activityTypeAttr = note.activityType ? ` data-activity-type="${escapeAttr(note.activityType)}"` : '';
                        const endDateAttr = note.endDate ? ` data-end-date="${note.endDate}"` : '';
                        bulletHeader += `<span class="location-data" data-daykey="${day}" data-place-id="${placeId}" data-location="${escapedLocation}" data-date="${note.date}" data-start-date="${note.startDate}"${endDateAttr} data-type="activity"${activityTypeAttr} data-no-gps="true" style="display:none;"></span>`;
                        // Add "No GPS" label for entries without map coordinates (with leading space)
                        bulletHeader += ` <span class="diary-tag diary-tag-no-gps">No GPS</span>`;
                    }
                    
                    const noteBody = note.body || '';

                    // Mark changed items - the li:has(.item-changed) selector will color the bullet
                    const isChanged = note.timelineItemId && importChangedItemIds.has(note.timelineItemId);
                    const changeMarker = isChanged ? '<span class="item-changed"></span>' : '';

                    if (noteBody.trim() === '') {
                        // Just header (Location info), no body
                        md += `- ${changeMarker}${bulletHeader}\n`;
                    } else {
                        // Header + Body
                        const lines = noteBody.split('\n');
                        if (lines.length > 1) {
                            const firstLine = lines[0];
                            const continuationLines = lines.slice(1).map(line => {
                                return line.trim() === '' ? '' : '  ' + line;
                            });
                            const indentedBody = [firstLine, ...continuationLines].join('\n');
                            md += `- ${changeMarker}${bulletHeader} ${indentedBody}\n`;
                        } else {
                            md += `- ${changeMarker}${bulletHeader} ${noteBody}\n`;
                        }
                    }
                }
                
                md += `\n`;
            }
            
            return md;
        }
                        
        // Initialize IndexedDB and auto-load on page startup (v3.0)
        (async function initializeApp() {
            try {
                // Hide any leftover progress indicators
                const progress = document.getElementById('progress');
                const cancelBtn = document.getElementById('cancelBtn');
                if (progress) progress.style.display = 'none';
                if (cancelBtn) cancelBtn.style.display = 'none';

                // Show loading indicator
                const dbStatusSection = document.getElementById('dbStatusSection');
                const fileInputSection = document.getElementById('fileInputSection');
                const dbLoadingBar = document.getElementById('dbLoadingBar');
                const dbStats = document.getElementById('dbStats');

                // Show temporary loading state with animated bar
                if (dbStatusSection) dbStatusSection.style.display = 'block';
                if (fileInputSection) fileInputSection.style.display = 'none';
                if (dbLoadingBar) dbLoadingBar.style.display = 'block';
                if (dbStats) dbStats.textContent = 'Initializing database...';

                // Initialize database (arc-db.js)
                await initDatabase();
                db = S.db; // sync local ref from ArcState
                _dbReadyResolve(db); // Signal that DB is ready

                // Wire up UI callbacks so DB layer can trigger UI updates
                _setDBCallbacks({
                    updateDBStatusDisplay,
                    displayDiary,
                    updateStatsForCurrentView,
                });

                // Wire up events module callbacks
                if (_setEventsCallbacks) {
                    _setEventsCallbacks({
                        renderMonth: () => displayDiary(S.currentMonth),
                        closeSearchResults,
                        updateMapPaddingForSlider,
                    });
                }

                // Wire up share/tour module callbacks
                if (window.ArcShare) {
                    window.ArcShare.init({
                        getDayFromDB,
                        getAllDayKeysFromDB,
                        processMonthDayRecords,
                        buildSpanningVisitsIndex,
                        displayDiary,
                        showMonthMap,
                        updateMonthNavButtons,
                        populateYearAndMonthSelectors,
                        populateMonthSelector,
                        saveBlobToFile,
                        updateStatsForCurrentView,
                        openDiaryReader,
                        getState: () => ({
                            generatedDiaries,
                            monthKeys,
                            currentMonth,
                            currentYear,
                            currentMonthNum,
                            currentDayKey: (window.NavigationController && window.NavigationController.dayKey) || currentDayKey,
                        }),
                        setState: (s) => {
                            if ('generatedDiaries' in s) { generatedDiaries = s.generatedDiaries; S.generatedDiaries = generatedDiaries; }
                            if ('monthKeys' in s) { monthKeys = s.monthKeys; }
                            if ('currentMonth' in s) { currentMonth = s.currentMonth; }
                            if ('currentYear' in s) { currentYear = s.currentYear; }
                            if ('currentMonthNum' in s) { currentMonthNum = s.currentMonthNum; }
                        },
                    });
                }

                // Check if analysis data needs rebuilding (after DB upgrade)
                checkAndRebuildAnalysisData();

                // Load favorites from localStorage
                loadFavorites();

                // Load import tags from IndexedDB (for persistence)
                const savedAddedDays = await getMetadata('importAddedDays');
                const savedUpdatedDays = await getMetadata('importUpdatedDays');
                const savedChangedItemIds = await getMetadata('importChangedItemIds');
                if (savedAddedDays) importAddedDays = savedAddedDays;
                if (savedUpdatedDays) importUpdatedDays = savedUpdatedDays;
                if (savedChangedItemIds) importChangedItemIds = new Set(savedChangedItemIds);

                // Load place-name mappings (if previously imported)
                const savedPlaces = await getMetadata('placesById');
                if (savedPlaces) {
                    placesById = savedPlaces;
                    S.placesById = savedPlaces; // sync to ArcState for arc-db.js
                }

                // Update status display
                await updateDBStatusDisplay();

                // Setup photo import UI (start screen)
                setupPhotoImportUI();

                // Check if database has data
                const stats = await getDBStats();

                if (stats.dayCount > 0) {
                    // Show loading message
                    if (dbStats) dbStats.textContent = `Loading most recent month from ${stats.dayCount} days...`;

                    // Auto-load most recent month
                    await loadMostRecentMonth();

                    // Hide loading bar, update to final stats
                    if (dbLoadingBar) dbLoadingBar.style.display = 'none';
                    await updateDBStatusDisplay();
                } else {
                    // Hide loading, show file input
                    if (dbLoadingBar) dbLoadingBar.style.display = 'none';
                    if (dbStatusSection) dbStatusSection.style.display = 'none';
                    if (fileInputSection) fileInputSection.style.display = 'block';
                }

            } catch (error) {
                logError('Error initializing app:', error);
                const dbLoadingBar = document.getElementById('dbLoadingBar');
                if (dbLoadingBar) dbLoadingBar.style.display = 'none';
                alert('Error initializing database. Please refresh the page.');
            }
        })();
        

// === Expose UI handlers required by inline HTML (consolidated) ===
if (typeof applyDiaryViewFilter === 'function') window.applyDiaryViewFilter = applyDiaryViewFilter;
if (typeof changeMapStyle === 'function') window.changeMapStyle = changeMapStyle;
if (typeof selectMapStyle === 'function') window.selectMapStyle = selectMapStyle;
if (typeof toggleTheme === 'function') window.toggleTheme = toggleTheme;
if (typeof clearSearch === 'function') window.clearSearch = clearSearch;
if (typeof closeDeleteModal === 'function') window.closeDeleteModal = closeDeleteModal;
if (typeof closeDiaryReader === 'function') window.closeDiaryReader = closeDiaryReader;
if (typeof closeFilterModal === 'function') window.closeFilterModal = closeFilterModal;
if (typeof closeSearchResults === 'function') window.closeSearchResults = closeSearchResults;
if (typeof closeStatsPanel === 'function') window.closeStatsPanel = closeStatsPanel;
if (typeof confirmDeleteDays === 'function') window.confirmDeleteDays = confirmDeleteDays;
if (typeof downloadCurrentMonth === 'function') window.downloadCurrentMonth = downloadCurrentMonth;
if (typeof exportDatabaseBackup === 'function') window.exportDatabaseBackup = exportDatabaseBackup;
if (typeof getMapPadding === 'function') window.getMapPadding = getMapPadding;
if (typeof handleSearchKeyup === 'function') window.handleSearchKeyup = handleSearchKeyup;
if (typeof hideDiaryRoutes === 'function') window.hideDiaryRoutes = hideDiaryRoutes;
if (typeof hideSearchDropdownDelayed === 'function') window.hideSearchDropdownDelayed = hideSearchDropdownDelayed;
if (typeof importMoreFiles === 'function') window.importMoreFiles = importMoreFiles;
if (typeof navigateDay === 'function') window.navigateDay = navigateDay;
if (typeof navigateMonth === 'function') window.navigateMonth = navigateMonth;
if (typeof navigateSearch === 'function') window.navigateSearch = navigateSearch;
if (typeof navigateToSearchResultByIndex === 'function') window.navigateToSearchResultByIndex = navigateToSearchResultByIndex;
if (typeof openDeleteModal === 'function') window.openDeleteModal = openDeleteModal;
if (typeof openDiaryFromDatabase === 'function') window.openDiaryFromDatabase = openDiaryFromDatabase;
if (typeof openDiaryReader === 'function') window.openDiaryReader = openDiaryReader;
if (typeof performFindSearch === 'function') window.performFindSearch = performFindSearch;
if (typeof printDiary === 'function') window.printDiary = printDiary;
if (typeof resetTransparencySetting === 'function') window.resetTransparencySetting = resetTransparencySetting;
if (typeof saveMapAsImage === 'function') window.saveMapAsImage = saveMapAsImage;
if (typeof saveTransparencySetting === 'function') window.saveTransparencySetting = saveTransparencySetting;
if (typeof showCredits === 'function') window.showCredits = showCredits;
if (typeof showDiaryRoutes === 'function') window.showDiaryRoutes = showDiaryRoutes;
if (typeof showSearchDropdown === 'function') window.showSearchDropdown = showSearchDropdown;
if (typeof switchMonth === 'function') window.switchMonth = switchMonth;
if (typeof switchYear === 'function') window.switchYear = switchYear;
if (typeof toggleAllActivities === 'function') window.toggleAllActivities = toggleAllActivities;
if (typeof toggleAnalysisPanel === 'function') window.toggleAnalysisPanel = toggleAnalysisPanel;
// Photo function exports moved inside initApp() where they're in scope

        // Analysis opens in separate tab - reuse existing if same build
        const analysisChannel = new BroadcastChannel('arc-analysis-control');
        let analysisWindowRef = null;
        let awaitingAnalysisAck = false;
        
        // Listen for acknowledgment from analysis tab
        analysisChannel.onmessage = (event) => {
            if (event.data?.type === 'analysisAck') {
                awaitingAnalysisAck = false;
                
                // Check if analysis tab is running an older build
                const analysisBuild = event.data.build || '00.000';
                const currentBuild = window.__ARC_BUILD__ || '00.000';
                
                if (analysisBuild < currentBuild) {
                    // Old version - open new tab with current version
                    const buildId = `arc_analysis_${currentBuild}`;
                    analysisWindowRef = window.open('analysis.html', buildId);
                    showAnalysisUpgradeToast();
                } else {
                    // Analysis tab is current - show brief tooltip
                    showAnalysisOpenToast();
                }
            }
        };
        
        function showAnalysisUpgradeToast() {
            // Remove existing toast
            document.querySelector('.analysis-open-toast')?.remove();
            
            const toast = document.createElement('div');
            toast.className = 'analysis-open-toast';
            toast.textContent = 'Opening updated Analysis tab...';
            toast.style.cssText = `
                position: fixed;
                top: 60px;
                left: 50%;
                transform: translateX(-50%);
                background: rgba(52, 199, 89, 0.9);
                color: white;
                padding: 10px 20px;
                border-radius: 8px;
                font-size: 14px;
                z-index: 10000;
                animation: toastFade 2s ease-out forwards;
            `;
            document.body.appendChild(toast);
            setTimeout(() => toast.remove(), 2000);
        }
        
        function showAnalysisOpenToast() {
            // Remove existing toast
            document.querySelector('.analysis-open-toast')?.remove();
            
            const toast = document.createElement('div');
            toast.className = 'analysis-open-toast';
            toast.textContent = 'Analysis tab is open - check your browser tabs';
            toast.style.cssText = `
                position: fixed;
                top: 60px;
                left: 50%;
                transform: translateX(-50%);
                background: rgba(0, 0, 0, 0.8);
                color: white;
                padding: 10px 20px;
                border-radius: 8px;
                font-size: 14px;
                z-index: 10000;
                animation: toastFade 2s ease-out forwards;
            `;
            document.body.appendChild(toast);
            setTimeout(() => toast.remove(), 2000);
        }
        
        // Add toast animation style
        if (!document.getElementById('analysis-toast-style')) {
            const style = document.createElement('style');
            style.id = 'analysis-toast-style';
            style.textContent = `
                @keyframes toastFade {
                    0%, 70% { opacity: 1; }
                    100% { opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }
        
        window.toggleAnalysisPanel = function() {
            const buildId = `arc_analysis_${window.__ARC_BUILD__ || 'dev'}`;
            
            // Send focus request to any existing analysis tab
            awaitingAnalysisAck = true;
            analysisChannel.postMessage({ type: 'focusAnalysis' });
            
            // Wait briefly for response
            setTimeout(() => {
                if (awaitingAnalysisAck) {
                    // No response - open new tab
                    awaitingAnalysisAck = false;
                    analysisWindowRef = window.open('analysis.html', buildId);
                }
            }, 150);
        };
if (typeof positionElevationPanel === 'function') window.positionElevationPanel = positionElevationPanel;
if (typeof toggleDiary === 'function') window.toggleDiary = toggleDiary;
if (typeof toggleElevationPanel === 'function') window.toggleElevationPanel = toggleElevationPanel;
if (typeof setElevationProfile === 'function') window.setElevationProfile = setElevationProfile;
if (typeof toggleFavoriteFromPopup === 'function') window.toggleFavoriteFromPopup = toggleFavoriteFromPopup;
if (typeof toggleMapFilters === 'function') window.toggleMapFilters = toggleMapFilters;
if (typeof toggleToolsDropdown === 'function') window.toggleToolsDropdown = toggleToolsDropdown;
if (typeof toggleTransparencySlider === 'function') window.toggleTransparencySlider = toggleTransparencySlider;
if (typeof selectToolFromDropdown === 'function') window.selectToolFromDropdown = selectToolFromDropdown;
if (typeof closeElevationPanel === 'function') window.closeElevationPanel = closeElevationPanel;
// Route search functions are now in map-tools.js (no exports needed - they're global)
if (typeof closeTransparencyPopup === 'function') window.closeTransparencyPopup = closeTransparencyPopup;
if (typeof startDragModal === 'function') window.startDragModal = startDragModal;
if (typeof updateDeletePreview === 'function') window.updateDeletePreview = updateDeletePreview;
if (typeof updateElevationChart === 'function') window.updateElevationChart = updateElevationChart;
if (typeof updateMapRoutes === 'function') window.updateMapRoutes = updateMapRoutes;
if (typeof updateTransparencyValue === 'function') window.updateTransparencyValue = updateTransparencyValue;
if (typeof zoomIn === 'function') window.zoomIn = zoomIn;
if (typeof zoomOut === 'function') window.zoomOut = zoomOut;
if (typeof setTileOpacity === 'function') window.setTileOpacity = setTileOpacity;
// Note: toggleMeasureTool, toggleSearchPopup, handleSearchKeydown, selectSearchResult
// are defined in map-tools.js
// Replay functions are exported inside initApp where they are defined

}

// Initialize: run immediately if DOM ready, otherwise wait
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}
