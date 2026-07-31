'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import LoginScreen from '@/components/LoginScreen';
import Navbar, { type TabType } from '@/components/Navbar';
import Dashboard from '@/components/Dashboard';
import LogsTab from '@/components/LogsTab';
import ReportsTab from '@/components/ReportsTab';
import EmailTab from '@/components/EmailTab';

interface User {
  id: string;
  username: string;
  nome: string;
  role: string;
  email: string;
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');

  const handleLogin = (u: User) => {
    setUser(u);
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // silent
    }
    setUser(null);
    setActiveTab('dashboard');
    toast.success('Sessão encerrada');
  };

  // Login Screen
  if (!user) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  // Main App
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {/* Navbar */}
      <Navbar
        user={user}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onLogout={handleLogout}
      />

      {/* Main Content */}
      <main className="flex-1">
        <div className="max-w-[1400px] mx-auto p-4 sm:p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              {activeTab === 'dashboard' && <Dashboard />}
              {activeTab === 'email' && <EmailTab />}
              {activeTab === 'logs' && <LogsTab />}
              {activeTab === 'relatorios' && <ReportsTab />}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-auto py-4 border-t border-gray-200 bg-white">
        <p className="text-center text-xs text-gray-400">
          Polyexcel Comércio de Plásticos Ltda | Sistema de Automação de Pedidos
        </p>
      </footer>
    </div>
  );
}
