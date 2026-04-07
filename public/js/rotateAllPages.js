/* =============================================================
   PDF Rotator – Rotate All Pages (True Rotation via PDF.js)
   ============================================================= */

pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@latest/build/pdf.worker.min.js';

const settingsBtn = document.getElementById('settingsBtn');
const drawer = document.getElementById('drawer');
const convertBtn = document.getElementById('convertBtn');
const drawerOverlay = document.getElementById('drawerOverlay');
const drawerClose = document.getElementById('drawerClose');
const imageInput = document.getElementById('pdfInputFirst');
const cardsContainer = document.getElementById('cardsContainer');

// Global variables
let pdf = null;               // Selected PDF File object
let pdfDoc = null;            // PDF.js document object (cached for re-rendering)
let pdfPageCount = 0;

// State object
const state = {
  rotation: 90,     // Default: 90° clockwise (relative to original)
  margin: 'none'    // 'none', 'small', 'big'
};

const MAX_FILE_SIZE = 20 * 1024 * 1024;

/* ---------------------------------------------------------
   Update card number badges
   --------------------------------------------------------- */
function updateCardNumbers() {
  const cards = cardsContainer.querySelectorAll('.card');
  cards.forEach((card, index) => {
    const badge = card.querySelector('.card-number');
    if (badge) badge.textContent = index + 1;
  });
}

/* ---------------------------------------------------------
   Console log current state
   --------------------------------------------------------- */
function logState() {
  console.clear();
  if (pdf) {
    console.log('Selected PDF:', pdf.name, `(${pdfPageCount} pages)`);
  } else {
    console.log('No PDF selected yet.');
  }
  console.log('Current settings:', state);
}

/* ---------------------------------------------------------
   Handle file selection (PDF only)
   --------------------------------------------------------- */
async function handleFileSelect(event) {
  const files = Array.from(event.target.files);
  if (!files.length) return;

  const selectedPdf = files.find(f => f.type === 'application/pdf');

  if (!selectedPdf) {
    alert('Please select a PDF file.');
    event.target.value = '';
    return;
  }

  // ✅ FILE SIZE CHECK
  if (selectedPdf.size > MAX_FILE_SIZE) {
    alert('Maximum allowed file size is 20MB.');
    event.target.value = ''; // clear input
    return;
  }

  // clear input after validation
  event.target.value = '';

  pdf = selectedPdf;
  await loadAndRenderPDF(selectedPdf);
}

/* ---------------------------------------------------------
   Load PDF and render all pages with current rotation
   --------------------------------------------------------- */
async function loadAndRenderPDF(file) {
  cardsContainer.innerHTML = '';
  document.getElementById('pickPDFContainer')?.classList.add('hidden');
  document.getElementById('rotateAllPagesEnableContainer')?.classList.remove('hidden');

  // Reset state
  state.rotation = 90;
  state.margin = 'none';
  syncAllControls();

  try {
    const arrayBuffer = await file.arrayBuffer();
    pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    pdfPageCount = pdfDoc.numPages;

    await renderAllPages(); // Initial render with default 90°

    updateCardNumbers();
    logState();
  } catch (err) {
    console.error('PDF loading error:', err);
    alert('Failed to load PDF.');
    pdf = null;
    pdfDoc = null;
  }
}

/* ---------------------------------------------------------
   Render all pages with the current state.rotation
   --------------------------------------------------------- */
async function renderAllPages() {
  if (!pdfDoc) return;

  cardsContainer.innerHTML = ''; // Clear previous previews

  const scale = 1.5;

  for (let pageNum = 1; pageNum <= pdfPageCount; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);

    // Apply rotation relative to original page
    const viewport = page.getViewport({ scale, rotation: state.rotation });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.height = viewport.height;
    canvas.width = viewport.width;

    await page.render({
      canvasContext: ctx,
      viewport: viewport
    }).promise;

    const imgUrl = canvas.toDataURL('image/png');

    const cardHTML = `
      <div class="card pdf-card relative w-full aspect-[3/4] bg-white rounded-lg shadow-md overflow-hidden group opacity-0 transition-opacity duration-500">
        <img src="${imgUrl}" alt="Page ${pageNum}" class="w-full h-full object-contain">
        <div class="card-number absolute top-2 left-2 bg-[#7100ad] text-white text-xs font-bold flex items-center justify-center w-6 h-6 rounded-full shadow z-10">
          ${pageNum}
        </div>
      </div>`;

    cardsContainer.insertAdjacentHTML('beforeend', cardHTML);
    const newCard = cardsContainer.lastElementChild;
    requestAnimationFrame(() => newCard.style.opacity = '1');
  }

  updateCardNumbers();
}

/* ---------------------------------------------------------
   Sync controls (desktop + mobile)
   --------------------------------------------------------- */
function syncSelect(name, value) {
  document.querySelectorAll(`select[name="${name}"], select[name="${name}Mobile"]`).forEach(select => {
    select.value = value;
  });
}

function syncRadioButtons(name, value) {
  document.querySelectorAll(`input[name="${name}"], input[name="${name}Mobile"]`).forEach(radio => {
    radio.checked = radio.value === value;
    const label = radio.closest('.radio-option');
    if (label) {
      if (radio.checked) label.classList.add('checked');
      else label.classList.remove('checked');
    }
  });
}

function syncAllControls() {
  syncSelect('rotation', state.rotation);
  syncRadioButtons('margin', state.margin);
}

/* ---------------------------------------------------------
   Initialize event listeners
   --------------------------------------------------------- */
function initializeListeners() {
  // Rotation change → re-render all pages
  document.querySelectorAll('select[name="rotation"], select[name="rotationMobile"]').forEach(select => {
    select.addEventListener('change', async (e) => {
      const newRotation = parseInt(e.target.value);
      if (state.rotation !== newRotation && pdfDoc) {
        state.rotation = newRotation;
        syncSelect('rotation', newRotation);
        await renderAllPages(); // True rotation re-render
        logState();
      }
    });
  });

  // Margin change
  document.querySelectorAll('input[type="radio"][name="margin"], input[type="radio"][name="marginMobile"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      state.margin = e.target.value;
      syncRadioButtons('margin', state.margin);
      logState();
    });
  });
}

/* ---------------------------------------------------------
   Get current settings
   --------------------------------------------------------- */
function getSettings() {
  return { ...state };
}
window.getPageSettings = getSettings;

/* ---------------------------------------------------------
   Handle Convert – Send to backend
   --------------------------------------------------------- */
async function handleConvert() {

  alert("You like the tool, go to main domain pdfversatile.com")

}

convertBtn?.addEventListener('click', handleConvert);

/* ---------------------------------------------------------
   Drawer controls
   --------------------------------------------------------- */
function openDrawer() {
  drawer.classList.remove('translate-x-full');
  drawer.classList.add('translate-x-0');
  drawerOverlay.classList.remove('opacity-0', 'invisible');
  drawerOverlay.classList.add('opacity-100', 'visible');
  document.body.style.overflow = 'hidden';
}

function closeDrawer() {
  drawer.classList.add('translate-x-full');
  drawer.classList.remove('translate-x-0');
  drawerOverlay.classList.add('opacity-0', 'invisible');
  drawerOverlay.classList.remove('opacity-100', 'visible');
  document.body.style.overflow = '';
}

settingsBtn?.addEventListener('click', openDrawer);
drawerClose?.addEventListener('click', closeDrawer);
drawerOverlay?.addEventListener('click', closeDrawer);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && drawer.classList.contains('translate-x-0')) closeDrawer();
});
drawer?.addEventListener('click', e => e.stopPropagation());

/* ---------------------------------------------------------
   Initialization
   --------------------------------------------------------- */
imageInput?.addEventListener('change', handleFileSelect);

document.addEventListener('DOMContentLoaded', () => {
  initializeListeners();
  syncAllControls();
  console.log('PDF Rotator initialized – True rotation enabled');
});