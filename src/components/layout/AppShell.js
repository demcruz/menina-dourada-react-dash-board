import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../auth/AuthContext';
import Header from './Header';
import Sidebar from './Sidebar';
import './AppShell.css';

const DESKTOP_BREAKPOINT = 1024;

const AppShell = ({ children, pageTitle = "Dashboard", pageSubtitle, onAddProduct }) => {
  const isDesktop = () => window.innerWidth >= DESKTOP_BREAKPOINT;

  const [isSidebarOpen, setIsSidebarOpen] = useState(isDesktop);
  const [isMobile, setIsMobile] = useState(!isDesktop());
  const { user } = useAuth();

  useEffect(() => {
    const handleResize = () => {
      const desktop = window.innerWidth >= DESKTOP_BREAKPOINT;
      setIsMobile(!desktop);
      setIsSidebarOpen(desktop);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsSidebarOpen(prev => !prev);
  }, []);

  // Called by Sidebar links and overlay click — always closes on mobile
  const closeSidebar = useCallback(() => {
    if (window.innerWidth < DESKTOP_BREAKPOINT) {
      setIsSidebarOpen(false);
    }
  }, []);

  const showOverlay = isSidebarOpen && isMobile;

  return (
    <div className="app-shell">
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={closeSidebar}
        onToggle={toggleSidebar}
      />

      <div className={`app-shell__main ${isSidebarOpen && !isMobile ? 'app-shell__main--sidebar-open' : ''}`}>
        <Header
          pageTitle={pageTitle}
          pageSubtitle={pageSubtitle}
          user={user}
          onToggleSidebar={toggleSidebar}
          onAddProduct={onAddProduct}
          showSidebarToggle={isMobile || !isSidebarOpen}
        />

        <main className="app-shell__content">
          <div className="container">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile overlay — closes sidebar when tapping outside */}
      {showOverlay && (
        <div
          className="app-shell__overlay"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}
    </div>
  );
};

export default AppShell;