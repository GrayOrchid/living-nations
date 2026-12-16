import {
  DAY,
  YEAR,
  FOREST,
  PLAIN,
  jobs,
  pos,
  cell,
  event,
  random,
  stats,
  type Person,
  type Nation,
  type World,
} from './model'
import { construct, resident, spaced } from './world'
import { indexFor, path, type Index } from './paths'
type Census = ReturnType<typeof stats>

function goHome(a: Person, ix: Index, i: number, n: Nation) {
  const route = path(ix, i)
  route.shift()
  route.push(cell(n.x, n.y))
  a.route = route.reverse()
  a.activity = a.load ? 'Несёт груз' : 'Идёт в ратушу'
}
function work(w: World, a: Person, n: Nation, s: Census, ix: Index) {
  const i = cell(Math.round(a.x), Math.round(a.y))
  if (ix.owner[i] !== n.id) {
    a.activity = 'Нет пути к ратуше'
    a.wait = 10
    return
  }
  const d = ix.districts[n.id]
  const pick = (places: number[]) => places[Math.floor(random(w) * places.length)]
  if (a.target !== -1) {
    const target = a.target
    a.target = -1
    if (a.job !== 4) {
      const bonus = 1 + Math.min(0.5, n.science / 400)
      if (a.resource === 'wood' && w.tiles[target] === FOREST) {
        a.load = 3
        if (random(w) < 0.14) {
          w.tiles[target] = PLAIN
          w.regrowth.push({ i: target, at: w.tick + DAY * 7 })
          w.revision++
        }
      } else if (a.resource === 'stone' && d.rock.includes(target)) a.load = 2
      else if (a.resource === 'labor') a.load = 3
      else if (a.resource === 'food') {
        const field = d.fields.includes(target)
        a.load = field ? Math.round((s.mills ? 5 : 4) * bonus) : w.tiles[target] === FOREST ? 2 : 1
      }
    }
    goHome(a, ix, i, n)
    return
  }
  if (i !== cell(n.x, n.y)) {
    goHome(a, ix, i, n)
    return
  }
  if (a.load) {
    n[a.resource] += a.load
    if (a.resource !== 'labor') n.output += a.load
    a.load = 0
  }
  if (a.hunger >= 42 && n.food >= 1) {
    n.food--
    a.hunger -= 42
    a.activity = 'Ест'
    a.wait = 14
    return
  }
  if (a.energy < 30) {
    const housed = s.capacity >= s.pop
    a.energy = 100
    a.activity = housed ? 'Отдыхает дома' : 'Отдыхает на улице'
    a.wait = housed ? 48 : 88
    return
  }
  let spots = d.open,
    act = 'Гуляет'
  if (a.job !== 4) {
    const shortage = n.food < s.pop * 1.5
    if (a.job === 1 && d.forest.length && !shortage) {
      spots = d.forest
      a.resource = 'wood'
      act = 'Рубит дерево'
    } else if (a.job === 2 && d.rock.length && !shortage) {
      spots = d.rock
      a.resource = 'stone'
      act = 'Добывает камень'
    } else if (a.job === 3 && !shortage) {
      spots = s.list.map((b) => cell(b.x, b.y))
      a.resource = 'labor'
      act = 'Занят стройкой'
    } else {
      a.resource = 'food'
      if (d.fields.length) {
        spots = d.fields
        act = 'Собирает урожай'
      } else if (d.forest.length) {
        spots = d.forest
        act = 'Собирает ягоды'
      } else act = 'Собирает съедобные травы'
    }
  }
  const target = pick(spots)
  if (target === undefined) {
    a.wait = 20
    a.activity = 'Ищет участок'
    return
  }
  a.target = target
  a.route = path(ix, target)
  a.activity = act
}
function updatePerson(w: World, a: Person, s: Census, ix: Index) {
  const n = w.nations[a.nation]
  a.age++
  if (a.age === 16 * YEAR) {
    a.job = a.id % 4
    event(w, n, a.name + ' · ' + jobs[a.job])
  }
  a.hunger = Math.min(100, a.hunger + 0.145 * a.appetite)
  a.energy = Math.max(0, a.energy - 0.096 * a.stamina)
  if (a.hunger > 90) a.health -= 0.09
  else if (a.hunger < 50) a.health = Math.min(100, a.health + 0.025)
  if (a.age > 82 * YEAR) a.health -= 0.06
  if (a.wait > 0) {
    a.wait--
    return
  }
  if (a.route.length) {
    const q = pos(a.route[a.route.length - 1])
    const dx = q.x - a.x,
      dy = q.y - a.y,
      d = Math.hypot(dx, dy)
    const speed = a.energy < 5 ? 0.07 : 0.135
    if (d <= speed) {
      a.x = q.x
      a.y = q.y
      a.route.pop()
      if (!a.route.length && a.target >= 0) a.wait = 28 + Math.floor(random(w) * 28)
    } else {
      a.x += (dx * speed) / d
      a.y += (dy * speed) / d
    }
  } else work(w, a, n, s, ix)
}
function town(w: World, n: Nation, s: Census, ix: Index) {
  const { pop, capacity, farms, schools } = s
  if (!pop) return
  const fed = s.residents.filter((a) => a.hunger < 65).length
  const adult = s.residents.filter((a) => a.job !== 4).length
  n.science += adult * (0.009 + 0.015 * schools)
  n.culture += Math.min(fed, capacity) * (0.012 + 0.006 * schools)
  const district = ix.districts[n.id]
  const spots = district.open.filter((i) => spaced(w, pos(i)) && i !== cell(n.x, n.y))
  if (n.labor >= 6 && spots.length) {
    const place = pos(spots[Math.floor(random(w) * Math.min(spots.length, 24))])
    const next = capacity <= pop + 1 ? 'house' : farms * 12 < pop ? 'farm' : null
    if (next && n.wood >= 12 && n.stone >= 4) {
      construct(w, n, next, place)
      n.labor -= 6
    }
  }
  if (
    w.tick >= n.nextBirth &&
    pop < capacity &&
    n.food > pop * 2 &&
    adult >= 2 &&
    fed >= pop * 0.75
  ) {
    const a = resident(w, n, n, true)
    n.nextBirth = w.tick + DAY * (3 + Math.floor(random(w) * 4))
    event(w, n, 'Рождение · ' + a.name)
  }
  // Perishable food and finite storage limit the town's reserves.
  n.food = Math.min(Math.floor(n.food * 0.985), pop * 15 + 30)
  n.wood = Math.min(n.wood, 250)
  n.stone = Math.min(n.stone, 250)
}
export function step(w: World) {
  w.tick++
  const ix = indexFor(w)
  const census = w.nations.map((n) => stats(w, n))
  let died = false
  for (const a of w.people) {
    updatePerson(w, a, census[a.nation], ix)
    if (a.health <= 0) {
      event(w, w.nations[a.nation], 'Умер · ' + a.name)
      died = true
    }
  }
  if (died) w.people = w.people.filter((a) => a.health > 0)
  if (w.tick % DAY === 0) {
    for (const n of w.nations) town(w, n, stats(w, n), indexFor(w))
    w.regrowth = w.regrowth.filter((r) => {
      if (w.tick < r.at) return true
      if (!indexFor(w).occupied.has(r.i) && w.tiles[r.i] === PLAIN) {
        w.tiles[r.i] = FOREST
        w.revision++
      }
      return false
    })
  }
}
