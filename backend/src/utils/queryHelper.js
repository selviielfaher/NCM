const parseListQuery = (query = {}, allowedSortFields = ['createdAt']) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const rawLimit = Number.parseInt(query.limit, 10) || 20
  const limit = Math.min(100, Math.max(1, rawLimit))
  const skip = (page - 1) * limit
  const search = typeof query.search === 'string' ? query.search.trim() : ''

  const requestedSortBy = typeof query.sortBy === 'string' ? query.sortBy : 'createdAt'
  const sortBy = allowedSortFields.includes(requestedSortBy) ? requestedSortBy : 'createdAt'
  const sortOrder = query.sortOrder === 'asc' ? 1 : -1

  return {
    page,
    limit,
    skip,
    search,
    sort: { [sortBy]: sortOrder },
  }
}

const buildMeta = ({ page, limit, total }) => ({
  page,
  limit,
  total,
})

const escapeRegex = str => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

module.exports = {
  parseListQuery,
  buildMeta,
  escapeRegex,
}
