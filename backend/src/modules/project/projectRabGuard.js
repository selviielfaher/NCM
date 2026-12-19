const Project = require('./project.model')
const ApiError = require('../../utils/apiError')

const CATEGORY_LABELS = {
  material: 'Material / Perangkat',
  subcon: 'Jasa Subkon',
  cashAdvance: 'Kasbon / Operasional Lapangan',
  expense: 'Reimburse & Expense',
}

/**
 * Memastikan proyek memiliki RAB / anggaran biaya sebelum pengeluaran diproses.
 * @param {string|import('mongoose').Types.ObjectId} projectId
 * @param {'material'|'subcon'|'cashAdvance'|'expense'|null} categoryKey
 * @param {import('mongoose').ClientSession|null} session
 */
const assertProjectHasRab = async (projectId, categoryKey = null, session = null) => {
  if (!projectId)
    return null

  const opts = session ? { session } : {}
  const project = await Project.findOne({ _id: projectId, isDeleted: false }, null, opts)
    .select('projectNumber name costBudget')
    .lean()

  if (!project)
    throw new ApiError(404, 'Proyek tidak ditemukan')

  const cb = project.costBudget || {}
  const totalBudget = Number(cb.material || 0)
    + Number(cb.subcon || 0)
    + Number(cb.cashAdvance || 0)
    + Number(cb.expense || 0)

  if (totalBudget <= 0) {
    throw new ApiError(
      400,
      `Proyek "${project.projectNumber} - ${project.name}" belum memiliki RAB/anggaran. Pengeluaran proyek tidak dapat dilakukan sebelum RAB diatur dan disetujui Director.`,
    )
  }

  if (cb.status !== 'approved') {
    throw new ApiError(
      400,
      `RAB proyek "${project.projectNumber} - ${project.name}" berstatus "${cb.status || 'draft'}" (belum disetujui Director). Pengeluaran proyek tidak dapat diproses.`,
    )
  }

  if (categoryKey && Number(cb[categoryKey] || 0) <= 0) {
    const label = CATEGORY_LABELS[categoryKey] || categoryKey
    throw new ApiError(
      400,
      `Pos anggaran "${label}" pada RAB proyek "${project.projectNumber} - ${project.name}" masih Rp 0. Atur anggaran pos ini terlebih dahulu sebelum memproses pengeluaran.`,
    )
  }

  return project
}

module.exports = {
  assertProjectHasRab,
}
