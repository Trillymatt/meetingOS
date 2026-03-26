import React from 'react';
import { Sidebar } from './Sidebar';

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <div className="app flex h-screen overflow-hidden bg-background">
      {/* Title bar drag region */}
      <div className="drag-region fixed top-0 left-0 right-0 h-8 z-50" />

      {/* Sidebar */}
      <Sidebar />

      {/* Main content */}
      <main className="flex-1 overflow-y-auto pt-8">
        <div className="h-full p-4 sm:p-6 lg:p-8">{children}</div>
      </main>
    </div>
  );
}
