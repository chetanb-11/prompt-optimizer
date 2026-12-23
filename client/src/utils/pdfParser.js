const MAX_CONTEXT_CHARS = 12000;

let pdfjsPromise = null;

async function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist')
      .then((pdfjsLib) => {
        // Use the bundled worker
        pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.mjs',
          import.meta.url
        ).toString();
        return pdfjsLib;
      })
      .catch((err) => {
        pdfjsPromise = null;
        throw new Error('Could not load the PDF reader. Please refresh the page and try again.', {
          cause: err,
        });
      });
  }
  return pdfjsPromise;
}

/**
 * Extract text content from a PDF file.
 * @param {File} file - The PDF file object
 * @returns {Promise<{ text: string, originalLength: number }>} - Truncated text and original extracted length
 */
export async function extractTextFromPDF(file) {
  const pdfjsLib = await loadPdfJs();
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  const pageTexts = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => item.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (pageText) {
      pageTexts.push(pageText);
    }
  }

  const fullText = pageTexts.join('\n\n');
  return {
    text: fullText.slice(0, MAX_CONTEXT_CHARS),
    originalLength: fullText.length,
  };
}
