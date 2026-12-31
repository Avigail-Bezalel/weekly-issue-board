import { useEffect, useRef, useState } from 'react'

const defaults = { butterflies: false, squirrel: false, events: true, hideStickers: false, hideCreators: false, hideDutyFrequency: false, groupByUser: false }
type Preferences = typeof defaults

export function useBoardDisplay(userId?: string, tabOnly = false) {
  const key = 'board-display:' + userId
  const [changes, setChanges] = useState<Record<string, Preferences>>({})
  let preferences = changes[key]
  if (!preferences) {
    try {
      const storage = tabOnly ? sessionStorage : localStorage
      preferences = { ...defaults, ...JSON.parse(storage.getItem(key) || '{}') }
    } catch { preferences = defaults }
  }
  function toggle(name: keyof Preferences) {
    const next = { ...preferences, [name]: !preferences[name] }
    setChanges(current => ({ ...current, [key]: next }))
    try {
      const storage = tabOnly ? sessionStorage : localStorage
      storage.setItem(key, JSON.stringify(next))
    } catch { /* Keep session preferences. */ }
  }
  return { preferences, toggle }
}

const random = (min: number, max: number) => min + Math.random() * (max - min)
const move = (x: number, y: number) => `translate(${x}px, ${y}px)`

function Squirrel() {
  return <svg className="squirrel-body" viewBox="0 0 52 38" width="42" height="31">
    <g className="squirrel-tail">
      <path fill="#924825" d="M33 30C20 39 4 33 2 22L0 23L2 17L0 18C1 7 10 0 20 2C30 3 33 13 27 18C23 22 17 19 17 15C11 23 22 27 30 23Z"/>
      <path fill="#d88347" d="M3 21C1 10 12 1 21 4C28 6 29 12 26 15C26 8 19 7 15 10C7 15 9 25 17 29C10 28 6 24 6 20L5 23Z"/>
      <path fill="#f0b279" d="M5 16Q13 1 23 7Q13 5 5 18ZM8 21Q9 14 15 11Q11 15 8 21Z"/>
    </g>
    <ellipse cx="32" cy="26" rx="8" ry="7" fill="#b76536"/>
    <ellipse cx="35" cy="27" rx="4.6" ry="5.3" fill="#efd0a1"/>
    <path className="squirrel-haunch" fill="#a35931" d="M30 24Q23 24 25 31Q27 34 34 33Q35 31 29 30Q34 27 30 24Z"/>
    <g className="squirrel-head">
      <path fill="#99502e" d="M34 18Q30 13 33 8Q37 10 37 16M39 16Q38 8 42 6Q44 12 42 17Z"/>
      <path fill="#df9c81" d="M40 15L42 9L42 15Z"/>
      <path fill="#ca8049" d="M32 20C32 12 43 11 46 17Q47 20 50 21Q49 27 40 27Q32 26 32 20Z"/>
      <path fill="#ffe0b0" d="M37 23Q40 24 44 21Q47 19 50 21Q49 27 40 27Z"/>
      <circle cx="43" cy="18.5" r="2.45" fill="#31231e"/><circle cx="43.7" cy="17.7" r=".8" fill="white"/>
      <ellipse cx="49" cy="21" rx="1.5" ry="1.1" fill="#50332a"/>
    </g>
    <path className="squirrel-paw" d="M36 25Q36 30 42 29" fill="none" stroke="#995730" strokeWidth="2.8" strokeLinecap="round"/>
  </svg>
}

function Visitor({ butterfly, index }: { butterfly: boolean, index: number }) {
  const layer = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = layer.current!
    const actor = element.firstElementChild as HTMLElement
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let timer = 0
    let previous: { x: number, y: number } | undefined
    const animations: Animation[] = []
    function reset() {
      clearTimeout(timer)
      animations.splice(0).forEach(animation => animation.cancel())
      element.dataset.active = 'false'
    }
    function visit() {
      reset()
      if (motion.matches || document.hidden) return
      const bounds = element.getBoundingClientRect()
      const board = element.parentElement!
      const cells = Array.from(board.querySelectorAll('tbody td'), cell => cell.getBoundingClientRect())
      const perches = Array.from(board.querySelectorAll('.event-card'), card => card.getBoundingClientRect())
      const onCard = butterfly && perches.length > 0 && Math.random() < .55
      const targets = onCard ? perches : cells
      if (!targets.length || bounds.width < 50) {
        timer = window.setTimeout(visit, 1500)
        return
      }
      const target = targets[Math.floor(Math.random() * targets.length)]
      const x = Math.max(4, Math.min(bounds.width - 46, target.left - bounds.left + target.width * random(.15, .8)))
      const y = Math.max(20, Math.min(bounds.height - 34,
        target.top - bounds.top + (onCard ? -20 : random(0, target.height) - 18)))
      const startX = Math.min(previous?.x ?? random(4, bounds.width - 46), bounds.width - 46)
      const startY = Math.min(previous?.y ?? random(20, bounds.height - 34), bounds.height - 34)
      const dx = x - startX
      const dy = y - startY
      const distance = Math.hypot(dx, dy)
      const direction = dx >= 0 ? 1 : -1
      previous = { x, y }
      const frames: Keyframe[] = []
      element.dataset.active = 'true'
      let duration: number
      if (butterfly) {
        const flightTime = Math.max(1100, distance / random(.10, .18))
        duration = flightTime + random(750, 3400)
        const landing = flightTime / duration
        const waves = random(1, 3)
        const bend = random(-38, 38)
        const bank = random(55, 80) * direction
        const poses: Keyframe[] = []
        const heading = Math.atan2(dx, -dy) * 180 / Math.PI
        for (let i = 0; i <= 100; i++) {
          const t = i / 100
          const flight = Math.min(1, t / landing)
          const arc = Math.sin(Math.PI * flight)
          const sway = arc * Math.sin(flight * waves * 2 * Math.PI)
          frames.push({ offset: t, transform: move(startX + dx * flight + sway * 12,
            startY + dy * flight + arc * bend + sway * 9), opacity: 1 })
          poses.push({ offset: t, transform: `perspective(110px) rotateZ(${heading + 24 * sway}deg) rotateY(${bank * Math.sin(flight * Math.PI * 2) + 28 * flight}deg) rotateX(${12 + 15 * arc}deg)` })
        }
        animations.push(actor.querySelector('.butterfly')!.animate(poses, duration))
        const frequency = random(4.5, 6.5)
        actor.querySelectorAll<HTMLElement>('.wing').forEach(wing => {
          const beats: Keyframe[] = []
          const samples = Math.ceil(duration * frequency * 8 / 1000)
          const side = wing.classList.contains('left-wing') ? 1 : -1
          for (let i = 0; i <= samples; i++) {
            const t = i / samples
            const resting = t >= landing
            const angle = resting ? 65 + 6 * Math.sin(t * 16) : 36 + 44 * Math.cos(t * duration * frequency * Math.PI / 500)
            beats.push({ offset: t, transform: `rotateY(${side * angle}deg)` })
          }
          animations.push(wing.animate(beats, duration))
        })
      } else {
        const nuts = Math.floor(random(1, 5))
        const hops = Math.max(nuts, Math.ceil(distance / random(45, 75)))
        duration = hops * random(540, 720)
        const joints = [
          ['.squirrel-tail', [-8, 9, 14, -11, -8]],
          ['.squirrel-paw', [25, -28, -42, 10, 25]],
          ['.squirrel-haunch', [12, -32, 6, 22, 12]],
          ['.squirrel-head', [5, -5, -8, 13, 5]],
        ] as const
        for (const [part, angles] of joints) {
          animations.push(actor.querySelector(part)!.animate(angles.map((angle, i) => ({
            offset: [0, .30, .65, .84, 1][i], transform: `rotate(${angle}deg)`, easing: 'ease-in-out',
          })), { duration: duration / hops, iterations: hops }))
        }
        actor.style.setProperty('--facing', String(direction))
        for (let hop = 0; hop < hops; hop++) {
          const height = random(17, 33)
          for (let step = 0; step < 20; step++) {
            const t = step / 20
            const air = Math.min(1, t / .76)
            const lift = 4 * air * (1 - air)
            const offset = (hop + t) / hops
            const squash = t > .76 ? Math.sin((t - .76) / .24 * Math.PI) : 0
            const progress = (hop + air) / hops
            frames.push({ offset, transform: move(startX + dx * progress, startY + dy * progress - lift * height)
              + ` rotate(${direction * (air < 1 ? (air - .5) * 20 : 0)}deg) scaleY(${1 - squash * .14})`,
              opacity: 1 })
          }
          const progress = (hop + 1) / hops
          const collected = Math.floor(progress * nuts + 1e-8)
          if (collected > Math.floor(hop / hops * nuts + 1e-8)) {
            const nut = element.children[collected] as HTMLElement
            nut.style.transform = move(startX + dx * progress + (direction > 0 ? 33 : 0), startY + dy * progress + 19)
            const pickup = (hop + .8) / hops
            animations.push(nut.animate([{ opacity: 1 }, { offset: pickup, opacity: 1 },
              { offset: pickup + .1 / hops, opacity: 0 }, { opacity: 0 }], duration))
          }
        }
        frames.push({ offset: 1, transform: move(x, y), opacity: 1 })
      }
      animations.push(actor.animate(frames, { duration, fill: 'forwards' }))
      timer = window.setTimeout(visit, duration)
    }
    function schedule() {
      reset()
      if (!motion.matches && !document.hidden) visit()
    }
    schedule()
    motion.addEventListener('change', schedule)
    document.addEventListener('visibilitychange', schedule)
    return () => {
      reset()
      motion.removeEventListener('change', schedule)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [butterfly])
  return <div ref={layer} className="board-animal" aria-hidden="true">
    <span>{butterfly ? <i className={`butterfly butterfly-${index % 4}`}><i className="wing left-wing"/><i className="wing right-wing"/></i> : <Squirrel/>}</span>
    {!butterfly && [0, 1, 2, 3].map(i => <small key={i}>🌰</small>)}
  </div>
}

export function BoardAnimal({ butterflies, squirrels }: { butterflies: boolean, squirrels: boolean }) {
  const chooseButterfly = () => butterflies && (!squirrels || Math.random() < .5)
  const [animals, setAnimals] = useState(() => [{ id: 0, butterfly: chooseButterfly() }])
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let timer = 0
    let nextId = 1
    let peak = Math.floor(random(3, 9))
    let growing = true
    let population = 1
    function change() {
      if (growing) {
        const newcomer = { id: nextId++, butterfly: butterflies && (!squirrels || Math.random() < .5) }
        setAnimals(current => [...current, newcomer])
        if (++population >= peak) growing = false
      } else {
        const departing = Math.floor(Math.random() * population)
        setAnimals(current => current.filter((_, i) => i !== departing))
        if (--population === 1) {
          growing = true
          peak = Math.floor(random(3, 9))
        }
      }
      schedule()
    }
    function schedule() {
      clearTimeout(timer)
      if (!document.hidden && !motion.matches) timer = window.setTimeout(change, random(2100, 5300))
    }
    schedule()
    motion.addEventListener('change', schedule)
    document.addEventListener('visibilitychange', schedule)
    return () => {
      clearTimeout(timer)
      motion.removeEventListener('change', schedule)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [butterflies, squirrels])
  return animals.map(animal => <Visitor key={animal.id} butterfly={animal.butterfly} index={animal.id}/>)
}
