import { defineStore } from 'pinia'
import inventoryService from '@/services/inventory.service'

export const useInventoryStore = defineStore('inventory', {
  state: () => ({
    items: [],
    itemsMeta: { page: 1, limit: 20, total: 0 },
    warehouses: [],
    stockBalances: [],
    suppliers: [],
    suppliersMeta: { page: 1, limit: 20, total: 0 },
    purchaseOrders: [],
    purchaseOrdersMeta: { page: 1, limit: 20, total: 0 },
    selectedPo: null,
    movements: [],
    movementsMeta: { page: 1, limit: 20, total: 0 },
    serials: [],
    serialsMeta: { page: 1, limit: 20, total: 0 },
    selectedSerial: null,
    loading: false,
  }),

  actions: {
    async fetchItems(params = {}) {
      this.loading = true
      try {
        const res = await inventoryService.getItems(params)
        this.items = res.data || []
        this.itemsMeta = res.meta || { page: 1, limit: 20, total: this.items.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchWarehouses() {
      const res = await inventoryService.getWarehouses()
      this.warehouses = res.data || []
      return this.warehouses
    },

    async fetchStockBalances(params = {}) {
      this.loading = true
      try {
        const res = await inventoryService.getStockBalances(params)
        this.stockBalances = res.data || []
        return this.stockBalances
      } finally {
        this.loading = false
      }
    },

    async fetchSuppliers(params = {}) {
      this.loading = true
      try {
        const res = await inventoryService.getSuppliers(params)
        this.suppliers = res.data || []
        this.suppliersMeta = res.meta || { page: 1, limit: 20, total: this.suppliers.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchPurchaseOrders(params = {}) {
      this.loading = true
      try {
        const res = await inventoryService.getPurchaseOrders(params)
        this.purchaseOrders = res.data || []
        this.purchaseOrdersMeta = res.meta || { page: 1, limit: 20, total: this.purchaseOrders.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchPoById(id) {
      this.loading = true
      try {
        const res = await inventoryService.getPurchaseOrderById(id)
        this.selectedPo = res.data
        return res.data
      } finally {
        this.loading = false
      }
    },

    async fetchMovements(params = {}) {
      this.loading = true
      try {
        const res = await inventoryService.getMovements(params)
        this.movements = res.data || []
        this.movementsMeta = res.meta || { page: 1, limit: 20, total: this.movements.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchSerials(params = {}) {
      this.loading = true
      try {
        const res = await inventoryService.getSerials(params)
        this.serials = res.data || []
        this.serialsMeta = res.meta || { page: 1, limit: 20, total: this.serials.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchSerialHistory(serialNumber) {
      this.loading = true
      try {
        const res = await inventoryService.getSerialHistory(serialNumber)
        this.selectedSerial = res.data
        return res.data
      } finally {
        this.loading = false
      }
    },
  },
})
