const ROWS = 1000
const TICKS = 1000
const values = Array.from({ length: ROWS }, () => 0)

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <button id="increment" type="button"></button>
  <button id="ticks" type="button">${TICKS} timer updates</button>
  <ul id="rows"></ul>
`

const list = document.querySelector<HTMLUListElement>('#rows')!
const items = values.map((value, id) => {
  const item = document.createElement('li')
  item.textContent = `row ${id}: ${value}`
  list.append(item)
  return item
})

const button = document.querySelector<HTMLButtonElement>('#increment')!
let count = 0
const showCount = () => {
  button.textContent = `count is ${count}`
}
showCount()

button.addEventListener('click', () => {
  const id = count % ROWS
  values[id]++
  count++
  items[id].textContent = `row ${id}: ${values[id]}`
  showCount()
})

document.querySelector<HTMLButtonElement>('#ticks')!.addEventListener('click', () => {
  let left = TICKS
  const step = () => {
    count++
    showCount()
    if (--left) setTimeout(step)
  }
  setTimeout(step)
})
