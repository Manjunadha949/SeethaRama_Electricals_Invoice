/* ===========================
   CONSTANTS
=========================== */
const ROWS_PER_FIRST_PAGE = 18;   // product rows on page 1 (leaves room for header + summary)
const ROWS_PER_EXTRA_PAGE = 28;   // product rows on continuation pages

/* ===========================
   STAMP — preload as base64 so iframe can embed it inline
   (relative paths break inside iframes on mobile)
=========================== */
let _stampBase64 = "";

function loadStampAsBase64() {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = function () {
      const c = document.createElement("canvas");
      c.width  = img.naturalWidth  || 300;
      c.height = img.naturalHeight || 300;
      c.getContext("2d").drawImage(img, 0, 0);
      _stampBase64 = c.toDataURL("image/png");
      resolve(_stampBase64);
    };
    img.onerror = function () {
      _stampBase64 = ""; // stamp.png not found — skip silently
      resolve("");
    };
    img.src = "stamp.png?" + Date.now(); // cache-bust
  });
}

/* ===========================
   INIT
=========================== */
window.onload = async function () {
  addProductRow();

  const savedGST = localStorage.getItem("companyGST");
  if (savedGST) document.getElementById("companyGST").value = savedGST;

  // Set today's date
  const today = new Date().toISOString().split("T")[0];
  document.getElementById("invoiceDate").value = today;

  // Pre-load stamp as base64 so the PDF iframe always has it embedded
  await loadStampAsBase64();
};

/* ===========================
   PRODUCT ROW — DESKTOP TABLE
=========================== */
function addProductRow() {
  const tbody = document.getElementById("productBody");

  // --- desktop table row ---
  const row = document.createElement("tr");
  row.dataset.rowId = Date.now();
  row.innerHTML = `
    <td><input type="text"   class="productName" placeholder="Product name"></td>
    <td><input type="number" class="qty"         value="1"  min="0" step="any"></td>
    <td><input type="text"   class="unit"        value="Nos"></td>
    <td><input type="number" class="rate"        value="0"  min="0" step="0.01"></td>
    <td><input type="number" class="discount"    value="0"  min="0" step="0.01"></td>
    <td><input type="text"   class="discAmt"     value="0.00" readonly tabindex="-1" style="background:#f1f5f9;color:#475569;font-weight:600;text-align:right;"></td>
    <td><input type="number" class="cgst"        value="9"  min="0" step="0.01"></td>
    <td><input type="number" class="sgst"        value="9"  min="0" step="0.01"></td>
    <td><input type="text"   class="taxableAmt"  value="0.00" readonly tabindex="-1" style="background:#f1f5f9;color:#0f172a;font-weight:600;text-align:right;"></td>
    <td><button onclick="removeRow(this)">✕</button></td>
  `;
  tbody.appendChild(row);

  // --- mobile card ---
  const card = document.createElement("div");
  card.className = "product-card";
  card.dataset.rowId = row.dataset.rowId;
  card.innerHTML = `
    <button class="delete-btn" onclick="removeCard(this)">✕ Remove</button>
    <div class="card-grid">
      <div class="full">
        <div class="card-label">Product Name</div>
        <input type="text" class="m-productName" placeholder="Product name">
      </div>
      <div>
        <div class="card-label">Qty</div>
        <input type="number" class="m-qty" value="1" min="0" step="any">
      </div>
      <div>
        <div class="card-label">Unit</div>
        <input type="text" class="m-unit" value="Nos">
      </div>
      <div>
        <div class="card-label">Rate (₹)</div>
        <input type="number" class="m-rate" value="0" min="0" step="0.01">
      </div>
      <div>
        <div class="card-label">Discount %</div>
        <input type="number" class="m-discount" value="0" min="0" step="0.01">
      </div>
      <div>
        <div class="card-label">Disc Amt (₹)</div>
        <input type="text" class="m-discAmt" value="0.00" readonly tabindex="-1" style="background:#f1f5f9;color:#475569;font-weight:600;">
      </div>
      <div>
        <div class="card-label">CGST %</div>
        <input type="number" class="m-cgst" value="9" min="0" step="0.01">
      </div>
      <div>
        <div class="card-label">SGST %</div>
        <input type="number" class="m-sgst" value="9" min="0" step="0.01">
      </div>
      <div>
        <div class="card-label">Tax Amt - CGST+SGST (₹)</div>
        <input type="text" class="m-taxableAmt" value="0.00" readonly tabindex="-1" style="background:#f1f5f9;color:#0f172a;font-weight:600;">
      </div>
    </div>
  `;

  // Append cards after the table's section
  document.querySelector(".section:nth-of-type(3)").appendChild(card);

  // Sync desktop ↔ mobile inputs in real time
  syncRow(row, card);
}

function calcRowTotals(row, card) {
  const qty      = parseFloat(row.querySelector(".qty").value)      || 0;
  const rate     = parseFloat(row.querySelector(".rate").value)     || 0;
  const discount = parseFloat(row.querySelector(".discount").value) || 0;

  const gross      = qty * rate;
  const discAmt    = gross * discount / 100;
  const afterDisc  = gross - discAmt;
  const cgst       = parseFloat(row.querySelector(".cgst").value) || 0;
  const sgst       = parseFloat(row.querySelector(".sgst").value) || 0;
  const cgstAmt    = afterDisc * cgst / 100;
  const sgstAmt    = afterDisc * sgst / 100;
  const taxable    = cgstAmt + sgstAmt;

  const discAmtFmt   = discAmt.toFixed(2);
  const taxableFmt   = taxable.toFixed(2);

  row.querySelector(".discAmt").value    = discAmtFmt;
  row.querySelector(".taxableAmt").value = taxableFmt;

  if (card) {
    card.querySelector(".m-discAmt").value    = discAmtFmt;
    card.querySelector(".m-taxableAmt").value = taxableFmt;
  }
}

function syncRow(row, card) {
  const pairs = [
    ["productName", "m-productName"],
    ["qty",         "m-qty"],
    ["unit",        "m-unit"],
    ["rate",        "m-rate"],
    ["discount",    "m-discount"],
    ["cgst",        "m-cgst"],
    ["sgst",        "m-sgst"],
  ];

  pairs.forEach(([deskCls, mobCls]) => {
    const deskInput = row.querySelector("." + deskCls);
    const mobInput  = card.querySelector("." + mobCls);

    deskInput.addEventListener("input", () => {
      mobInput.value = deskInput.value;
      calcRowTotals(row, card);
    });
    mobInput.addEventListener("input",  () => {
      deskInput.value = mobInput.value;
      calcRowTotals(row, card);
    });
  });

  // Initial calculation
  calcRowTotals(row, card);
}

function removeRow(btn) {
  const row = btn.closest("tr");
  const id  = row.dataset.rowId;
  row.remove();

  const card = document.querySelector(`.product-card[data-row-id="${id}"]`);
  if (card) card.remove();
}

function removeCard(btn) {
  const card = btn.closest(".product-card");
  const id   = card.dataset.rowId;
  card.remove();

  const row = document.querySelector(`#productBody tr[data-row-id="${id}"]`);
  if (row) row.remove();
}

/* ===========================
   COLLECT PRODUCT DATA
=========================== */
function collectProducts() {
  const rows = document.querySelectorAll("#productBody tr");
  return Array.from(rows).map(row => {
    const product  = row.querySelector(".productName").value.trim();
    const qty      = parseFloat(row.querySelector(".qty").value)      || 0;
    const unit     = row.querySelector(".unit").value.trim();
    const rate     = parseFloat(row.querySelector(".rate").value)     || 0;
    const discount = parseFloat(row.querySelector(".discount").value) || 0;
    const cgst     = parseFloat(row.querySelector(".cgst").value)     || 0;
    const sgst     = parseFloat(row.querySelector(".sgst").value)     || 0;

    const gross       = qty * rate;
    const discAmount  = gross * discount / 100;
    const afterDisc   = gross - discAmount;
    const cgstAmt     = afterDisc * cgst / 100;
    const sgstAmt     = afterDisc * sgst / 100;
    const taxable     = cgstAmt + sgstAmt;
    const total       = afterDisc + cgstAmt + sgstAmt;

    return { product, qty, unit, rate, discount, discAmount, cgst, sgst,
             afterDisc, taxable, cgstAmt, sgstAmt, total };
  });
}

/* ===========================
   BUILD INVOICE PAGE HTML
=========================== */
function buildPageHTML(products, pageIndex, totalPages, companyInfo, customerInfo, showSummary) {
  const isFirstPage = pageIndex === 0;

  // header only on first page
  const headerHTML = isFirstPage ? `
    <div class="invoice-header">
      <div>
        <h2>${companyInfo.name}</h2>
        <p>Authorized Dealers in CRI Pumps, Sudhakar Pipes and Polycab Wires.</p>
        <p>${companyInfo.address}</p>
        <p>GST No : ${companyInfo.gst}</p>
        <p>PH : ${companyInfo.phone}</p>
      </div>
      <div class="invoice-title">INVOICE</div>
    </div>
    <div class="customer-section">
      <div>
        <strong>Customer :</strong><br>
        ${customerInfo.name}<br>
        ${customerInfo.address}<br>
        Phone : ${customerInfo.phone}
      </div>
      <div>
        <div>Invoice No : ${customerInfo.invoiceNo}</div>
        <div>Date : ${customerInfo.date}</div>
      </div>
    </div>
  ` : `
    <div class="invoice-header">
      <div>
        <h2>${companyInfo.name}</h2>
        <p>Invoice No : ${customerInfo.invoiceNo} &nbsp;|&nbsp; Date : ${customerInfo.date} &nbsp;|&nbsp; Page ${pageIndex + 1} of ${totalPages}</p>
      </div>
      <div class="invoice-title" style="font-size:18px;">INVOICE (Contd.)</div>
    </div>
  `;

  // Calculate global row offset
  let rowOffset = 0;
  if (pageIndex > 0) {
    rowOffset = ROWS_PER_FIRST_PAGE + (pageIndex - 1) * ROWS_PER_EXTRA_PAGE;
  }

  // Build product rows for this page
  let rowsHTML = "";
  products.forEach((p, i) => {
    rowsHTML += `
      <tr>
        <td>${rowOffset + i + 1}</td>
        <td style="text-align:left">${p.product}</td>
        <td>${p.qty}</td>
        <td>${p.unit}</td>
        <td>${p.rate.toFixed(2)}</td>
        <td>${p.discount}</td>
        <td>${p.discAmount.toFixed(2)}</td>
        <td>${p.cgst}</td>
        <td>${p.sgst}</td>
        <td>${p.taxable.toFixed(2)}</td>
        <td>${p.total.toFixed(2)}</td>
      </tr>
    `;
  });

  // Summary only on last page
  let summaryHTML = "";
  if (showSummary) {
    const allProducts = collectProducts();
    let subtotal = 0, totalCGST = 0, totalSGST = 0;
    allProducts.forEach(p => {
      subtotal   += p.afterDisc;
      totalCGST  += p.cgstAmt;
      totalSGST  += p.sgstAmt;
    });
    const grandTotal = subtotal + totalCGST + totalSGST;
    const roundOff   = Math.round(grandTotal) - grandTotal;
    const finalTotal = grandTotal + roundOff;

    summaryHTML = `
      <tr class="summary-row">
        <td colspan="10" style="text-align:right">Subtotal</td>
        <td>${subtotal.toFixed(2)}</td>
      </tr>
      <tr class="summary-row">
        <td colspan="10" style="text-align:right">CGST</td>
        <td>${totalCGST.toFixed(2)}</td>
      </tr>
      <tr class="summary-row">
        <td colspan="10" style="text-align:right">SGST</td>
        <td>${totalSGST.toFixed(2)}</td>
      </tr>
      <tr class="summary-row">
        <td colspan="10" style="text-align:right">Round Off</td>
        <td>${roundOff.toFixed(2)}</td>
      </tr>
      <tr class="grand-total">
        <td colspan="10" style="text-align:right">GRAND TOTAL</td>
        <td>₹ ${finalTotal.toFixed(2)}</td>
      </tr>
    `;
  }

  // Use preloaded base64 stamp so it works in iframes on mobile too
  const stampTag = _stampBase64
    ? `<img src="${_stampBase64}" alt="Stamp" style="width:160px;height:auto;object-fit:contain;">`
    : `<img src="stamp.png" alt="Stamp" style="width:160px;height:auto;object-fit:contain;" onerror="this.style.display='none'">`;

  const footerHTML = showSummary ? `
    <div class="amount-words">
      <strong>Amount in Words :</strong>
      <span>${getAmountWords()}</span>
    </div>
    <div class="signature-section">
      ${stampTag}
      <div>Authorized Signature<br>From Seetha Rama Electricals</div>
    </div>
    <div class="footer-note">Goods once sold will not be taken back.</div>
  ` : `
    <div class="footer-note" style="margin-top:10px">Continued on next page...</div>
  `;

  return `
    <div class="invoice-page">
      <div class="watermark">SEETHA RAMA ELECTRICALS</div>
      ${headerHTML}
      <table class="invoice-table">
        <thead>
          <tr>
            <th>S.No</th>
            <th>Line Items</th>
            <th>Qty</th>
            <th>Unit</th>
            <th>Price</th>
            <th>Disc %</th>
            <th>Disc Amt</th>
            <th>CGST %</th>
            <th>SGST %</th>
            <th>Tax Amt</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHTML}
          ${summaryHTML}
        </tbody>
      </table>
      ${footerHTML}
    </div>
  `;
}

/* ===========================
   AMOUNT IN WORDS (cached)
=========================== */
let _amountWordsCache = "";
function getAmountWords() { return _amountWordsCache; }

/* ===========================
   GENERATE INVOICE
=========================== */
function generateInvoice() {
  // Save GST
  localStorage.setItem("companyGST", document.getElementById("companyGST").value);

  const companyInfo = {
    name:    document.getElementById("companyName").value,
    address: document.getElementById("companyAddress").value,
    phone:   document.getElementById("companyPhone").value,
    gst:     document.getElementById("companyGST").value,
  };

  const rawDate     = document.getElementById("invoiceDate").value;
  const displayDate = rawDate
    ? new Date(rawDate).toLocaleDateString("en-IN", { day:"2-digit", month:"2-digit", year:"numeric" })
    : "";

  const customerInfo = {
    name:      document.getElementById("customerName").value,
    address:   document.getElementById("customerAddress").value,
    phone:     document.getElementById("customerPhone").value,
    invoiceNo: document.getElementById("invoiceNumber").value,
    date:      displayDate,
  };

  const allProducts = collectProducts();

  // Pre-calculate amount in words
  let subtotal = 0, totalCGST = 0, totalSGST = 0;
  allProducts.forEach(p => {
    subtotal  += p.afterDisc;
    totalCGST += p.cgstAmt;
    totalSGST += p.sgstAmt;
  });
  const grandTotal = subtotal + totalCGST + totalSGST;
  const roundOff   = Math.round(grandTotal) - grandTotal;
  const finalTotal = grandTotal + roundOff;
  _amountWordsCache = numberToWords(Math.round(finalTotal)) + " Rupees Only";

  // Paginate products
  const pages = [];
  let remaining = [...allProducts];

  // First page slice
  const firstSlice = remaining.splice(0, ROWS_PER_FIRST_PAGE);
  pages.push(firstSlice);

  // Extra pages
  while (remaining.length > 0) {
    pages.push(remaining.splice(0, ROWS_PER_EXTRA_PAGE));
  }

  // Render pages
  const container = document.getElementById("invoicePages");
  container.innerHTML = pages.map((pageProducts, idx) =>
    buildPageHTML(
      pageProducts,
      idx,
      pages.length,
      companyInfo,
      customerInfo,
      idx === pages.length - 1   // show summary only on last page
    )
  ).join("");

  document.getElementById("invoiceContainer").style.display = "block";

  // Scroll to invoice preview
  document.getElementById("invoiceContainer").scrollIntoView({ behavior: "smooth" });
}

/* ===========================
   DOWNLOAD PDF (mobile-safe, iframe-based)
   Always renders at A4 width (794px) regardless of screen size
=========================== */
async function downloadPDF() {
  // 1. Collect all invoice data first (before iframe)
  generateInvoice();

  // 2. Grab the rendered invoice HTML + styles
  const invoiceHTML = document.getElementById("invoicePages").innerHTML;

  // 3. Build a self-contained HTML document at fixed 794px (A4 pixel width @96dpi)
  //    This completely bypasses mobile viewport — the iframe has its OWN layout context
  const iframeDoc = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  /* ---- Reset ---- */
  *, *::before, *::after { margin:0; padding:0; box-sizing:border-box; font-family:Arial,Helvetica,sans-serif; }
  body { background:#fff; width:794px; }

  /* ---- Invoice page: fixed A4 pixel size ---- */
  .invoice-page {
    width: 794px;
    min-height: 1123px;
    background: white;
    padding: 45px 57px;
    position: relative;
    overflow: hidden;
    margin-bottom: 20px;
  }

  /* WATERMARK */
  .watermark {
    position:absolute; top:50%; left:50%;
    transform:translate(-50%,-50%) rotate(-45deg);
    font-size:52px; letter-spacing:5px; font-weight:bold;
    color:rgba(0,0,100,0.04); width:100%; text-align:center; white-space:nowrap;
    pointer-events:none;
  }

  /* HEADER */
  .invoice-header {
    display:flex; justify-content:space-between; align-items:flex-start;
    border-bottom:2px solid #000; padding-bottom:10px; margin-bottom:14px;
    position:relative; z-index:1;
  }
  .invoice-header h2 { color:#0f172a; margin-bottom:4px; font-size:16px; }
  .invoice-header p  { font-size:12px; margin-bottom:3px; line-height:1.4; }
  .invoice-title     { font-size:26px; font-weight:bold; color:#1e3a8a; white-space:nowrap; }

  /* CUSTOMER */
  .customer-section {
    display:flex; justify-content:space-between;
    margin-bottom:14px; position:relative; z-index:1; font-size:13px; line-height:1.7;
  }

  /* TABLE */
  .invoice-table { width:100%; border-collapse:collapse; position:relative; z-index:1; margin-top:8px; }
  .invoice-table th {
    background:#dbeafe; border:1px solid #000;
    padding:5px 4px; font-size:10.5px; text-align:center;
  }
  .invoice-table td {
    border:1px solid #000; padding:5px 4px; font-size:10.5px; text-align:center;
  }
  .invoice-table td:nth-child(2) { text-align:left; }

  .summary-row td { font-weight:bold; background:#f8fafc; }
  .grand-total td  { background:#1e3a8a; color:white; font-weight:bold; }

  /* AMOUNT WORDS */
  .amount-words {
    margin-top:16px; padding:9px 11px; border:1px solid #000;
    position:relative; z-index:1; font-size:13px;
  }

  /* SIGNATURE */
  .signature-section {
    margin-top:28px; display:flex; justify-content:flex-end;
    flex-direction:column; align-items:flex-end; position:relative; z-index:1;
  }
  .signature-section img { width:160px; height:auto; object-fit:contain; }
  .signature-section div { text-align:center; font-weight:bold; font-size:13px; }

  /* FOOTER */
  .footer-note {
    margin-top:32px; text-align:center; font-size:12px; font-style:italic;
    border-top:1px solid #ccc; padding-top:9px; position:relative; z-index:1;
  }
</style>
</head>
<body>${invoiceHTML}</body>
</html>`;

  // 4. Create a hidden off-screen iframe at fixed width
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:794px;height:1123px;border:none;visibility:hidden;";
  document.body.appendChild(iframe);

  // 5. Write the document into the iframe and wait for load
  await new Promise(resolve => {
    iframe.onload = resolve;
    iframe.contentDocument.open();
    iframe.contentDocument.write(iframeDoc);
    iframe.contentDocument.close();
  });

  // Small extra delay so fonts/layout settle
  await new Promise(r => setTimeout(r, 300));

  // 6. Capture each .invoice-page inside the iframe
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF("p", "mm", "a4");
  const A4_W = 210, A4_H = 297;

  const iframePages = iframe.contentDocument.querySelectorAll(".invoice-page");

  for (let i = 0; i < iframePages.length; i++) {
    const canvas = await html2canvas(iframePages[i], {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: "#ffffff",
      width:  794,
      height: iframePages[i].scrollHeight,
      windowWidth: 794,
    });

    const imgData   = canvas.toDataURL("image/png");
    const imgWidth  = A4_W;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    if (i > 0) pdf.addPage();

    if (imgHeight <= A4_H) {
      pdf.addImage(imgData, "PNG", 0, 0, imgWidth, imgHeight);
    } else {
      // Content taller than one A4 page — tile vertically
      let heightLeft = imgHeight;
      let position   = 0;
      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
      heightLeft -= A4_H;
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
        heightLeft -= A4_H;
      }
    }
  }

  // 7. Clean up iframe & save
  document.body.removeChild(iframe);
  pdf.save("Invoice-" + (document.getElementById("invoiceNumber").value || "draft") + ".pdf");
}

/* ===========================
   NUMBER TO WORDS
=========================== */
function numberToWords(num) {
  const ones = ["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine",
                 "Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen",
                 "Seventeen","Eighteen","Nineteen"];
  const tens = ["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];

  function convertLessThan1000(n) {
    let str = "";
    if (n >= 100) { str += ones[Math.floor(n / 100)] + " Hundred "; n %= 100; }
    if (n >= 20)  { str += tens[Math.floor(n / 10)] + " "; n %= 10; }
    if (n > 0)    { str += ones[n] + " "; }
    return str;
  }

  if (num === 0) return "Zero";

  let result = "";
  if (Math.floor(num / 10000000) > 0) { result += convertLessThan1000(Math.floor(num / 10000000)) + "Crore "; num %= 10000000; }
  if (Math.floor(num / 100000)   > 0) { result += convertLessThan1000(Math.floor(num / 100000))   + "Lakh ";  num %= 100000;   }
  if (Math.floor(num / 1000)     > 0) { result += convertLessThan1000(Math.floor(num / 1000))     + "Thousand "; num %= 1000;  }
  if (num > 0)                         { result += convertLessThan1000(num); }

  return result.trim();
}