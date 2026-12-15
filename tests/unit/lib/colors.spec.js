// @vitest-environment node

import Color from 'color'

import colors from '@/lib/colors'

describe('colors', () => {
  test('hexToRGBa', () => {
    expect(colors.hexToRGBa('#FFFFFF', 0.4)).toEqual(
      'rgba(255, 255, 255, 0.4)'
    )
    expect(colors.hexToRGBa('#000000', 0.2)).toEqual('rgba(0, 0, 0, 0.2)')
    expect(colors.hexToRGBa('#CC3211')).toEqual('rgb(204, 50, 17)')
  })

  test('darkenColor', () => {
    expect(colors.darkenColor('#FFFFFF')).toEqual(
      { color: [0, 0, 70], model: 'hsl', valpha: 1 }
    )
    expect(colors.darkenColor('#000000')).toEqual(
      { color: [0, 0, 0], model: 'hsl', valpha: 1 }
    )
    expect(colors.darkenColor('#123456')).toEqual(
      {
        color: [210, 104.61538461538464, 14.274509803921568],
        model: 'hsl',
        valpha: 1
      }
    )
  })

  test('fromString', () => {
    expect(colors.fromString('Jhon Doe')).toEqual('#642dd2')
    expect(colors.fromString('Jhon Doe')).toBe(colors.fromString('Jhon Doe'))
  })

  test('fromString gives colors deep enough for white initials', () => {
    const white = Color('white')
    const contrasts = Array.from({ length: 300 }, (_, x) =>
      Color(colors.fromString(`name ${x}`)).contrast(white)
    )
    expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(3)
    // a yellow, the lightest hue: darkened, not replaced
    const hue = Color(colors.fromString('123456')).hue()
    expect(Math.abs(hue - 59)).toBeLessThan(3)
  })

  test('lightenColor', () => {
    expect(colors.lightenColor('#336699').hex()).toEqual('#4785C2')
    expect(colors.lightenColor('#336699', 0.5).hex()).toEqual('#6699CC')
    expect(`${colors.lightenColor('#336699')}`).toEqual('hsl(210, 50%, 52%)')
    expect(colors.lightenColor('#336699')).toBe(colors.lightenColor('#336699'))
  })
})
