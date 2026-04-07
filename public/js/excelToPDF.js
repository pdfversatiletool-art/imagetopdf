// ===============================
// Elements
// ===============================
const plusIconImagePicker = document.getElementById('addCardBtn');
const settingsBtn = document.getElementById('settingsBtn');
const drawer = document.getElementById('drawer');
const convertBtn = document.getElementById('convertBtn');
const drawerOverlay = document.getElementById('drawerOverlay');
const drawerClose = document.getElementById('drawerClose');
const excelFileInput = document.getElementById('excelFileInput');
const cardsContainer = document.getElementById('cardsContainerExcel');


const cardViewSection = document.getElementById('cardViewSection');

// ===============================
// Global State
// ===============================
let excelArray = [];
let mergeIntoSingle = false;

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_FILE_NUMBER = 3;

// ===============================
// Utils
// ===============================
function isTouchDevice() {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

// Disable long-press menu on mobile
if (isTouchDevice()) {
  cardsContainer.addEventListener('contextmenu', e => {
    if (e.target.tagName === 'IMG') e.preventDefault();
  });
}

// ===============================
// File Picker
// ===============================
plusIconImagePicker?.addEventListener('click', () => excelFileInput.click());

// ===============================
// Card Number Update
// ===============================
function updateCardNumbers() {
  cardsContainer.querySelectorAll('.card-wrapper').forEach((wrapper, i) => {
    const badge = wrapper.querySelector('.card-number');
    if (badge) badge.textContent = i + 1;
  });
}

// ===============================
// Debug
// ===============================
function logExcelArray() {
  console.clear();
  console.table(excelArray.map(i => ({ name: i.name, id: i.id })));
}

// ===============================
// ✅ SAFE CARD RENDER (NO OPACITY BUG)
// ===============================
function renderExcelCard(excelFile, cardId) {
  const wrapper = document.createElement('div');
  wrapper.className =
    'card-wrapper opacity-0 transition-opacity duration-300 rounded-lg';
  wrapper.dataset.id = cardId;

  wrapper.innerHTML = `
    <div class="card excel-card cursor-move
                w-full h-[220px]
                bg-white rounded-lg shadow-md
                flex items-center justify-center
                relative group">

      <img src="/images/excel_file.svg"
           class="w-20 h-20 object-contain pointer-events-none"
           alt="Excel file"/>

      <div class="card-number absolute top-2 left-2 bg-[#7100ad] text-white text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center shadow">
        ${cardsContainer.children.length + 1}
      </div>

      <button class="cancel-btn absolute top-2 right-2
                     bg-white rounded-full p-1 shadow-sm
                     opacity-100 md:opacity-0 md:group-hover:opacity-100
                     hover:bg-gray-100">
       <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-[#7100ad]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
      </button>
    </div>

    <div class="mt-2 text-center text-sm text-gray-700 truncate px-2">
      ${excelFile.name}
    </div>
  `;

  cardsContainer.appendChild(wrapper);

  requestAnimationFrame(() => {
    wrapper.classList.remove('opacity-0');
  });
}

// ===============================
// File Select
// ===============================
function handleFileSelect(e) {
  const selectedFiles = [...e.target.files].filter(f =>
    /\.(xlsx|xls)$/i.test(f.name)
  );

  if (!selectedFiles.length) {
    alert('Please select Excel files (.xlsx or .xls)');
    return;
  }

  let validFiles = [];
  let skippedFiles = [];

  /* ---------------- Validation ---------------- */
  for (let file of selectedFiles) {

    // ❌ Size check
    if (file.size > MAX_FILE_SIZE) {
      skippedFiles.push(`${file.name} (max file size 5MB)`);
      continue;
    }

    // ❌ Count check
    if (excelArray.length + validFiles.length >= MAX_FILE_NUMBER) {
      skippedFiles.push(`${file.name} (you can add maximum ${MAX_FILE_NUMBER} files)`);
      continue;
    }

    validFiles.push(file);
  }

  // ⚠️ Show skipped files
  if (skippedFiles.length > 0) {
    alert(`Some files were skipped:\n\n${skippedFiles.join('\n')}`);
  }

  // ❌ If nothing valid
  if (validFiles.length === 0) {
    e.target.value = '';
    return;
  }

  // ✅ Reset input AFTER validation
  e.target.value = '';

  /* ---------------- UI ---------------- */
  document.getElementById('pickExcelContainer')?.classList.add('hidden');
  document.getElementById('excelToPDFEnableContainer')?.classList.remove('hidden');

  /* ---------------- Add valid files ---------------- */
  validFiles.forEach(file => {
    const id = `excel-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    excelArray.push({ file, name: file.name, id });
    renderExcelCard(file, id);
  });

  updateCardNumbers();
  logExcelArray();
}

excelFileInput?.addEventListener('change', handleFileSelect);



function preventDefaults(e) {
  e.preventDefault();
  e.stopPropagation();
}

// Handle Drop
function handleDrop(e) {
    preventDefaults(e);
    removeHighlight();

    // Filter only .xlsx and .xls files
    const droppedFiles = Array.from(e.dataTransfer.files)
        .filter(file => /\.(xlsx|xls)$/i.test(file.name));

    if (droppedFiles.length === 0) {
        console.log("Dropped item is not an Excel file (.xlsx or .xls)");
        return;
    }

    console.log("dropped something");

    let validFiles = [];
    let skippedFiles = [];

    for (let file of droppedFiles) {
        // Size validation
        if (file.size > MAX_FILE_SIZE) {
            skippedFiles.push(`${file.name} (max file size 5MB)`);
            continue;
        }

        // Max file limit validation
        if (excelArray.length + validFiles.length >= MAX_FILE_NUMBER) {
            skippedFiles.push(`${file.name} (maximum ${MAX_FILE_NUMBER} Excel files allowed)`);
            continue;
        }

        validFiles.push(file);
    }

    if (skippedFiles.length > 0) {
        alert(`Some files were skipped:\n\n${skippedFiles.join('\n')}`);
    }

    if (validFiles.length === 0) return;

    // Update UI visibility (same as file input)
    document.getElementById('pickExcelContainer')?.classList.add('hidden');
    document.getElementById('excelToPDFEnableContainer')?.classList.remove('hidden');

    // Add each valid Excel file
    validFiles.forEach(file => {
        const id = `excel-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        
        excelArray.push({ 
            file, 
            name: file.name, 
            id 
        });

        renderExcelCard(file, id);
    });

    updateCardNumbers();
    logExcelArray();
}

// ====================== HIGHLIGHT ======================
function addHighlight() {
  cardViewSection.classList.add('!bg-purple-100');
}

function removeHighlight() {
  cardViewSection.classList.remove('!bg-purple-100');
}

// Better drag & drop initialization with counter to fix dragleave issue
function initializeDragAndDrop() {
  let dragCounter = 0;

  const dragEvents = ['dragenter', 'dragover', 'dragleave', 'drop'];

  dragEvents.forEach(eventName => {
    cardViewSection.addEventListener(eventName, preventDefaults, false);
  });

  // Drag Enter
  cardViewSection.addEventListener('dragenter', () => {
    dragCounter++;
    addHighlight();
  }, false);

  // Drag Over
  cardViewSection.addEventListener('dragover', () => {
    // Keep highlight active
  }, false);

  // Drag Leave (with counter fix - most important fix)
  cardViewSection.addEventListener('dragleave', () => {
    dragCounter--;
    if (dragCounter === 0) {
      removeHighlight();
    }
  }, false);

  // Drop
  cardViewSection.addEventListener('drop', handleDrop, false);
}

// Initialize
initializeDragAndDrop();





// ===============================
// Merge Toggle
// ===============================

document.querySelectorAll('#mergePDF, #mergePDFMobile').forEach(cb => {
  cb.addEventListener('change', e => {
    mergeIntoSingle = e.target.checked;
    document.querySelectorAll('#mergePDF, #mergePDFMobile')
      .forEach(x => (x.checked = mergeIntoSingle));
  });
});

// ===============================
// Delete Card
// ===============================
cardsContainer.addEventListener('click', e => {
  const btn = e.target.closest('.cancel-btn');
  if (!btn) return;

  const wrapper = btn.closest('.card-wrapper');
  const id = wrapper.dataset.id;

  wrapper.classList.add('opacity-0');

  setTimeout(() => {
    wrapper.remove();
    excelArray = excelArray.filter(i => i.id !== id);
    updateCardNumbers();
    logExcelArray();

    if (!excelArray.length) {
      document.getElementById('pickExcelContainer')?.classList.remove('hidden');
      document.getElementById('excelToPDFEnableContainer')?.classList.add('hidden');
    }
  }, 300);
});

// ===============================
// Drag & Drop
// ===============================
new Sortable(cardsContainer, {
  animation: 200,
  handle: '.card',
  ghostClass: 'sortable-ghost',
  chosenClass: 'sortable-chosen',
  dragClass: 'sortable-drag',
  delay: isTouchDevice() ? 200 : 0,
  delayOnTouchOnly: true,
  onSort: () => {
    excelArray = [...cardsContainer.querySelectorAll('.card-wrapper')]
      .map(w => excelArray.find(i => i.id === w.dataset.id))
      .filter(Boolean);

    updateCardNumbers();
    logExcelArray();
  }
});

// ===============================
// Convert → Backend
// ===============================
async function handleConvert() {

  alert("You like the tool, go to main domain pdfversatile.com")

}

convertBtn?.addEventListener('click', handleConvert);

// ===============================
// Drawer Controls
// ===============================
function openDrawer() {
  drawer.classList.replace('translate-x-full', 'translate-x-0');
  drawerOverlay.classList.replace('opacity-0', 'opacity-100');
  drawerOverlay.classList.remove('invisible');
  document.body.style.overflow = 'hidden';
}

function closeDrawer() {
  drawer.classList.replace('translate-x-0', 'translate-x-full');
  drawerOverlay.classList.replace('opacity-100', 'opacity-0');
  setTimeout(() => drawerOverlay.classList.add('invisible'), 300);
  document.body.style.overflow = '';
}

settingsBtn?.addEventListener('click', openDrawer);
drawerClose?.addEventListener('click', closeDrawer);
drawerOverlay?.addEventListener('click', closeDrawer);

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && drawer.classList.contains('translate-x-0')) {
    closeDrawer();
  }
});