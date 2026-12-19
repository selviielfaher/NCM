export default function () {
  // MSW mock dinonaktifkan secara default agar seluruh request mengarah ke NCM Backend API.
  if (import.meta.env.VITE_ENABLE_MOCK !== 'true')
    return
}
