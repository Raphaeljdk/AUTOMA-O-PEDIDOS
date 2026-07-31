'use client';

import { useState, useRef, useEffect } from 'react';
import { Package, LogOut, User, ChevronDown, LayoutDashboard, FileText, ScrollText, Mail } from 'lucide-react';

export type TabType = 'dashboard' | 'email' | 'logs' | 'relatorios';

interface NavbarProps {
  user: { id: string; username: string; nome: string; role: string; email: string };
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  onLogout: () => void;
}

const tabs: { key: TabType; label: string; icon: React.ReactNode }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { key: 'email', label: 'Email', icon: <Mail className="w-4 h-4" /> },
  { key: 'logs', label: 'Logs', icon: <ScrollText className="w-4 h-4" /> },
  { key: 'relatorios', label: 'Relatórios', icon: <FileText className="w-4 h-4" /> },
];

export default function Navbar({ user, activeTab, onTabChange, onLogout }: NavbarProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  return (
    <nav className="sticky top-0 z-50" style={{ backgroundColor: '#302b63' }}>
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-14">
          {/* Left: Logo */}
          <div className="flex items-center gap-2 shrink-0">
            <Package className="w-5 h-5 text-white" />
            <span className="text-white font-bold text-sm hidden sm:inline">
              Automação de Pedidos
            </span>
            <span className="text-white font-bold text-sm sm:hidden">
              Pedidos
            </span>
          </div>

          {/* Center: Tabs */}
          <div className="flex items-center gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => onTabChange(tab.key)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-200 ${
                  activeTab === tab.key
                    ? 'text-white bg-white/15'
                    : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                {tab.icon}
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Right: User Dropdown */}
          <div className="relative shrink-0" ref={dropdownRef}>
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center gap-2 text-white/90 hover:text-white transition-colors"
            >
              <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
                <User className="w-3.5 h-3.5" />
              </div>
              <div className="hidden md:block text-left">
                <p className="text-xs font-medium leading-tight">{user.nome}</p>
                <p className="text-[10px] text-white/50 leading-tight">{user.role}</p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-white/60" />
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-50">
                <div className="px-3 py-2 border-b border-gray-100">
                  <p className="text-sm font-medium text-gray-900">{user.nome}</p>
                  <p className="text-xs text-gray-500">{user.email}</p>
                </div>
                <button
                  onClick={onLogout}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  Sair
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
