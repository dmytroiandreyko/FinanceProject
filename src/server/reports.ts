import 'server-only'
import { createRequire } from 'node:module'
import ExcelJS from 'exceljs'
import { PERIODICITY_LABELS, TYPE_LABELS, money, num, pct, years } from '../lib/format.ts'
import type { ProjectAnalytics } from './analytics.ts'

const require = createRequire(import.meta.url)

type PdfPrinterCtor = new (fonts: Record<string, Record<string, Buffer>>) => {
  createPdfKitDocument(def: unknown): NodeJS.ReadableStream & { end(): void }
}

let printer: InstanceType<PdfPrinterCtor> | null = null
function getPrinter() {
  if (printer) return printer
  const PdfPrinter = require('pdfmake') as PdfPrinterCtor
  // шрифт Roboto з пакета pdfmake підтримує кирилицю
  const vfs = require('pdfmake/build/vfs_fonts.js') as Record<string, string>
  const font = (name: string) => Buffer.from(vfs[name], 'base64')
  printer = new PdfPrinter({
    Roboto: {
      normal: font('Roboto-Regular.ttf'),
      bold: font('Roboto-Medium.ttf'),
      italics: font('Roboto-Italic.ttf'),
      bolditalics: font('Roboto-MediumItalic.ttf'),
    },
  })
  return printer
}

function indicatorRows(a: ProjectAnalytics) {
  const s = a.summary
  const c = a.project.currency
  return [
    ['Сукупні доходи', money(s.totalIncome, c)],
    ['Сукупні витрати', money(s.totalExpense, c)],
    ['Інвестиції', money(s.totalInvestment, c)],
    ['Прибуток (доходи − витрати)', money(s.profit, c)],
    ['Рентабельність продажів', pct(s.salesMargin)],
    ['Рентабельність витрат', pct(s.costProfitability)],
    ['NPV — чиста приведена вартість', money(s.npv, c)],
    ['IRR — внутрішня норма дохідності', pct(s.irr)],
    ['PI — індекс прибутковості', s.pi === null ? '—' : num(s.pi, 3)],
    ['DPP — дисконтований строк окупності', years(s.dppYears)],
    ['ROI — рентабельність інвестицій', pct(s.roi)],
  ]
}

export async function buildPdf(a: ProjectAnalytics): Promise<Buffer> {
  const p = a.project
  const s = a.summary
  const def = {
    pageSize: 'A4',
    pageMargins: [40, 50, 40, 50],
    defaultStyle: { font: 'Roboto', fontSize: 9 },
    info: { title: `Звіт: ${p.name}` },
    footer: (page: number, count: number) => ({
      text: `FinProject · ${new Date().toLocaleDateString('uk-UA')} · сторінка ${page} з ${count}`,
      alignment: 'center',
      fontSize: 8,
      color: '#64748b',
      margin: [0, 20, 0, 0],
    }),
    content: [
      { text: 'Фінансовий звіт проєкту', fontSize: 9, color: '#64748b' },
      { text: p.name, fontSize: 18, bold: true, margin: [0, 2, 0, 6] },
      p.description ? { text: p.description, color: '#334155', margin: [0, 0, 0, 8] } : '',
      {
        text: `Власник: ${p.ownerName} · Валюта: ${p.currency} · Старт: ${p.startDate} · Ставка дисконтування: ${num(p.discountRate)} % річних · Період: ${PERIODICITY_LABELS[p.periodicity]}`,
        color: '#475569',
        margin: [0, 0, 0, 14],
      },
      { text: 'Ключові показники', fontSize: 12, bold: true, margin: [0, 0, 0, 6] },
      {
        table: { widths: ['*', 140], body: indicatorRows(a).map(([k, v]) => [k, { text: v, alignment: 'right', bold: true }]) },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 16],
      },
      { text: 'Грошові потоки за періодами', fontSize: 12, bold: true, margin: [0, 0, 0, 6] },
      {
        table: {
          headerRows: 1,
          widths: ['auto', '*', '*', '*', '*', '*', '*'],
          body: [
            ['Період', 'Доходи', 'Витрати', 'Інвестиції', 'Чистий потік', 'Дисконтований потік', 'Накопичений дисконтований потік'].map((t) => ({
              text: t,
              bold: true,
              fillColor: '#eef2ff',
            })),
            ...s.periods.map((r) => [
              r.label,
              ...[r.income, r.expense, r.investment, r.net, r.discounted, r.cumulativeDiscounted].map((v) => ({
                text: num(v),
                alignment: 'right',
                color: v < 0 ? '#b91c1c' : undefined,
              })),
            ]),
          ],
        },
        layout: 'lightHorizontalLines',
        fontSize: 8,
        margin: [0, 0, 0, 16],
      },
      { text: 'Структура за категоріями', fontSize: 12, bold: true, margin: [0, 0, 0, 6] },
      {
        table: {
          headerRows: 1,
          widths: ['*', 'auto', 120],
          body: [
            ['Категорія', 'Тип', 'Сума'].map((t) => ({ text: t, bold: true, fillColor: '#eef2ff' })),
            ...a.byCategory.map((c) => [c.name, TYPE_LABELS[c.type], { text: money(c.total, p.currency), alignment: 'right' }]),
          ],
        },
        layout: 'lightHorizontalLines',
      },
    ],
  }

  const doc = getPrinter().createPdfKitDocument(def)
  const chunks: Buffer[] = []
  return new Promise((resolve, reject) => {
    doc.on('data', (c: Buffer) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    doc.end()
  })
}

export async function buildXlsx(a: ProjectAnalytics): Promise<Buffer> {
  const p = a.project
  const wb = new ExcelJS.Workbook()
  wb.creator = 'FinProject'
  wb.created = new Date()
  const header = (ws: ExcelJS.Worksheet) => {
    const row = ws.getRow(1)
    row.font = { bold: true }
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } }
    ws.views = [{ state: 'frozen', ySplit: 1 }]
  }
  const moneyFmt = '#,##0.00'

  const ws1 = wb.addWorksheet('Показники')
  ws1.columns = [
    { header: 'Показник', key: 'k', width: 42 },
    { header: 'Значення', key: 'v', width: 24 },
  ]
  ws1.addRows([
    ['Проєкт', p.name],
    ['Валюта', p.currency],
    ['Дата старту', p.startDate],
    ['Ставка дисконтування, % річних', p.discountRate],
    ['Періодичність', PERIODICITY_LABELS[p.periodicity]],
    [],
    ...indicatorRows(a),
  ])
  header(ws1)

  const ws2 = wb.addWorksheet('Грошові потоки')
  ws2.columns = [
    { header: 'Період', key: 'label', width: 14 },
    { header: 'Доходи', key: 'income', width: 16, style: { numFmt: moneyFmt } },
    { header: 'Витрати', key: 'expense', width: 16, style: { numFmt: moneyFmt } },
    { header: 'Інвестиції', key: 'investment', width: 16, style: { numFmt: moneyFmt } },
    { header: 'Чистий потік', key: 'net', width: 16, style: { numFmt: moneyFmt } },
    { header: 'Коефіцієнт дисконтування', key: 'discountFactor', width: 20, style: { numFmt: '0.000000' } },
    { header: 'Дисконтований потік', key: 'discounted', width: 20, style: { numFmt: moneyFmt } },
    { header: 'Накопичений потік', key: 'cumulative', width: 20, style: { numFmt: moneyFmt } },
    { header: 'Накопичений дисконтований потік', key: 'cumulativeDiscounted', width: 22, style: { numFmt: moneyFmt } },
  ]
  ws2.addRows(a.summary.periods)
  header(ws2)

  const ws3 = wb.addWorksheet('Операції')
  ws3.columns = [
    { header: 'Дата', key: 'date', width: 12 },
    { header: 'Тип', key: 'type', width: 12 },
    { header: 'Категорія', key: 'category', width: 24 },
    { header: 'Сума', key: 'amount', width: 14, style: { numFmt: moneyFmt } },
    { header: 'Валюта', key: 'currency', width: 8 },
    { header: 'Курс НБУ', key: 'exchangeRate', width: 12, style: { numFmt: '0.0000' } },
    { header: `Сума, ${p.currency}`, key: 'amountBase', width: 16, style: { numFmt: moneyFmt } },
    { header: 'Опис', key: 'description', width: 40 },
  ]
  ws3.addRows(a.operations.map((o) => ({ ...o, type: TYPE_LABELS[o.type] })))
  header(ws3)

  return Buffer.from(await wb.xlsx.writeBuffer())
}
