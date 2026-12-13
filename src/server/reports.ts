import 'server-only'
import type { ProjectReview } from './reviews.ts'
import { createRequire } from 'node:module'
import ExcelJS from 'exceljs'
import type { DictKey } from '../i18n/index.ts'
import { monthlyRate } from '../lib/finance.ts'
import type { ProjectAnalytics } from './analytics.ts'
import { fmt } from './i18n.ts'

const require = createRequire(import.meta.url)

/** pdfmake 0.3 server API: a single instance, fonts set once, documents returned as a Buffer */
type PdfMake = {
  setFonts(fonts: Record<string, Record<string, Buffer>>): void
  setUrlAccessPolicy(allow: (url: string) => boolean): void
  setLocalAccessPolicy(allow: (path: string) => boolean): void
  createPdf(def: unknown): { getBuffer(): Promise<Buffer> }
}

let pdfMake: PdfMake | null = null
function getPdfMake(): PdfMake {
  if (pdfMake) return pdfMake
  const pm = require('pdfmake') as PdfMake
  // the Roboto font bundled with pdfmake supports Cyrillic
  const vfs = require('pdfmake/build/vfs_fonts.js') as Record<string, string>
  const font = (name: string) => Buffer.from(vfs[name], 'base64')
  pm.setFonts({
    Roboto: {
      normal: font('Roboto-Regular.ttf'),
      bold: font('Roboto-Medium.ttf'),
      italics: font('Roboto-Italic.ttf'),
      bolditalics: font('Roboto-MediumItalic.ttf'),
    },
  })
  // reports load no external resources: deny network and file system access (SSRF and file-read protection)
  pm.setUrlAccessPolicy(() => false)
  pm.setLocalAccessPolicy(() => false)
  pdfMake = pm
  return pm
}

/** Reports are generated in the language of the user downloading them */
function indicatorRows(a: ProjectAnalytics, f: ReturnType<typeof fmt>) {
  const s = a.summary
  const c = a.project.currency
  const t = f.t
  return [
    [t('ind.income'), f.money(s.totalIncome, c)],
    [t('ind.expense'), f.money(s.totalExpense, c)],
    [t('ind.investment'), f.money(s.totalInvestment, c)],
    [t('ind.profit'), f.money(s.profit, c)],
    [t('ind.salesMargin'), f.pct(s.salesMargin)],
    [t('ind.costMargin'), f.pct(s.costProfitability)],
    [t('ind.npv'), f.money(s.npv, c)],
    [t('ind.irr'), s.irr === null ? f.pct(null) : `${f.pct(s.irr)} (${t('irr.monthly', { value: f.pct(monthlyRate(s.irr)) })})`],
    [t('ind.pi'), s.pi === null ? '—' : f.num(s.pi, 3)],
    [t('ind.dpp'), s.totalInvestment === 0 ? t('stat.pi.none') : f.years(s.dppYears)],
    [t('ind.roi'), f.pct(s.roi)],
  ]
}

const FLOW_COLS: DictKey[] = ['col.period', 'col.income', 'col.expense', 'col.investment', 'col.net', 'col.discounted', 'col.cumulativeDiscounted']

const VERDICT_COLOR = { RECOMMEND: '#047857', CONDITIONAL: '#b45309', REJECT: '#b91c1c' } as const

export async function buildPdf(a: ProjectAnalytics, reviews: ProjectReview[] = []): Promise<Buffer> {
  const f = fmt()
  const t = f.t
  const p = a.project
  const s = a.summary
  const def = {
    pageSize: 'A4',
    pageMargins: [40, 50, 40, 50],
    defaultStyle: { font: 'Roboto', fontSize: 9 },
    info: { title: t('report.title', { name: p.name }) },
    footer: (page: number, count: number) => ({
      text: `Forecasta · ${f.date(new Date())} · ${t('report.page', { page, count })}`,
      alignment: 'center',
      fontSize: 8,
      color: '#64748b',
      margin: [0, 20, 0, 0],
    }),
    content: [
      { text: t('report.kicker'), fontSize: 9, color: '#64748b' },
      { text: p.name, fontSize: 18, bold: true, margin: [0, 2, 0, 6] },
      p.description ? { text: p.description, color: '#334155', margin: [0, 0, 0, 8] } : '',
      {
        text: t('report.meta', {
          owner: p.ownerName,
          currency: p.currency,
          start: f.date(p.startDate),
          rate: f.num(p.discountRate),
          period: t(`periodicity.${p.periodicity}`),
        }),
        color: '#475569',
        margin: [0, 0, 0, 14],
      },
      { text: t('report.indicators'), fontSize: 12, bold: true, margin: [0, 0, 0, 6] },
      {
        table: { widths: ['*', 140], body: indicatorRows(a, f).map(([k, v]) => [k, { text: v, alignment: 'right', bold: true }]) },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 16],
      },
      ...(reviews.length
        ? [
            { text: t('review.title'), fontSize: 12, bold: true, margin: [0, 0, 0, 6] },
            ...reviews.map((r) => ({
              stack: [
                {
                  text: [
                    { text: t(`review.v.${r.verdict}`), bold: true, color: VERDICT_COLOR[r.verdict] },
                    { text: ` · ${r.authorName} · ${f.date(r.updatedAt)}`, color: '#64748b' },
                  ],
                },
                { text: r.text, margin: [0, 2, 0, 0] },
              ],
              margin: [0, 0, 0, 10],
            })),
            { text: '', margin: [0, 0, 0, 6] },
          ]
        : []),
      { text: t('report.flows'), fontSize: 12, bold: true, margin: [0, 0, 0, 6] },
      {
        table: {
          headerRows: 1,
          widths: ['auto', '*', '*', '*', '*', '*', '*'],
          body: [
            FLOW_COLS.map((k) => ({ text: t(k), bold: true, fillColor: '#eef2ff' })),
            ...s.periods.map((r) => [
              r.label,
              ...[r.income, r.expense, r.investment, r.net, r.discounted, r.cumulativeDiscounted].map((v) => ({
                text: f.num(v),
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
      { text: t('report.structure'), fontSize: 12, bold: true, margin: [0, 0, 0, 6] },
      {
        table: {
          headerRows: 1,
          widths: ['*', 'auto', 120],
          body: [
            (['col.category', 'col.type', 'col.amount'] as DictKey[]).map((k) => ({ text: t(k), bold: true, fillColor: '#eef2ff' })),
            ...a.byCategory.map((c) => [c.name, t(`type.${c.type}`), { text: f.money(c.total, p.currency), alignment: 'right' }]),
          ],
        },
        layout: 'lightHorizontalLines',
      },
    ],
  }

  return getPdfMake().createPdf(def).getBuffer()
}

export async function buildXlsx(a: ProjectAnalytics): Promise<Buffer> {
  const f = fmt()
  const t = f.t
  const p = a.project
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Forecasta'
  wb.created = new Date()
  const header = (ws: ExcelJS.Worksheet) => {
    const row = ws.getRow(1)
    row.font = { bold: true }
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } }
    ws.views = [{ state: 'frozen', ySplit: 1 }]
  }
  const moneyFmt = '#,##0.00'

  const ws1 = wb.addWorksheet(t('report.sheet.indicators'))
  ws1.columns = [
    { header: t('report.indicator'), key: 'k', width: 42 },
    { header: t('report.value'), key: 'v', width: 24 },
  ]
  ws1.addRows([
    [t('report.project'), p.name],
    [t('report.currency'), p.currency],
    [t('report.start'), p.startDate],
    [t('report.rate'), p.discountRate],
    [t('report.periodicity'), t(`periodicity.${p.periodicity}`)],
    [],
    ...indicatorRows(a, f),
  ])
  header(ws1)

  const ws2 = wb.addWorksheet(t('report.sheet.flows'))
  ws2.columns = [
    { header: t('col.period'), key: 'label', width: 16 },
    { header: t('col.income'), key: 'income', width: 16, style: { numFmt: moneyFmt } },
    { header: t('col.expense'), key: 'expense', width: 16, style: { numFmt: moneyFmt } },
    { header: t('col.investment'), key: 'investment', width: 16, style: { numFmt: moneyFmt } },
    { header: t('col.net'), key: 'net', width: 16, style: { numFmt: moneyFmt } },
    { header: t('col.factor'), key: 'discountFactor', width: 24, style: { numFmt: '0.000000' } },
    { header: t('col.discounted'), key: 'discounted', width: 22, style: { numFmt: moneyFmt } },
    { header: t('col.cumulative'), key: 'cumulative', width: 22, style: { numFmt: moneyFmt } },
    { header: t('col.cumulativeDiscounted'), key: 'cumulativeDiscounted', width: 30, style: { numFmt: moneyFmt } },
  ]
  ws2.addRows(a.summary.periods)
  header(ws2)

  const ws3 = wb.addWorksheet(t('report.sheet.operations'))
  ws3.columns = [
    { header: t('col.date'), key: 'date', width: 12 },
    { header: t('col.type'), key: 'type', width: 14 },
    { header: t('col.category'), key: 'category', width: 24 },
    { header: t('col.amount'), key: 'amount', width: 14, style: { numFmt: moneyFmt } },
    { header: t('col.currency'), key: 'currency', width: 10 },
    { header: t('col.rate'), key: 'exchangeRate', width: 14, style: { numFmt: '0.0000' } },
    { header: t('report.amountIn', { currency: p.currency }), key: 'amountBase', width: 16, style: { numFmt: moneyFmt } },
    { header: t('col.description'), key: 'description', width: 40 },
  ]
  ws3.addRows(a.operations.map((o) => ({ ...o, type: t(`type.${o.type}`) })))
  header(ws3)

  return Buffer.from(await wb.xlsx.writeBuffer())
}
