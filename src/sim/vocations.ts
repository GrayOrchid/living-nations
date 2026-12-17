import { marketMeal } from './economy/farming'
import {
  YEAR,
  DOCTOR,
  TEACHER,
  cell,
  clamp,
  jobs,
  type Person,
  type World,
  type Nation,
  type Task,
} from './model'
import { directory, milestone, practice, quality, remember } from './life'
import type { Index } from './paths'

export interface Services {
  patient?: Person
  students: number
  treating: boolean
  teaching: boolean
  mixing: boolean
  mentor: boolean
  applicant: boolean
}
export function services(people: Person[]): Services {
  const s: Services = {
    students: 0,
    treating: false,
    teaching: false,
    mixing: false,
    mentor: false,
    applicant: false,
  }
  for (const a of people) {
    if (a.trip) continue
    const act = a.task.action
    if (
      act === 'recover' &&
      a.condition &&
      a.severity > 0 &&
      !a.route.length &&
      (!s.patient || s.patient.severity < a.severity)
    )
      s.patient = a
    if (act === 'study') s.students++
    if (act === 'teach') s.teaching = true
    if (act === 'prepare') s.mixing = true
    if (act === 'treat') s.treating = true
    if (act === 'mentor') s.mentor = true
    if (act === 'lead') s.applicant = true
  }
  return s
}
export function finishLife(w: World, a: Person, n: Nation, t: Task, ix: Index) {
  const i = t.destination
  const home = ix.buildingAt.get(i)
  const at = (p: Person) => cell(Math.round(p.x), Math.round(p.y)) === i
  switch (t.action) {
    case 'provision': {
      if (a.home < 0 || a.load || !n.food || ix.owner[a.home] !== n.id) return false
      a.resource = 'food'
      a.load = Math.min(4, n.food, 8 - (ix.buildingAt.get(a.home)?.pantry ?? 0))
      if (a.load <= 0) {
        a.load = 0
        return false
      }
      while (a.load && !marketMeal(w, n, a, a.load)) a.load--
      if (!a.load) return false
      n.food -= a.load
      return true
    }
    case 'deliver':
      if (!home || home.kind !== 'house' || a.resource !== 'food' || !a.load) return false
      if (!home.pantry) home.stored = w.tick
      const amount = Math.min(a.load, 8 - (home.pantry ?? 0))
      home.pantry = (home.pantry ?? 0) + amount
      a.load -= amount
      return true
    case 'care': {
      const p = directory(w).active.get(t.target)
      if (!p || !at(p) || p.trip || p.death >= 0) return false
      p.health = Math.min(100, p.health + 5)
      p.severity = Math.max(0, p.severity - 8)
      if (p.hunger > 27 && home?.pantry) {
        home.pantry--
        p.hunger = Math.max(0, p.hunger - 46)
        w.accounting.consumed.food++
      }
      p.lastCare = a.lastCare = w.tick
      if (a.goal === 5) milestone(w, a, 8, 'Цель достигнута · Помощь близким')
      p.mood = Math.min(100, p.mood + 7)
      a.mood = Math.min(100, a.mood + 3)
      w.totals.care++
      milestone(w, p, 3, 'Помощь близкого человека · ' + a.name)
      milestone(w, a, 4, 'Забота о близких · ' + p.name)
      return true
    }
    case 'recover':
      a.energy = Math.min(100, a.energy + 45)
      a.lastRest = w.tick
      a.severity = Math.max(0, a.severity - 3)
      return true
    case 'prepare':
      if (n.herb < 1 || ix.districts[n.id].clinic !== i) return false
      n.herb--
      w.accounting.consumed.herb++
      w.economy.towns[n.id].used.herb++
      n.remedies++
      w.totals.prepared++
      return true
    case 'treat': {
      const p = directory(w).active.get(t.target)
      if (
        !p ||
        p === a ||
        !at(p) ||
        !p.condition ||
        p.severity <= 0 ||
        p.death >= 0 ||
        p.trip ||
        !n.remedies ||
        ix.districts[n.id].clinic !== i
      )
        return false
      const effect = 20 + quality(a, DOCTOR) * 0.39 + Math.min(15, n.science * 0.08)
      p.severity = Math.max(0, p.severity - effect)
      p.health = Math.min(100, p.health + effect * 0.35)
      remember(w, p, 'Приём у врача · ' + a.name, 7)
      milestone(w, a, 5, 'Первый пациент · ' + p.name)
      n.remedies--
      w.totals.treated++
      return true
    }
    case 'lead':
      if (n.leader && n.term > w.tick) return false
      n.leader = a.id
      n.term = w.tick + YEAR * 2
      if (a.goal === 2) milestone(w, a, 8, 'Цель достигнута · Староста')
      milestone(w, a, 6, 'Назначение старостой', 18)
      return true
    case 'play':
    case 'chat':
      a.lastSocial = a.lastRest = w.tick
      a.mood = clamp(a.mood + 3, 0, 100)
      if (t.action === 'play') a.energy = Math.min(100, a.energy + 8)
      return true
    case 'study':
      a.lastStudy = w.tick
      a.literacy = Math.min(100, a.literacy + 0.12 * a.aptitude)
      practice(w, a, a.favorite, 0.16, false)
      if (ix.districts[n.id].school === i) milestone(w, a, 7, 'Первое занятие в школе')
      if (a.literacy >= 75 && a.goal === 3) milestone(w, a, 8, 'Цель достигнута · Образование')
      if (a.literacy >= 75) milestone(w, a, 9, 'Освоена грамота', 14)
      return true
    case 'teach':
    case 'mentor':
      return true
    default:
      return false
  }
}
// A lesson requires simultaneous attendance. Each learner can use one teacher per interval.
export function lessons(w: World, people: Person[], n: Nation) {
  const teachers = new Map<number, Person>()
  for (const p of people) {
    if (!p.route.length && (p.task.action === 'teach' || p.task.action === 'mentor'))
      teachers.set(p.task.destination, p)
  }
  if (!teachers.size) return
  for (const a of people) {
    if (a.task.action !== 'study' || a.route.length) continue
    const teacher = teachers.get(a.task.destination)
    if (!teacher || teacher.condition) continue
    if (teacher.task.action === 'teach') {
      a.literacy = Math.min(100, a.literacy + 0.35 + quality(teacher, TEACHER) * 0.009)
      n.science += 0.004
      w.totals.lessons++
      milestone(w, a, 10, 'Учитель · ' + teacher.name)
    } else {
      const k = teacher.skills.indexOf(Math.max(...teacher.skills))
      if (a.skills[k] >= teacher.skills[k]) continue
      practice(w, a, k, 0.48, false)
      w.totals.apprentices++
      milestone(w, a, 11, 'Ученичество · ' + jobs[k] + ' · ' + teacher.name)
      milestone(w, teacher, 12, 'Первый ученик · ' + a.name, 13)
    }
  }
}
export function knowledge(w: World, n: Nation, people: Person[]) {
  const prior = n.expertise
  n.expertise = jobs.map(() => 0)
  let literacy = 0,
    unsafe = 0
  for (const a of people) {
    literacy += a.literacy
    if (a.condition || a.home < 0 || a.hunger > 65) unsafe++
    for (let j = 0; j < a.skills.length; j++) n.expertise[j] = Math.max(n.expertise[j], a.skills[j])
  }
  for (let k = 0; k < prior.length; k++)
    if (prior[k] >= 60 && n.expertise[k] < prior[k] - 10) w.totals.lost++
  n.safety = clamp(96 - (unsafe * 95) / Math.max(1, people.length), 0, 100)
  n.science += literacy * 0.00006
  const leader = directory(w).active.get(n.leader)
  if (!leader || leader.nation !== n.id || w.tick >= n.term) n.leader = 0
}
