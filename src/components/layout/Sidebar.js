import React, { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import './Sidebar.css';

const menuItems = [
  { id: 'produtos',      label: 'Produtos',           icon: '📦', path: '/dashboard', end: true },
  { id: 'pedidos',       label: 'Pedidos',             icon: '🧾', path: '/pedidos' },
  { id: 'cadastro',      label: 'Cadastro de Produto', icon: '🏷️', path: '/cadastro' },
  { id: 'clientes',      label: 'Clientes',            icon: '👥', path: '/clientes' },
  { id: 'estoque',       label: 'Estoque',             icon: '📊', path: '/estoque' },
  { id: 'banners',       label: 'Banners',             icon: '🖼️', path: '/banners' },
  { id: 'leads',         label: 'Leads',               icon: '📧', path: '/leads' },
  { id: 'cupons',        label: 'Cupons',              icon: '🎟️', path: '/cupons' },
  { id: 'configuracoes', label: 'Configurações',       icon: '⚙️', path: '/configuracoes' }
];

const Sidebar = ({ isOpen, onClose }) => {
  const sidebarRef = useRef(null);

  // Trap focus inside sidebar when open on mobile
  useEffect(() => {
    if (isOpen && window.innerWidth < 1024) {
      sidebarRef.current?.focus();
    }
  }, [isOpen]);

  const handleItemClick = () => {
    // Always close on mobile after navigating
    if (window.innerWidth < 1024) {
      onClose();
    }
  };

  return (
    <aside
      ref={sidebarRef}
      className={`sidebar ${isOpen ? 'sidebar--open' : ''}`}
      aria-hidden={!isOpen && window.innerWidth < 1024}
      tabIndex={-1}
    >
      <div className="sidebar__header">
        <div className="sidebar__brand">
          <div className="sidebar__logo">MD</div>
          <span className="sidebar__brand-text">Menina Dourada</span>
        </div>

        {/* Close button — só visível no mobile */}
        <button
          type="button"
          className="sidebar__close"
          onClick={onClose}
          aria-label="Fechar menu"
        >
          ✕
        </button>
      </div>

      <nav className="sidebar__nav" role="navigation" aria-label="Menu principal">
        <ul className="sidebar__menu">
          {menuItems.map((item) => (
            <li key={item.id} className="sidebar__menu-item">
              <NavLink
                to={item.path}
                end={item.end}
                className={({ isActive }) =>
                  `sidebar__menu-link ${isActive ? 'sidebar__menu-link--active' : ''}`
                }
                onClick={handleItemClick}
              >
                <span className="sidebar__menu-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="sidebar__menu-text">{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
};

export default Sidebar;
