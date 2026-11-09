import { lazy, Suspense, useState } from 'react'
import { ComingSoon } from './ComingSoon'
import { Icon } from './Icon'
import { TodayPage } from '../today/TodayPage'
import { ToOrderPage } from '../orders/ToOrderPage'
import { MoneyPage } from '../money/MoneyPage'
import { ROUTES } from './routes'
import { useRoute } from './useRoute'
import { useTheme } from './useTheme'
import './shell.css'

/** The quote generator loads only when Quotes is opened (the PDF library is large). */
const QuotesPage = lazy(() => import('../App'))

/**
 * The frame around every page: slim icon menu on the left, a thin top bar, and the page.
 * The quote generator stays mounted once opened, so leaving and coming back never loses what you were typing.
 */
export default function Shell() {
  const [route, go] = useRoute()
  const [theme, toggleTheme] = useTheme()
  const [quotesOpened, setQuotesOpened] = useState(route === 'quotes')
  if (route === 'quotes' && !quotesOpened) setQuotesOpened(true)

  const page = ROUTES.find((r) => r.id === route) ?? ROUTES[0]
  const themeLabel = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'

  return (
    <div className="sh-root">
      <nav className="sh-rail" aria-label="Main">
        <span className="sh-logo" title="ARCHII Dashboard" aria-hidden="true">A</span>
        {ROUTES.map((r) => (
          <button
            key={r.id}
            type="button"
            className={'sh-rail-btn' + (r.id === route ? ' on' : '')}
            onClick={() => go(r.id)}
            title={r.label}
            aria-label={r.label}
            aria-current={r.id === route ? 'page' : undefined}
          >
            <Icon name={r.icon} />
          </button>
        ))}
      </nav>

      <div className="sh-main">
        <header className="sh-top">
          <div className="sh-left">
            <h1 className="sh-title">{page.title ?? page.label}</h1>
            {page.demo ? <span className="sh-demo">DEMO DATA</span> : null}
          </div>
          <button type="button" className="sh-icon-btn" onClick={toggleTheme} title={themeLabel} aria-label={themeLabel}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
          </button>
        </header>

        <div className="sh-content">
          {quotesOpened ? (
            <div className="quotes-page" hidden={route !== 'quotes'}>
              <Suspense fallback={<p className="sh-pad">Loading quotes…</p>}>
                <QuotesPage active={route === 'quotes'} />
              </Suspense>
            </div>
          ) : null}
          {route === 'today' ? <TodayPage /> : null}
          {route === 'toorder' ? <ToOrderPage /> : null}
          {route === 'money' ? <MoneyPage /> : null}
          {route !== 'quotes' && route !== 'today' && route !== 'toorder' && route !== 'money' ? <ComingSoon page={page} /> : null}
        </div>
      </div>
    </div>
  )
}
