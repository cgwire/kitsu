// The role a person holds in a production: the project override, else the
// global role. Admins ignore the overrides (zou refuses to set one on them,
// but a stale link role can linger from before a promotion to admin).
export const getProductionRole = (person, projectRoles = {}) =>
  (person.role !== 'admin' && projectRoles[person.id]) || person.role

// The team schedule spans the productions. It opens to the supervisors and
// the managers, and to an artist who is one of them on an open production:
// Zou lets the same people read the task dates of the team.
export const canOpenTeamSchedule = (user, projectRoles, openProductions) =>
  ['admin', 'manager', 'supervisor'].includes(user?.role) ||
  (user?.role === 'user' &&
    openProductions.some(({ id }) =>
      ['manager', 'supervisor'].includes(projectRoles[id])
    ))

// The persons of a department holding a production role, 'all' and an
// empty department standing for no filter.
export const filterPeople = (
  people,
  { departmentId = '', role = 'all', projectRoles = {} }
) =>
  people.filter(
    person =>
      (role === 'all' || getProductionRole(person, projectRoles) === role) &&
      (!departmentId || person.departments?.includes(departmentId))
  )

// The role filter of the team listings, 'all' standing for no filter.
export const roleOptions = [
  'all',
  'admin',
  'manager',
  'supervisor',
  'user',
  'vendor'
].map(name => ({ label: name, value: name }))

// Words of the refusals of email_validator, which Zou passes on in English.
// A domain refusal names the part after the @-sign too: it is matched first.
const EMAIL_DOMAIN_HINTS = [
  'domain name',
  'should have a period',
  'reserved name',
  'top-level domain'
]
const EMAIL_FORMAT_HINTS = [
  '@-sign',
  'email address',
  'display name',
  'close quote'
]

// What Zou blames in a refused email: 'domain', 'taken', 'format', or
// 'server' for a DNS fault of the server, whose message names the domain name
// too. Null for another refusal.
export const getEmailRefusal = message => {
  if (message.includes('error while checking')) return 'server'
  if (EMAIL_DOMAIN_HINTS.some(hint => message.includes(hint))) return 'domain'
  if (message.includes('already in use')) return 'taken'
  if (EMAIL_FORMAT_HINTS.some(hint => message.includes(hint))) return 'format'
  return null
}
