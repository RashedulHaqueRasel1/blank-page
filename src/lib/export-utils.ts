/**
 * Export utilities for Blank Notes:
 * Supports exporting notes to:
 * - PDF (.pdf)
 * - Markdown (.md)
 * - Plain Text (.txt)
 */

export function sanitizeFilename(title: string, fallback = "Note"): string {
  if (!title || !title.trim()) return fallback;
  const cleaned = title
    .trim()
    .replace(/[\\/:*?"<>|\r\n]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned.slice(0, 60) || fallback;
}

/**
 * Converts note HTML into clean CommonMark/GFM Markdown.
 */
export function htmlToMarkdown(html: string): string {
  if (!html || !html.trim()) return "";
  if (typeof window === "undefined") return html;

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  function processNode(node: Node, listContext?: { type: "ul" | "ol"; index: number }): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || "";
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return "";
    }

    const el = node as HTMLElement;
    const tagName = el.tagName.toUpperCase();

    // Check for custom code block component [data-code-block]
    if (el.hasAttribute("data-code-block") || el.classList.contains("bn-code-block")) {
      const label = el.querySelector("[data-code-label]")?.textContent?.trim().toLowerCase() || "";
      const textarea = el.querySelector<HTMLTextAreaElement>("[data-code-editor]");
      const codeEl = el.querySelector("pre code") || el.querySelector("code");
      const codeText = textarea ? textarea.value : (codeEl?.textContent || "");
      const lang = label && label !== "plaintext" ? label : "";
      return `\n\n\`\`\`${lang}\n${codeText.trim()}\n\`\`\`\n\n`;
    }

    // Process children first
    const getChildrenText = () => {
      let result = "";
      for (let i = 0; i < el.childNodes.length; i++) {
        result += processNode(el.childNodes[i]);
      }
      return result;
    };

    switch (tagName) {
      case "H1":
        return `\n\n# ${getChildrenText().trim()}\n\n`;
      case "H2":
        return `\n\n## ${getChildrenText().trim()}\n\n`;
      case "H3":
        return `\n\n### ${getChildrenText().trim()}\n\n`;
      case "H4":
        return `\n\n#### ${getChildrenText().trim()}\n\n`;
      case "H5":
        return `\n\n##### ${getChildrenText().trim()}\n\n`;
      case "H6":
        return `\n\n###### ${getChildrenText().trim()}\n\n`;

      case "P":
        return `\n\n${getChildrenText().trim()}\n\n`;

      case "BR":
        return "\n";

      case "HR":
        return "\n\n---\n\n";

      case "STRONG":
      case "B": {
        const text = getChildrenText();
        return text.trim() ? `**${text}**` : "";
      }

      case "EM":
      case "I": {
        const text = getChildrenText();
        return text.trim() ? `*${text}*` : "";
      }

      case "DEL":
      case "S":
      case "STRIKE": {
        const text = getChildrenText();
        return text.trim() ? `~~${text}~~` : "";
      }

      case "CODE": {
        // If child of PRE, handled by PRE
        if (el.parentElement?.tagName.toUpperCase() === "PRE") {
          return el.textContent || "";
        }
        const text = el.textContent || "";
        return text ? `\`${text}\`` : "";
      }

      case "PRE": {
        const codeChild = el.querySelector("code");
        const codeText = codeChild ? codeChild.textContent || "" : el.textContent || "";
        return `\n\n\`\`\`\n${codeText.trim()}\n\`\`\`\n\n`;
      }

      case "BLOCKQUOTE": {
        const text = getChildrenText().trim();
        return `\n\n${text.split("\n").map((line) => `> ${line}`).join("\n")}\n\n`;
      }

      case "UL": {
        let listText = "\n\n";
        let index = 0;
        for (let i = 0; i < el.childNodes.length; i++) {
          const child = el.childNodes[i];
          if (child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName.toUpperCase() === "LI") {
            listText += processNode(child, { type: "ul", index: index++ });
          }
        }
        return listText + "\n\n";
      }

      case "OL": {
        let listText = "\n\n";
        let index = 1;
        for (let i = 0; i < el.childNodes.length; i++) {
          const child = el.childNodes[i];
          if (child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName.toUpperCase() === "LI") {
            listText += processNode(child, { type: "ol", index: index++ });
          }
        }
        return listText + "\n\n";
      }

      case "LI": {
        const checkbox = el.querySelector('input[type="checkbox"]');
        let prefix = listContext?.type === "ol" ? `${listContext.index}. ` : "- ";
        if (checkbox) {
          const isChecked = (checkbox as HTMLInputElement).checked;
          prefix = isChecked ? "- [x] " : "- [ ] ";
        }
        // Clone and remove checkbox so it isn't rendered twice
        const liClone = el.cloneNode(true) as HTMLElement;
        const cbInClone = liClone.querySelector('input[type="checkbox"]');
        if (cbInClone) cbInClone.remove();
        
        let itemText = "";
        for (let i = 0; i < liClone.childNodes.length; i++) {
          itemText += processNode(liClone.childNodes[i]);
        }
        return `${prefix}${itemText.trim()}\n`;
      }

      case "A": {
        const href = el.getAttribute("href") || "";
        const text = getChildrenText().trim() || href;
        if (!href) return text;
        return `[${text}](${href})`;
      }

      case "IMG": {
        const src = el.getAttribute("src") || "";
        const alt = el.getAttribute("alt") || "Image";
        return src ? `![${alt}](${src})` : "";
      }

      case "TABLE": {
        // Simple table handling
        const rows = Array.from(el.querySelectorAll("tr"));
        if (rows.length === 0) return "";
        let tableMd = "\n\n";
        rows.forEach((row, rIndex) => {
          const cells = Array.from(row.querySelectorAll("th, td"));
          const rowText = "| " + cells.map((c) => (c.textContent || "").trim()).join(" | ") + " |";
          tableMd += rowText + "\n";
          if (rIndex === 0) {
            tableMd += "| " + cells.map(() => "---").join(" | ") + " |\n";
          }
        });
        return tableMd + "\n\n";
      }

      case "DIV":
        return `\n${getChildrenText()}\n`;

      default:
        return getChildrenText();
    }
  }

  let markdown = "";
  for (let i = 0; i < doc.body.childNodes.length; i++) {
    markdown += processNode(doc.body.childNodes[i]);
  }

  // Normalize excessive blank lines to at most 2
  return markdown
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Converts note HTML into clean plain text.
 */
export function htmlToPlainText(html: string): string {
  if (!html || !html.trim()) return "";
  if (typeof window === "undefined") return html;

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  // Handle custom code blocks first
  const codeBlocks = doc.querySelectorAll("[data-code-block], .bn-code-block");
  codeBlocks.forEach((block) => {
    const label = block.querySelector("[data-code-label]")?.textContent?.trim() || "";
    const textarea = block.querySelector<HTMLTextAreaElement>("[data-code-editor]");
    const codeEl = block.querySelector("pre code") || block.querySelector("code");
    const codeText = textarea ? textarea.value : (codeEl?.textContent || "");
    const replacement = document.createElement("pre");
    replacement.textContent = `\n--- Code (${label || "snippet"}) ---\n${codeText.trim()}\n--------------------\n`;
    block.replaceWith(replacement);
  });

  // Handle lists
  doc.querySelectorAll("li").forEach((li) => {
    const checkbox = li.querySelector('input[type="checkbox"]');
    if (checkbox) {
      const isChecked = (checkbox as HTMLInputElement).checked;
      li.prepend(isChecked ? "[✓] " : "[ ] ");
      checkbox.remove();
    } else {
      li.prepend("• ");
    }
  });

  // Add line breaks after block elements
  doc.querySelectorAll("p, div, h1, h2, h3, h4, h5, h6, blockquote, pre, hr").forEach((el) => {
    el.after(document.createTextNode("\n"));
  });

  const text = doc.body.textContent || "";
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Triggers a client-side file download.
 */
function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 200);
}

/**
 * Exports current note as Markdown (.md) file.
 */
export function exportToMarkdown(title: string, htmlContent: string) {
  const cleanTitle = title && title !== "Untitled" && title !== "Untitled Note" ? title.trim() : "Note";
  const filename = `${sanitizeFilename(cleanTitle)}.md`;
  let md = htmlToMarkdown(htmlContent);

  // If the document doesn't start with a heading, prepend the note title
  if (!md.startsWith("# ") && cleanTitle !== "Note") {
    md = `# ${cleanTitle}\n\n${md}`;
  }

  md = `${md}\n\n---\n*Powered by [Blank Notes](https://blanknotes.tech)*\n`;

  downloadFile(md, filename, "text/markdown;charset=utf-8");
}

/**
 * Exports current note as Plain Text (.txt) file.
 */
export function exportToPlainText(title: string, htmlContent: string) {
  const cleanTitle = title && title !== "Untitled" && title !== "Untitled Note" ? title.trim() : "Note";
  const filename = `${sanitizeFilename(cleanTitle)}.txt`;
  let text = htmlToPlainText(htmlContent);

  if (cleanTitle !== "Note") {
    text = `${cleanTitle}\n${"=".repeat(Math.max(cleanTitle.length, 12))}\n\n${text}`;
  }

  text = `${text}\n\n--------------------\nPowered by Blank Notes (https://blanknotes.tech)\n`;

  downloadFile(text, filename, "text/plain;charset=utf-8");
}

/**
 * Exports current note as a clean, professionally formatted PDF (.pdf) file.
 */
export async function exportToPdf(title: string, htmlContent: string): Promise<boolean> {
  const cleanTitle = title && title !== "Untitled" && title !== "Untitled Note" ? title.trim() : "Note";
  const filename = `${sanitizeFilename(cleanTitle)}.pdf`;

  try {
    // Dynamic import to avoid SSR issues
    const { jsPDF } = await import("jspdf");

    // Create an isolated printable container styled specifically for A4 documents
    const container = document.createElement("div");
    container.style.position = "fixed";
    container.style.left = "-9999px";
    container.style.top = "0";
    container.style.width = "720px";
    container.style.padding = "48px 44px";
    container.style.background = "#ffffff";
    container.style.color = "#111827";
    container.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
    container.style.fontSize = "14px";
    container.style.lineHeight = "1.75";
    container.style.boxSizing = "border-box";
    (container.style as unknown as Record<string, string>).webkitFontSmoothing = "antialiased";

    // Header section with Document Title and Metadata
    const headerEl = document.createElement("div");
    headerEl.style.marginBottom = "28px";
    headerEl.style.paddingBottom = "18px";
    headerEl.style.borderBottom = "1.5px solid #e5e7eb";

    const titleEl = document.createElement("h1");
    titleEl.textContent = cleanTitle;
    titleEl.style.fontSize = "24px";
    titleEl.style.fontWeight = "800";
    titleEl.style.color = "#111827";
    titleEl.style.margin = "0 0 8px 0";
    titleEl.style.lineHeight = "1.3";
    headerEl.appendChild(titleEl);

    // Date & Word count metadata
    const plainText = htmlToPlainText(htmlContent);
    const words = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
    const dateStr = new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });

    const metaEl = document.createElement("div");
    metaEl.style.fontSize = "11px";
    metaEl.style.color = "#6b7280";
    metaEl.style.fontWeight = "500";
    metaEl.style.display = "flex";
    metaEl.style.gap = "16px";
    metaEl.innerHTML = `<span>Date: <strong>${dateStr}</strong></span><span>Words: <strong>${words}</strong></span>`;
    headerEl.appendChild(metaEl);

    container.appendChild(headerEl);

    // Body content wrapper
    const bodyEl = document.createElement("div");
    bodyEl.innerHTML = htmlContent;

    // Normalize code blocks in the clone so textareas become styled pre/code blocks
    const codeBlocks = bodyEl.querySelectorAll("[data-code-block], .bn-code-block");
    codeBlocks.forEach((block) => {
      const label = block.querySelector("[data-code-label]")?.textContent?.trim() || "";
      const textarea = block.querySelector<HTMLTextAreaElement>("[data-code-editor]");
      const codeEl = block.querySelector("pre code") || block.querySelector("code");
      const codeText = textarea ? textarea.value : (codeEl?.textContent || "");

      const preContainer = document.createElement("div");
      preContainer.style.margin = "16px 0";
      preContainer.style.background = "#f8fafc";
      preContainer.style.border = "1px solid #e2e8f0";
      preContainer.style.borderRadius = "8px";
      preContainer.style.overflow = "hidden";

      if (label) {
        const header = document.createElement("div");
        header.textContent = label;
        header.style.padding = "6px 12px";
        header.style.fontSize = "11px";
        header.style.fontWeight = "600";
        header.style.color = "#64748b";
        header.style.borderBottom = "1px solid #e2e8f0";
        header.style.background = "#f1f5f9";
        preContainer.appendChild(header);
      }

      const pre = document.createElement("pre");
      pre.style.margin = "0";
      pre.style.padding = "12px 14px";
      pre.style.fontSize = "12px";
      pre.style.fontFamily = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      pre.style.lineHeight = "1.5";
      pre.style.whiteSpace = "pre-wrap";
      pre.style.wordBreak = "break-word";
      pre.style.color = "#0f172a";
      pre.textContent = codeText;
      preContainer.appendChild(pre);

      block.replaceWith(preContainer);
    });

    // Style elements for print
    bodyEl.querySelectorAll<HTMLElement>("h1").forEach((h) => {
      h.style.fontSize = "20px";
      h.style.fontWeight = "700";
      h.style.marginTop = "24px";
      h.style.marginBottom = "10px";
      h.style.color = "#111827";
    });
    bodyEl.querySelectorAll<HTMLElement>("h2").forEach((h) => {
      h.style.fontSize = "17px";
      h.style.fontWeight = "700";
      h.style.marginTop = "20px";
      h.style.marginBottom = "8px";
      h.style.color = "#111827";
    });
    bodyEl.querySelectorAll<HTMLElement>("h3").forEach((h) => {
      h.style.fontSize = "15px";
      h.style.fontWeight = "600";
      h.style.marginTop = "16px";
      h.style.marginBottom = "6px";
      h.style.color = "#111827";
    });
    bodyEl.querySelectorAll<HTMLElement>("p").forEach((p) => {
      p.style.marginBottom = "12px";
      p.style.lineHeight = "1.75";
    });
    bodyEl.querySelectorAll<HTMLElement>("blockquote").forEach((bq) => {
      bq.style.borderLeft = "3.5px solid #cbd5e1";
      bq.style.paddingLeft = "14px";
      bq.style.margin = "16px 0";
      bq.style.color = "#475569";
      bq.style.fontStyle = "italic";
    });
    bodyEl.querySelectorAll<HTMLElement>("ul, ol").forEach((list) => {
      list.style.paddingLeft = "24px";
      list.style.marginBottom = "14px";
    });
    bodyEl.querySelectorAll<HTMLElement>("li").forEach((li) => {
      li.style.marginBottom = "6px";
    });

    container.appendChild(bodyEl);

    // Footer section
    const footerEl = document.createElement("div");
    footerEl.style.marginTop = "36px";
    footerEl.style.paddingTop = "14px";
    footerEl.style.borderTop = "1px solid #e5e7eb";
    footerEl.style.fontSize = "11px";
    footerEl.style.color = "#6b7280";
    footerEl.style.textAlign = "center";
    footerEl.innerHTML = `
      <span>Powered by <a href="https://blanknotes.tech" target="_blank" style="color: #2563eb; font-weight: 700; text-decoration: underline;">Blank Notes</a></span>
    `;
    container.appendChild(footerEl);

    document.body.appendChild(container);

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "pt",
      format: "a4",
    });

    // Render HTML to PDF
    await pdf.html(container, {
      callback: (doc) => {
        // Add native clickable PDF links onto every page of the generated PDF
        try {
          const pageCount = doc.getNumberOfPages();
          for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(8.5);
            doc.setTextColor(156, 163, 175);
            doc.text("Powered by ", 20, 826);
            doc.setTextColor(37, 99, 235);
            doc.textWithLink("Blank Notes", 65, 826, { url: "https://blanknotes.tech" });
          }
        } catch (linkErr) {
          console.error("Error adding PDF link annotations:", linkErr);
        }

        doc.save(filename);
        if (container.parentElement) {
          document.body.removeChild(container);
        }
      },
      x: 18,
      y: 18,
      width: 559, // A4 is 595.28 pt wide -> 595.28 - (18 * 2) = 559.28
      windowWidth: 720,
    });

    return true;
  } catch (err) {
    console.error("PDF generation error, falling back to window.print():", err);

    // Fallback: Use clean print window / iframe
    try {
      const printWindow = window.open("", "_blank");
      if (printWindow) {
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>${cleanTitle}</title>
              <style>
                @page { size: A4; margin: 20mm; }
                body {
                  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                  line-height: 1.7;
                  color: #111827;
                  background: #fff;
                  max-width: 800px;
                  margin: 0 auto;
                  padding: 20px;
                }
                h1.doc-title { font-size: 24px; font-weight: 800; margin-bottom: 8px; }
                .doc-meta { font-size: 11px; color: #6b7280; margin-bottom: 24px; padding-bottom: 12px; border-bottom: 1px solid #e5e7eb; }
                .doc-footer { margin-top: 36px; padding-top: 14px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 11px; color: #6b7280; }
                pre { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; font-size: 12px; overflow-x: auto; }
                blockquote { border-left: 3px solid #cbd5e1; padding-left: 12px; color: #475569; font-style: italic; }
              </style>
            </head>
            <body>
              <h1 class="doc-title">${cleanTitle}</h1>
              <div class="doc-meta">
                <span>Exported on ${new Date().toLocaleDateString()}</span>
              </div>
              ${htmlContent}
              <div class="doc-footer">
                <span>Powered by <a href="https://blanknotes.tech" target="_blank" style="color: #2563eb; font-weight: 700; text-decoration: underline;">Blank Notes</a></span>
              </div>
            </body>
          </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
          printWindow.close();
        }, 300);
        return true;
      }
    } catch (fallbackErr) {
      console.error("Print fallback error:", fallbackErr);
    }
    return false;
  }
}
