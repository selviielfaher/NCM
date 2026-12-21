const Item = require('./item.model')
const StockBalance = require('./stockBalance.model')
const ItemSerial = require('./itemSerial.model')
const PurchaseOrder = require('./purchaseOrder.model')
const StockMovement = require('./stockMovement.model')
const ProjectBoq = require('../project/projectBoq.model')
const ChartOfAccount = require('../finance/chartOfAccount.model')
const coaJournalService = require('../finance/coaJournal.service')
const { assertProjectHasRab } = require('../project/projectRabGuard')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const canReadCost = actor => hasPermission(actor.permissions, 'inventory:cost:read')

const sanitizeMovement = (doc, includeCost) => {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc }
  if (!includeCost) {
    obj.items = (obj.items || []).map(i => {
      const clean = { ...i }
      delete clean.unitCost
      delete clean.totalCost
      return clean
    })
  }
  return obj
}

const getTotalQtyAllWarehouses = async (itemId, session) => {
  const opts = session ? { session } : {}
  const balances = await StockBalance.find({ itemId }, null, opts).select('qtyOnHand').lean()
  return balances.reduce((sum, b) => sum + (Number(b.qtyOnHand) || 0), 0)
}

const processGrn = async (payload, actor, context = {}) => {
  const movementId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const po = await PurchaseOrder.findOne({ _id: payload.purchaseOrderId, isDeleted: false }, null, opts)
    if (!po)
      throw new ApiError(404, 'Purchase Order tidak ditemukan')

    if (!['approved', 'partially_received'].includes(po.status))
      throw new ApiError(400, `GRN hanya dapat diproses untuk PO berstatus approved atau partially_received (saat ini: ${po.status})`)

    const targetWarehouseId = payload.warehouseId || po.warehouseId
    const movementNumber = await docNumberGenerator.generate('GRN', 'inventory', { session })
    const movementItems = []

    for (const line of payload.items) {
      const poItem = po.items.find(pi => pi.itemId.toString() === String(line.itemId))
      if (!poItem)
        throw new ApiError(400, `Item ${line.itemId} tidak ada pada Purchase Order ini`)

      const goodQty = Number(line.qty || 0)
      const defectiveQty = Number(line.defectiveQty || 0)
      const totalLineQty = goodQty + defectiveQty
      if (totalLineQty <= 0)
        throw new ApiError(400, 'Qty bagus atau Qty rusak minimal salah satu harus > 0')

      if (poItem.qtyReceived + totalLineQty > poItem.qtyOrdered)
        throw new ApiError(400, `Over-receiving ditolak: sisa yang belum diterima hanya ${poItem.qtyOrdered - poItem.qtyReceived}`)

      const itemDoc = await Item.findOne({ _id: line.itemId, isDeleted: false }, null, opts)
      if (!itemDoc)
        throw new ApiError(404, 'Item katalog tidak ditemukan')

      const sns = (line.serialNumbers || []).map(s => String(s).trim().toUpperCase()).filter(Boolean)
      const defectiveSns = (line.defectiveSerialNumbers || []).map(s => String(s).trim().toUpperCase()).filter(Boolean)

      if (itemDoc.itemType === 'serialized') {
        const uniqueGoodSns = Array.from(new Set(sns))
        if (uniqueGoodSns.length !== goodQty)
          throw new ApiError(400, `Barang serialized "${itemDoc.name}" (kondisi bagus) wajib menyertakan tepat ${goodQty} Serial Number unik`)

        const uniqueDefSns = Array.from(new Set(defectiveSns))
        if (defectiveQty > 0 && uniqueDefSns.length !== defectiveQty)
          throw new ApiError(400, `Barang serialized "${itemDoc.name}" (rusak/DOA) wajib menyertakan tepat ${defectiveQty} Serial Number unik`)

        const allSns = [...uniqueGoodSns, ...uniqueDefSns]
        if (new Set(allSns).size !== allSns.length)
          throw new ApiError(400, 'Serial Number barang bagus dan rusak tidak boleh duplikat')

        if (allSns.length > 0) {
          const existingSns = await ItemSerial.find({ serialNumber: { $in: allSns } }, null, opts).select('serialNumber').lean()
          if (existingSns.length > 0)
            throw new ApiError(409, `Serial Number sudah terdaftar: ${existingSns.map(e => e.serialNumber).join(', ')}`)

          const warrantyEnd = new Date()
          warrantyEnd.setMonth(warrantyEnd.getMonth() + (itemDoc.defaultWarrantyMonths || 12))

          const serialDocs = [
            ...uniqueGoodSns.map(sn => ({
              itemId: itemDoc._id,
              serialNumber: sn,
              warehouseId: targetWarehouseId,
              status: 'in_stock',
              purchaseOrderId: po._id,
              warrantyEndDate: warrantyEnd,
              history: [{
                eventType: 'grn_in',
                eventDate: new Date(),
                referenceNumber: `${po.poNumber} / ${movementNumber}`,
                warehouseId: targetWarehouseId,
                notes: payload.notes || 'Penerimaan barang dari PO (GRN)',
                performedBy: actor.id,
              }],
            })),
            ...uniqueDefSns.map(sn => ({
              itemId: itemDoc._id,
              serialNumber: sn,
              warehouseId: targetWarehouseId,
              status: 'defective',
              purchaseOrderId: po._id,
              warrantyEndDate: warrantyEnd,
              history: [{
                eventType: 'grn_in',
                eventDate: new Date(),
                referenceNumber: `${po.poNumber} / ${movementNumber}`,
                warehouseId: targetWarehouseId,
                notes: payload.notes ? `DOA/Reject QC: ${payload.notes}` : 'DOA / Rusak saat penerimaan GRN',
                performedBy: actor.id,
              }],
            })),
          ]
          await ItemSerial.insertMany(serialDocs, opts)
        }
      }

      // Hitung Moving Average Cost menggunakan akumulasi qtyOnHand seluruh gudang (untuk barang bagus)
      const unitCostPo = Number(poItem.unitCost) || 0
      if (goodQty > 0) {
        const totalQtyLama = await getTotalQtyAllWarehouses(itemDoc._id, session)
        const oldAvg = Number(itemDoc.averageCost) || 0
        const denom = totalQtyLama + goodQty
        const newAvg = denom > 0
          ? Math.round(((totalQtyLama * oldAvg) + (goodQty * unitCostPo)) / denom)
          : unitCostPo

        itemDoc.averageCost = newAvg
        await itemDoc.save(opts)
      }

      // Update saldo stok gudang tujuan (qtyOnHand untuk bagus, qtyDefective untuk reject QC)
      await StockBalance.findOneAndUpdate(
        { itemId: itemDoc._id, warehouseId: targetWarehouseId },
        { $inc: { qtyOnHand: goodQty, qtyDefective: defectiveQty } },
        { upsert: true, new: true, setDefaultsOnInsert: true, ...opts },
      )

      // Update qtyReceived di PO
      poItem.qtyReceived += totalLineQty

      movementItems.push({
        itemId: itemDoc._id,
        qty: totalLineQty,
        unitCost: unitCostPo,
        totalCost: Math.round(goodQty * unitCostPo),
        serialNumbers: [...sns, ...defectiveSns],
      })
    }

    const allReceived = po.items.every(pi => pi.qtyReceived >= pi.qtyOrdered)
    po.status = allReceived ? 'received' : 'partially_received'
    await po.save(opts)

    const [created] = await StockMovement.create(
      [
        {
          movementNumber,
          movementType: 'in_po',
          movementDate: payload.movementDate ? new Date(payload.movementDate) : new Date(),
          warehouseId: targetWarehouseId,
          purchaseOrderId: po._id,
          supplierInvoiceNumber: payload.supplierInvoiceNumber || '',
          items: movementItems,
          notes: payload.notes || '',
          createdBy: actor.id,
        },
      ],
      opts,
    )

    return created._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'inventory',
    entityType: 'StockMovementGRN',
    entityId: movementId,
    after: { purchaseOrderId: payload.purchaseOrderId, supplierInvoiceNumber: payload.supplierInvoiceNumber },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  const doc = await StockMovement.findById(movementId)
    .populate('warehouseId', 'code name')
    .populate('purchaseOrderId', 'poNumber status')
    .populate('items.itemId', 'sku name unit')
    .lean()

  return sanitizeMovement(doc, canReadCost(actor))
}

const OUT_PURPOSE_LABELS = {
  internal: 'Pemakaian Internal / Operasional',
  sample_demo: 'Demo / Sample / Promosi Klien',
  warranty_replacement: 'Penggantian Garansi / RMA',
  direct_sale: 'Penjualan Putus (Non-Proyek)',
  other: 'Keperluan Lainnya',
}

const processStockOut = async (payload, actor, context = {}) => {
  const isProjectOut = (payload.outMode || 'project') === 'project'
  const movementId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    if (isProjectOut)
      await assertProjectHasRab(payload.projectId, 'material', session)
    const movementNumber = await docNumberGenerator.generate('DO', 'inventory', { session })
    const movementItems = []

    for (const line of payload.items) {
      const itemDoc = await Item.findOne({ _id: line.itemId, isDeleted: false }, null, opts)
      if (!itemDoc)
        throw new ApiError(404, 'Item katalog tidak ditemukan')

      const balance = await StockBalance.findOne(
        { itemId: itemDoc._id, warehouseId: payload.warehouseId },
        null,
        opts,
      )
      if (!balance || balance.qtyOnHand < line.qty)
        throw new ApiError(400, `Stok tidak mencukupi untuk "${itemDoc.name}" (tersedia: ${balance?.qtyOnHand || 0})`)

      const sns = (line.serialNumbers || []).map(s => String(s).trim().toUpperCase()).filter(Boolean)
      if (itemDoc.itemType === 'serialized') {
        const uniqueSns = Array.from(new Set(sns))
        if (uniqueSns.length !== line.qty)
          throw new ApiError(400, `Barang serialized "${itemDoc.name}" wajib menyertakan tepat ${line.qty} Serial Number`)

        const serialDocs = await ItemSerial.find(
          {
            itemId: itemDoc._id,
            serialNumber: { $in: uniqueSns },
            warehouseId: payload.warehouseId,
            status: 'in_stock',
            isDeleted: false,
          },
          null,
          opts,
        )
        if (serialDocs.length !== uniqueSns.length)
          throw new ApiError(400, 'Satu atau lebih Serial Number tidak tersedia (in_stock) di gudang ini')

        for (const sDoc of serialDocs) {
          sDoc.status = isProjectOut ? 'issued_to_project' : 'issued_non_project'
          sDoc.currentProjectId = isProjectOut ? payload.projectId : null
          if (!sDoc.warrantyEndDate) {
            const wEnd = new Date()
            wEnd.setMonth(wEnd.getMonth() + (itemDoc.defaultWarrantyMonths || 12))
            sDoc.warrantyEndDate = wEnd
          }
          sDoc.history.push({
            eventType: isProjectOut ? 'stock_out_project' : 'stock_out_non_project',
            eventDate: new Date(),
            referenceNumber: movementNumber,
            projectId: isProjectOut ? payload.projectId : null,
            warehouseId: payload.warehouseId,
            notes: payload.notes || (isProjectOut
              ? 'Pengeluaran barang ke proyek'
              : `Pengeluaran Non-Proyek (${OUT_PURPOSE_LABELS[payload.outPurpose] || 'Lainnya'})`),
            performedBy: actor.id,
          })
          await sDoc.save(opts)
        }
      }

      // Kurangi stok gudang
      balance.qtyOnHand -= line.qty
      await balance.save(opts)

      // Sinkronisasi issuedQty pada BoQ Proyek (Fase 2)
      if (isProjectOut && line.boqId) {
        await ProjectBoq.updateOne(
          { _id: line.boqId, projectId: payload.projectId, isDeleted: false },
          { $inc: { issuedQty: line.qty } },
          opts,
        )
      }

      const unitCost = Number(itemDoc.averageCost) || 0
      movementItems.push({
        itemId: itemDoc._id,
        boqId: isProjectOut ? (line.boqId || null) : null,
        qty: line.qty,
        unitCost,
        totalCost: Math.round(line.qty * unitCost),
        serialNumbers: sns,
      })
    }

    const [created] = await StockMovement.create(
      [
        {
          movementNumber,
          movementType: isProjectOut ? 'out_project' : 'out_non_project',
          movementDate: payload.movementDate ? new Date(payload.movementDate) : new Date(),
          warehouseId: payload.warehouseId,
          projectId: isProjectOut ? payload.projectId : null,
          outPurpose: isProjectOut ? null : (payload.outPurpose || 'other'),
          recipientName: isProjectOut ? '' : (payload.recipientName || ''),
          items: movementItems,
          notes: payload.notes || '',
          createdBy: actor.id,
        },
      ],
      opts,
    )

    // Auto-posting Jurnal HPP / Beban Pengeluaran Barang (Fase 4 integrasi)
    const totalHpp = movementItems.reduce((sum, i) => sum + (Number(i.totalCost) || 0), 0)
    if (totalHpp > 0) {
      const debitCoaCode = isProjectOut ? '5101' : '6103'
      const [debitAcc, invAcc] = await Promise.all([
        ChartOfAccount.findOne({ code: debitCoaCode, isDeleted: false }, null, opts).lean(),
        ChartOfAccount.findOne({ code: '1201', isDeleted: false }, null, opts).lean(),
      ])
      if (debitAcc && invAcc) {
        const purposeLabel = OUT_PURPOSE_LABELS[payload.outPurpose] || 'Non-Proyek'
        await coaJournalService.postJournalEntry({
          entryDate: payload.movementDate || new Date(),
          referenceType: isProjectOut ? 'inventory_hpp' : 'expense',
          referenceId: created._id,
          projectId: isProjectOut ? payload.projectId : null,
          description: isProjectOut
            ? `HPP Material Proyek (${movementNumber})`
            : `Pengeluaran Barang ${purposeLabel} (${movementNumber})`,
          lines: [
            { accountId: debitAcc._id, debit: totalHpp, credit: 0, memo: movementNumber },
            { accountId: invAcc._id, debit: 0, credit: totalHpp, memo: movementNumber },
          ],
          createdBy: actor.id,
          session,
        })
      }
    }

    return created._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'inventory',
    entityType: 'StockMovementOut',
    entityId: movementId,
    after: {
      outMode: isProjectOut ? 'project' : 'non_project',
      projectId: isProjectOut ? payload.projectId : null,
      outPurpose: isProjectOut ? null : payload.outPurpose,
    },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  const doc = await StockMovement.findById(movementId)
    .populate('warehouseId', 'code name')
    .populate('projectId', 'projectNumber name')
    .populate('items.itemId', 'sku name unit')
    .lean()

  return sanitizeMovement(doc, canReadCost(actor))
}

const processReturn = async (payload, actor, context = {}) => {
  const isGood = payload.condition === 'good'
  const movementType = isGood ? 'return_project_good' : 'return_project_defective'

  const movementId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const movementNumber = await docNumberGenerator.generate('RET', 'inventory', { session })
    const movementItems = []

    for (const line of payload.items) {
      const itemDoc = await Item.findOne({ _id: line.itemId, isDeleted: false }, null, opts)
      if (!itemDoc)
        throw new ApiError(404, 'Item katalog tidak ditemukan')

      const sns = (line.serialNumbers || []).map(s => String(s).trim().toUpperCase()).filter(Boolean)
      if (itemDoc.itemType === 'serialized') {
        if (sns.length !== line.qty)
          throw new ApiError(400, `Retur barang serialized wajib menyertakan ${line.qty} Serial Number`)

        const serialDocs = await ItemSerial.find(
          { itemId: itemDoc._id, serialNumber: { $in: sns }, isDeleted: false },
          null,
          opts,
        )
        if (serialDocs.length !== sns.length)
          throw new ApiError(404, 'Satu atau lebih Serial Number tidak ditemukan')

        for (const sDoc of serialDocs) {
          sDoc.warehouseId = payload.warehouseId
          sDoc.status = isGood ? 'in_stock' : 'defective'
          if (isGood)
            sDoc.currentProjectId = null

          sDoc.history.push({
            eventType: isGood ? 'return_good' : 'return_defective',
            eventDate: new Date(),
            referenceNumber: movementNumber,
            projectId: payload.projectId,
            warehouseId: payload.warehouseId,
            notes: payload.notes || (isGood ? 'Retur kondisi baik dari proyek' : 'Retur rusak/defective dari proyek'),
            performedBy: actor.id,
          })
          await sDoc.save(opts)
        }
      }

      const incObj = isGood ? { qtyOnHand: line.qty } : { qtyDefective: line.qty }
      await StockBalance.findOneAndUpdate(
        { itemId: itemDoc._id, warehouseId: payload.warehouseId },
        { $inc: incObj },
        { upsert: true, new: true, setDefaultsOnInsert: true, ...opts },
      )

      if (isGood && line.boqId) {
        const boq = await ProjectBoq.findOne({ _id: line.boqId, isDeleted: false }, null, opts)
        if (boq) {
          boq.issuedQty = Math.max(0, boq.issuedQty - line.qty)
          await boq.save(opts)
        }
      }

      const unitCost = Number(itemDoc.averageCost) || 0
      movementItems.push({
        itemId: itemDoc._id,
        boqId: line.boqId || null,
        qty: line.qty,
        unitCost,
        totalCost: Math.round(line.qty * unitCost),
        serialNumbers: sns,
      })
    }

    const [created] = await StockMovement.create(
      [
        {
          movementNumber,
          movementType,
          movementDate: payload.movementDate ? new Date(payload.movementDate) : new Date(),
          warehouseId: payload.warehouseId,
          projectId: payload.projectId,
          items: movementItems,
          notes: payload.notes || '',
          createdBy: actor.id,
        },
      ],
      opts,
    )

    return created._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'inventory',
    entityType: 'StockMovementReturn',
    entityId: movementId,
    after: { condition: payload.condition, projectId: payload.projectId },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  const doc = await StockMovement.findById(movementId).lean()
  return sanitizeMovement(doc, canReadCost(actor))
}

const processAdjustment = async (payload, actor, context = {}) => {
  const movementId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const movementNumber = await docNumberGenerator.generate('ADJ', 'inventory', { session })
    const movementItems = []

    for (const line of payload.items) {
      const itemDoc = await Item.findOne({ _id: line.itemId, isDeleted: false }, null, opts)
      if (!itemDoc)
        throw new ApiError(404, 'Item katalog tidak ditemukan')

      const balance = await StockBalance.findOne(
        { itemId: itemDoc._id, warehouseId: payload.warehouseId },
        null,
        opts,
      )
      const currentQty = balance?.qtyOnHand || 0
      if (currentQty + line.qty < 0)
        throw new ApiError(400, `Penyesuaian stok menyebabkan saldo negatif untuk "${itemDoc.name}"`)

      const sns = (line.serialNumbers || []).map(s => String(s).trim().toUpperCase()).filter(Boolean)
      if (line.qty > 0 && itemDoc.itemType === 'serialized' && sns.length > 0) {
        const uniqueSns = Array.from(new Set(sns))
        if (uniqueSns.length !== line.qty)
          throw new ApiError(400, `Barang serialized "${itemDoc.name}" wajib menyertakan tepat ${line.qty} Serial Number unik`)

        const existingSns = await ItemSerial.find({ serialNumber: { $in: uniqueSns } }, null, opts).select('serialNumber').lean()
        if (existingSns.length > 0)
          throw new ApiError(409, `Serial Number sudah terdaftar: ${existingSns.map(e => e.serialNumber).join(', ')}`)

        const warrantyEnd = new Date()
        warrantyEnd.setMonth(warrantyEnd.getMonth() + (itemDoc.defaultWarrantyMonths || 12))

        const serialDocs = uniqueSns.map(sn => ({
          itemId: itemDoc._id,
          serialNumber: sn,
          warehouseId: payload.warehouseId,
          status: 'in_stock',
          warrantyEndDate: warrantyEnd,
          history: [{
            eventType: 'adjustment',
            eventDate: new Date(),
            referenceNumber: movementNumber,
            warehouseId: payload.warehouseId,
            notes: payload.notes || 'Stok masuk Non-PO / Adjustment',
            performedBy: actor.id,
          }],
        }))
        await ItemSerial.insertMany(serialDocs, opts)
      }

      const customCost = line.unitCost !== undefined && line.unitCost !== null ? Number(line.unitCost) : null
      if (line.qty > 0 && customCost !== null && customCost > 0) {
        const totalQtyLama = await getTotalQtyAllWarehouses(itemDoc._id, session)
        const oldAvg = Number(itemDoc.averageCost) || 0
        const denom = totalQtyLama + line.qty
        itemDoc.averageCost = denom > 0
          ? Math.round(((totalQtyLama * oldAvg) + (line.qty * customCost)) / denom)
          : customCost
        await itemDoc.save(opts)
      }

      await StockBalance.findOneAndUpdate(
        { itemId: itemDoc._id, warehouseId: payload.warehouseId },
        { $inc: { qtyOnHand: line.qty } },
        { upsert: true, new: true, setDefaultsOnInsert: true, ...opts },
      )

      const unitCost = customCost !== null ? customCost : (Number(itemDoc.averageCost) || 0)
      movementItems.push({
        itemId: itemDoc._id,
        qty: line.qty,
        unitCost,
        totalCost: Math.round(Math.abs(line.qty) * unitCost),
        serialNumbers: sns,
      })
    }

    const [created] = await StockMovement.create(
      [
        {
          movementNumber,
          movementType: 'adjustment',
          movementDate: payload.movementDate ? new Date(payload.movementDate) : new Date(),
          warehouseId: payload.warehouseId,
          items: movementItems,
          notes: payload.notes,
          createdBy: actor.id,
        },
      ],
      opts,
    )

    return created._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'inventory',
    entityType: 'StockAdjustment',
    entityId: movementId,
    after: { warehouseId: payload.warehouseId, notes: payload.notes },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  const doc = await StockMovement.findById(movementId).lean()
  return sanitizeMovement(doc, canReadCost(actor))
}

const processTransfer = async (payload, actor, context = {}) => {
  if (String(payload.warehouseId) === String(payload.toWarehouseId))
    throw new ApiError(400, 'Gudang asal dan gudang tujuan tidak boleh sama')

  const movementId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const movementNumber = await docNumberGenerator.generate('TRF', 'inventory', { session })
    const movementItems = []

    for (const line of payload.items) {
      const itemDoc = await Item.findOne({ _id: line.itemId, isDeleted: false }, null, opts)
      if (!itemDoc)
        throw new ApiError(404, 'Item katalog tidak ditemukan')

      const srcBalance = await StockBalance.findOne(
        { itemId: itemDoc._id, warehouseId: payload.warehouseId },
        null,
        opts,
      )
      if (!srcBalance || srcBalance.qtyOnHand < line.qty)
        throw new ApiError(400, `Stok gudang asal tidak mencukupi untuk "${itemDoc.name}"`)

      const sns = (line.serialNumbers || []).map(s => String(s).trim().toUpperCase()).filter(Boolean)
      if (itemDoc.itemType === 'serialized') {
        if (sns.length !== line.qty)
          throw new ApiError(400, `Transfer barang serialized wajib menyertakan ${line.qty} Serial Number`)

        const serialDocs = await ItemSerial.find(
          {
            itemId: itemDoc._id,
            serialNumber: { $in: sns },
            warehouseId: payload.warehouseId,
            status: 'in_stock',
            isDeleted: false,
          },
          null,
          opts,
        )
        if (serialDocs.length !== sns.length)
          throw new ApiError(400, 'Satu atau lebih Serial Number tidak tersedia di gudang asal')

        for (const sDoc of serialDocs) {
          sDoc.warehouseId = payload.toWarehouseId
          sDoc.history.push({
            eventType: 'transfer',
            eventDate: new Date(),
            referenceNumber: movementNumber,
            warehouseId: payload.toWarehouseId,
            notes: payload.notes || 'Transfer antar gudang',
            performedBy: actor.id,
          })
          await sDoc.save(opts)
        }
      }

      srcBalance.qtyOnHand -= line.qty
      await srcBalance.save(opts)

      await StockBalance.findOneAndUpdate(
        { itemId: itemDoc._id, warehouseId: payload.toWarehouseId },
        { $inc: { qtyOnHand: line.qty } },
        { upsert: true, new: true, setDefaultsOnInsert: true, ...opts },
      )

      const unitCost = Number(itemDoc.averageCost) || 0
      movementItems.push({
        itemId: itemDoc._id,
        qty: line.qty,
        unitCost,
        totalCost: Math.round(line.qty * unitCost),
        serialNumbers: sns,
      })
    }

    const [created] = await StockMovement.create(
      [
        {
          movementNumber,
          movementType: 'transfer',
          movementDate: payload.movementDate ? new Date(payload.movementDate) : new Date(),
          warehouseId: payload.warehouseId,
          toWarehouseId: payload.toWarehouseId,
          items: movementItems,
          notes: payload.notes || '',
          createdBy: actor.id,
        },
      ],
      opts,
    )

    return created._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'inventory',
    entityType: 'StockTransfer',
    entityId: movementId,
    after: { from: payload.warehouseId, to: payload.toWarehouseId },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  const doc = await StockMovement.findById(movementId).lean()
  return sanitizeMovement(doc, canReadCost(actor))
}

const listMovements = async (query, actor) => {
  const { page, limit, skip, search, sort } = parseListQuery(query, ['createdAt', 'movementDate', 'movementNumber'])
  const filter = {}
  if (query.movementType)
    filter.movementType = query.movementType
  if (query.warehouseId)
    filter.warehouseId = query.warehouseId
  if (query.projectId)
    filter.projectId = query.projectId
  if (search)
    filter.movementNumber = new RegExp(escapeRegex(search), 'i')

  const [rawItems, total] = await Promise.all([
    StockMovement.find(filter)
      .populate('warehouseId', 'code name')
      .populate('toWarehouseId', 'code name')
      .populate('projectId', 'projectNumber name')
      .populate('purchaseOrderId', 'poNumber')
      .populate('items.itemId', 'sku name unit')
      .populate('createdBy', 'name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    StockMovement.countDocuments(filter),
  ])

  const includeCost = canReadCost(actor)
  return {
    items: rawItems.map(m => sanitizeMovement(m, includeCost)),
    meta: buildMeta({ page, limit, total }),
  }
}

const uploadSignedDeliveryOrder = async (id, { signedDeliveryOrderUrl, receivedBy = '', deliveredAt }, actor, context = {}) => {
  const movement = await StockMovement.findById(id)
  if (!movement)
    throw new ApiError(404, 'Transaksi mutasi stok tidak ditemukan')
  if (!['out_project', 'out_non_project'].includes(movement.movementType))
    throw new ApiError(400, 'Upload DO bertanda tangan hanya berlaku untuk mutasi Pengeluaran Barang (Stock Out)')

  movement.signedDeliveryOrderUrl = signedDeliveryOrderUrl
  movement.receivedBy = receivedBy
  movement.deliveredAt = deliveredAt ? new Date(deliveredAt) : new Date()
  await movement.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'inventory',
    entityType: 'StockMovementSignedDO',
    entityId: movement._id,
    after: { movementNumber: movement.movementNumber, signedDeliveryOrderUrl, receivedBy },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return sanitizeMovement(movement, canReadCost(actor))
}

module.exports = {
  processGrn,
  processStockOut,
  processReturn,
  processAdjustment,
  processTransfer,
  listMovements,
  uploadSignedDeliveryOrder,
}
