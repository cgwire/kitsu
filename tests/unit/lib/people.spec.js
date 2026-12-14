// @vitest-environment node

import {
  canOpenTeamSchedule,
  filterPeople,
  getEmailRefusal,
  getProductionRole
} from '@/lib/people'

const ann = { id: 'ann', role: 'user', departments: ['anim'] }
const bob = { id: 'bob', role: 'manager', departments: ['comp'] }
const cat = { id: 'cat', role: 'user', departments: ['anim', 'comp'] }
const dan = { id: 'dan', role: 'admin', departments: [] }
// Cat supervises the production, the link role on Dan predates their
// promotion to admin.
const projectRoles = { cat: 'supervisor', dan: 'user' }

describe('getProductionRole', () => {
  test('is the project role when one overrides the global role', () => {
    expect(getProductionRole(cat, projectRoles)).toBe('supervisor')
    expect(getProductionRole(ann, projectRoles)).toBe('user')
  })

  test('ignores the project role of an admin', () => {
    expect(getProductionRole(dan, projectRoles)).toBe('admin')
  })
})

describe('canOpenTeamSchedule', () => {
  const openProductions = [{ id: 'production-1' }]
  const canOpen = (role, projectRoles = {}) =>
    canOpenTeamSchedule({ role }, projectRoles, openProductions)

  test.each([
    ['an admin', 'admin'],
    ['a manager', 'manager'],
    ['a supervisor', 'supervisor']
  ])('opens to %s', (_, role) => {
    expect(canOpen(role)).toBe(true)
  })

  test.each(['manager', 'supervisor'])(
    'opens to an artist who is %s of an open production',
    role => {
      expect(canOpen('user', { 'production-1': role })).toBe(true)
    }
  )

  test('stays closed to an artist without such a role', () => {
    expect(canOpen('user')).toBe(false)
    expect(canOpen('user', { 'production-1': 'user' })).toBe(false)
  })

  test('stays closed to an artist who supervises a closed production', () => {
    expect(canOpen('user', { 'production-2': 'supervisor' })).toBe(false)
  })

  test.each(['client', 'vendor'])(
    'stays closed to a %s who supervises a production',
    role => {
      expect(canOpen(role, { 'production-1': 'supervisor' })).toBe(false)
    }
  )

  test('stays closed without a user', () => {
    expect(canOpenTeamSchedule(null, {}, openProductions)).toBe(false)
  })
})

describe('filterPeople', () => {
  const people = [ann, bob, cat, dan]

  test('keeps everybody without filter', () => {
    expect(filterPeople(people, {})).toEqual(people)
  })

  test('keeps the members of a department', () => {
    expect(filterPeople(people, { departmentId: 'comp' })).toEqual([bob, cat])
  })

  test('keeps the holders of a production role', () => {
    expect(filterPeople(people, { role: 'user', projectRoles })).toEqual([ann])
    expect(filterPeople(people, { role: 'admin', projectRoles })).toEqual([dan])
  })

  test('combines both filters', () => {
    expect(
      filterPeople(people, { departmentId: 'anim', role: 'supervisor', projectRoles })
    ).toEqual([cat])
  })
})

// Messages of email_validator, which Zou passes on in English.
describe('getEmailRefusal', () => {
  it.each([
    ['The domain name gmial.com does not exist.', 'domain'],
    ['The domain name example.com does not accept email.', 'domain'],
    [
      'The part after the @-sign is not valid. It should have a period.',
      'domain'
    ],
    [
      'The part after the @-sign is a special-use or reserved name that ' +
        'cannot be used with email.',
      'domain'
    ],
    [
      'The part after the @-sign is not valid. It is not within a valid ' +
        'top-level domain.',
      'domain'
    ],
    ['A bracketed IP address after the @-sign is not allowed here.', 'format'],
    [
      'An email address cannot have a hyphen immediately after the @-sign.',
      'format'
    ],
    ['An email address must have an @-sign.', 'format'],
    [
      "The display name contains invalid characters when not quoted: ','.",
      'format'
    ],
    ["Extra character(s) found after close quote: 'b'", 'format'],
    // The domain name is in the message of a DNS fault of the server.
    [
      'There was an error while checking if the domain name in the email ' +
        'address is deliverable: The DNS query name is too long.',
      'server'
    ],
    ['Email already in use.', 'taken'],
    ['User limit reached.', null],
    ['', null]
  ])('sorts "%s"', (message, refusal) => {
    expect(getEmailRefusal(message)).toBe(refusal)
  })
})
