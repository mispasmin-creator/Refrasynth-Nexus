import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Bounce, ToastContainer, toast } from 'react-toastify'
import {deduplicateToasts} from '../../../workspace/shared/notifications.js'
import 'react-toastify/dist/ReactToastify.css'
import './index.css'
import App from './App.jsx'
deduplicateToasts(toast)

// Clean any legacy dummy data from localStorage
try {
  [
    'refrasynth_mock_orders',
    'refrasynth_mock_orders_v2',
    'refrasynth_mock_users',
    'refrasynth_mock_users_full',
    'refrasynth_mock_master_data',
    'refrasynth_cached_master_data',
  ].forEach((k) => localStorage.removeItem(k));
} catch {}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={<div className="loading-layout" role="status" aria-label="Loading page" />}>
      <App />
    </Suspense>
    <ToastContainer position="top-right" stacked limit={4} autoClose={2000} theme="light" transition={Bounce} newestOnTop closeOnClick pauseOnHover pauseOnFocusLoss draggable />
  </StrictMode>,
)
