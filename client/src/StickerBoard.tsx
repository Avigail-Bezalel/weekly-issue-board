import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api, type Sticker } from './api'

const symbols = {
  smile: ['😊', 'חיוך', 'Smile'], heart: ['❤️', 'לב', 'Heart'], like: ['👍', 'לייק', 'Like'],
  star: ['⭐', 'כוכב', 'Star'], flower: ['🌷', 'פרח', 'Flower'], sun: ['☀️', 'שמש', 'Sun'],
} as const

export function StickerBoard({ board, week, hebrew, motion, label, hideStickers, children }: {
  board: string, week: string, hebrew: boolean, motion: boolean, label: string, hideStickers: boolean, children: ReactNode
}) {
  const [showWeek, setShowWeek] = useState(false)
  const [selected, select] = useState<Sticker['symbol'] | null>(null)
  const [stickers, setStickers] = useState<Sticker[]>([])
  const [error, setError] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const [target, setTarget] = useState<string | null>(null)
  const [moving, setMoving] = useState<string | null>(null)
  function openMenu(id: string, x: number, y: number) {
    const popup = menu.current!
    setTarget(id)
    popup.showPopover()
    popup.style.left = Math.max(4, Math.min(x, innerWidth - popup.offsetWidth - 4)) + 'px'
    popup.style.top = Math.max(4, Math.min(y, innerHeight - popup.offsetHeight - 4)) + 'px'
    popup.querySelector('button')?.focus()
  }
  async function remove() {
    menu.current?.hidePopover()
    if (!target) return
    setError(false)
    try {
      await api.deleteSticker(board, week, target)
      setStickers(current => current.filter(item => item.id !== target))
    } catch { setError(true) }
  }
  useEffect(() => {
    const controller = new AbortController()
    if (board && !hideStickers) api.stickers(board, week, controller.signal).then(items => {
      if (!controller.signal.aborted) setStickers(current => [
        ...items, ...current.filter(item => !items.some(saved => saved.id === item.id)),
      ])
    }).catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [board, week, hideStickers])
  async function place(x: number, y: number) {
    setError(false)
    if (moving) {
      setMoving(null)
      try {
        const saved = await api.moveSticker(board, week, moving, x, y)
        setStickers(current => current.map(item => item.id === saved.id ? saved : item))
      } catch { setError(true) }
      return
    }
    if (!selected) return
    select(null)
    try {
      const saved = await api.placeSticker(board, week, { symbol: selected, x, y })
      setStickers(current => current.some(item => item.id === saved.id) ? current : [...current, saved])
    } catch { setError(true) }
  }
  return <>
    {!hideStickers && <div ref={menu} popover="auto" className="sticker-actions">
      <button type="button" onClick={() => { menu.current?.hidePopover(); select(null); setMoving(target) }}>
        {hebrew ? 'שינוי מיקום' : 'Move sticker'}
      </button>
      <button type="button" onClick={() => void remove()}>{hebrew ? 'מחיקה' : 'Delete sticker'}</button>
    </div>}
    {!hideStickers && moving && <p role="status">{hebrew ? 'לחצו על המיקום החדש בלוח.' : 'Click the new position on the board.'}
      {' '}<button type="button" onClick={() => setMoving(null)}>{hebrew ? 'ביטול' : 'Cancel'}</button>
    </p>}
    {!hideStickers && error && <p role="alert">{hebrew ? 'אירעה שגיאה בגישה למדבקות.' : 'Could not load or save stickers.'}</p>}
    {!hideStickers && selected && <p role="status">{hebrew ? 'לחצו במקום הרצוי בלוח כדי להדביק.' : 'Click or tap a spot on the board to place your sticker.'}</p>}
    {board && !hideStickers && <button type="button" className="secondary-button sticker-toggle"
      aria-pressed={showWeek} onClick={() => { select(null); setMoving(null); setShowWeek(!showWeek) }}>
      {showWeek ? (hebrew ? 'חזרה ליום' : 'Back to day') : (hebrew ? 'מדבקות השבוע' : 'Weekly stickers')}
    </button>}
    <div className={showWeek ? 'sticker-layout show-week' : 'sticker-layout'}>
      <section className="calendar-frame" aria-label={label} data-event-motion={motion}>
        <div className="animated-calendar sticker-surface">
          {children}
          {!hideStickers && <div className="placed-stickers">{stickers.map(item => <button key={item.id} type="button"
            aria-label={symbols[item.symbol][hebrew ? 1 : 2]}
            onContextMenu={event => { event.preventDefault(); openMenu(item.id, event.clientX, event.clientY) }}
            onClick={event => {
              const rect = event.currentTarget.getBoundingClientRect()
              openMenu(item.id, rect.left, rect.bottom)
            }}
            style={{ left: `${item.x * 100}%`, top: `${item.y * 100}%` }}>{symbols[item.symbol][0]}</button>)}</div>}
          {!hideStickers && (selected || moving) && <div className="placement-layer" onClick={event => {
            const rect = event.currentTarget.getBoundingClientRect()
            void place((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
          }} />}
        </div>
      </section>
      {board && !hideStickers && <aside className="sticker-picker" aria-label={hebrew ? 'מדבקות' : 'Stickers'}>
        <strong>{hebrew ? 'מדבקות' : 'Stickers'}</strong>
        {(Object.keys(symbols) as Sticker['symbol'][]).map(key => <button type="button" key={key}
          aria-pressed={selected === key} title={symbols[key][hebrew ? 1 : 2]} aria-label={symbols[key][hebrew ? 1 : 2]}
          onClick={() => { setMoving(null); select(selected === key ? null : key) }}>{symbols[key][0]}</button>)}
      </aside>}
    </div>
  </>
}
