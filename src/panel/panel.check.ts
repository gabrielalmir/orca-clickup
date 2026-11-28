import { defineCheck } from 'orca/testing'

export default defineCheck({
  'conectar-claro': {
    theme: 'light',
    results: { 'secrets.protection': { status: 'os-keyring' } }
  },
  'cofre-indisponivel-escuro': {
    theme: 'dark',
    results: { 'secrets.protection': { status: 'unavailable' } }
  }
})
