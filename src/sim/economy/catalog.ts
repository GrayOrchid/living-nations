// Nominal cost in minimum units, mass, space and shelf life (days, zero = durable).
function item(name: string, base: number, kg = 1, volume = 1, life = 0, meal = false) {
  return { name, base, kg, volume, life, meal }
}
export const catalog = {
  food: item('Рацион', 12, 1, 1, 45, true),
  wood: item('Брёвна', 7, 3, 3),
  stone: item('Камень', 8, 3, 2),
  ore: item('Руда', 12, 3, 1),
  herb: item('Травы', 6),
  clay: item('Глина', 5, 2),
  wheat: item('Пшеница', 9, 1, 1, 40, true),
  potato: item('Картофель', 10, 1, 1, 28, true),
  carrot: item('Морковь', 11, 1, 1, 20, true),
  corn: item('Кукуруза', 10, 1, 1, 35, true),
  fruit: item('Фрукты', 13, 1, 1, 10, true),
  beans: item('Фасоль', 10, 1, 1, 36, true),
  flour: item('Мука', 17, 1, 1, 30),
  bread: item('Хлеб', 22, 1, 1, 12, true),
  milk: item('Молоко', 11, 1, 1, 7, true),
  cheese: item('Сыр', 30, 1, 1, 27, true),
  egg: item('Яйца', 12, 1, 1, 14, true),
  meat: item('Мясо', 19, 2, 1, 8, true),
  wool: item('Шерсть', 9, 1, 2),
  fabric: item('Ткань', 22),
  clothes: item('Одежда', 46),
  iron: item('Железо', 24, 2),
  tools: item('Инструменты', 58, 2, 2),
  planks: item('Доски', 13, 2, 2),
  furniture: item('Мебель', 42, 4, 5),
  blocks: item('Блоки', 18, 3, 2),
  brick: item('Кирпичи', 14, 2),
}
export type Item = keyof typeof catalog
export const items = Object.keys(catalog) as Item[]
export const crops = { wheat: 16, potato: 12, carrot: 15, corn: 25, fruit: 22, beans: 19 }
export type Crop = keyof typeof crops
export const cropTypes = Object.keys(crops) as Crop[]
export const species = ['Корова', 'Овца', 'Курица', 'Коза', 'Лошадь']
export const products: Item[] = ['milk', 'wool', 'egg', 'milk']
export const professions = [
  'Возчик',
  'Кладовщик',
  'Торговец',
  'Сыровар',
  'Мельник',
  'Пекарь',
  'Плотник',
  'Металлург',
  'Кузнец',
  'Ткач',
  'Гончар',
  'Животновод',
]
function workshop(name: string, info: string, wood = 5, stone = 2) {
  return { name, info, wood, stone }
}
export const workshops = {
  sawmill: workshop('Лесопилка', 'Распиловка брёвен на доски.'),
  joinery: workshop('Мебельная мастерская', 'Из досок делают мебель для домов.'),
  bakery: workshop('Пекарня', 'Выпечка хлеба из муки.'),
  smelter: workshop('Металлургическая мастерская', 'Выплавка железа из руды.', 4, 4),
  forge: workshop('Кузница', 'Из железа куют инструменты.', 5, 3),
  loom: workshop('Ткацкая мастерская', 'Из шерсти делают ткань и одежду.'),
  kiln: workshop('Гончарная мастерская', 'Обжиг кирпичей из глины.'),
  dairy: workshop('Сыроварня', 'Переработка молока в сыр.'),
  yard: workshop('Камнерезная мастерская', 'Обтёсывание строительных блоков.'),
  port: workshop('Порт', 'Причал и грузовое судно для водных перевозок.', 14, 3),
}
export type Factory = Exclude<keyof typeof workshops, 'port'> | 'mill'
function recipe(
  kind: Factory,
  job: number,
  input: Item,
  qty: number,
  output: Item,
  count: number,
  time: number,
) {
  return { kind, job, input, qty, output, count, time }
}
export const recipes = [
  recipe('mill', 18, 'wheat', 3, 'flour', 3, 29),
  recipe('bakery', 19, 'flour', 2, 'bread', 4, 38),
  recipe('sawmill', 20, 'wood', 2, 'planks', 3, 33),
  recipe('joinery', 20, 'planks', 2, 'furniture', 1, 47),
  recipe('smelter', 21, 'ore', 2, 'iron', 2, 46),
  recipe('forge', 22, 'iron', 2, 'tools', 2, 48),
  recipe('loom', 23, 'wool', 2, 'fabric', 2, 38),
  recipe('loom', 23, 'fabric', 2, 'clothes', 1, 33),
  recipe('kiln', 24, 'clay', 3, 'brick', 4, 43),
  recipe('yard', 9, 'stone', 2, 'blocks', 2, 28),
  recipe('dairy', 17, 'milk', 2, 'cheese', 1, 34),
]
export const taxes = ['Подоходный', 'На прибыль', 'Земельный', 'Пошлина']
export const budgets = [
  'Дороги',
  'Образование',
  'Медицина',
  'Строительство',
  'Оплата труда',
  'Пособия',
  'Резерв',
]
export const seasons = ['Весна', 'Лето', 'Осень', 'Зима']
