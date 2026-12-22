import { useState } from 'react'

interface Row {
  id: number
  value: number
}

const TICKS = 1000
const initial: Row[] = Array.from({ length: 1000 }, (_, id) => ({ id, value: 0 }))

function App() {
  const [state, setState] = useState({ count: 0, rows: initial })

  const increment = () =>
    setState(({ count, rows }) => {
      const id = count % rows.length
      return {
        count: count + 1,
        rows: rows.map((row) => (row.id === id ? { ...row, value: row.value + 1 } : row)),
      }
    })

  const ticks = () => {
    let left = TICKS
    const step = () => {
      setState((current) => ({ ...current, count: current.count + 1 }))
      if (--left) setTimeout(step)
    }
    setTimeout(step)
  }

  return (
    <>
      <button id="increment" onClick={increment}>count is {state.count}</button>
      <button id="ticks" onClick={ticks}>{TICKS} timer updates</button>
      <ul>
        {state.rows.map((row) => (
          <li key={row.id}>
            row {row.id}: {row.value}
          </li>
        ))}
      </ul>
    </>
  )
}

export default App
