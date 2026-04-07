const { PDFDocument, StandardFonts, rgb, degrees } = require('pdf-lib');
const sharp = require('sharp');
const crypto = require('crypto');
const puppeteer = require('puppeteer');
const archiver = require('archiver')
const pdfStorage = new Map();

const { exec } = require('child_process');
const fs = require('fs').promises;
const path = require('path');
const DocxMerger = require('docx-merger');
const ExcelJS = require('exceljs');

const PROJECT_TEMP_ROOT = path.join(__dirname, '..', 'temp', 'word-to-pdf');

const VIEWPORTS = {
    desktop: { width: 1440, height: 900, deviceScaleFactor: 1 },
    tablet: { width: 768, height: 1024, deviceScaleFactor: 1 },
    mobile: { width: 390, height: 844, deviceScaleFactor: 2 }, // ≈ iPhone 12/13/14 size @2x
};

// Helper to convert PDF page size to points
const pageSizes = {
    A4: [595.28, 841.89],
    LETTER: [612, 792],
    FIT: null
};

// Margin settings in millimeters converted to points (1mm = 2.83465 points)
const marginSizes = {
    none: 0,
    small: 10 * 2.83465, // 10mm = 28.3465 points
    big: 20 * 2.83465    // 20mm = 56.693 points
};

async function imageToPDFPOST(request, reply) {
    try {
        const parts = await request.parts();

        const images = [];
        let settings = {};

        // -------- Parse multipart data --------
        for await (const part of parts) {
            if (part.file) {
                const buffer = await part.toBuffer();
                const match = part.fieldname.match(/images\[(\d+)\]\[file\]/);

                if (match) {
                    const index = Number(match[1]);
                    images[index] ??= {};
                    images[index].file = buffer;
                    images[index].filename = part.filename;
                }
            } else {
                if (part.fieldname.startsWith('images[')) {
                    const match = part.fieldname.match(/images\[(\d+)\]\[(\w+)\]/);
                    if (match) {
                        const index = Number(match[1]);
                        const key = match[2];
                        images[index] ??= {};
                        images[index][key] = part.value;
                    }
                } else if (part.fieldname === 'settings') {
                    settings = JSON.parse(part.value);
                }
            }
        }

        // -------- Validation --------
        if (!images.length) {
            return reply.status(400).send({ error: 'No images provided' });
        }

        if (!settings.pageSize || !settings.margin || !settings.orientation) {
            return reply.status(400).send({ error: 'Invalid settings' });
        }

        if (!['none', 'small', 'big'].includes(settings.margin)) {
            return reply.status(400).send({ error: 'Invalid margin value' });
        }

        const dpi = settings.dpi ? parseInt(settings.dpi) : 300;
        const margin = marginSizes[settings.margin] || 0;

        // -------- FIX: Normalize + sort images by index --------
        const orderedImages = images
            .map((img, index) => ({ ...img, index }))
            .filter(img => img.file && img.rotation !== undefined)
            .sort((a, b) => a.index - b.index);

        // -------- Create PDF --------
        const pdfDoc = await PDFDocument.create();

        // -------- FIX: Process images SEQUENTIALLY --------
        for (const img of orderedImages) {
            const processedImage = await sharp(img.file)
                .rotate(Number(img.rotation) || 0)
                .jpeg({ quality: 85 })
                .toBuffer();

            const pdfImage = await pdfDoc.embedJpg(processedImage);
            const { width, height } = pdfImage;

            const imgWidthPt = (width / dpi) * 72;
            const imgHeightPt = (height / dpi) * 72;

            let pageWidth, pageHeight;

            if (settings.pageSize.toUpperCase() === 'FIT') {
                pageWidth = imgWidthPt + margin * 2;
                pageHeight = imgHeightPt + margin * 2;
            } else {
                const pageSize =
                    pageSizes[settings.pageSize.toUpperCase()] || pageSizes.A4;

                [pageWidth, pageHeight] =
                    settings.orientation === 'landscape'
                        ? [pageSize[1], pageSize[0]]
                        : pageSize;
            }

            const contentWidth = pageWidth - margin * 2;
            const contentHeight = pageHeight - margin * 2;

            const scale =
                settings.pageSize.toUpperCase() === 'FIT'
                    ? 1
                    : Math.min(
                        contentWidth / imgWidthPt,
                        contentHeight / imgHeightPt
                    );

            const drawWidth = imgWidthPt * scale;
            const drawHeight = imgHeightPt * scale;

            const x = margin + (contentWidth - drawWidth) / 2;
            const y = margin + (contentHeight - drawHeight) / 2;

            const page = pdfDoc.addPage([pageWidth, pageHeight]);
            page.drawImage(pdfImage, {
                x,
                y,
                width: drawWidth,
                height: drawHeight,
            });
        }

        // -------- Save PDF --------
        const pdfBytes = await pdfDoc.save();

        // -------- Store PDF --------
        const token = crypto.randomBytes(32).toString('hex');
        pdfStorage.set(token, Buffer.from(pdfBytes));

        return reply.redirect(`/imagetopdf/download/${token}`);

    } catch (err) {
        request.log.error(err);
        return reply.status(500).send({
            error: 'Internal Server Error',
            message: err.message
        });
    }
}


async function mergePDFPost(request, reply) {
    try {
        const data = await request.parts();

        const pdfs = [];
        let settings = { margin: 'none' };

        // -------- Parse multipart data --------
        for await (const part of data) {
            if (part.file) {
                const buffer = await part.toBuffer();
                const match = part.fieldname.match(/^pdfs\[(\d+)\]$/);

                if (match) {
                    const index = Number(match[1]);
                    pdfs[index] = {
                        index,
                        file: buffer,
                        filename: part.filename || `pdf_${index}.pdf`,
                    };
                }
            } else if (part.fieldname === 'settings') {
                try {
                    const parsed = JSON.parse(part.value);
                    if (['none', 'small', 'big'].includes(parsed.margin)) {
                        settings.margin = parsed.margin;
                    }
                } catch {
                    return reply.status(400).send({ error: 'Invalid settings JSON' });
                }
            }
        }

        // -------- Normalize + sort PDFs --------
        const orderedPdfs = pdfs
            .filter(p => p && p.file)
            .sort((a, b) => a.index - b.index);

        if (orderedPdfs.length === 0) {
            return reply.status(400).send({ error: 'No PDFs provided' });
        }

        // -------- Create merged PDF --------
        const mergedPdf = await PDFDocument.create();
        const margin = marginSizes[settings.margin] || 0;

        // -------- Merge in correct order --------
        for (const pdfItem of orderedPdfs) {
            const srcPdf = await PDFDocument.load(pdfItem.file);
            const pageCount = srcPdf.getPageCount();

            for (let i = 0; i < pageCount; i++) {
                const [embeddedPage] = await mergedPdf.embedPages([
                    srcPdf.getPage(i),
                ]);

                const { width, height } = embeddedPage;

                const newPage = mergedPdf.addPage([
                    width + margin * 2,
                    height + margin * 2,
                ]);

                newPage.drawPage(embeddedPage, {
                    x: margin,
                    y: margin,
                    width,
                    height,
                });
            }
        }

        // -------- Save merged PDF --------
        const pdfBytes = await mergedPdf.save();

        const token = crypto.randomBytes(32).toString('hex');
        pdfStorage.set(token, Buffer.from(pdfBytes));

        return reply.redirect(`/merge-pdf/download/${token}`);

    } catch (error) {

        request.log.error(error);
        return reply.status(500).send({
            error: 'Internal server error',
            message: error.message,
        });
    }
}


async function splitPDFPost(request, reply) {

    console.log("splitpdf is here");

    try {
        const parts = await request.parts();

        let pdfBuffer = null;
        let splitRanges = [];
        let settings = { margin: 'none' };
        let keepDifferentPDF = false;

        // ── Parse multipart/form-data ──────────────────────────────
        for await (const part of parts) {
            try {
                if (part.file && part.fieldname === 'pdf') {
                    if (!part.filename?.toLowerCase().endsWith('.pdf')) {
                        return reply.status(400).send({ error: 'Uploaded file must be a PDF' });
                    }
                    pdfBuffer = await part.toBuffer();
                }

                if (!part.file && part.fieldname === 'splitPagesArray') {
                    const parsed = JSON.parse(part.value);
                    if (!Array.isArray(parsed)) throw new Error('Invalid splitPagesArray');

                    splitRanges = parsed.map(r => ({
                        startPage: Number(r.startPage),
                        endPage: Number(r.endPage)
                    }));
                }

                if (!part.file && part.fieldname === 'settings') {
                    const parsed = JSON.parse(part.value);
                    if (['none', 'small', 'big'].includes(parsed?.margin)) {
                        settings.margin = parsed.margin;
                    }
                }

                if (!part.file && part.fieldname === 'keepDifferentPDF') {
                    keepDifferentPDF = JSON.parse(part.value) === true;
                }
            } catch {
                return reply.status(400).send({ error: 'Invalid form data' });
            }
        }

        // ── Basic validations ──────────────────────────────────────
        if (!pdfBuffer) {
            return reply.status(400).send({ error: 'No PDF provided' });
        }

        if (!splitRanges.length) {
            return reply.status(400).send({ error: 'No split ranges provided' });
        }

        // ── Load PDF ───────────────────────────────────────────────
        const srcPdf = await PDFDocument.load(pdfBuffer);
        const pageCount = srcPdf.getPageCount();
        const margin = marginSizes[settings.margin] || 0;

        // ── Validate ranges strictly ───────────────────────────────
        for (const r of splitRanges) {
            if (
                !Number.isInteger(r.startPage) ||
                !Number.isInteger(r.endPage) ||
                r.startPage < 1 ||
                r.endPage < r.startPage ||
                r.endPage > pageCount
            ) {
                return reply.status(400).send({ error: 'Invalid page range detected' });
            }
        }

        const outputPDFs = [];

        // ── Helper: add pages with margin ──────────────────────────
        async function addPages(outPdf, pageIndexes) {
            const pages = await outPdf.embedPages(
                pageIndexes.map(i => srcPdf.getPage(i))
            );

            for (const page of pages) {
                const { width, height } = page;
                const newPage = outPdf.addPage([
                    width + margin * 2,
                    height + margin * 2
                ]);
                newPage.drawPage(page, { x: margin, y: margin });
            }
        }

        // ── Split logic ────────────────────────────────────────────
        if (keepDifferentPDF) {
            for (let i = 0; i < splitRanges.length; i++) {
                const range = splitRanges[i];
                const outPdf = await PDFDocument.create();

                const indexes = [];
                for (let p = range.startPage; p <= range.endPage; p++) {
                    indexes.push(p - 1);
                }

                await addPages(outPdf, indexes);

                outputPDFs.push({
                    name: `split_${i + 1}_${range.startPage}-${range.endPage}.pdf`,
                    buffer: Buffer.from(await outPdf.save())
                });
            }
        } else {
            const outPdf = await PDFDocument.create();
            const indexes = [];

            for (const range of splitRanges) {
                for (let p = range.startPage; p <= range.endPage; p++) {
                    indexes.push(p - 1);
                }
            }

            await addPages(outPdf, indexes);

            outputPDFs.push({
                name: 'merged.pdf',
                buffer: Buffer.from(await outPdf.save())
            });
        }

        // ── ZIP or single response ─────────────────────────────────
        const token = crypto.randomBytes(32).toString('hex');

        if (keepDifferentPDF && outputPDFs.length > 1) {
            const zipBuffer = await new Promise((resolve, reject) => {
                const zip = archiver('zip', { zlib: { level: 6 } });
                const chunks = [];

                zip.on('data', c => chunks.push(c));
                zip.on('end', () => resolve(Buffer.concat(chunks)));
                zip.on('error', reject);

                for (const file of outputPDFs) {
                    zip.append(file.buffer, { name: file.name });
                }

                zip.finalize();
            });

            pdfStorage.set(token, zipBuffer);
            return reply.redirect(`/split-pdf/download/${token}?type=zip&filename=split_pdfs.zip`);
        }

        pdfStorage.set(token, outputPDFs[0].buffer);
        return reply.redirect(`/split-pdf/download/${token}`);

    } catch (err) {
        request.log.error(err);
        return reply.status(500).send({
            error: 'Failed to split PDF',
            message: err.message
        });
    }
}





module.exports = {
    imageToPDFPOST,
    pdfStorage,
    
    mergePDFPost,
    splitPDFPost,

};