import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import Sidebar from '@/components/element/Sidebar';
import { Outlet, useLocation } from 'react-router-dom';
import { Suspense } from 'react';
import Loading from './components/views/Loading';
import type { RouteAttributes } from './types';

export default ({ routes }: { routes: RouteAttributes[] }) => {
    const location = useLocation();
    return (
        <div className="flex w-full h-screen overflow-hidden">
                <SidebarProvider>
                    <Sidebar items={routes} />
                    <SidebarInset>
                        
                        <main className="flex-1 overflow-y-auto overflow-x-hidden rounded-md">
                            <div className="h-full">
                                <Suspense key={location.pathname} fallback={<Loading />}>
                                    <Outlet />
                                </Suspense>
                            </div>
                        </main>
                    </SidebarInset>
                </SidebarProvider>
        </div>
    );
};
