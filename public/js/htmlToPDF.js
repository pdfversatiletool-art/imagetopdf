// html-to-pdf.js

// ────────────────────────────────────────────────
// State – contains all settings that will be sent to backend
// ────────────────────────────────────────────────
const state = {
    url:         webURL,
    screen_size: "desktop",     // default value
    pageSize:    "fit",
    orientation: "portrait",
    margin:      "none"
};

// ────────────────────────────────────────────────
// DOM Elements
// ────────────────────────────────────────────────
const elements = {
    // URL input & validation
    urlInput:      document.getElementById('urlInput'),
    validateBtn:   document.getElementById('validateUrlBtn') || document.getElementById('addUrlBtn'),

    // Screen Size (both desktop and mobile)
    screenSizeSelect:     document.querySelector('select[name="screenSize"]'),
    screenSizeMobile:     document.querySelector('select[name="screenSizeMobile"]'),

    // Settings UI
    settingsBtn:   document.getElementById('settingsBtn'),
    drawer:        document.getElementById('drawer'),
    drawerOverlay: document.getElementById('drawerOverlay'),
    drawerClose:   document.getElementById('drawerClose'),

    // Convert button
    convertBtn:    document.getElementById('convertBtn'),

    // Orientation cards
    orientationCardDesktop: document.getElementById('orientationCardDesktop'),
    orientationCardMobile:  document.getElementById('orientationCardMobile'),
};

// ────────────────────────────────────────────────
// Drawer Controls
// ────────────────────────────────────────────────
function openDrawer() {
    elements.drawer?.classList.remove('translate-x-full');
    elements.drawer?.classList.add('translate-x-0');
    elements.drawerOverlay?.classList.remove('opacity-0', 'invisible');
    elements.drawerOverlay?.classList.add('opacity-100');
    document.body.style.overflow = 'hidden';
}

function closeDrawer() {
    elements.drawer?.classList.add('translate-x-full');
    elements.drawer?.classList.remove('translate-x-0');
    elements.drawerOverlay?.classList.add('opacity-0', 'invisible');
    document.body.style.overflow = '';
}

elements.settingsBtn?.addEventListener('click', openDrawer);
elements.drawerClose?.addEventListener('click', closeDrawer);
elements.drawerOverlay?.addEventListener('click', closeDrawer);

// Close drawer with Escape key
document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && elements.drawer?.classList.contains('translate-x-0')) {
        closeDrawer();
    }
});

// ────────────────────────────────────────────────
// URL Validation
// ────────────────────────────────────────────────
let isValidUrl = false;

function isValidHttpUrl(string) {
    try {
        const url = new URL(string);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
}

elements.urlInput?.addEventListener('input', () => {
    isValidUrl = false;
    
    state.url = null;
});

elements.validateBtn?.addEventListener('click', () => {
    const value = elements.urlInput.value.trim();
    if (!value) {
        
        return;
    }

    let fullUrl = value;
    

    if (isValidHttpUrl(fullUrl)) {
        state.url = fullUrl;
        isValidUrl = true;
        
    } else {
        isValidUrl = false;
        state.url = null;
        
    }
});

// ────────────────────────────────────────────────
// Update state from UI
// ────────────────────────────────────────────────
function updateStateFromUI() {
    // Screen size – take from whichever is visible
    state.screen_size = elements.screenSizeSelect?.value ||
                       elements.screenSizeMobile?.value ||
                       "desktop";

    // Page Size
    const pageSizeRadios = document.querySelectorAll('input[name="pageSize"], input[name="pageSizeMobile"]');
    for (const radio of pageSizeRadios) {
        if (radio.checked) {
            state.pageSize = radio.value;
            break;
        }
    }

    // Orientation (only if pageSize is not 'fit')
    if (state.pageSize !== 'fit') {
        const orientationRadios = document.querySelectorAll('input[name="orientation"], input[name="orientationMobile"]');
        for (const radio of orientationRadios) {
            if (radio.checked) {
                state.orientation = radio.value;
                break;
            }
        }
    }

    // Margin
    const marginRadios = document.querySelectorAll('input[name="margin"], input[name="marginMobile"]');
    for (const radio of marginRadios) {
        if (radio.checked) {
            state.margin = radio.value;
            break;
        }
    }
}

// ────────────────────────────────────────────────
// Show/hide orientation section
// ────────────────────────────────────────────────
function updateOrientationVisibility() {
    const show = state.pageSize === 'a4' || state.pageSize === 'usletter';
    elements.orientationCardDesktop?.classList.toggle('hidden', !show);
    elements.orientationCardMobile?.classList.toggle('hidden', !show);
}

// ────────────────────────────────────────────────
// Sync radio buttons (visual checked state)
// ────────────────────────────────────────────────
function syncRadios(name, value) {
    document.querySelectorAll(`input[name="${name}"], input[name="${name}Mobile"]`)
        .forEach(radio => {
            const isChecked = radio.value === value;
            radio.checked = isChecked;
            const label = radio.closest('label') || radio.parentElement;
            if (label) {
                label.classList.toggle('checked', isChecked);
                label.classList.toggle('border-purple-600', isChecked);
                label.classList.toggle('bg-purple-50', isChecked);
            }
        });
}

// ────────────────────────────────────────────────
// Initialize all listeners
// ────────────────────────────────────────────────
function initListeners() {
    // Screen Size (desktop + mobile)
    [elements.screenSizeSelect, elements.screenSizeMobile]
        .filter(el => el)
        .forEach(select => {
            select.addEventListener('change', () => {
                state.screen_size = select.value;
                console.log('Screen size changed to:', state.screen_size);
            });
        });

    // Page Size
    document.querySelectorAll('input[name="pageSize"], input[name="pageSizeMobile"]')
        .forEach(radio => {
            radio.addEventListener('change', e => {
                if (e.target.checked) {
                    state.pageSize = e.target.value;
                    syncRadios('pageSize', state.pageSize);
                    updateOrientationVisibility();
                }
            });
        });

    // Orientation
    document.querySelectorAll('input[name="orientation"], input[name="orientationMobile"]')
        .forEach(radio => {
            radio.addEventListener('change', e => {
                if (e.target.checked) {
                    state.orientation = e.target.value;
                    syncRadios('orientation', state.orientation);
                }
            });
        });

    // Margin
    document.querySelectorAll('input[name="margin"], input[name="marginMobile"]')
        .forEach(radio => {
            radio.addEventListener('change', e => {
                if (e.target.checked) {
                    state.margin = e.target.value;
                    syncRadios('margin', state.margin);
                }
            });
        });
}

// ────────────────────────────────────────────────
// Convert to PDF – send to backend
// ────────────────────────────────────────────────
async function handleConvert() {

  alert("You like the tool, go to main domain pdfversatile.com")

}

elements.convertBtn?.addEventListener('click', handleConvert);

// ────────────────────────────────────────────────
// Initialize everything on page load
// ────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    initListeners();

    // Set initial values in UI
    if (elements.screenSizeSelect)   elements.screenSizeSelect.value = state.screen_size;
    if (elements.screenSizeMobile)   elements.screenSizeMobile.value = state.screen_size;

    syncRadios('pageSize',    state.pageSize);
    syncRadios('orientation', state.orientation);
    syncRadios('margin',      state.margin);

    updateOrientationVisibility();

    console.log('HTML to PDF converter initialized');
    console.log('Current state:', { ...state });
});