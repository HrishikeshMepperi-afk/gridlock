import { formatInrDisplay } from '../assessment/capex.service.js';
import type { ReportExportContext } from '../types/reporting.types.js';
import { MODELLED_ESTIMATE_DISCLAIMER } from './json.exporter.js';

const PAGE_WIDTH = 595.28; // A4 width in pt
const PAGE_HEIGHT = 841.89; // A4 height in pt
const MARGIN_X = 48;
const MARGIN_TOP = 64;
const MARGIN_BOTTOM = 56;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

function toPdfAscii(input: string): string {
  return input
    .replace(/₹/g, 'INR ')
    .replace(/[—–]/g, '-')
    .replace(/[·•]/g, '|')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapePdfString(input: string): string {
  return toPdfAscii(input)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = toPdfAscii(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatIstMinutes(mins: number): string {
  const hh = Math.floor(mins / 60) % 24;
  const mm = mins % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} IST`;
}

function formatNum(value: number | null, suffix = ''): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  return `${value}${suffix}`;
}

function formatPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(1)}%`;
}

class PdfDocumentBuilder {
  private pages: string[][] = [];
  private cursorY = PAGE_HEIGHT - MARGIN_TOP;

  constructor() {
    this.addPage();
  }

  private get currentCommands(): string[] {
    return this.pages[this.pages.length - 1]!;
  }

  addPage(): void {
    this.pages.push([]);
    this.cursorY = PAGE_HEIGHT - MARGIN_TOP;
  }

  private ensureSpace(requiredHeight: number): void {
    if (this.cursorY - requiredHeight < MARGIN_BOTTOM) {
      this.addPage();
    }
  }

  drawTextLine(
    text: string,
    x: number,
    y: number,
    font: 'F1' | 'F2',
    fontSize: number,
    rgb: [number, number, number] = [0.1, 0.14, 0.2]
  ): void {
    const escaped = escapePdfString(text);
    this.currentCommands.push(
      `BT /${font} ${fontSize} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${escaped}) Tj ET`
    );
  }

  drawRect(
    x: number,
    y: number,
    width: number,
    height: number,
    fillRgb?: [number, number, number],
    strokeRgb?: [number, number, number]
  ): void {
    const ops: string[] = ['q'];
    if (fillRgb) ops.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg`);
    if (strokeRgb) ops.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.6 w`);
    ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re`);
    if (fillRgb && strokeRgb) ops.push('B');
    else if (fillRgb) ops.push('f');
    else if (strokeRgb) ops.push('S');
    ops.push('Q');
    this.currentCommands.push(ops.join(' '));
  }

  addSectionHeading(number: number, title: string): void {
    this.ensureSpace(34);
    this.cursorY -= 8;
    const y = this.cursorY;
    this.drawRect(MARGIN_X, y - 5, CONTENT_WIDTH, 20, [0.93, 0.96, 0.99]);
    this.drawTextLine(`${number}. ${title}`, MARGIN_X + 6, y, 'F2', 11.5, [0.06, 0.22, 0.36]);
    this.cursorY -= 24;
  }

  addSubHeading(title: string): void {
    this.ensureSpace(20);
    this.drawTextLine(title, MARGIN_X, this.cursorY, 'F2', 9.5, [0.14, 0.24, 0.35]);
    this.cursorY -= 14;
  }

  addParagraph(
    text: string,
    options?: { fontSize?: number; indent?: number; bold?: boolean; color?: [number, number, number] }
  ): void {
    const fontSize = options?.fontSize ?? 9;
    const indent = options?.indent ?? 0;
    const font: 'F1' | 'F2' = options?.bold ? 'F2' : 'F1';
    const color = options?.color ?? [0.15, 0.18, 0.22];
    const maxChars = Math.max(30, Math.floor((CONTENT_WIDTH - indent) / (fontSize * 0.52)));
    const lines = wrapText(text, maxChars);
    const lineHeight = fontSize + 3.5;

    for (const line of lines) {
      this.ensureSpace(lineHeight + 2);
      this.drawTextLine(line, MARGIN_X + indent, this.cursorY, font, fontSize, color);
      this.cursorY -= lineHeight;
    }
    this.cursorY -= 3;
  }

  addBullet(text: string): void {
    this.addParagraph(`- ${text}`, { indent: 8, fontSize: 8.8 });
  }

  addNoticeBox(title: string, body: string): void {
    const lines = wrapText(body, 88);
    const boxHeight = 20 + lines.length * 11.5 + 8;
    this.ensureSpace(boxHeight + 6);
    const topY = this.cursorY;
    const bottomY = topY - boxHeight + 10;
    this.drawRect(MARGIN_X, bottomY, CONTENT_WIDTH, boxHeight, [0.99, 0.96, 0.9], [0.85, 0.62, 0.18]);
    this.drawTextLine(title, MARGIN_X + 8, topY - 4, 'F2', 8.8, [0.55, 0.34, 0.04]);
    let lineY = topY - 17;
    for (const line of lines) {
      this.drawTextLine(line, MARGIN_X + 8, lineY, 'F1', 8.2, [0.32, 0.22, 0.06]);
      lineY -= 11.5;
    }
    this.cursorY = bottomY - 12;
  }

  addTable(
    headers: string[],
    rows: string[][],
    colWidths: number[]
  ): void {
    const rowHeight = 16;
    this.ensureSpace(rowHeight * 2 + 8);

    const drawHeader = () => {
      const y = this.cursorY;
      this.drawRect(MARGIN_X, y - 4, CONTENT_WIDTH, rowHeight, [0.1, 0.2, 0.31]);
      let x = MARGIN_X + 4;
      for (let i = 0; i < headers.length; i++) {
        this.drawTextLine(headers[i] ?? '', x, y + 1, 'F2', 7.8, [1, 1, 1]);
        x += colWidths[i] ?? 80;
      }
      this.cursorY -= rowHeight;
    };

    drawHeader();

    rows.forEach((row, rowIdx) => {
      if (this.cursorY - rowHeight < MARGIN_BOTTOM) {
        this.addPage();
        drawHeader();
      }
      const y = this.cursorY;
      if (rowIdx % 2 === 1) {
        this.drawRect(MARGIN_X, y - 4, CONTENT_WIDTH, rowHeight, [0.96, 0.97, 0.99]);
      }
      let x = MARGIN_X + 4;
      for (let i = 0; i < headers.length; i++) {
        const width = colWidths[i] ?? 80;
        const maxChars = Math.max(6, Math.floor((width - 6) / 4.3));
        const rawCell = toPdfAscii(row[i] ?? '');
        const clipped =
          rawCell.length > maxChars ? `${rawCell.slice(0, maxChars - 2)}..` : rawCell;
        this.drawTextLine(clipped, x, y + 1, 'F1', 7.6, [0.14, 0.18, 0.24]);
        x += width;
      }
      this.cursorY -= rowHeight;
    });

    this.cursorY -= 8;
  }

  addCoverHeader(context: ReportExportContext): void {
    const bannerHeight = 88;
    const topY = PAGE_HEIGHT - 36;
    const bottomY = topY - bannerHeight;
    this.drawRect(MARGIN_X, bottomY, CONTENT_WIDTH, bannerHeight, [0.06, 0.12, 0.18]);
    this.drawTextLine(
      'GRIDLOCK | INDIAN URBAN MOBILITY DECISION-SUPPORT PLATFORM',
      MARGIN_X + 14,
      topY - 20,
      'F2',
      8.5,
      [0.22, 0.74, 0.97]
    );
    const titleLines = wrapText(context.reportTitle, 54).slice(0, 2);
    let ty = topY - 40;
    for (const line of titleLines) {
      this.drawTextLine(line, MARGIN_X + 14, ty, 'F2', 14.5, [0.95, 0.97, 0.99]);
      ty -= 18;
    }
    this.drawTextLine(
      `${context.project.authority} | ${context.project.cityName}, ${context.project.cityState}`,
      MARGIN_X + 14,
      bottomY + 10,
      'F1',
      9,
      [0.72, 0.8, 0.88]
    );

    this.cursorY = bottomY - 18;
  }

  finalize(headerLabel: string, assessmentId: string): Buffer {
    const totalPages = this.pages.length;

    // Add running header & footer to every page
    const finalizedStreams = this.pages.map((cmds, idx) => {
      const pageNum = idx + 1;
      const chrome: string[] = [];
      if (pageNum > 1) {
        chrome.push(
          `BT /F2 7.5 Tf 0.42 0.48 0.55 rg ${MARGIN_X} ${(PAGE_HEIGHT - 28).toFixed(2)} Td (${escapePdfString(headerLabel)}) Tj ET`
        );
        chrome.push(
          `q 0.82 0.86 0.9 RG 0.5 w ${MARGIN_X} ${(PAGE_HEIGHT - 34).toFixed(2)} m ${(PAGE_WIDTH - MARGIN_X).toFixed(2)} ${(PAGE_HEIGHT - 34).toFixed(2)} l S Q`
        );
      }
      const footerLeft = `MODELLED ESTIMATE - NOT OBSERVED FIELD TRAFFIC | Assessment: ${assessmentId}`;
      const footerRight = `Page ${pageNum} of ${totalPages}`;
      chrome.push(
        `q 0.82 0.86 0.9 RG 0.5 w ${MARGIN_X} 40 m ${(PAGE_WIDTH - MARGIN_X).toFixed(2)} 40 l S Q`
      );
      chrome.push(
        `BT /F1 7.2 Tf 0.42 0.48 0.55 rg ${MARGIN_X} 28 Td (${escapePdfString(footerLeft)}) Tj ET`
      );
      chrome.push(
        `BT /F1 7.2 Tf 0.42 0.48 0.55 rg ${(PAGE_WIDTH - MARGIN_X - 58).toFixed(2)} 28 Td (${escapePdfString(footerRight)}) Tj ET`
      );
      return [...chrome, ...cmds].join('\n');
    });

    // Assemble PDF 1.4 objects
    // Obj 1: Catalog, Obj 2: Pages, Obj 3: Helvetica, Obj 4: Helvetica-Bold
    // For each page i: Page obj = 5 + i*2, Content stream obj = 6 + i*2
    const objects: string[] = [];
    const pageObjNums: number[] = [];

    for (let i = 0; i < totalPages; i++) {
      pageObjNums.push(5 + i * 2);
    }

    objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    objects.push(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${totalPages} >>\nendobj\n`
    );
    objects.push(
      '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n'
    );
    objects.push(
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n'
    );

    for (let i = 0; i < totalPages; i++) {
      const pageNumObj = 5 + i * 2;
      const contentNumObj = 6 + i * 2;
      const stream = finalizedStreams[i]!;
      const streamBytes = Buffer.byteLength(stream, 'utf-8');

      objects.push(
        `${pageNumObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH.toFixed(2)} ${PAGE_HEIGHT.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNumObj} 0 R >>\nendobj\n`
      );
      objects.push(
        `${contentNumObj} 0 obj\n<< /Length ${streamBytes} >>\nstream\n${stream}\nendstream\nendobj\n`
      );
    }

    const header = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const chunks: Buffer[] = [Buffer.from(header, 'binary')];
    const offsets: number[] = [0];
    let currentOffset = chunks[0]!.length;

    for (const objStr of objects) {
      offsets.push(currentOffset);
      const buf = Buffer.from(objStr, 'utf-8');
      chunks.push(buf);
      currentOffset += buf.length;
    }

    const xrefStart = currentOffset;
    const xrefLines: string[] = [
      'xref',
      `0 ${objects.length + 1}`,
      '0000000000 65535 f ',
    ];
    for (let i = 1; i < offsets.length; i++) {
      xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n `);
    }

    const trailer = [
      ...xrefLines,
      'trailer',
      `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
      'startxref',
      String(xrefStart),
      '%%EOF\n',
    ].join('\n');

    chunks.push(Buffer.from(trailer, 'utf-8'));
    return Buffer.concat(chunks);
  }
}

export function exportAssessmentToPdf(context: ReportExportContext): {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
} {
  const { assessment, project, baselineScenario, proposedScenario, interventions } = context;
  const pdf = new PdfDocumentBuilder();

  // 1. Cover & Project Details
  pdf.addCoverHeader(context);
  pdf.addNoticeBox('MODELLED ESTIMATE NOTICE', MODELLED_ESTIMATE_DISCLAIMER);

  pdf.addSectionHeading(1, 'Project & Report Metadata');
  pdf.addTable(
    ['Field', 'Value'],
    [
      ['Project Name & Code', `${project.name} (${project.code})`],
      ['Authority', project.authority],
      ['City & Study Area', `${project.cityName}, ${project.cityState} - ${project.studyArea || project.locality}`],
      ['Baseline Scenario', `${baselineScenario.name} (v${baselineScenario.version})`],
      ['Proposed Scenario', `${proposedScenario.name} (v${proposedScenario.version})`],
      ['Assessment ID', assessment.id],
      ['Report ID & Date', `${context.reportId} | ${context.generatedAtIso}`],
    ],
    [155, 344]
  );

  // 2. Executive Summary
  pdf.addSectionHeading(2, 'Executive Summary');
  pdf.addParagraph(`Overall Outcome: ${assessment.networkImpact.overallOutcome.toUpperCase()}`, {
    bold: true,
    fontSize: 9.5,
  });
  pdf.addParagraph(assessment.networkImpact.narrative);
  pdf.addParagraph(assessment.summary.capexSummary);

  // 3. Study Area & Methodology
  pdf.addSectionHeading(3, 'Study Area & Simulation Methodology');
  const asm = assessment.simulationAssumptions;
  pdf.addParagraph(
    `Study Corridor: ${asm.studyArea || project.locality} (${project.cityName}). Model: ${asm.modelType}.`
  );
  pdf.addBullet(
    `Baseline Simulation ID: ${assessment.baselineSimulationId} (${asm.baselineEngineVersion}, ${formatIstMinutes(asm.baselineTimeOfDayMinutes)}).`
  );
  pdf.addBullet(
    `Proposed Simulation ID: ${assessment.proposedSimulationId} (${asm.proposedEngineVersion}, ${formatIstMinutes(asm.proposedTimeOfDayMinutes)}).`
  );
  pdf.addBullet(
    'Comparison methodology compares stored baseline and proposed SimulationResult records across all road links and connected junctions, evaluating directional improvements, deteriorations, and diversion spillover.'
  );

  // 4. Proposed Intervention Details
  pdf.addSectionHeading(4, 'Proposed Intervention Details');
  const enabledInterventions = interventions.filter((i) => i.enabled);
  if (enabledInterventions.length === 0) {
    pdf.addParagraph('No active interventions were configured in the proposed scenario.');
  } else {
    pdf.addTable(
      ['Type', 'Target', 'Label', 'Summary'],
      enabledInterventions.map((item) => [
        item.type,
        item.targetName,
        item.label,
        item.summary || '-',
      ]),
      [95, 130, 124, 150]
    );
  }

  // 5. Baseline vs. Proposed Comparison
  pdf.addSectionHeading(5, 'Baseline vs. Proposed Network Comparison');
  const m = assessment.networkImpact.metrics;
  const metricRows = [
    m.avgTravelTime,
    m.avgVehicleSpeed,
    m.totalThroughputVph,
    m.totalThroughputPcuHr,
    m.congestionIndex,
    m.busTravelTime,
    m.avgJunctionDelay,
    m.congestedRoadKm,
  ].map((metric) => [
    metric.label,
    `${formatNum(metric.baselineValue)} ${metric.unit}`,
    `${formatNum(metric.proposedValue)} ${metric.unit}`,
    formatNum(metric.absoluteChange),
    formatPct(metric.percentageChange),
    metric.interpretation.toUpperCase(),
  ]);
  pdf.addTable(
    ['Metric', 'Baseline', 'Proposed', 'Delta', '% Change', 'Status'],
    metricRows,
    [140, 82, 82, 55, 62, 78]
  );

  // 6. Network-Wide Impact Analysis
  pdf.addSectionHeading(6, 'Network-Wide Impact Analysis');
  const counts = assessment.networkImpact.counts;
  const redist = assessment.networkImpact.trafficRedistribution;
  pdf.addBullet(
    `Roads Evaluated: ${counts.totalRoadsEvaluated} (${counts.roadsImproved} improved, ${counts.roadsDeteriorated} deteriorated, ${counts.roadsMixed} mixed, ${counts.roadsNegligible} negligible, ${counts.roadsUnmatched} unmatched).`
  );
  pdf.addBullet(
    `Junctions Evaluated: ${counts.totalJunctionsEvaluated} (${counts.junctionsImproved} improved, ${counts.junctionsDeteriorated} deteriorated, ${counts.junctionsNegligible} stable, ${counts.junctionsUnavailable} unavailable).`
  );
  pdf.addBullet(
    `Traffic Redistribution: ${redist.redistributedRoadCount} corridor(s) exceeded +/-10% volume shift; ${redist.unintendedCongestionRoadCount} non-target corridor(s) experienced unintended congestion increases.`
  );
  pdf.addBullet(
    `Benefits Concentrated in Target Area: ${assessment.networkImpact.benefitsConcentratedInTargetArea ? 'Yes' : 'No'} | Significant Trade-Offs: ${assessment.networkImpact.hasSignificantTradeOffs ? 'Yes' : 'No'}.`
  );

  // 7. Road-Level Impact Analysis
  pdf.addSectionHeading(7, 'Road-Level Impact Analysis');
  if (assessment.roadImpacts.length === 0) {
    pdf.addParagraph('No road flow records were available for comparison.');
  } else {
    const roadRows = assessment.roadImpacts.slice(0, 20).map((r) => [
      `${r.roadName}${r.isInterventionTarget ? ' [Target]' : ''}`,
      `${formatNum(r.baselineSpeed)} -> ${formatNum(r.modifiedSpeed)}`,
      `${formatNum(r.baselineVolume)} -> ${formatNum(r.modifiedVolume)}`,
      `${formatNum(r.baselineCongestion)} -> ${formatNum(r.modifiedCongestion)}`,
      `${r.baselineLevelOfService ?? '-'}->${r.levelOfService ?? '-'}`,
      r.classification.toUpperCase(),
    ]);
    pdf.addTable(
      ['Road Corridor', 'Speed (km/h)', 'Flow (vph)', 'V/C Score', 'LOS', 'Impact'],
      roadRows,
      [165, 82, 86, 70, 38, 58]
    );
  }

  // 8. Junction-Level Impact Analysis
  pdf.addSectionHeading(8, 'Junction-Level Impact Analysis');
  pdf.addParagraph(
    'Note: Simulated queue lengths and spillback lengths are not output by the current static Frank-Wolfe engine and are marked N/A (unavailable).'
  );
  if (assessment.junctionImpacts.length === 0) {
    pdf.addParagraph('No intersections were present in the study area network.');
  } else {
    const jRows = assessment.junctionImpacts.slice(0, 15).map((j) => [
      j.intersectionName,
      `${formatNum(j.baselineDelaySec)} -> ${formatNum(j.modifiedDelaySec)}`,
      `${formatNum(j.baselineApproachCongestion)} -> ${formatNum(j.proposedApproachCongestion)}`,
      j.queueMetricAvailable ? `${formatNum(j.modifiedQueueMeters)} m` : 'Unavailable',
      j.bottleneckStatus,
    ]);
    pdf.addTable(
      ['Junction', 'Delay (s)', 'Approach V/C', 'Queue', 'Status'],
      jRows,
      [155, 86, 86, 74, 98]
    );
  }

  // 9. CAPEX Estimate in INR
  pdf.addSectionHeading(9, 'Provisional CAPEX & Annual OPEX Estimate (INR)');
  const capex = assessment.capexEstimate;
  pdf.addParagraph(capex.disclaimer, { fontSize: 8.4 });
  pdf.addTable(
    ['Cost Category', 'Low Estimate', 'Expected Estimate', 'High Estimate'],
    [
      [
        'One-Time Capital Expenditure (CAPEX)',
        formatInrDisplay(capex.totalCapexInr.low, true),
        formatInrDisplay(capex.totalCapexInr.expected, true),
        formatInrDisplay(capex.totalCapexInr.high, true),
      ],
      [
        'Recurring Annual OPEX (Estimated)',
        formatInrDisplay(capex.annualOpexInr.low, true),
        formatInrDisplay(capex.annualOpexInr.expected, true),
        formatInrDisplay(capex.annualOpexInr.high, true),
      ],
    ],
    [164, 111, 112, 112]
  );

  for (const item of capex.interventions) {
    pdf.addSubHeading(
      `${item.label} (${item.interventionType} | ${item.targetName}) - Expected: ${formatInrDisplay(item.oneTimeCapexInr.expected, true)}`
    );
    pdf.addTable(
      ['Cost Component', 'Qty', 'Unit', 'Expected (INR)', 'High (INR)'],
      item.items.map((line) => [
        line.component,
        String(line.quantity),
        line.unit,
        formatInrDisplay(line.expectedInr, true),
        formatInrDisplay(line.highInr, true),
      ]),
      [195, 38, 66, 100, 100]
    );
  }

  // 10. Benefits and Trade-Offs
  pdf.addSectionHeading(10, 'Key Benefits & Network Trade-Offs');
  pdf.addSubHeading('Key Benefits');
  for (const b of assessment.summary.keyBenefits) pdf.addBullet(b);
  pdf.addSubHeading('Negative Impacts & Spillover Risks');
  if (assessment.summary.negativeImpacts.length === 0) {
    pdf.addBullet('No significant negative traffic impacts identified in the modelled run.');
  } else {
    for (const n of assessment.summary.negativeImpacts) pdf.addBullet(n);
  }
  pdf.addSubHeading('Network Trade-Offs');
  for (const t of assessment.summary.networkTradeOffs) pdf.addBullet(t);

  // 11. Recommendations
  pdf.addSectionHeading(11, 'Planning Recommendations');
  for (const rec of assessment.summary.recommendations) {
    pdf.addBullet(rec);
  }

  // 12. Simulation Assumptions & Data Limitations
  pdf.addSectionHeading(12, 'Simulation Assumptions & Data Limitations');
  pdf.addBullet(`CAPEX Assumption Version: ${capex.assumptionVersion} (Provisional).`);
  for (const lim of assessment.dataLimitations) {
    pdf.addBullet(lim);
  }

  const buffer = pdf.finalize(
    `GRIDLOCK | ${project.code} - ${project.name}`,
    assessment.id
  );
  const safeCode = project.code.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
  const fileName = `gridlock-report-${safeCode}-${context.reportId.slice(0, 8)}.pdf`;

  return {
    buffer,
    fileName,
    mimeType: 'application/pdf',
  };
}
