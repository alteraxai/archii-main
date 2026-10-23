import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatThb } from '../domain/money'
import type { Quote, QuoteItem, QuoteTotals } from '../domain/types'
import { paginateRows, ROWS_ROOMY_MAX, splitColumns } from './paginate'

/**
 * PDF template. It only draws what it is given: a quote and its calculated totals.
 * No calculations happen here, so the numbers always match the rules in src/domain.
 */

const INK = '#2a2723'
const MUTED = '#6f6a63'
const LINE = '#d9d5cc'
const GOLD = '#a67c3a'
const SOFT = '#f3f1ec'

const s = StyleSheet.create({
  page: { fontFamily: 'Sarabun', fontSize: 8.5, color: INK, paddingTop: 30, paddingBottom: 40, paddingHorizontal: 36 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: 10, borderBottomWidth: 1.2, borderBottomColor: INK },
  mark: { fontSize: 24, fontWeight: 700, letterSpacing: 5 },
  meta: { flexDirection: 'column', gap: 1.5, alignItems: 'flex-end' },
  metaRow: { flexDirection: 'row', gap: 8 },
  metaLabel: { fontSize: 7, color: MUTED, textTransform: 'uppercase', letterSpacing: 0.8, width: 52, textAlign: 'right', paddingTop: 1 },
  metaValue: { fontWeight: 600, fontSize: 9, width: 84, textAlign: 'right' },
  to: { paddingTop: 9, paddingBottom: 9 },
  toLabel: { fontSize: 7, color: MUTED, textTransform: 'uppercase', letterSpacing: 0.9, marginBottom: 1 },
  toName: { fontSize: 11, fontWeight: 600 },
  toLine: { color: MUTED, fontSize: 8.5 },
  th: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: INK, paddingVertical: 4 },
  thText: { fontSize: 7, color: MUTED, textTransform: 'uppercase', letterSpacing: 0.7, fontWeight: 600 },
  tr: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 0.6, borderBottomColor: LINE, paddingVertical: 5 },
  cImg: { width: 50 },
  cItem: { flex: 1, paddingRight: 8 },
  cSpec: { width: 124, paddingRight: 8 },
  cLead: { width: 58, paddingRight: 6 },
  cQty: { width: 24, textAlign: 'right' },
  cUnit: { width: 76, textAlign: 'right' },
  cTotal: { width: 80, textAlign: 'right' },
  thumb: { width: 42, height: 42, objectFit: 'contain', backgroundColor: '#FFFFFF' },
  thumbEmpty: { width: 42, height: 42, backgroundColor: SOFT },
  // Tighter rows when a quote has more than 5 products, so up to 8 still fit on one sheet.
  trCompact: { paddingVertical: 3 },
  cImgCompact: { width: 40 },
  thumbCompact: { width: 32, height: 32, objectFit: 'contain', backgroundColor: '#FFFFFF' },
  thumbEmptyCompact: { width: 32, height: 32, backgroundColor: SOFT },
  itemNameCompact: { fontSize: 8.8, fontWeight: 600 },
  compactText: { fontSize: 8 },
  brand: { fontSize: 7, color: GOLD, letterSpacing: 0.9, textTransform: 'uppercase', fontWeight: 600 },
  itemName: { fontSize: 9.5, fontWeight: 600 },
  muted: { color: MUTED },
  lower: { flexDirection: 'row', justifyContent: 'space-between', gap: 22, marginTop: 12 },
  lowerLeft: { flex: 1, gap: 6, justifyContent: 'space-between' },
  accept: { fontSize: 8, color: '#4a463f', lineHeight: 1.35 },
  bank: { fontSize: 8, color: '#4a463f', lineHeight: 1.35 },
  strong: { fontWeight: 600, color: INK },
  sigRow: { flexDirection: 'row', gap: 18, marginTop: 16 },
  sig: { flex: 1, borderTopWidth: 0.8, borderTopColor: INK, paddingTop: 3 },
  sigImg: { position: 'absolute', top: -40, left: 8, height: 38, objectFit: 'contain', objectPosition: 'left bottom' },
  sigName: { fontWeight: 600, fontSize: 8.5 },
  sigRole: { fontSize: 7.5, color: MUTED },
  totals: { width: 215, gap: 3 },
  rightCol: { width: 215, gap: 10 },
  payBox: { borderWidth: 0.8, borderColor: LINE, backgroundColor: SOFT, paddingVertical: 6, paddingHorizontal: 8, gap: 1.5, fontSize: 8.5, color: '#4a463f' },
  payTitle: { fontSize: 7, color: MUTED, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 2 },
  tRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  tDisc: { color: GOLD },
  tNet: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1.2, borderTopColor: INK, paddingTop: 4, marginTop: 2 },
  tNetText: { fontSize: 11, fontWeight: 700 },
  tDeposit: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: SOFT, paddingVertical: 3, paddingHorizontal: 5, marginTop: 3 },
  footer: { position: 'absolute', left: 36, right: 36, bottom: 20, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7, color: MUTED },
  termsTitle: { fontSize: 13, fontWeight: 700, marginBottom: 10, paddingBottom: 6, borderBottomWidth: 1.2, borderBottomColor: INK },
  cols: { flexDirection: 'row', gap: 18 },
  col: { flex: 1 },
  clause: { marginBottom: 6 },
  clauseText: { fontSize: 7.4, lineHeight: 1.35 },
  bullet: { flexDirection: 'row', gap: 4, marginTop: 1.5, paddingLeft: 8 },
})

function formatDate(iso: string): string {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function formatPercent(n: number): string {
  return String(Number(n.toFixed(2)))
}

function Header({ quote }: { quote: Quote }) {
  return (
    <>
      <View style={s.head}>
        <Text style={s.mark}>ARCHII</Text>
        <View style={s.meta}>
          <View style={s.metaRow}>
            <Text style={s.metaLabel}>Quote</Text>
            <Text style={s.metaValue}>{quote.quoteNumber || '-'}</Text>
          </View>
          <View style={s.metaRow}>
            <Text style={s.metaLabel}>Date</Text>
            <Text style={s.metaValue}>{formatDate(quote.issueDate)}</Text>
          </View>
          <View style={s.metaRow}>
            <Text style={s.metaLabel}>Valid until</Text>
            <Text style={s.metaValue}>{formatDate(quote.expiryDate)}</Text>
          </View>
        </View>
      </View>
      <View style={s.to}>
        <Text style={s.toLabel}>Prepared for</Text>
        <Text style={s.toName}>{quote.client.name || ' '}</Text>
        {quote.client.address ? <Text style={s.toLine}>{quote.client.address}</Text> : null}
        {quote.client.contact ? <Text style={s.toLine}>{quote.client.contact}</Text> : null}
      </View>
    </>
  )
}

function TableHead() {
  return (
    <View style={s.th}>
      <View style={s.cImg} />
      <Text style={[s.thText, s.cItem]}>Item</Text>
      <Text style={[s.thText, s.cSpec]}>Spec. / Options</Text>
      <Text style={[s.thText, s.cLead]}>Availability</Text>
      <Text style={[s.thText, s.cQty]}>Qty</Text>
      <Text style={[s.thText, s.cUnit]}>Unit price</Text>
      <Text style={[s.thText, s.cTotal]}>Total</Text>
    </View>
  )
}

function Row({ item, lineTotal, compact }: { item: QuoteItem; lineTotal: number; compact: boolean }) {
  const small = compact ? s.compactText : undefined
  return (
    <View style={compact ? [s.tr, s.trCompact] : s.tr} wrap={false}>
      <View style={compact ? s.cImgCompact : s.cImg}>
        {item.imageDataUrl ? <Image src={item.imageDataUrl} style={compact ? s.thumbCompact : s.thumb} /> : <View style={compact ? s.thumbEmptyCompact : s.thumbEmpty} />}
      </View>
      <View style={s.cItem}>
        {item.brand ? <Text style={s.brand}>{item.brand}</Text> : null}
        <Text style={compact ? s.itemNameCompact : s.itemName}>{item.name}</Text>
      </View>
      <View style={s.cSpec}>
        {item.spec ? <Text style={small}>{item.spec}</Text> : null}
        {item.finish ? <Text style={[s.muted, small ?? {}]}>{item.finish}</Text> : null}
      </View>
      <Text style={[s.cLead, s.muted, small ?? {}]}>{item.stock ?? ''}</Text>
      <Text style={s.cQty}>{item.quantity}</Text>
      <Text style={s.cUnit}>{formatThb(item.unitPrice)}</Text>
      <Text style={s.cTotal}>{formatThb(lineTotal)}</Text>
    </View>
  )
}

function Totals({ quote, totals }: { quote: Quote; totals: QuoteTotals }) {
  return (
    <View style={s.totals}>
      <View style={s.tRow}>
        <Text>Subtotal</Text>
        <Text>{formatThb(totals.subtotal)}</Text>
      </View>
      {totals.lines.map((line, i) => {
        if (line.discountAmount <= 0) return null
        const item = quote.items[i]
        const label =
          item.discount.kind === 'percent'
            ? `${formatPercent(item.discount.value)}% discount on ${item.name}`
            : `Discount on ${item.name}`
        return (
          <View style={s.tRow} key={line.itemId}>
            <Text style={[s.tDisc, { flex: 1 }]}>{label}</Text>
            <Text style={s.tDisc}>-{formatThb(line.discountAmount)}</Text>
          </View>
        )
      })}
      <View style={s.tNet}>
        <Text style={s.tNetText}>Net total (THB)</Text>
        <Text style={s.tNetText}>{formatThb(totals.netTotal)}</Text>
      </View>
      <View style={s.tDeposit}>
        <Text style={s.strong}>{formatPercent(quote.depositPercent)}% deposit</Text>
        <Text style={s.strong}>{formatThb(totals.deposit)}</Text>
      </View>
      <View style={s.tRow}>
        <Text style={s.muted}>Balance due on arrival</Text>
        <Text style={s.muted}>{formatThb(totals.balance)}</Text>
      </View>
    </View>
  )
}

function Payment({ quote }: { quote: Quote }) {
  return (
    <View style={s.lowerLeft}>
      <Text style={s.accept}>{quote.acceptanceText}</Text>
      <View style={s.sigRow}>
        <View style={s.sig}>
          <Text style={s.sigName}>{quote.clientSignatory.name || quote.client.name || ' '}</Text>
          <Text style={s.sigRole}>Client signature and date</Text>
        </View>
        <View style={s.sig}>
          {quote.companySignatory.signatureDataUrl ? <Image src={quote.companySignatory.signatureDataUrl} style={s.sigImg} /> : null}
          <Text style={s.sigName}>{quote.companySignatory.name || ' '}</Text>
          <Text style={s.sigRole}>Authorized Signatory, {quote.companySignatory.role || 'ARCHII'}</Text>
        </View>
      </View>
    </View>
  )
}


/** Where to pay the deposit, placed right under the totals so the amount and the account are read together. */

/** Where to pay the deposit, placed right under the totals so the amount and the account are read together. */
/** Where to pay the deposit, placed right under the totals so the amount and the account are read together. */
function PaymentBox({ quote }: { quote: Quote }) {
  const p = quote.payment
  return (
    <View style={s.payBox}>
      <Text style={s.payTitle}>Pay the deposit to</Text>
      <Text style={s.strong}>{[p.bankName, p.accountType].filter(Boolean).join(' · ')}</Text>
      <Text>Account No. {p.accountNumber}</Text>
      <Text>Account name: {p.accountName}</Text>
    </View>
  )
}

function Footer({ quote }: { quote: Quote }) {
  return (
    <View style={s.footer} fixed>
      <Text>
        {quote.quoteNumber} · Signing confirms the pricing and the Terms &amp; Conditions of this quotation.
      </Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  )
}

function Clause({ clause }: { clause: Quote['terms'][number] }) {
  return (
    <View style={s.clause}>
      <Text style={s.clauseText}>
        <Text style={{ fontWeight: 700 }}>{clause.title}: </Text>
        {clause.body}
      </Text>
      {clause.bullets.map((b, i) => (
        <View style={s.bullet} key={i}>
          <Text style={s.clauseText}>–</Text>
          <Text style={[s.clauseText, { flex: 1 }]}>{b}</Text>
        </View>
      ))}
    </View>
  )
}

export function QuotePdf({ quote, totals }: { quote: Quote; totals: QuoteTotals }) {
  const pages = paginateRows(quote.items)
  // 1-5 products keep the roomy rows; 6 or more (and any multi-sheet quote) use tighter rows.
  const compact = quote.items.length > ROWS_ROOMY_MAX
  const lineById = new Map(totals.lines.map((l) => [l.itemId, l]))
  const weight = (c: Quote['terms'][number]) => c.title.length + c.body.length + c.bullets.join('').length + 40
  const [left, right] = splitColumns(quote.terms, weight)

  return (
    <Document title={`${quote.quoteNumber} ${quote.client.name}`.trim()} author="ARCHII" subject="Quotation">
      {pages.map((rows, pageIndex) => {
        const isLast = pageIndex === pages.length - 1
        return (
          <Page key={pageIndex} size="A4" style={s.page}>
            <Header quote={quote} />
            <TableHead />
            {rows.map((item) => (
              <Row key={item.id} item={item} lineTotal={lineById.get(item.id)?.lineTotal ?? 0} compact={compact} />
            ))}
            {isLast ? (
              <View style={s.lower} wrap={false}>
                <Payment quote={quote} />
                <View style={s.rightCol}>
                  <Totals quote={quote} totals={totals} />
                  <PaymentBox quote={quote} />
                </View>
              </View>
            ) : null}
            <Footer quote={quote} />
          </Page>
        )
      })}
      <Page size="A4" style={s.page}>
        <Text style={s.termsTitle}>Terms &amp; Conditions</Text>
        <View style={s.cols}>
          <View style={s.col}>
            {left.map((c) => (
              <Clause key={c.id} clause={c} />
            ))}
          </View>
          <View style={s.col}>
            {right.map((c) => (
              <Clause key={c.id} clause={c} />
            ))}
          </View>
        </View>
        <Footer quote={quote} />
      </Page>
    </Document>
  )
}
