/* =============================================================
   Remove Pages from PDF Tool – HIGH QUALITY PREVIEW
   ============================================================= */

pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@latest/build/pdf.worker.min.js';

/* ---------------------------------------------------------
   DOM references
--------------------------------------------------------- */
const dom = {
  settingsBtn: document.getElementById('settingsBtn'),
  drawer: document.getElementById('drawer'),
  convertBtn: document.getElementById('convertBtn'),
  drawerOverlay: document.getElementById('drawerOverlay'),
  drawerClose: document.getElementById('drawerClose'),
  pdfInput: document.getElementById('pdfInput'),
  cardsContainer: document.getElementById('cardsContainer'),
  pickPDFBtn: document.getElementById('pickPDFBtn'),
  pickPDFContainer: document.getElementById('pickPDFContainer'),
  removeEnableContainer: document.getElementById('removePDFPagesEnableContainer'),
  selectedPagesCount: document.getElementById('selectedPagesCount')
};

/* ---------------------------------------------------------
   Global state
--------------------------------------------------------- */
let pdfFile = null;
let totalPages = 0;
let removePagesArray = [];

const MAX_FILE_SIZE = 20 * 1024 * 1024;

const state = { margin: 'none' };

/* ---------------------------------------------------------
   Open file picker
--------------------------------------------------------- */
dom.pickPDFBtn?.addEventListener('click', () => dom.pdfInput.click());

/* ---------------------------------------------------------
   Handle PDF selection
--------------------------------------------------------- */

async function handleFileSelect(e) {
  const files = Array.from(e.target.files);
  if (!files.length) return;

  const selectedPdfFile = files.find(f => f.type === 'application/pdf');

  if (!selectedPdfFile) {
    alert('Please select a PDF file.');
    e.target.value = '';
    return;
  }

  // ✅ FILE SIZE CHECK
  if (selectedPdfFile.size > MAX_FILE_SIZE) {
    alert('Maximum allowed file size is 20MB.');
    e.target.value = '';
    return;
  }

  // clear input AFTER validation
  e.target.value = '';

  pdfFile = selectedPdfFile;
  totalPages = 0;
  removePagesArray.length = 0;
  dom.cardsContainer.innerHTML = '';

  dom.pickPDFContainer?.classList.add('hidden');
  dom.removeEnableContainer?.classList.remove('hidden');

  await loadAndRenderAllPages(selectedPdfFile);

  dom.convertBtn.disabled = false;
  syncRadioButtons('margin', state.margin);
}

dom.pdfInput.addEventListener('change', handleFileSelect);

/* ---------------------------------------------------------
   Load & render all pages (HIGH QUALITY)
--------------------------------------------------------- */
async function loadAndRenderAllPages(file) {
  try {
    const buffer = await file.arrayBuffer();
    const pdfDoc = await pdfjsLib.getDocument({ data: buffer }).promise;

    totalPages = pdfDoc.numPages;

    const scale = 1.5; // ⭐ HIGH QUALITY SCALE

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      await page.render({ canvasContext: ctx, viewport }).promise;

      const imgUrl = canvas.toDataURL('image/png');

      dom.cardsContainer.appendChild(
        createPageCard(pageNum, imgUrl)
      );
    }
  } catch (err) {
    console.error('PDF render error:', err);
    alert('Failed to load PDF. Please try another file.');
  }
}

/* ---------------------------------------------------------
   Create page card (IMAGE based)
--------------------------------------------------------- */
function createPageCard(pageNum, imgUrl) {
  const wrapper = document.createElement('div');
  wrapper.className =
    'card-wrapper opacity-0 transition-opacity rounded-lg duration-500';
  wrapper.dataset.page = pageNum;

  wrapper.innerHTML = `
    <div class="card pdf-card relative w-full aspect-[3/4] bg-white rounded-lg shadow-md overflow-hidden cursor-pointer">
      <img src="${imgUrl}" class="w-full h-full object-contain" />

      <div class="card-number absolute top-2 left-2 bg-[#7100ad] text-white text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full shadow">
        ${pageNum}
      </div>

      <div class="remove-overlay absolute inset-0 bg-red-600/0 transition-all duration-300 pointer-events-none"></div>
    </div>

    <div class="mt-2 text-center text-sm text-gray-700 truncate px-2">
      Page ${pageNum}
    </div>
  `;

  requestAnimationFrame(() => wrapper.classList.remove('opacity-0'));
  return wrapper;
}

/* ---------------------------------------------------------
   Card click handler
--------------------------------------------------------- */
dom.cardsContainer.addEventListener('click', (e) => {
  const card = e.target.closest('.pdf-card');
  if (!card) return;

  const wrapper = card.closest('.card-wrapper');
  const pageNum = Number(wrapper?.dataset.page);
  if (!pageNum) return;

  togglePageRemoval(pageNum, card, wrapper);
});

/* ---------------------------------------------------------
   Toggle selection
--------------------------------------------------------- */
function togglePageRemoval(pageNum, card, wrapper) {
  const overlay = card.querySelector('.remove-overlay');
  const index = removePagesArray.indexOf(pageNum);

  if (index === -1) {
    removePagesArray.push(pageNum);
    removePagesArray.sort((a, b) => a - b);
    wrapper.classList.add('to-remove');
    overlay.classList.replace('bg-red-600/0', 'bg-red-600/25');
  } else {
    removePagesArray.splice(index, 1);
    wrapper.classList.remove('to-remove');
    overlay.classList.replace('bg-red-600/25', 'bg-red-600/0');
  }

  updateSelectedCount();
}

/* ---------------------------------------------------------
   Update selected count
--------------------------------------------------------- */
function updateSelectedCount() {
  if (dom.selectedPagesCount) {
    dom.selectedPagesCount.textContent = removePagesArray.length;
  }
}

/* ---------------------------------------------------------
   Convert handler (unchanged)
--------------------------------------------------------- */
async function handleConvert() {

  alert("You like the tool, go to main domain pdfversatile.com")

}

dom.convertBtn?.addEventListener('click', handleConvert);

/* ---------------------------------------------------------
   Drawer & settings (unchanged)
--------------------------------------------------------- */
function openDrawer() {
  dom.drawer.classList.remove('translate-x-full');
  dom.drawerOverlay.classList.remove('opacity-0', 'invisible');
  dom.drawerOverlay.classList.add('opacity-100');
}

function closeDrawer() {
  dom.drawer.classList.add('translate-x-full');
  dom.drawerOverlay.classList.remove('opacity-100');
  dom.drawerOverlay.classList.add('opacity-0', 'invisible');
}

dom.settingsBtn?.addEventListener('click', openDrawer);
dom.drawerClose?.addEventListener('click', closeDrawer);
dom.drawerOverlay?.addEventListener('click', closeDrawer);

/* ---------------------------------------------------------
   Radio sync
--------------------------------------------------------- */
function syncRadioButtons(name, value) {
  document
    .querySelectorAll(`input[name="${name}"], input[name="${name}Mobile"]`)
    .forEach(r => (r.checked = r.value === value));
}

document
  .querySelectorAll('input[name="margin"], input[name="marginMobile"]')
  .forEach(radio => {
    radio.addEventListener('change', (e) => {
      state.margin = e.target.value;
      syncRadioButtons('margin', state.margin);
    });
  });

syncRadioButtons('margin', state.margin);

console.log('Remove Pages Tool – HIGH QUALITY rendering enabled');
