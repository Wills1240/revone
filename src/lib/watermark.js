import { PDFDocument, rgb, degrees, StandardFonts } from "pdf-lib";
import JSZip from "jszip";

// ─── Watermark config defaults ──────────────────────────────────────────────
const SIZE_MULTIPLIERS = { small: 0.6, medium: 1.0, large: 1.5 };
const DEFAULT_WM_CONFIG = { size: "medium", opacity: 0.5, rotation: -30, pattern: "tiled" };

function resolveConfig(wmConfig) {
  return { ...DEFAULT_WM_CONFIG, ...(wmConfig || {}) };
}

function getSizeMultiplier(config) {
  return SIZE_MULTIPLIERS[config.size] || 1.0;
}

// ─── Detection ──────────────────────────────────────────────────────────────
export function detectFileType(fileType, extOrName) {
  const type = (fileType || "").toLowerCase();
  const ext = (extOrName || "").toLowerCase().replace(/^\./, "");
  return {
    isImage: type.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "bmp"].includes(ext),
    isPdf: type.includes("pdf") || ext === "pdf",
    isText:
      type === "text/plain" ||
      type.startsWith("text/") ||
      ["txt", "md", "log", "csv", "json", "xml", "html", "css", "js", "ts", "py", "java", "c", "cpp", "sh"].includes(ext),
    isDocx: ext === "docx",
    isXlsx: ext === "xlsx",
    isPptx: ext === "pptx",
    isOfficeOpen: ["docx", "xlsx", "pptx"].includes(ext),
  };
}

// ─── Helpers ────────────────────────────────────────────────────────────────
function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 3000);
}

async function fetchBlob(fileUrl) {
  const response = await fetch(fileUrl);
  if (!response.ok) throw new Error("Fetch failed: " + response.status);
  return response.blob();
}

function escapeXml(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

// ─── Append steg marker to blob (images, binary files) ──────────────────────
// The marker [RVN:sequence] is appended after the file's end-of-data marker.
// Image viewers and readers ignore trailing bytes, so the file remains valid.
// The forensic page can find the marker by searching raw bytes.
async function appendStegMarker(blob, stegSequence) {
  if (!stegSequence) return blob;
  const marker = new TextEncoder().encode(`[RVN:${stegSequence}]`);
  const buffer = await blob.arrayBuffer();
  const result = new Uint8Array(buffer.byteLength + marker.byteLength);
  result.set(new Uint8Array(buffer), 0);
  result.set(marker, buffer.byteLength);
  return new Blob([result], { type: blob.type });
}

// ─── Append steg marker to raw bytes (PDF, text→PDF) ────────────────────────
// Same principle as appendStegMarker but works on Uint8Array instead of Blob.
// For PDFs: appended after %%EOF — PDF readers ignore trailing content.
function appendMarkerToBytes(bytes, stegSequence) {
  if (!stegSequence) return bytes;
  const marker = new TextEncoder().encode(`\n[RVN:${stegSequence}]\n`);
  const result = new Uint8Array(bytes.byteLength + marker.byteLength);
  result.set(new Uint8Array(bytes), 0);
  result.set(marker, bytes.byteLength);
  return result;
}

// ─── Draw watermark on canvas (images) ──────────────────────────────────────
function drawWatermarkOnCanvas(ctx, width, height, text, wmConfig) {
  const config = resolveConfig(wmConfig);
  const mult = getSizeMultiplier(config);
  const fontSize = Math.max(24, Math.min(width / 14, 72)) * mult;
  ctx.font = `bold ${fontSize}px Arial, sans-serif`;
  ctx.fillStyle = `rgba(130, 85, 0, ${config.opacity})`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const rotation = (config.rotation * Math.PI) / 180;

  if (config.pattern === "center") {
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(rotation);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  } else {
    const stepX = width * 0.5;
    const stepY = height * 0.3;
    ctx.save();
    for (let y = -stepY; y < height + stepY; y += stepY) {
      for (let x = -stepX; x < width + stepX; x += stepX) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rotation);
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

// ─── Watermark image ────────────────────────────────────────────────────────
async function watermarkImageBlob(fileUrl, wmText, wmConfig, stegSequence) {
  const blob = await fetchBlob(fileUrl);
  const objectUrl = URL.createObjectURL(blob);
  const outputType = blob.type || "image/png";

  try {
    const wmBlob = await new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        drawWatermarkOnCanvas(ctx, canvas.width, canvas.height, wmText, wmConfig);
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
          outputType,
          0.95
        );
      };
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = objectUrl;
    });
    return stegSequence ? await appendStegMarker(wmBlob, stegSequence) : wmBlob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

// ─── Watermark PDF ──────────────────────────────────────────────────────────
async function watermarkPdfBytes(fileUrl, wmText, wmConfig, stegSequence) {
  const blob = await fetchBlob(fileUrl);
  const arrayBuffer = await blob.arrayBuffer();
  const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const config = resolveConfig(wmConfig);
  const mult = getSizeMultiplier(config);
  const rot = degrees(config.rotation);

  for (const page of pages) {
    const { width, height } = page.getSize();
    const fontSize = Math.max(24, Math.min(width / 14, 72)) * mult;

    if (config.pattern === "center") {
      page.drawText(wmText, {
        x: width / 2,
        y: height / 2,
        size: fontSize,
        font,
        color: rgb(0.5, 0.33, 0.0),
        opacity: config.opacity,
        rotate: rot,
      });
    } else {
      const stepX = width * 0.5;
      const stepY = height * 0.3;
      for (let y = -stepY; y < height + stepY; y += stepY) {
        for (let x = -stepX; x < width + stepX; x += stepX) {
          page.drawText(wmText, {
            x,
            y: height - y,
            size: fontSize,
            font,
            color: rgb(0.5, 0.33, 0.0),
            opacity: config.opacity,
            rotate: rot,
          });
        }
      }
    }
  }

  if (stegSequence) {
    pdfDoc.setKeywords([`[RVN:${stegSequence}]`]);
  }

  const pdfBytes = await pdfDoc.save();

  // Append plaintext marker after %%EOF for reliable byte-level extraction.
  // pdf-lib stores keywords as UTF-16BE hex, which raw byte search can't find.
  // The appended marker is in plain ASCII and is always findable.
  if (stegSequence) {
    return appendMarkerToBytes(pdfBytes, stegSequence);
  }
  return pdfBytes;
}

// ─── Watermark text → PDF ───────────────────────────────────────────────────
async function watermarkTextToPdfBytes(fileUrl, wmText, wmConfig, stegSequence) {
  const blob = await fetchBlob(fileUrl);
  const text = await blob.text();

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 50;
  const fontSize = 11;
  const lineHeight = fontSize * 1.5;
  const maxWidth = pageWidth - margin * 2;

  const lines = [];
  for (const paragraph of text.split("\n")) {
    if (paragraph.trim() === "") {
      lines.push("");
      continue;
    }
    const words = paragraph.split(/\s+/);
    let currentLine = "";
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const testWidth = font.widthOfTextAtSize(testLine, fontSize);
      if (testWidth > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
  }

  const linesPerPage = Math.floor((pageHeight - margin * 2) / lineHeight);
  const numPages = Math.max(1, Math.ceil(lines.length / linesPerPage));

  const config = resolveConfig(wmConfig);
  const mult = getSizeMultiplier(config);
  const rot = degrees(config.rotation);

  for (let p = 0; p < numPages; p++) {
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    const { width, height } = page.getSize();

    const wmFontSize = Math.max(28, Math.min(width / 12, 80)) * mult;

    if (config.pattern === "center") {
      page.drawText(wmText, {
        x: width / 2,
        y: height / 2,
        size: wmFontSize,
        font: boldFont,
        color: rgb(0.5, 0.33, 0.0),
        opacity: config.opacity,
        rotate: rot,
      });
    } else {
      const stepX = width * 0.5;
      const stepY = height * 0.3;
      for (let y = -stepY; y < height + stepY; y += stepY) {
        for (let x = -stepX; x < width + stepX; x += stepX) {
          page.drawText(wmText, {
            x,
            y: height - y,
            size: wmFontSize,
            font: boldFont,
            color: rgb(0.5, 0.33, 0.0),
            opacity: config.opacity,
            rotate: rot,
          });
        }
      }
    }

    const startLine = p * linesPerPage;
    const endLine = Math.min(startLine + linesPerPage, lines.length);
    for (let i = startLine; i < endLine; i++) {
      const yPos = height - margin - (i - startLine) * lineHeight;
      const lineText = lines[i].substring(0, 500);
      try {
        page.drawText(lineText, {
          x: margin,
          y: yPos,
          size: fontSize,
          font,
          color: rgb(0.1, 0.1, 0.1),
        });
      } catch {
        // Ignore unsupported characters
      }
    }
  }

  if (stegSequence) {
    pdfDoc.setKeywords([`[RVN:${stegSequence}]`]);
  }

  const pdfBytes = await pdfDoc.save();
  if (stegSequence) {
    return appendMarkerToBytes(pdfBytes, stegSequence);
  }
  return pdfBytes;
}

// ─── Embed steg sequence in Office ZIP ──────────────────────────────────────
// Two-layer approach for maximum reliability:
//   1. A raw text file docProps/rvn.txt (no XML escaping issues)
//   2. core.xml keywords (standard metadata, visible in Office properties)
async function embedStegInZip(zip, stegSequence) {
  if (!stegSequence) return;
  const marker = `[RVN:${stegSequence}]`;

  // Layer 1: raw text file — no escaping, always extractable
  zip.file("docProps/rvn.txt", marker);

  // Layer 2: core.xml keywords
  const coreFile = zip.file("docProps/core.xml");
  if (coreFile) {
    let xml = await coreFile.async("string");

    if (/<cp:keywords>[\s\S]*?<\/cp:keywords>/.test(xml)) {
      xml = xml.replace(/<cp:keywords>[\s\S]*?<\/cp:keywords>/, `<cp:keywords>${escapeXml(marker)}</cp:keywords>`);
    } else if (/<\/cp:coreProperties>/.test(xml)) {
      xml = xml.replace(/<\/cp:coreProperties>/, `<cp:keywords>${escapeXml(marker)}</cp:keywords></cp:coreProperties>`);
    } else if (/<\/coreProperties>/.test(xml)) {
      xml = xml.replace(/<\/coreProperties>/, `<keywords>${escapeXml(marker)}</keywords></coreProperties>`);
    }
    zip.file("docProps/core.xml", xml);
  }
}

// ─── Watermark DOCX (Word) ──────────────────────────────────────────────────
// Injects a VML watermark shape into the document body + embeds steg in core.xml
async function watermarkDocxBytes(fileUrl, wmText, wmConfig, stegSequence) {
  const blob = await fetchBlob(fileUrl);
  const arrayBuffer = await blob.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);

  const config = resolveConfig(wmConfig);
  const mult = getSizeMultiplier(config);
  const fontSizePt = Math.round(48 * mult);
  const opacityStr = config.opacity.toFixed(2);
  const rotation = config.rotation;

  await embedStegInZip(zip, stegSequence);

  const docFile = zip.file("word/document.xml");
  if (docFile) {
    let docXml = await docFile.async("string");

    // Ensure VML namespaces are declared
    if (!/xmlns:v=/.test(docXml)) {
      docXml = docXml.replace(
        /<w:document /,
        '<w:document xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" '
      );
    }

    const wmShape =
      `<w:p><w:r><w:pict>` +
      `<v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" ` +
      `path="m@7,l@8,m@5,21600l@8,21600e">` +
      `<v:formulas><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/>` +
      `<v:f eqn="sum 21600 0 @1"/><v:f eqn="sum 0 0 @2"/>` +
      `<v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/>` +
      `<v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/>` +
      `<v:f eqn="if @0 @4 21600"/><v:f eqn="mid @5 @6"/>` +
      `<v:f eqn="mid @8 @5"/><v:f eqn="mid @7 @8"/>` +
      `<v:f eqn="mid @6 @7"/><v:f eqn="sum @6 0 @5"/></v:formulas>` +
      `<v:path o:extrusionok="f" gradientshapeok="t" o:connecttype="custom" ` +
      `o:connectlocs="@9,0;@10,10800;@11,21600;@12,10800" o:connectangles="270,180,90,0"/>` +
      `<v:textpath on="t" fitshape="t"/>` +
      `<v:handles><v:h position="#0,bottomRight" xrange="6629,14971"/></v:handles>` +
      `<o:lock v:ext="edit" text="t" shapetype="t"/></v:shapetype>` +
      `<v:shape id="WaterMarkObj" o:spid="_x0000_s1025" type="#_x0000_t136" ` +
      `style="position:absolute;margin-left:0;margin-top:0;width:500pt;height:200pt;` +
      `rotation:${rotation};z-index:-251654144;` +
      `mso-position-horizontal:center;mso-position-horizontal-relative:margin;` +
      `mso-position-vertical:center;mso-position-vertical-relative:margin" ` +
      `o:allowincell="f" fillcolor="#825500" stroked="f">` +
      `<v:fill opacity="${opacityStr}"/>` +
      `<v:textpath style="font-family:&quot;Arial&quot;;font-size:${fontSizePt}pt" ` +
      `string="${escapeXml(wmText)}"/></v:shape>` +
      `</w:pict></w:r></w:p>`;

    docXml = docXml.replace(/<w:body>/, `<w:body>${wmShape}`);
    zip.file("word/document.xml", docXml);
  }

  return await zip.generateAsync({
    type: "arraybuffer",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

// ─── Watermark XLSX (Excel) ─────────────────────────────────────────────────
// Adds watermark to each sheet's print header + embeds steg in core.xml
async function watermarkXlsxBytes(fileUrl, wmText, wmConfig, stegSequence) {
  const blob = await fetchBlob(fileUrl);
  const arrayBuffer = await blob.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);

  const config = resolveConfig(wmConfig);
  const sizeCode = config.size === "small" ? "10" : config.size === "large" ? "20" : "14";

  await embedStegInZip(zip, stegSequence);

  const sheetFiles = Object.keys(zip.files).filter((f) =>
    f.match(/^xl\/worksheets\/sheet\d+\.xml$/)
  );

  for (const sheetPath of sheetFiles) {
    let sheetXml = await zip.file(sheetPath).async("string");
    const headerXml = `<headerFooter><oddHeader>&amp;C&amp;${sizeCode}&amp;K825500${escapeXml(wmText)}</oddHeader></headerFooter>`;

    if (/<headerFooter[^>]*>.*?<\/headerFooter>/s.test(sheetXml)) {
      sheetXml = sheetXml.replace(/<headerFooter[^>]*>.*?<\/headerFooter>/s, headerXml);
    } else {
      sheetXml = sheetXml.replace(/<\/worksheet>/, `${headerXml}</worksheet>`);
    }
    zip.file(sheetPath, sheetXml);
  }

  return await zip.generateAsync({
    type: "arraybuffer",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

// ─── Watermark PPTX (PowerPoint) ────────────────────────────────────────────
// Adds a text shape to each slide + embeds steg in core.xml
async function watermarkPptxBytes(fileUrl, wmText, wmConfig, stegSequence) {
  const blob = await fetchBlob(fileUrl);
  const arrayBuffer = await blob.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);

  const config = resolveConfig(wmConfig);
  const mult = getSizeMultiplier(config);
  const fontSize = Math.round(2800 * mult); // PPTX font size in hundredths of a point
  const alpha = Math.round(config.opacity * 100000); // 0-100000
  const rot = Math.round(config.rotation * 60000); // 60000ths of a degree

  await embedStegInZip(zip, stegSequence);

  const slideFiles = Object.keys(zip.files).filter((f) =>
    f.match(/^ppt\/slides\/slide\d+\.xml$/)
  );

  for (const slidePath of slideFiles) {
    let slideXml = await zip.file(slidePath).async("string");

    const shape =
      `<p:sp><p:nvSpPr><p:cNvPr id="99999" name="WM"/>` +
      `<p:cNvSpPr><a:spLocks noChangeAspect="1"/></p:cNvSpPr>` +
      `<p:nvPr/></p:nvSpPr>` +
      `<p:spPr><a:xfrm rot="${rot}"><a:off x="1524000" y="1143000"/>` +
      `<a:ext cx="9144000" cy="4572000"/></a:xfrm>` +
      `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
      `<p:txBody><a:bodyPr/><a:lstStyle/>` +
      `<a:p><a:pPr algn="ctr"/><a:r>` +
      `<a:rPr lang="en-US" sz="${fontSize}" b="1">` +
      `<a:solidFill><a:srgbClr val="825500"><a:alpha val="${alpha}"/></a:srgbClr></a:solidFill>` +
      `</a:rPr><a:t>${escapeXml(wmText)}</a:t></a:r></a:p></p:txBody></p:sp>`;

    slideXml = slideXml.replace(/<\/p:spTree>/, `${shape}</p:spTree>`);
    zip.file(slidePath, slideXml);
  }

  return await zip.generateAsync({
    type: "arraybuffer",
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  });
}

// ─── Print helpers ──────────────────────────────────────────────────────────
function printPdfBytes(pdfBytes) {
  const blob = new Blob([pdfBytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement("iframe");
  iframe.style.display = "none";
  iframe.src = url;
  document.body.appendChild(iframe);
  iframe.onload = () => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {}
      setTimeout(() => {
        document.body.removeChild(iframe);
        URL.revokeObjectURL(url);
      }, 2000);
    }, 500);
  };
}

function printImageBlob(blob) {
  const objectUrl = URL.createObjectURL(blob);
  const win = window.open("", "_blank");
  if (win) {
    win.document.write(
      `<html><head><title>Impression</title></head><body style="margin:0"><img src="${objectUrl}" style="width:100%" onload="window.print()" /></body></html>`
    );
    win.document.close();
  }
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
}

// ═══════════════════════════════════════════════════════════════════════════
// API PUBLIQUE
// ═══════════════════════════════════════════════════════════════════════════

export async function downloadFile(fileUrl, fileName) {
  const blob = await fetchBlob(fileUrl);
  downloadBlob(blob, fileName);
}

export async function downloadWithWatermark(fileUrl, fileName, fileType, ext, wmText, wmConfig, stegSequence) {
  const { isImage, isPdf, isText, isDocx, isXlsx, isPptx } = detectFileType(fileType, ext);
  const text = wmText || "CONFIDENTIEL · REVONE";

  if (isImage) {
    const wmBlob = await watermarkImageBlob(fileUrl, text, wmConfig, stegSequence);
    downloadBlob(wmBlob, fileName);
  } else if (isPdf) {
    const pdfBytes = await watermarkPdfBytes(fileUrl, text, wmConfig, stegSequence);
    downloadBlob(new Blob([pdfBytes], { type: "application/pdf" }), fileName);
  } else if (isText) {
    const pdfBytes = await watermarkTextToPdfBytes(fileUrl, text, wmConfig, stegSequence);
    const baseName = fileName.replace(/\.[^.]+$/, "");
    downloadBlob(new Blob([pdfBytes], { type: "application/pdf" }), `${baseName}-securise.pdf`);
  } else if (isDocx) {
    const bytes = await watermarkDocxBytes(fileUrl, text, wmConfig, stegSequence);
    downloadBlob(
      new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }),
      fileName
    );
  } else if (isXlsx) {
    const bytes = await watermarkXlsxBytes(fileUrl, text, wmConfig, stegSequence);
    downloadBlob(
      new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      fileName
    );
  } else if (isPptx) {
    const bytes = await watermarkPptxBytes(fileUrl, text, wmConfig, stegSequence);
    downloadBlob(
      new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }),
      fileName
    );
  } else {
    // Other binary formats (old .doc, .xls, .ppt, etc.): download with steg appended
    const blob = await fetchBlob(fileUrl);
    const finalBlob = stegSequence ? await appendStegMarker(blob, stegSequence) : blob;
    downloadBlob(finalBlob, fileName);
  }
}

export async function printWithWatermark(fileUrl, fileName, fileType, ext, wmText, wmConfig, stegSequence) {
  const { isImage, isPdf, isText, isDocx, isXlsx, isPptx } = detectFileType(fileType, ext);
  const text = wmText || "CONFIDENTIEL · REVONE";

  if (isImage) {
    const wmBlob = await watermarkImageBlob(fileUrl, text, wmConfig, stegSequence);
    printImageBlob(wmBlob);
  } else if (isPdf) {
    const pdfBytes = await watermarkPdfBytes(fileUrl, text, wmConfig, stegSequence);
    printPdfBytes(pdfBytes);
  } else if (isText) {
    const pdfBytes = await watermarkTextToPdfBytes(fileUrl, text, wmConfig, stegSequence);
    printPdfBytes(pdfBytes);
  } else if (isDocx || isXlsx || isPptx) {
    // Office documents can't be printed directly from the browser.
    // Download the watermarked file so the user can print it from their Office app.
    const bytes = isDocx
      ? await watermarkDocxBytes(fileUrl, text, wmConfig, stegSequence)
      : isXlsx
      ? await watermarkXlsxBytes(fileUrl, text, wmConfig, stegSequence)
      : await watermarkPptxBytes(fileUrl, text, wmConfig, stegSequence);
    const mime = isDocx
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : isXlsx
      ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    downloadBlob(new Blob([bytes], { type: mime }), fileName);
  } else {
    window.print();
  }
}