import { StrictMode, Suspense } from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {Bounce, ToastContainer, toast} from 'react-toastify';
import {deduplicateToasts} from '../../../workspace/shared/notifications.js';
import 'react-toastify/dist/ReactToastify.css';
import App from './App.tsx';
import './index.css';
import { installAuthFetch } from './services/auth';

deduplicateToasts(toast);
installAuthFetch();
const queryClient = new QueryClient();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<div className="loading-layout" role="status" aria-label="Loading page" />}>
        <App />
      </Suspense>
    </QueryClientProvider>
    <ToastContainer position="top-right" stacked limit={4} autoClose={2000} theme="light" transition={Bounce} newestOnTop closeOnClick pauseOnHover pauseOnFocusLoss draggable />
  </StrictMode>,
);
