import { readFileSync } from 'node:fs';
import { PDFDict, PDFDocument, PDFName, StandardFonts, degrees } from 'pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  addImageToPdf,
  addPageNumbers,
  addTextToPdf,
  adjustPdfPageLayout,
  assemblePdf,
  blobToBytes,
  extractPdfPages,
  getPdfVersion,
  inspectPdf,
  loadPdfDocument,
  optimizePdfStructure,
  removePdfMetadata,
  rotatePdfPages,
  scalePdfPages,
} from './pdf';
import { setJapaneseFontLoader, validateOverlayTextSupport } from './pdfFont';

async function hasEmbeddedFont(bytes: Uint8Array): Promise<boolean> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict) {
      if (
        obj.get(PDFName.of('FontFile')) !== undefined ||
        obj.get(PDFName.of('FontFile2')) !== undefined ||
        obj.get(PDFName.of('FontFile3')) !== undefined
      ) {
        return true;
      }
    }
  }
  return false;
}

beforeAll(() => {
  const fontPath = new URL('../../public/fonts/NotoSansJP-Regular.ttf', import.meta.url);
  setJapaneseFontLoader(async () => new Uint8Array(readFileSync(fontPath)));
});

const TINY_PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII='),
  (char) => char.charCodeAt(0),
);

async function buildSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < 3; index += 1) {
    const page = doc.addPage([300 + index * 10, 400]);
    page.drawText(`Page ${index + 1}`, { x: 24, y: 350, size: 18, font });
  }
  doc.setTitle('Sample Title');
  doc.setAuthor('Tulyvo Tester');
  doc.setSubject('Sample Subject');
  doc.setKeywords(['pdf', 'test']);
  doc.setCreator('Tulyvo Test');
  doc.setProducer('Tulyvo Producer');
  doc.setCreationDate(new Date('2026-01-02T03:04:05Z'));
  doc.setModificationDate(new Date('2026-02-03T04:05:06Z'));
  return new Uint8Array(await doc.save());
}

describe('PDF library operations', () => {
  it('inspects metadata, version and page sizes', async () => {
    const bytes = await buildSamplePdf();
    expect(getPdfVersion(bytes)).toBe('1.7');
    const info = await inspectPdf(bytes, { name: 'sample.pdf', size: bytes.length });
    expect(info.pageCount).toBe(3);
    expect(info.title).toBe('Sample Title');
    expect(info.author).toBe('Tulyvo Tester');
    expect(info.subject).toBe('Sample Subject');
    expect(info.keywords).toBe('pdf test');
    expect(info.creator).toBe('Tulyvo Test');
    expect(info.producer).toBe('Tulyvo Producer');
    expect(info.creationDate?.getUTCFullYear()).toBe(2026);
    expect(info.pages.map((page) => page.width)).toEqual([300, 310, 320]);
    expect(info.pdfVersion).toBe('1.7');
  });

  it('extracts, reorders and rotates pages', async () => {
    const bytes = await buildSamplePdf();
    const extracted = await blobToBytes(await extractPdfPages(bytes, [2, 0]));
    expect((await inspectPdf(extracted)).pageCount).toBe(2);

    const reordered = await blobToBytes(
      await assemblePdf([
        { bytes, sourceIndex: 2 },
        { bytes, sourceIndex: 0 },
        { bytes, sourceIndex: 1, rotationDelta: 90 },
      ]),
    );
    const reorderedDoc = await loadPdfDocument(reordered);
    expect(reorderedDoc.getPageCount()).toBe(3);
    expect(reorderedDoc.getPage(0).getSize().width).toBe(320);
    expect(reorderedDoc.getPage(2).getRotation().angle).toBe(90);

    const rotated = await blobToBytes(await rotatePdfPages(bytes, [0, 2], 270));
    const rotatedDoc = await loadPdfDocument(rotated);
    expect(rotatedDoc.getPage(0).getRotation().angle).toBe(270);
    expect(rotatedDoc.getPage(1).getRotation().angle).toBe(0);
    expect(rotatedDoc.getPage(2).getRotation().angle).toBe(270);
  });

  it('adds page numbers and text overlays, including rotated source pages', async () => {
    const bytes = await buildSamplePdf();
    const numbered = await blobToBytes(
      await addPageNumbers(bytes, {
        start: 5,
        position: 'bottom-center',
        fontSize: 12,
        colorHex: '#FF0000',
        format: 'page-total',
        skipFirst: true,
        margin: 20,
      }),
    );
    const numberedInfo = await inspectPdf(numbered);
    expect(numberedInfo.pageCount).toBe(3);
    expect(numbered.length).toBeGreaterThan(0);

    const withText = await blobToBytes(
      await addTextToPdf(bytes, {
        text: 'Approved\nLine 2',
        pages: [2],
        position: 'top-right',
        fontSize: 18,
        colorHex: '#00AA00',
        opacity: 0.5,
        rotation: -15,
        margin: 24,
      }),
    );
    expect((await inspectPdf(withText)).pageCount).toBe(3);

    const doc = await PDFDocument.load(bytes);
    doc.getPage(0).setRotation(degrees(90));
    const rotatedBytes = new Uint8Array(await doc.save());
    const overlay = await blobToBytes(
      await addPageNumbers(rotatedBytes, {
        start: 1,
        position: 'bottom-right',
        fontSize: 10,
        colorHex: '#000000',
        format: 'plain',
        skipFirst: false,
        margin: 16,
      }),
    );
    const overlayInfo = await inspectPdf(overlay);
    expect(overlayInfo.pages[0].rotation).toBe(0);
    expect(overlayInfo.pages[0].width).toBe(400);
    expect(overlayInfo.pages[0].height).toBe(300);
  });

  it('embeds a Japanese font for mixed, multiline and wrapped text', async () => {
    const bytes = await buildSamplePdf();
    const mixed = await blobToBytes(
      await addTextToPdf(bytes, {
        text: '日本語とEnglish 123！「全角記号」・ＡＢＣ１２３\n二行目：ひらがな・カタカナ・漢字',
        pages: [1, 3],
        position: 'center',
        fontSize: 16,
        colorHex: '#1A2B3C',
        opacity: 0.8,
        rotation: -15,
        margin: 20,
      }),
    );
    expect((await inspectPdf(mixed)).pageCount).toBe(3);
    expect(await hasEmbeddedFont(mixed)).toBe(true);
    expect(mixed.length).toBeGreaterThan(bytes.length + 2000);
    expect(mixed.length).toBeLessThan(500_000);

    const wrapped = await blobToBytes(
      await addTextToPdf(bytes, {
        text: 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん'.repeat(2),
        pages: 'all',
        position: 'top-center',
        fontSize: 20,
        colorHex: '#000000',
        opacity: 1,
        rotation: 0,
        margin: 20,
        wrapToPage: true,
      }),
    );
    expect((await inspectPdf(wrapped)).pageCount).toBe(3);
  });

  it('keeps standard fonts for ASCII-only text and rejects unsupported characters early', async () => {
    const bytes = await buildSamplePdf();
    const ascii = await blobToBytes(
      await addTextToPdf(bytes, {
        text: 'Hello Tulyvo 123',
        pages: 'all',
        position: 'center',
        fontSize: 20,
        colorHex: '#000000',
        opacity: 1,
        rotation: 0,
        margin: 20,
      }),
    );
    expect(await hasEmbeddedFont(ascii)).toBe(false);

    expect(validateOverlayTextSupport('日本語のテキスト')).toBeNull();
    expect(validateOverlayTextSupport('絵文字😀')).toMatch(/描画できません/);
    await expect(
      addTextToPdf(bytes, {
        text: '日本語😀',
        pages: 'all',
        position: 'center',
        fontSize: 20,
        colorHex: '#000000',
        opacity: 1,
        rotation: 0,
        margin: 20,
      }),
    ).rejects.toThrow(/描画できません/);
  });

  it('adds Japanese page numbers with opacity and rotation', async () => {
    const bytes = await buildSamplePdf();
    const numbered = await blobToBytes(
      await addPageNumbers(bytes, {
        start: 1,
        position: 'bottom-center',
        fontSize: 12,
        colorHex: '#333333',
        format: 'japanese-total',
        skipFirst: true,
        margin: 20,
        opacity: 0.7,
        rotation: 0,
      }),
    );
    const info = await inspectPdf(numbered);
    expect(info.pageCount).toBe(3);
    expect(await hasEmbeddedFont(numbered)).toBe(true);
  });

  it('adds a PNG image overlay', async () => {
    const bytes = await buildSamplePdf();
    const overlaid = await blobToBytes(
      await addImageToPdf(bytes, {
        imageBytes: TINY_PNG,
        mime: 'image/png',
        pages: 'all',
        position: 'center',
        widthPercent: 30,
        opacity: 0.6,
        rotation: 30,
        margin: 20,
      }),
    );
    const info = await inspectPdf(overlaid);
    expect(info.pageCount).toBe(3);
    expect(overlaid.length).toBeGreaterThan(bytes.length);

    const captioned = await blobToBytes(
      await addImageToPdf(bytes, {
        imageBytes: TINY_PNG,
        mime: 'image/png',
        pages: 'all',
        position: 'center',
        widthPercent: 30,
        opacity: 1,
        rotation: 0,
        margin: 20,
        caption: '図1. ロゴの説明（日本語キャプション）',
        captionFontSize: 11,
        captionColorHex: '#444444',
        captionOpacity: 0.9,
      }),
    );
    expect((await inspectPdf(captioned)).pageCount).toBe(3);
    expect(await hasEmbeddedFont(captioned)).toBe(true);
  });

  it('optimizes structure without changing page content and removes metadata when requested', async () => {
    const bytes = await buildSamplePdf();
    const kept = await optimizePdfStructure(bytes, { removeMetadata: false });
    const keptInfo = await inspectPdf(await blobToBytes(kept.blob));
    expect(kept.pageCount).toBe(3);
    expect(keptInfo.pageCount).toBe(3);
    expect(keptInfo.title).toBe('Sample Title');

    const cleared = await optimizePdfStructure(bytes, { removeMetadata: true });
    const clearedBytes = await blobToBytes(cleared.blob);
    const clearedInfo = await inspectPdf(clearedBytes);
    expect(clearedInfo.pageCount).toBe(3);
    expect(clearedInfo.title).toBe('');
    expect(clearedInfo.author).toBe('');
  });

  it('adjusts page size and margins and scales pages', async () => {
    const bytes = await buildSamplePdf();
    const a4 = await blobToBytes(
      await adjustPdfPageLayout(bytes, { target: 'a4', orientation: 'portrait', marginMm: 10 }),
    );
    const a4Info = await inspectPdf(a4);
    expect(a4Info.pages[0].width).toBeCloseTo(595.28, 1);
    expect(a4Info.pages[0].height).toBeCloseTo(841.89, 1);
    expect(a4Info.pages[0].sizeLabel).toBe('A4');

    const keep = await blobToBytes(await adjustPdfPageLayout(bytes, { target: 'keep', orientation: 'auto', marginMm: 10 }));
    const keepInfo = await inspectPdf(keep);
    expect(keepInfo.pages[0].width).toBeCloseTo(300 + 2 * 10 * (72 / 25.4), 1);

    const scaled = await blobToBytes(await scalePdfPages(bytes, 50, true));
    const scaledInfo = await inspectPdf(scaled);
    expect(scaledInfo.pages[0].width).toBeCloseTo(150, 1);
    expect(scaledInfo.pages[0].height).toBeCloseTo(200, 1);

    const fixed = await blobToBytes(await scalePdfPages(bytes, 50, false));
    const fixedInfo = await inspectPdf(fixed);
    expect(fixedInfo.pages[0].width).toBeCloseTo(300, 1);
    expect(fixedInfo.pages[0].height).toBeCloseTo(400, 1);
  });

  it('removes metadata fields and preserves document structure', async () => {
    const bytes = await buildSamplePdf();
    const cleared = await blobToBytes(await removePdfMetadata(bytes, 'all'));
    const clearedInfo = await inspectPdf(cleared);
    expect(clearedInfo.pageCount).toBe(3);
    expect(clearedInfo.title).toBe('');
    expect(clearedInfo.author).toBe('');
    expect(clearedInfo.subject).toBe('');
    expect(clearedInfo.keywords).toBe('');
    expect(clearedInfo.creator).toBe('');
    expect(clearedInfo.producer).toBe('');
    expect(clearedInfo.creationDate).toBeNull();
    expect(clearedInfo.modificationDate).toBeNull();

    const partial = await blobToBytes(await removePdfMetadata(bytes, ['author', 'dates']));
    const partialInfo = await inspectPdf(partial);
    expect(partialInfo.title).toBe('Sample Title');
    expect(partialInfo.author).toBe('');
    expect(partialInfo.creationDate).toBeNull();
    expect(partialInfo.creator).toBe('Tulyvo Test');
  });

  it('reports clear errors for empty or invalid PDF files', async () => {
    await expect(loadPdfDocument(new Uint8Array())).rejects.toThrow(/空/);
    await expect(loadPdfDocument(new Uint8Array([1, 2, 3, 4, 5]))).rejects.toThrow(/PDFファイルではない/);
    const broken = new TextEncoder().encode('%PDF-1.7\nthis is not a valid pdf');
    await expect(loadPdfDocument(broken)).rejects.toThrow(/PDF/);
  });
});
