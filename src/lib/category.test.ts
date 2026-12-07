import { describe, expect, it } from 'vitest'
import { sortCategories } from './category.ts'

describe('sortCategories', () => {
  it('найуживаніші спершу, «Інше» в кінці', () => {
    const c = (id: string, name: string) => ({ id, name, type: 'EXPENSE' })
    const list = [c('1', 'Інші витрати'), c('2', 'Зарплата'), c('3', 'Маркетинг'), c('4', 'Оренда')]
    const usage = new Map([['4', 5], ['1', 9]])
    expect(sortCategories(list, usage, 'uk').map((x) => x.name)).toEqual(['Оренда', 'Зарплата', 'Маркетинг', 'Інші витрати'])
  })
})
