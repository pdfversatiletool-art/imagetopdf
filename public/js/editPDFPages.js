pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@latest/build/pdf.worker.min.js';


let pdfFile = null;

const RENDER_SCALE = 2.5;

const QUALITY_FACTOR = 2.0;

let pdfDoc = null;
let totalPages = 0;
let currentPage = 1;

const MAX_FILE_SIZE = 20 * 1024 * 1024;

let finalShapesArray = [];

let lastDpr = window.devicePixelRatio || 1;

const pageTotal = document.getElementById('page-total');
const pageInput = document.getElementById('page-input');
const pageNav = document.getElementById('page-nav');

const convertBtn = document.getElementById('convertBtn');

const drawer = document.getElementById('drawer');
const drawerOverlay = document.getElementById('drawerOverlay');
const drawerClose = document.getElementById('drawerClose');


const state = {
  pageSize: 'fit',
  orientation: 'portrait',
  margin: 'none'
};



async function handleFileSelect(event) {
  const files = Array.from(event.target.files);
  if (!files.length) return;

  const pdf = files.find(f => f.type === 'application/pdf');

  if (!pdf) {
    alert('Please select a PDF file.');
    event.target.value = '';
    return;
  }

  // ✅ FILE SIZE CHECK
  if (pdf.size > MAX_FILE_SIZE) {
    alert('Maximum allowed file size is 20MB.');
    event.target.value = ''; // clear input
    return;
  }

  // reset input AFTER validation
  event.target.value = '';

  pdfFile = pdf;
  await handlePDFFileSelect(pdfFile);

  document.getElementById('pickPDFContainer').classList.add('hidden');
  document.getElementById('editPDFPagesContainer').style.visibility = "visible";

  syncRadioButtons('pageSize', state.pageSize);
  syncRadioButtons('orientation', state.orientation);
  syncRadioButtons('margin', state.margin);
  updateUI();
}


async function handlePDFFileSelect(pdfFile) {

  const arrayBuffer = await pdfFile.arrayBuffer();

  pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  totalPages = pdfDoc.numPages;

  // console.log(totalPages);

  currentPage = 1;

  pageTotal.textContent = '/ ' + totalPages;
  pageInput.value = '1';
  pageInput.max = totalPages;
  pageNav.classList.remove('hidden');

  await renderPage(1);

}

async function renderPage(pageNum) {
  if (!pdfDoc) return;

  const page = await pdfDoc.getPage(pageNum);

  const dpr = window.devicePixelRatio || 1;
  lastDpr = dpr;

  // ─────────────────────────────────────────
  // 1. Logical (original) page size – this is what we want everywhere
  // ─────────────────────────────────────────
  const logicalScale = 1.0;
  const logicalViewport = page.getViewport({ scale: logicalScale });

  // Usually ≈ 595 × 842 for A4 – this becomes your "CSS / logical" size
  const pageWidth = Math.round(logicalViewport.width);
  const pageHeight = Math.round(logicalViewport.height);

  console.log(`Logical page size (CSS pixels): ${pageWidth} × ${pageHeight}`);

  // ─────────────────────────────────────────
  // 2. High-resolution render (for sharpness on retina / zoom)
  // ─────────────────────────────────────────
  const renderScale = logicalScale * dpr * QUALITY_FACTOR;

  const renderViewport = page.getViewport({ scale: renderScale });

  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = Math.round(renderViewport.width);
  tempCanvas.height = Math.round(renderViewport.height);

  const ctx = tempCanvas.getContext("2d");

  // White background (helps with transparency / compression artifacts)
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);

  await page.render({
    canvasContext: ctx,
    viewport: renderViewport
  }).promise;

  // ─────────────────────────────────────────
  // 3. Convert high-res render → Fabric Image, scaled down to logical size
  // ─────────────────────────────────────────
  const pdfImage = await new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      // We render at dpr × QUALITY_FACTOR → scale back to logical size
      const downscale = 1 / (dpr * QUALITY_FACTOR);

      resolve(new fabric.Image(img, {
        left: 0,
        top: 0,

        // This makes the image appear at exactly pageWidth × pageHeight
        scaleX: downscale,
        scaleY: downscale,

        selectable: false,
        evented: false,
        hasControls: false,
        hasBorders: false,
        lockMovementX: true,
        lockMovementY: true,
        // Optional: improves rendering quality when scaled down
        objectCaching: false,   // ← often helps on modern browsers
      }));
    };

    img.src = tempCanvas.toDataURL("image/png");
  });

  // ─────────────────────────────────────────
  // 4. Set fabric canvas to logical size
  // ─────────────────────────────────────────
  canvas.clear();

  canvas.setDimensions({
    width: pageWidth,
    height: pageHeight
  });

  canvas.setBackgroundImage(
    pdfImage,
    canvas.renderAll.bind(canvas),
    {
      originX: "left",
      originY: "top"
    }
  );

  // ─────────────────────────────────────────
  // 5. Fit inside container (CSS scaling) – now using logical size
  // ─────────────────────────────────────────
  const container = document.getElementById("container");
  if (!container) return;

  const contRect = container.getBoundingClientRect();
  const contW = contRect.width;
  const contH = contRect.height;

  console.log(`Container size: ${contW} × ${contH}`);

  let fitScale = Math.min(
    contW / pageWidth,
    contH / pageHeight
  );

  // Prevent upscaling above 100%
  fitScale = Math.min(fitScale, 1);

  const displayW = Math.round(pageWidth * fitScale);
  const displayH = Math.round(pageHeight * fitScale);

  const wrapper = document.getElementById("canvas-wrapper");
  if (wrapper) {
    wrapper.style.width = `${displayW}px`;
    wrapper.style.height = `${displayH}px`;
    wrapper.style.margin = "auto";
    wrapper.style.display = "block";
  }

  // Usually helps – especially when browser is scaling the whole canvas
  canvas.lowerCanvasEl.style.imageRendering = "auto";  // or "crisp-edges" / "pixelated"
  canvas.upperCanvasEl.style.imageRendering = "auto";

  loadShapesForPage(pageNum);
  canvas.renderAll();
}

function saveCurrentPageShapes() {

  // remove old entry if page already exists
  finalShapesArray = finalShapesArray.filter(
    item => item.page !== currentPage
  );

  // store a copy
  finalShapesArray.push({
    page: currentPage,
    shapesArray: [...shapesArray]
  });

}

async function fabricObjectToData(obj) {
  return new Promise((resolve) => {
    // Get the exact axis-aligned bounding box AFTER rotation/scale/flip
    const bound = obj.getBoundingRect();           // ← this is the key

    const bw = Math.ceil(bound.width);
    const bh = Math.ceil(bound.height);

    // Temporary fabric canvas sized exactly to the bounding box
    const tempFabric = new fabric.StaticCanvas(null, {
      width: bw,
      height: bh
    });

    // Clone and shift so the bounding box sits at (0,0) in the temp canvas
    const cloned = fabric.util.object.clone(obj);
    cloned.set({
      left: cloned.left - bound.left,
      top: cloned.top - bound.top,
      // IMPORTANT: do NOT touch angle, scaleX, scaleY, flipX, flipY, etc.
    });

    tempFabric.add(cloned);
    tempFabric.renderAll();

    const dataUrl = tempFabric.toDataURL({
      format: 'png',
      quality: 1,
      multiplier: 1
    });

    tempFabric.dispose();

    resolve({
      type: 'image',           // everything becomes a PNG now
      dataUrl: dataUrl,
      left: bound.left,        // real position on the PDF page
      top: bound.top,
      width: bw,
      height: bh,
      opacity: obj.opacity ?? 1
      // angle is no longer needed
    });
  });
}

function loadShapesForPage(pageNum) {

  const pageData = finalShapesArray.find(
    item => item.page === pageNum
  );

  shapesArray = [];

  if (!pageData) return;

  pageData.shapesArray.forEach(obj => {

    canvas.add(obj);
    shapesArray.push(obj);

  });

}


pageInput.addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter') return;

  let page = parseInt(pageInput.value, 10);
  if (isNaN(page) || page < 1) page = 1;
  if (page > totalPages) page = totalPages;

  // SAVE current page shapes
  saveCurrentPageShapes();

  currentPage = page;
  pageInput.value = page;

  await renderPage(page);
});


async function handleConvert() {

  alert("You like the tool, go to main domain pdfversatile.com")

}

convertBtn?.addEventListener('click', handleConvert);


/* ---------------------------------------------------------
   Drawer Controls
   --------------------------------------------------------- */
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
  if (e.key === 'Escape' && drawer.classList.contains('translate-x-0')) closeDrawer();
});

function syncRadioButtons(name, value) {
  document.querySelectorAll(`input[name="${name}"], input[name="${name}Mobile"]`).forEach(radio => {
    radio.checked = radio.value === value;
    const label = radio.nextElementSibling;
    if (radio.checked) {
      label?.classList.add('checked');
    } else {
      label?.classList.remove('checked');
    }
  });
}

function updateUI() {
  const showOrientation = state.pageSize === 'a4' || state.pageSize === 'usletter';
  if (showOrientation) {
    orientationCardDesktop?.classList.remove('hidden');
    orientationCardDesktop?.classList.add('fade-in');
    orientationCardMobile?.classList.remove('hidden');
    orientationCardMobile?.classList.add('fade-in');
  } else {
    orientationCardDesktop?.classList.add('hidden');
    orientationCardMobile?.classList.add('hidden');
  }
}

document.querySelectorAll('input[name="pageSize"]').forEach(radio => {
  radio.addEventListener('change', (e) => {
    state.pageSize = e.target.value;
    syncRadioButtons('pageSize', state.pageSize);
    updateUI();
  });
});

document.querySelectorAll('input[name="pageSizeMobile"]').forEach(radio => {
  radio.addEventListener('change', (e) => {
    state.pageSize = e.target.value;
    syncRadioButtons('pageSize', state.pageSize);
    updateUI();
  });
});

document.querySelectorAll('input[name="orientation"]').forEach(radio => {
  radio.addEventListener('change', (e) => {
    state.orientation = e.target.value;
    syncRadioButtons('orientation', state.orientation);
  });
});

document.querySelectorAll('input[name="orientationMobile"]').forEach(radio => {
  radio.addEventListener('change', (e) => {
    state.orientation = e.target.value;
    syncRadioButtons('orientation', state.orientation);
  });
});

document.querySelectorAll('input[name="margin"]').forEach(radio => {
  radio.addEventListener('change', (e) => {
    state.margin = e.target.value;
    syncRadioButtons('margin', state.margin);
  });
});

document.querySelectorAll('input[name="marginMobile"]').forEach(radio => {
  radio.addEventListener('change', (e) => {
    state.margin = e.target.value;
    syncRadioButtons('margin', state.margin);
  });
});