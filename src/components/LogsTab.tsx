'use client';

import { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Search, ScrollText } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

interface LogEntry {
  id: string;
  timestamp: string;
  level: string;
  message: string;
}

export default function LogsTab() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [level, setLevel] = useState('all');
  const [search, setSearch] = useState('');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ level, search });
      const res = await fetch(`/api/logs?${params}`);
      const data = await res.json();
      setLogs(data.logs || []);
    } catch {
      toast.error('Erro ao carregar logs');
    } finally {
      setLoading(false);
    }
  }, [level, search]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const getLevelColor = (lvl: string) => {
    switch (lvl?.toUpperCase()) {
      case 'INFO': return 'text-green-400';
      case 'WARNING': return 'text-yellow-400';
      case 'ERROR': return 'text-red-400';
      default: return 'text-gray-400';
    }
  };

  const getLevelBg = (lvl: string) => {
    switch (lvl?.toUpperCase()) {
      case 'INFO': return 'bg-green-400/10';
      case 'WARNING': return 'bg-yellow-400/10';
      case 'ERROR': return 'bg-red-400/10';
      default: return 'bg-gray-400/10';
    }
  };

  const formatTimestamp = (ts: string) => {
    try {
      return new Date(ts).toLocaleString('pt-BR');
    } catch {
      return ts;
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <Card className="shadow-sm border-0">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div>
              <label className="text-xs font-medium text-gray-500 mb-1 block">Nível</label>
              <Select value={level} onValueChange={setLevel}>
                <SelectTrigger className="w-[140px]" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="INFO">INFO</SelectItem>
                  <SelectItem value="WARNING">WARNING</SelectItem>
                  <SelectItem value="ERROR">ERROR</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex-1 min-w-[200px]">
              <label className="text-xs font-medium text-gray-500 mb-1 block">Buscar</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <Input
                  placeholder="Buscar nos logs..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 pl-8 text-sm"
                />
              </div>
            </div>

            <Button
              onClick={fetchLogs}
              variant="outline"
              size="sm"
              className="h-8 gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Atualizar
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Log Display */}
      <Card className="shadow-sm border-0 overflow-hidden">
        <div className="rounded-2xl overflow-hidden bg-gray-900">
          <div className="flex items-center gap-2 px-4 py-2.5 bg-gray-800/80 border-b border-gray-700/50">
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-red-500/80" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
              <div className="w-3 h-3 rounded-full bg-green-500/80" />
            </div>
            <div className="flex items-center gap-1.5 ml-2">
              <ScrollText className="w-3.5 h-3.5 text-gray-400" />
              <span className="text-xs text-gray-400 font-medium">Log do Sistema</span>
            </div>
          </div>

          <div className="max-h-[500px] overflow-y-auto custom-scrollbar p-4 font-mono text-sm">
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 10 }).map((_, i) => (
                  <Skeleton key={i} className="h-4 w-full bg-gray-800" />
                ))}
              </div>
            ) : logs.length === 0 ? (
              <div className="text-center py-12 text-gray-500 text-sm">
                Nenhum log encontrado
              </div>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className={`flex gap-2 py-0.5 px-2 rounded hover:bg-gray-800/50 ${getLevelBg(log.level)}`}
                >
                  <span className="text-gray-500 shrink-0">[{formatTimestamp(log.timestamp)}]</span>
                  <span className={`shrink-0 w-16 font-bold ${getLevelColor(log.level)}`}>
                    {log.level?.padEnd(7)}
                  </span>
                  <span className="text-gray-300 break-all">{log.message}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
