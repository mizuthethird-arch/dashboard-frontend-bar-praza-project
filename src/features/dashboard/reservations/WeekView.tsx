import { useState } from 'react'
import { SECONDARY } from '../hours/parts'
import { Loaded } from '../Loaded'
import { shiftDate, shortDay } from '../reports/business-date'
import { mondayOf, weekText } from '../rota/week'
import { timeOf } from '../timeclock/format'
import { useResource } from '../use-resource'
import { STATUSES } from './reservation-text'
import { loadWeek, type WeekDay } from './reservations-api'

const totalsText = ({ count, people }: WeekDay) =>
  `${count} ${count === 1 ? 'reserva' : 'reservas'} · ${people} ${people === 1 ? 'persona' : 'personas'}`

function DayColumn({ day, onOpen }: { day: WeekDay; onOpen: () => void }) {
  return (
    <section aria-label={shortDay(day.date)} className="flex flex-col border-2 border-ink">
      <h2 className="border-b-2 border-ink bg-paper-deep p-2 [font:var(--text-price)]">
        {shortDay(day.date)}
      </h2>
      <p className="p-2 [font:var(--text-small)]">{totalsText(day)}</p>
      <ul className="flex flex-col gap-2 px-2">
        {day.items.map((item) => (
          <li
            key={item.id}
            className="flex flex-col gap-1 border-2 border-ink bg-paper p-2 [font:var(--text-small)]"
          >
            <span className="font-bold tabular-nums">{timeOf(item.starts_at)}</span>
            <span className="break-words">{item.name}</span>
            <span>{`${item.party_size} pers.`}</span>
            <span>{STATUSES[item.status].label}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onOpen}
        className="mt-auto min-h-11 self-start p-2 underline [font:var(--text-small)]"
      >
        {`Ver ${shortDay(day.date)}`}
      </button>
    </section>
  )
}

/** The reservations of the week a date is in, with a way to the weeks around it and to each day. */
export function WeekView({ date, onOpenDay }: { date: string; onOpenDay: (day: string) => void }) {
  const [shown, setShown] = useState(date)
  const resource = useResource(() => loadWeek(shown), shown)
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setShown(shiftDate(shown, -7))} className={SECONDARY}>
          Semana anterior
        </button>
        <p className="[font:var(--text-subheading)]">{weekText(mondayOf(shown))}</p>
        <button type="button" onClick={() => setShown(shiftDate(shown, 7))} className={SECONDARY}>
          Semana siguiente
        </button>
      </div>
      <Loaded resource={resource} forbidden="No tienes permiso para ver las reservas.">
        {(days) => (
          <>
            {days.every((day) => day.items.length === 0) && <p>Sin reservas esta semana</p>}
            <div className="grid shrink-0 gap-3 md:grid-cols-4 xl:grid-cols-7">
              {days.map((day) => (
                <DayColumn key={day.date} day={day} onOpen={() => onOpenDay(day.date)} />
              ))}
            </div>
          </>
        )}
      </Loaded>
    </>
  )
}
