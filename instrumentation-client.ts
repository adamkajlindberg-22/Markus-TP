import { rapportera } from './components/rapportera'

addEventListener('error', (e) => rapportera(e.error))
addEventListener('unhandledrejection', (e) => rapportera(e.reason))
