import { describe, expect, it } from 'vitest'
import { stripFit } from './stripFit'

describe('photo strip on a tracking card', () => {
  it('shows every photo when they fit, and "+N" on the last place when they do not', () => {
    expect(stripFit(3, 400)).toEqual({ shown: 3, more: 0 })
    expect(stripFit(10, 200)).toEqual({ shown: 4, more: 7 })
    expect(stripFit(4, 200)).toEqual({ shown: 4, more: 0 })
    expect(stripFit(2, 10)).toEqual({ shown: 1, more: 2 })
  })
})
