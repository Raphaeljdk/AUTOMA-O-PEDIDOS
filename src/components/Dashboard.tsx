'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  ShoppingCart, PackageCheck, Truck, Clock, Play, RefreshCw, Search,
  TrendingUp, PieChart as PieChartIcon, BarChart3, FileBarChart, Upload,
  Wifi, WifiOff, RefreshCcw,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';
import { toast } from 'sonner';

interface Order {
  id: string;
  pedido: string;
  fornecedor: string;
  item: string;
  descricao: string;
  dataEntrega: string | null;
  quantidade: number;
  unidade: string;
  valorUnit: number;
  moeda: string;
  status: string;
}

interface Metrics {
  total: number;
  emb: number;
  mpg: number;
  pendentes: number;
}

interface SyncStatus {
  agente: { ativo: boolean; ultimoReporte: string | null };
  ultimoSync: { data: string; mensagem: string } | null;
  ultimoErro: { data: string; mensagem: string } | null;
  totalSyncs: number;
  totalPedidos: number;
  dataUltimaAtualizacao: string | null;
  historico: { data: string; mensagem: string; level: string }[];
}

interface HistoryItem {
  id: string;
  dataExecucao: string;
  totalPedidos: number;
  ignorados: number;
  arquivoGerado: string | null;
  status: string;
}

interface DashboardProps {
  onAutomationRun?: () => void;
}

interface SyncInfo {
  agente: { ativo: boolean; ultimoReporte: string | null };
  ultimoSync: { data: string; mensagem: string } | null;
  ultimoErro: { data: string; mensagem: string } | null;
  totalSyncs: number;
  totalPedidos: number;
  dataUltimaAtualizacao: string | null;
  historico: { data: string; mensagem: string; level: string }[];
}

const COLORS = {
  violet: '#667eea',
  teal: '#4ec9b0',
  green: '#48bb78',
  orange: '#f6ad55',
  purple: '#764ba2',
};

const metricCards = [
  { key: 'total', label: 'Total de Pedidos', icon: ShoppingCart, color: COLORS.violet, subtitle: 'no período' },
  { key: 'emb', label: 'Pedidos EMB', icon: PackageCheck, color: COLORS.teal, subtitle: 'embalagens' },
  { key: 'mpg', label: 'Pedidos MPG', icon: Truck, color: COLORS.green, subtitle: 'matéria-prima' },
  { key: 'pendentes', label: 'Pendentes', icon: Clock, color: COLORS.orange, subtitle: 'aguardando' },
];

export default function Dashboard({ onAutomationRun }: DashboardProps) {
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [metrics, setMetrics] = useState<Metrics>({ total: 0, emb: 0, mpg: 0, pendentes: 0 });
  const [evolucao, setEvolucao] = useState<{ semana: string; qtd: number }[]>([]);
  const [distribuicao, setDistribuicao] = useState<{ tipo: string; qtd: number }[]>([]);
  const [topFornecedores, setTopFornecedores] = useState<{ fornecedor: string; qtd: number }[]>([]);
  const [fornecedores, setFornecedores] = useState<string[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [automationLoading, setAutomationLoading] = useState(false);
  const [automationResult, setAutomationResult] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [syncStatus, setSyncStatus] = useState<any>(null);
  const [syncLocalInfo, setSyncLocalInfo] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncAutoInterval, setSyncAutoInterval] = useState<number>(5);
  const syncTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      toast.error('Envie um arquivo Excel (.xlsx ou .xls)');
      return;
    }
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/import', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.success) {
        toast.success(`${data.message} ${data.importados} pedidos | ${data.emb} EMB | ${data.mpg} MPG | ${data.fornecedores} fornecedores`);
        fetchOrders();
        fetchSync();
      } else {
        toast.error(data.error || 'Erro na importação');
      }
    } catch {
      toast.error('Erro ao importar planilha');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Filters
  const [periodo, setPeriodo] = useState('90d');
  const [tipoItem, setTipoItem] = useState('all');
  const [fornecedor, setFornecedor] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        periodo,
        item: tipoItem,
        fornecedor,
        status,
        search,
      });
      const res = await fetch(`/api/orders?${params}`);
      const data = await res.json();
      setOrders(data.orders || []);
      setMetrics(data.metrics || { total: 0, emb: 0, mpg: 0, pendentes: 0 });
      setEvolucao(data.evolucao || []);
      setDistribuicao(data.distribuicao || []);
      setTopFornecedores(data.topFornecedores || []);
      setFornecedores(data.fornecedores || []);
    } catch {
      toast.error('Erro ao carregar dados dos pedidos');
    } finally {
      setLoading(false);
    }
  }, [periodo, tipoItem, fornecedor, status, search]);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/automation');
      const data = await res.json();
      setHistory(data.history || []);
    } catch {
      // silent
    }
  }, []);

  const fetchSync = useCallback(async () => {
    try {
      const res = await fetch('/api/sync');
      const data = await res.json();
      setSyncStatus(data);
    } catch { /* silent */ }
  }, []);

  const fetchSyncLocal = useCallback(async () => {
    try {
      const res = await fetch('/api/sync/local');
      const data = await res.json();
      setSyncLocalInfo(data);
    } catch { /* silent */ }
  }, []);

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/sync/local', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        toast.success(`Sync: ${data.importados} novos | ${data.atualizados} atualizados | ${data.emb} EMB | ${data.mpg} MPG`);
        fetchOrders();
        fetchSync();
        fetchSyncLocal();
      } else if (data.cloud) {
        toast.error('Sync local so funciona rodando o app no seu PC, nao no Vercel.');
      } else {
        toast.error(data.error || 'Erro no sync');
      }
    } catch {
      toast.error('Erro ao sincronizar');
    } finally {
      setSyncing(false);
    }
  };

  // Auto-sync timer
  useEffect(() => {
    if (syncTimerRef.current) clearInterval(syncTimerRef.current);
    if (syncAutoInterval > 0) {
      syncTimerRef.current = setInterval(handleSyncNow, syncAutoInterval * 60 * 1000);
    }
    return () => { if (syncTimerRef.current) clearInterval(syncTimerRef.current); };
  }, [syncAutoInterval]);

  useEffect(() => {
    fetchOrders();
    fetchSync();
    fetchSyncLocal();
    const syncInterval = setInterval(fetchSync, 30000);
    return () => clearInterval(syncInterval);
  }, [fetchOrders, fetchSync, fetchSyncLocal]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleAutomation = async () => {
    setAutomationLoading(true);
    setAutomationResult('');
    try {
      const res = await fetch('/api/automation', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        toast.success(data.mensagem || `Automação concluída! ${data.total} pedidos processados.`);
        setAutomationResult(`${data.total} pedidos processados, ${data.ignorados} ignorados`);
        fetchOrders();
        fetchHistory();
        onAutomationRun?.();
      } else {
        toast.error(data.mensagem || 'Erro na automação');
      }
    } catch {
      toast.error('Erro ao executar automação');
    } finally {
      setAutomationLoading(false);
    }
  };

  const getStatusBadge = (s: string) => {
    switch (s?.toLowerCase()) {
      case 'entregue':
        return <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-100">Entregue</Badge>;
      case 'pendente':
        return <Badge className="bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-100">Pendente</Badge>;
      default:
        return <Badge className="bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-100">Sem Data</Badge>;
    }
  };

  const getItemStyle = (item: string) => {
    if (item?.toUpperCase() === 'EMB') return 'text-violet-600 font-semibold';
    if (item?.toUpperCase() === 'MPG') return 'text-emerald-600 font-semibold';
    return '';
  };

  const formatDate = (d: string | null) => {
    if (!d) return '—';
    try {
      return new Date(d).toLocaleDateString('pt-BR');
    } catch {
      return d;
    }
  };

  const displayedOrders = orders.slice(0, 100);

  return (
    <div className="space-y-6">
      {/* Sync Banner - Integração com planilha da rede */}
      <Card className="shadow-sm border-0 overflow-hidden">
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="relative">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${syncLocalInfo?.isLocal && syncLocalInfo?.folderExists ? 'bg-green-50' : 'bg-gray-100'}`}>
                  {syncLocalInfo?.isLocal && syncLocalInfo?.folderExists ? (
                    <Wifi className="w-5 h-5 text-green-600" />
                  ) : (
                    <WifiOff className="w-5 h-5 text-gray-400" />
                  )}
                </div>
                {(syncLocalInfo?.isLocal && syncLocalInfo?.folderExists) && (
                  <span className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-green-500 rounded-full border-2 border-white" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-semibold text-gray-900">Sincronizacao da Planilha</p>
                  <Badge className={syncLocalInfo?.isLocal && syncLocalInfo?.folderExists ? 'bg-green-100 text-green-700 border-green-200 hover:bg-green-100 text-[10px]' : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-100 text-[10px]'}>
                    {syncLocalInfo?.isLocal && syncLocalInfo?.folderExists ? 'Pasta Conectada' : syncLocalInfo?.isLocal ? 'Pasta Nao Encontrada' : 'Vercel (nuvem)'}
                  </Badge>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {syncLocalInfo?.isLocal && syncLocalInfo?.folderExists
                    ? `Arquivo: ${syncLocalInfo?.filePath?.split('\\').pop()} | ${syncLocalInfo?.totalPedidos} pedidos no banco`
                    : syncLocalInfo?.isLocal
                    ? `Pasta nao acessivel: ${syncLocalInfo?.networkPath}`
                    : 'No Vercel o sync nao acessa pasta local. Para sync automatico, rode o app no seu PC.'
                  }
                </p>
                {syncLocalInfo?.lastSync && (
                  <p className="text-[11px] text-green-600 mt-0.5">
                    Ultimo sync: {new Date(syncLocalInfo.lastSync.data).toLocaleString('pt-BR')}
                  </p>
                )}
                {syncLocalInfo?.lastError && (
                  <p className="text-[11px] text-red-500 mt-0.5">
                    Ultimo erro: {new Date(syncLocalInfo.lastError.data).toLocaleString('pt-BR')} - {syncLocalInfo.lastError.mensagem.replace('SYNC: ERRO - ', '')}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] text-gray-500">Auto:</label>
                <select
                  className="h-7 text-xs border border-gray-200 rounded px-2 bg-white"
                  value={syncAutoInterval}
                  onChange={(e) => setSyncAutoInterval(Number(e.target.value))}
                >
                  <option value={0}>Desligado</option>
                  <option value={1}>1 min</option>
                  <option value={2}>2 min</option>
                  <option value={5}>5 min</option>
                  <option value={10}>10 min</option>
                  <option value={30}>30 min</option>
                </select>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs"
                onClick={() => { fetchSyncLocal(); fetchSync(); fetchOrders(); }}
              >
                <RefreshCcw className="w-3.5 h-3.5" />
              </Button>
              <Button
                onClick={handleSyncNow}
                disabled={syncing}
                className="h-8 gap-1.5 text-xs text-white font-semibold"
                style={{ background: 'linear-gradient(135deg, #48bb78 0%, #38a169 100%)' }}
              >
                {syncing ? (
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                {syncing ? 'Sincronizando...' : 'Sync Agora'}
              </Button>
            </div>
          </div>
          {syncStatus?.historico && syncStatus.historico.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {syncStatus.historico.slice(0, 5).map((h: any, i: number) => (
                <span key={i} className={`text-[10px] px-2 py-0.5 rounded-full ${h.level === 'ERROR' ? 'bg-red-50 text-red-500' : 'bg-green-50 text-green-600'}`}>
                  {new Date(h.data).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} — {h.mensagem.length > 55 ? h.mensagem.substring(0, 55) + '...' : h.mensagem}
                </span>
              ))}
            </div>
          )}
        </CardContent>
        <div className={`h-0.5 ${syncLocalInfo?.isLocal && syncLocalInfo?.folderExists ? 'bg-green-500' : 'bg-gray-200'}`} />
      </Card>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {metricCards.map((mc, i) => (
          <motion.div
            key={mc.key}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            <Card className="shadow-sm hover:shadow-md transition-shadow border-0 overflow-hidden">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${mc.color}15` }}
                  >
                    <mc.icon className="w-5 h-5" style={{ color: mc.color }} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-gray-500 font-medium truncate">{mc.label}</p>
                    {loading ? (
                      <Skeleton className="h-7 w-16 mt-1" />
                    ) : (
                      <p className="text-2xl font-bold text-gray-900 tabular-nums">
                        {metrics[mc.key as keyof Metrics].toLocaleString('pt-BR')}
                      </p>
                    )}
                    <p className="text-[11px] text-gray-400 mt-0.5">{mc.subtitle}</p>
                  </div>
                </div>
              </CardContent>
              <div className="h-1" style={{ backgroundColor: mc.color }} />
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Filter Bar */}
      <Card className="shadow-sm border-0">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div className="w-full sm:w-auto">
              <label className="text-xs font-medium text-gray-500 mb-1 block">Período</label>
              <Select value={periodo} onValueChange={setPeriodo}>
                <SelectTrigger className="w-full sm:w-[160px]" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7d">Última Semana</SelectItem>
                  <SelectItem value="30d">Último Mês</SelectItem>
                  <SelectItem value="90d">Último Trimestre</SelectItem>
                  <SelectItem value="365d">Último Ano</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-auto">
              <label className="text-xs font-medium text-gray-500 mb-1 block">Tipo</label>
              <Select value={tipoItem} onValueChange={setTipoItem}>
                <SelectTrigger className="w-full sm:w-[120px]" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="EMB">EMB</SelectItem>
                  <SelectItem value="MPG">MPG</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-auto">
              <label className="text-xs font-medium text-gray-500 mb-1 block">Fornecedor</label>
              <Select value={fornecedor} onValueChange={setFornecedor}>
                <SelectTrigger className="w-full sm:w-[180px]" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {fornecedores.map((f) => (
                    <SelectItem key={f} value={f}>{f}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-auto">
              <label className="text-xs font-medium text-gray-500 mb-1 block">Status</label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-full sm:w-[130px]" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="Entregue">Entregue</SelectItem>
                  <SelectItem value="Pendente">Pendente</SelectItem>
                  <SelectItem value="Sem Data">Sem Data</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex-1 min-w-[200px]">
              <label className="text-xs font-medium text-gray-500 mb-1 block">Buscar</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <Input
                  placeholder="Buscar pedido, fornecedor..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 pl-8 text-sm"
                />
              </div>
            </div>

            <Button
              onClick={fetchOrders}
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

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          onChange={handleImport}
          className="hidden"
        />
        <Button
          onClick={() => fileInputRef.current?.click()}
          disabled={importing}
          className="gap-2 text-white font-semibold shadow-md hover:shadow-lg transition-all"
          style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}
        >
          {importing ? (
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Upload className="w-4 h-4" />
          )}
          {importing ? 'Importando...' : 'Importar Planilha'}
        </Button>

        <Button
          onClick={handleAutomation}
          disabled={automationLoading}
          className="gap-2 text-white font-semibold shadow-md hover:shadow-lg transition-all"
          style={{ backgroundColor: '#48bb78' }}
        >
          {automationLoading ? (
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Play className="w-4 h-4" />
          )}
          Executar Automação
        </Button>
        {automationResult && (
          <motion.span
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="text-sm text-gray-500"
          >
            ✓ {automationResult}
          </motion.span>
        )}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Pedidos por Semana */}
        <Card className="lg:col-span-2 shadow-sm border-0">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold text-gray-700 flex items-center gap-2">
              <BarChart3 className="w-4 h-4" style={{ color: COLORS.violet }} />
              Pedidos por Semana
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {loading ? (
              <Skeleton className="h-[220px] w-full" />
            ) : evolucao.length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-gray-400 text-sm">
                Nenhum dado disponível
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={evolucao} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="semana"
                    tick={{ fontSize: 11, fill: '#9ca3af' }}
                    tickFormatter={(v) => {
                      try {
                        return new Date(v).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                      } catch {
                        return v;
                      }
                    }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e5e7eb',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                      fontSize: '12px',
                    }}
                    labelFormatter={(v) => {
                      try {
                        return `Semana: ${new Date(v).toLocaleDateString('pt-BR')}`;
                      } catch {
                        return v;
                      }
                    }}
                    formatter={(value: number) => [`${value} pedidos`, 'Quantidade']}
                  />
                  <Bar dataKey="qtd" fill={COLORS.violet} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Distribuição EMB vs MPG */}
        <Card className="shadow-sm border-0">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold text-gray-700 flex items-center gap-2">
              <PieChartIcon className="w-4 h-4" style={{ color: COLORS.teal }} />
              Distribuição
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {loading ? (
              <Skeleton className="h-[220px] w-full" />
            ) : distribuicao.length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-gray-400 text-sm">
                Nenhum dado disponível
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={distribuicao}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                    dataKey="qtd"
                    nameKey="tipo"
                  >
                    <Cell fill={COLORS.violet} />
                    <Cell fill={COLORS.teal} />
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e5e7eb',
                      fontSize: '12px',
                    }}
                    formatter={(value: number) => [`${value} pedidos`]}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
            {distribuicao.length > 0 && (
              <div className="flex justify-center gap-4 -mt-2">
                {distribuicao.map((d) => (
                  <div key={d.tipo} className="flex items-center gap-1.5 text-xs text-gray-500">
                    <div
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: d.tipo === 'EMB' ? COLORS.violet : COLORS.teal }}
                    />
                    {d.tipo}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top 10 Fornecedores */}
        <Card className="shadow-sm border-0">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold text-gray-700 flex items-center gap-2">
              <FileBarChart className="w-4 h-4" style={{ color: COLORS.purple }} />
              Top 10 Fornecedores
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {loading ? (
              <Skeleton className="h-[300px] w-full" />
            ) : topFornecedores.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-gray-400 text-sm">
                Nenhum dado disponível
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart
                  data={topFornecedores}
                  layout="vertical"
                  margin={{ top: 0, right: 30, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#9ca3af' }} />
                  <YAxis
                    type="category"
                    dataKey="fornecedor"
                    tick={{ fontSize: 10, fill: '#6b7280' }}
                    width={140}
                    tickFormatter={(v) => (v.length > 20 ? v.substring(0, 20) + '...' : v)}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e5e7eb',
                      fontSize: '12px',
                    }}
                    formatter={(value: number) => [`${value} pedidos`, 'Quantidade']}
                  />
                  <Bar
                    dataKey="qtd"
                    radius={[0, 4, 4, 0]}
                    fill={COLORS.purple}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Placeholder Card */}
        <Card className="shadow-sm border-0">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold text-gray-700 flex items-center gap-2">
              <TrendingUp className="w-4 h-4" style={{ color: COLORS.orange }} />
              Resumo Rápido
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="h-[300px] flex flex-col justify-center items-center gap-4 p-4">
              <div className="w-16 h-16 rounded-full flex items-center justify-center" style={{ backgroundColor: `${COLORS.orange}15` }}>
                <TrendingUp className="w-8 h-8" style={{ color: COLORS.orange }} />
              </div>
              {loading ? (
                <div className="space-y-2 w-full">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              ) : (
                <div className="text-center space-y-2">
                  <p className="text-3xl font-bold text-gray-900">{metrics.total}</p>
                  <p className="text-sm text-gray-500">pedidos no período selecionado</p>
                  <div className="flex gap-4 mt-3">
                    <div className="text-center">
                      <p className="text-lg font-bold" style={{ color: COLORS.teal }}>{metrics.emb}</p>
                      <p className="text-[11px] text-gray-400">EMB</p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-bold" style={{ color: COLORS.green }}>{metrics.mpg}</p>
                      <p className="text-[11px] text-gray-400">MPG</p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-bold" style={{ color: COLORS.orange }}>{metrics.pendentes}</p>
                      <p className="text-[11px] text-gray-400">Pendentes</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Orders Table */}
      <Card className="shadow-sm border-0">
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="text-sm font-semibold text-gray-700">
            Pedidos
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto custom-scrollbar">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50/80 hover:bg-gray-50/80">
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Pedido</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Fornecedor</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Item</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9 hidden md:table-cell">Descrição</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Dt Entrega</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: 8 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                      <TableCell className="hidden md:table-cell"><Skeleton className="h-4 w-36" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                    </TableRow>
                  ))
                ) : displayedOrders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-gray-400 text-sm">
                      Nenhum pedido encontrado
                    </TableCell>
                  </TableRow>
                ) : (
                  displayedOrders.map((order) => (
                    <TableRow key={order.id} className="hover:bg-gray-50/50">
                      <TableCell className="text-sm font-medium text-gray-900">{order.pedido}</TableCell>
                      <TableCell className="text-sm text-gray-600 max-w-[150px] truncate">{order.fornecedor}</TableCell>
                      <TableCell className={`text-sm ${getItemStyle(order.item)}`}>{order.item}</TableCell>
                      <TableCell className="text-sm text-gray-500 max-w-[200px] truncate hidden md:table-cell">{order.descricao}</TableCell>
                      <TableCell className="text-sm text-gray-600">{formatDate(order.dataEntrega)}</TableCell>
                      <TableCell>{getStatusBadge(order.status)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="px-4 py-2.5 border-t border-gray-100">
            <p className="text-xs text-gray-400">
              Mostrando {displayedOrders.length} de {orders.length} pedidos
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Execution History */}
      <Card className="shadow-sm border-0">
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="text-sm font-semibold text-gray-700">
            Histórico de Execuções
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-64 overflow-y-auto custom-scrollbar">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50/80 hover:bg-gray-50/80">
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Data/Hora</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Pedidos</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Ignorados</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9 hidden sm:table-cell">Arquivo</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-6 text-gray-400 text-sm">
                      Nenhuma execução registrada
                    </TableCell>
                  </TableRow>
                ) : (
                  history.map((h) => (
                    <TableRow key={h.id} className="hover:bg-gray-50/50">
                      <TableCell className="text-sm text-gray-600">
                        {new Date(h.dataExecucao).toLocaleString('pt-BR')}
                      </TableCell>
                      <TableCell className="text-sm font-medium text-gray-900">{h.totalPedidos}</TableCell>
                      <TableCell className="text-sm text-gray-600">{h.ignorados}</TableCell>
                      <TableCell className="text-sm text-gray-500 hidden sm:table-cell truncate max-w-[200px]">
                        {h.arquivoGerado || '—'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={
                            h.status === 'sucesso'
                              ? 'bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-red-100 text-red-700 border-red-200 hover:bg-red-100'
                          }
                        >
                          {h.status || 'desconhecido'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
