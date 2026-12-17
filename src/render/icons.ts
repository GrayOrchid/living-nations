import { surface, box, line, oval, poly, type Ctx } from './pixel'
import { pine, oak, mountain } from './nature'
import { buildingArt, flag, villager } from './art'
export type IconName =
  | import('../sim/model').Kind
  | 'logo'
  | 'sun'
  | 'inspect'
  | 'build'
  | 'add'
  | 'found'
  | 'paint'
  | 'nations'
  | 'people'
  | 'flag'
  | 'wood'
  | 'stone'
  | 'food'
  | 'house'
  | 'hall'
  | 'farm'
  | 'school'
  | 'clinic'
  | 'mill'
function island(c: Ctx, y: number) {
  for (const [dy, col] of [
    [6, '#382c38'],
    [5, '#8e4834'],
    [3, '#d7843c'],
    [1, '#fed46c'],
    [0, '#468038'],
    [-2, '#90cb34'],
  ] as const)
    oval(c, col, 20, y + dy, 17 - Math.floor(dy / 2), 5)
  box(c, '#f8e98d', 10, y + 3, 4)
  box(c, '#f8e98d', 25, y + 3, 4)
}
function make(key: IconName) {
  const c = surface(40, 40)
  switch (key) {
    case 'logo':
      island(c, 26)
      pine(c, 27, 24, 3, 1.3)
      pine(c, 33, 26, 2, 0.75)
      oak(c, 10, 26, 51, 0.88)
      c.drawImage(buildingArt('house', '#f65c39'), 1, -3, 34, 32)
      flag(c, 17, 4, '#ffb32f', 10, 6)
      break
    case 'people':
    case 'add':
      if (key === 'people') {
        c.drawImage(villager('#51c38d', 2, 0), 0, 3, 23, 32)
        c.drawImage(villager('#ff8270', 1, 0), 18, 3, 23, 32)
      }
      c.drawImage(
        villager('#5ba6fa', 0, 0),
        key === 'people' ? 8 : 4,
        0,
        key === 'people' ? 25 : 31,
        40,
      )
      break
    case 'flag':
    case 'found':
      if (key === 'found') island(c, 28)
      box(c, '#382d30', 10, 3, 5, 28)
      box(c, '#e28b3f', 11, 4, 3, 26)
      box(c, '#ffd680', 11, 4, 1, 26)
      flag(c, 11, 4, '#f55438', 23, 13)
      box(c, '#fff2bb', 11, 1, 4, 4)
      box(c, '#ffce45', 12, 4, 3, 2)
      break
    case 'sun':
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4
        line(
          c,
          '#ffc237',
          18 + Math.cos(a) * 14,
          18 + Math.sin(a) * 14,
          18 + Math.cos(a) * 17,
          18 + Math.sin(a) * 17,
          4,
        )
      }
      oval(c, '#e9791e', 20, 21, 11, 11)
      oval(c, '#ffb520', 20, 19, 11, 11)
      oval(c, '#ffdf40', 19, 18, 10, 9)
      oval(c, '#fff783', 18, 17, 8, 7)
      box(c, '#fffde4', 14, 13, 5, 3)
      break
    case 'paint':
      island(c, 27)
      mountain(c, 16, 24, 52, 17)
      poly(c, '#faf6e4', 10, 15, 16, 6, 22, 15, 18, 13, 16, 16, 14, 12)
      pine(c, 27, 28, 2, 1.33)
      pine(c, 34, 30, 4, 0.83)
      pine(c, 7, 30, 2, 0.77)
      break
    case 'inspect':
      poly(c, '#101623', 5, 1, 34, 23, 23, 24, 30, 36, 21, 40, 14, 27, 6, 35)
      poly(c, '#b3c9df', 8, 6, 29, 21, 19, 22, 26, 34, 22, 36, 15, 23, 9, 29)
      poly(c, '#fffce6', 8, 6, 27, 20, 17, 20, 23, 34, 22, 34, 14, 21, 9, 26)
      break
    case 'nations':
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i < 11; i++) {
          const x = 4 + j * 11 + i,
            y = 8 + Math.round((j === 1 ? 10 - i : i) * -0.38)
          box(c, '#623d30', x, y - 1, 1, 29)
          box(c, j === 1 ? '#e7b66c' : '#fff0ad', x, y, 1, 26)
          box(c, j === 1 ? '#81b6b8' : '#92dced', x, y + 3, 1, 20)
          box(c, j === 1 ? '#5c9542' : '#83bf3a', x, y + 4, 1, 5 + Math.sin(x * 0.48) * 3)
          box(c, j === 1 ? '#6caa47' : '#a2cd43', x, y + 18 + Math.sin(x * 0.6) * 2, 1, 4)
        }
      }
      flag(c, 19, 6, '#ec4a34', 13, 8)
      break
    case 'wood':
      for (const [x, y] of [
        [5, 20],
        [17, 22],
        [10, 12],
      ]) {
        line(c, '#623921', x, y, x + 12, y - 8, 10)
        line(c, '#b75f2c', x + 1, y, x + 13, y - 8, 7)
        oval(c, '#f6ba65', x + 5, y + 5, 4, 5)
        oval(c, '#cb7648', x + 5, y + 5, 2, 3)
      }
      break
    case 'stone':
      mountain(c, 19, 30, 5, 20)
      break
    case 'food':
      for (const x of [10, 20, 30]) {
        line(c, '#fc942a', x, 9, 19, 37, 2)
        for (let k = 0; k < 4; k++)
          oval(c, k % 2 ? '#ffbf3a' : '#ffe274', x + (k % 2) * 4 - 2, 7 + k * 5, 3, 4)
      }
      break
    default: {
      const art = buildingArt(key === 'build' ? 'house' : key, '#f35c38')
      if (key === 'build' || key === 'house') c.drawImage(art, 10, 16, 28, 28, 0, 1, 40, 40)
      else c.drawImage(art, 4, 5, 40, 40, 0, 0, 40, 40)
    }
  }
  return c.canvas.toDataURL()
}
const icons = new Map<IconName, string>()
export function icon(name: IconName) {
  if (!icons.has(name)) icons.set(name, make(name))
  return icons.get(name)!
}
