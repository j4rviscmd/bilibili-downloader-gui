import { cn } from '@/shared/lib/utils'
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { useTranslation } from 'react-i18next'

import { moveRect, rectFromPoints, toVideoPoint, type Point } from '../lib/rect'
import type { LogoRect, VideoSize } from '../types'

const BOX_NUMBERS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩']
const DRAG_THRESHOLD_PX = 4
const MAX_HEIGHT_VH = 60

type Drag =
  | { kind: 'draw'; start: Point; startClient: Point }
  | {
      kind: 'move'
      index: number
      start: Point
      startClient: Point
      origin: LogoRect
    }

type Draft = { index: number | null; rect: LogoRect }

export type LogoRectStageProps = {
  frameUrl: string | null
  size: VideoSize
  disabled?: boolean
  rects: readonly LogoRect[]
  selected: number
  onAdd: (rect: LogoRect) => void
  onMove: (index: number, rect: LogoRect) => void
  onSelect: (index: number) => void
  onLoad: (size: VideoSize) => void
}

function sameRect(a: LogoRect | undefined, b: LogoRect): boolean {
  return (
    a !== undefined && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
  )
}

function boxStyle(rect: LogoRect, size: VideoSize): CSSProperties {
  return {
    left: `${(rect.x / size.width) * 100}%`,
    top: `${(rect.y / size.height) * 100}%`,
    width: `${(rect.w / size.width) * 100}%`,
    height: `${(rect.h / size.height) * 100}%`,
  }
}

export function LogoRectStage({
  frameUrl,
  size,
  disabled = false,
  rects,
  selected,
  onAdd,
  onMove,
  onSelect,
  onLoad,
}: LogoRectStageProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<Draft | null>(null)
  const aspectRatio =
    size.width > 0 && size.height > 0 ? size.width / size.height : 16 / 9
  const dragRef = useRef<(Drag & { rect: LogoRect | null }) | null>(null)

  useEffect(() => {
    const drag = dragRef.current
    if (drag?.kind === 'move' && !sameRect(rects[drag.index], drag.origin)) {
      dragRef.current = null
      setDraft(null)
    }
  }, [rects])

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0 || !frameUrl || size.width === 0) return
    event.preventDefault()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Pointer capture is unavailable in some test DOMs.
    }
    const target = event.target as HTMLElement
    const box = target.closest<HTMLElement>('[data-box-index]')
    const bounds = event.currentTarget.getBoundingClientRect()
    const start = toVideoPoint(event.clientX, event.clientY, bounds, size)
    const startClient = { x: event.clientX, y: event.clientY }
    if (box) {
      const index = Number(box.dataset.boxIndex)
      const origin = rects[index]
      if (origin === undefined) return
      onSelect(index)
      dragRef.current = {
        kind: 'move',
        index,
        start,
        startClient,
        origin,
        rect: null,
      }
    } else {
      dragRef.current = { kind: 'draw', start, startClient, rect: null }
    }
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const distance = Math.hypot(
      event.clientX - drag.startClient.x,
      event.clientY - drag.startClient.y,
    )
    if (drag.rect === null && distance < DRAG_THRESHOLD_PX) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const point = toVideoPoint(event.clientX, event.clientY, bounds, size)
    const rect =
      drag.kind === 'draw'
        ? rectFromPoints(drag.start, point, size)
        : moveRect(
            drag.origin,
            point.x - drag.start.x,
            point.y - drag.start.y,
            size,
          )
    drag.rect = rect
    setDraft({ index: drag.kind === 'draw' ? null : drag.index, rect })
  }

  const endDrag = (commit: boolean) => {
    const drag = dragRef.current
    dragRef.current = null
    setDraft(null)
    if (!commit || !drag || !drag.rect) return
    if (drag.kind === 'draw') onAdd(drag.rect)
    else if (sameRect(rects[drag.index], drag.origin))
      onMove(drag.index, drag.rect)
  }

  return (
    <div
      data-testid="delogo-stage"
      className={cn(
        'relative mx-auto w-full overflow-hidden rounded-md select-none',
        frameUrl
          ? 'touch-none bg-black'
          : 'bg-muted flex items-center justify-center',
        frameUrl && !disabled && 'cursor-crosshair',
      )}
      style={{
        aspectRatio: String(aspectRatio),
        maxWidth: `min(100%, ${(aspectRatio * MAX_HEIGHT_VH).toFixed(2)}vh)`,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={() => endDrag(true)}
      onPointerCancel={() => endDrag(false)}
    >
      {frameUrl === null ? (
        <p className="text-muted-foreground text-sm">
          {t('delogo.stagePlaceholder')}
        </p>
      ) : (
        <>
          <img
            src={frameUrl}
            alt={t('delogo.logoPosition')}
            draggable={false}
            className="block h-full w-full"
            onLoad={(event) =>
              onLoad({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
          />
          {rects.map((rect, index) => {
            const shown = draft?.index === index ? draft.rect : rect
            const chipAbove = shown.y + shown.h > size.height * 0.85
            return (
              <div
                key={index}
                data-box-index={index}
                data-testid="delogo-box"
                className={cn(
                  'absolute',
                  disabled ? 'cursor-default' : 'cursor-move',
                  index === selected
                    ? 'border-2 border-dashed border-white bg-white/15'
                    : 'border border-white',
                )}
                style={boxStyle(shown, size)}
              >
                <span
                  className={cn(
                    'absolute left-0 rounded bg-black/80 px-1.5 text-[11px] leading-relaxed whitespace-nowrap text-white tabular-nums',
                    chipAbove ? 'bottom-full mb-1' : 'top-full mt-1',
                  )}
                >
                  {BOX_NUMBERS[index] ?? index + 1} {shown.w}×{shown.h}
                </span>
              </div>
            )
          })}
          {draft && draft.index === null ? (
            <div
              className="pointer-events-none absolute border-2 border-dashed border-white bg-white/15"
              style={boxStyle(draft.rect, size)}
            />
          ) : null}
        </>
      )}
    </div>
  )
}
