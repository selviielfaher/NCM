import api from '@/utils/api'

export const inventoryService = {
  // Items
  getItems(params) {
    return api.get('/inventory/items', { params }).then(res => res.data)
  },
  getItemById(id) {
    return api.get(`/inventory/items/${id}`).then(res => res.data)
  },
  createItem(payload) {
    return api.post('/inventory/items', payload).then(res => res.data)
  },
  updateItem(id, payload) {
    return api.put(`/inventory/items/${id}`, payload).then(res => res.data)
  },
  deleteItem(id) {
    return api.delete(`/inventory/items/${id}`).then(res => res.data)
  },

  // Warehouses & Stock Balances
  getWarehouses() {
    return api.get('/inventory/warehouses').then(res => res.data)
  },
  createWarehouse(payload) {
    return api.post('/inventory/warehouses', payload).then(res => res.data)
  },
  updateWarehouse(id, payload) {
    return api.put(`/inventory/warehouses/${id}`, payload).then(res => res.data)
  },
  getStockBalances(params) {
    return api.get('/inventory/stock-balances', { params }).then(res => res.data)
  },

  // Suppliers
  getSuppliers(params) {
    return api.get('/inventory/suppliers', { params }).then(res => res.data)
  },
  createSupplier(payload) {
    return api.post('/inventory/suppliers', payload).then(res => res.data)
  },
  updateSupplier(id, payload) {
    return api.put(`/inventory/suppliers/${id}`, payload).then(res => res.data)
  },

  // Purchase Orders
  getPurchaseOrders(params) {
    return api.get('/inventory/purchase-orders', { params }).then(res => res.data)
  },
  getPurchaseOrderById(id) {
    return api.get(`/inventory/purchase-orders/${id}`).then(res => res.data)
  },
  createPurchaseOrder(payload) {
    return api.post('/inventory/purchase-orders', payload).then(res => res.data)
  },
  updatePurchaseOrder(id, payload) {
    return api.put(`/inventory/purchase-orders/${id}`, payload).then(res => res.data)
  },
  submitPurchaseOrder(id) {
    return api.post(`/inventory/purchase-orders/${id}/submit`).then(res => res.data)
  },
  approvePurchaseOrder(id, payload = {}) {
    return api.post(`/inventory/purchase-orders/${id}/approve`, payload).then(res => res.data)
  },
  rejectPurchaseOrder(id, payload) {
    return api.post(`/inventory/purchase-orders/${id}/reject`, payload).then(res => res.data)
  },
  downloadPoPdf(id) {
    return api.get(`/inventory/purchase-orders/${id}/pdf`, { responseType: 'blob' })
  },

  // Stock Movements
  getMovements(params) {
    return api.get('/inventory/movements', { params }).then(res => res.data)
  },
  processGrn(payload) {
    return api.post('/inventory/movements/grn', payload).then(res => res.data)
  },
  processStockOut(payload) {
    return api.post('/inventory/movements/stock-out', payload).then(res => res.data)
  },
  processReturn(payload) {
    return api.post('/inventory/movements/return', payload).then(res => res.data)
  },
  processAdjustment(payload) {
    return api.post('/inventory/movements/adjustment', payload).then(res => res.data)
  },
  processTransfer(payload) {
    return api.post('/inventory/movements/transfer', payload).then(res => res.data)
  },
  uploadSignedDeliveryOrder(id, payload) {
    return api.patch(`/inventory/movements/${id}/signed-do`, payload).then(res => res.data)
  },

  // Serials, RMA & QR Labels
  getSerials(params) {
    return api.get('/inventory/serials', { params }).then(res => res.data)
  },
  getSerialHistory(serialNumber) {
    return api.get(`/inventory/serials/${encodeURIComponent(serialNumber)}/history`).then(res => res.data)
  },
  replaceSerial(id, payload) {
    return api.post(`/inventory/serials/${id}/replace`, payload).then(res => res.data)
  },
  downloadSingleLabelPdf(serialNumber, format = 'a4_grid') {
    return api.get(`/inventory/serials/${encodeURIComponent(serialNumber)}/label-pdf`, {
      params: { format },
      responseType: 'blob',
    })
  },
  downloadBatchLabelsPdf(serialNumbers, format = 'a4_grid') {
    return api.post('/inventory/serials/labels-batch-pdf', { serialNumbers, format }, { responseType: 'blob' })
  },
}

export default inventoryService
