const ApiError = require('../utils/apiError')

const validate = (schema, source = 'body') => (req, res, next) => {
  const { error, value } = schema.validate(req[source], {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  })

  if (error) {
    const errors = error.details.map(detail => ({
      field: detail.path.join('.'),
      message: detail.message.replace(/"/g, ''),
    }))
    return next(new ApiError(400, 'Validasi data gagal', errors))
  }

  req[source] = value
  return next()
}

module.exports = validate
