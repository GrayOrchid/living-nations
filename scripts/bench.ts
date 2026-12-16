import { createWorld, resident } from '../src/sim/world'
import { step } from '../src/sim/step'
const w = createWorld()
while (w.people.length < 3000) {
  const n = w.nations[w.people.length % w.nations.length]
  resident(w, n, n)
}
for (let i = 0; i < 60; i++) step(w)
const start = performance.now()
for (let i = 0; i < 500; i++) step(w)
console.log(
  w.people.length +
    ' жителей, среднее время шага ' +
    ((performance.now() - start) / 500).toFixed(2) +
    ' мс',
)
