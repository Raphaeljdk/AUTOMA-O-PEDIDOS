# PROMPT COMPLETO - APLICAÇÃO DASH COM TODAS AS FUNCIONALIDADES

Preciso desenvolver uma aplicação web completa utilizando Python com Dash (Plotly Dash) para automatizar o processo de filtragem e envio de pedidos de compras. A aplicação deve ser profissional, com todas as funcionalidades para apresentar à diretoria da empresa. Seguem os requisitos completos:

---

## 1. TECNOLOGIAS E ESTRUTURA

**Backend:**
- Python 3.9+
- Dash (Plotly Dash) com Flask
- Dash Bootstrap Components para UI moderna
- Pandas para manipulação de dados
- SQLite ou PostgreSQL para banco de dados

**Frontend:**
- HTML5 + CSS3 (customizado)
- Bootstrap 5
- JavaScript para interatividade
- Socket.IO para notificações em tempo real

**Estrutura do Projeto:**

```
automacao_pedidos/
├── app.py                  # Aplicação principal
├── config.json             # Arquivo de configuração
├── requirements.txt        # Dependências
├── Dockerfile              # Configuração Docker
├── docker-compose.yml      # Orquestração Docker
├── .env                    # Variáveis de ambiente
├── users.json              # Usuários do sistema
├── database/
│   └── pedidos.db          # Banco de dados SQLite
├── components/
│   ├── __init__.py
│   ├── auth.py             # Autenticação
│   ├── dashboard.py        # Dashboard e gráficos
│   ├── logs.py             # Sistema de logs
│   ├── notifications.py    # Notificações WebSocket
│   └── reports.py          # Relatórios PDF
├── scripts/
│   ├── __init__.py
│   ├── automacao.py        # Lógica de automação
│   └── utils.py            # Utilitários
├── assets/
│   ├── style.css           # Estilos customizados
│   ├── dashboard.css       # Estilos do dashboard
│   ├── logo.png            # Logo da empresa
│   └── favicon.ico
├── templates/
│   ├── login.html          # Página de login
│   └── email_template.html # Template de e-mail
└── logs/
    └── aplicacao.log       # Logs da aplicação
```

---

## 2. ARQUIVO DE CONFIGURAÇÃO (config.json)

```json
{
    "CAMINHO_BASE": "\\\\192.168.202.21\\CaminhosSAP\\SBO_SHARE\\Integração Arquivos\\Suprimentos",
    "NOME_ARQUIVO": "PEDIDOS DE COMPRAS GERAL",
    "EXTENSOES": [".xlsx", ".xls"],
    "PASTA_SAIDA": "arquivos excel filtrado",
    "COLUNAS": {
        "pedido": "Nº do Pedido",
        "fornecedor": "Fornecedor",
        "item": "Item",
        "descricao": "Dscription",
        "data_entrega": "Dt Entrega"
    },
    "ITENS_FILTRO": ["EMB", "MPG"],
    "DESTINATARIOS": [
        "pablo.granado@polyexcel.com.br",
        "flavia.sampaio@polyexcel.com.br",
        "ricardo.chagas@polyexcel.com.br"
    ],
    "EMAIL_REMETENTE": "victor.paixao@polyexcel.com.br",
    "FORMATO_DATA": "%d/%m/%Y",
    "DIA_EXECUCAO": 4,
    "SECRET_KEY": "sua-chave-secreta-aqui",
    "SOCKETIO_PORT": 5001,
    "HOST": "0.0.0.0",
    "PORT": 8050,
    "DEBUG": false,
    "TIMEZONE": "America/Sao_Paulo",
    "MAX_HISTORICO": 100,
    "TEMPO_EXPIRACAO_SESSAO": 480
}
```

---

## 3. AUTENTICAÇÃO DE USUÁRIOS (LOGIN)

**Requisitos:**

- Sistema de login completo com Flask-Login
- Três níveis de acesso:
  - **Admin**: Acesso total (executar, configurar, gerenciar usuários)
  - **Gerente**: Pode executar e visualizar relatórios
  - **Usuário**: Apenas visualização de relatórios
- Criptografia de senhas com bcrypt
- Sessão com timeout (8 horas)
- Tela de login com logo da empresa
- Opção "Lembrar-me" com cookie persistente
- Log de acessos (quem, quando, IP)

**Tela de Login:**

```
+------------------------------------------+
|  [Logo da Empresa]                        |
|                                            |
|  Acesso ao Sistema                        |
|                                            |
|  Usuário: [____________]                  |
|  Senha:  [____________]                    |
|  [x] Lembrar-me                           |
|                                            |
|  [ Entrar ]  [ Esqueci a senha ]          |
|                                            |
|  Último acesso: 31/07/2026 09:30          |
+------------------------------------------+
```

**Código Base para Autenticação:**

```python
# components/auth.py
import os
import json
import bcrypt
import logging
from datetime import datetime
from flask import Blueprint, render_template, request, redirect, url_for, flash, session
from flask_login import login_user, logout_user, login_required, current_user

auth_bp = Blueprint('auth', __name__, url_prefix='/auth')

class UserManager:
    def __init__(self, users_file='users.json'):
        self.users_file = users_file
        self.users = self.load_users()

    def load_users(self):
        if os.path.exists(self.users_file):
            with open(self.users_file, 'r', encoding='utf-8') as f:
                return json.load(f)
        return self.create_default_users()

    def create_default_users(self):
        default_users = {
            'admin': {
                'id': 1,
                'username': 'admin',
                'password': bcrypt.hashpw('Admin@123'.encode('utf-8'), bcrypt.gensalt()).decode('utf-8'),
                'role': 'admin',
                'nome': 'Administrador',
                'email': 'admin@polyexcel.com.br',
                'ativo': True
            },
            'victor': {
                'id': 2,
                'username': 'victor.paixao',
                'password': bcrypt.hashpw('Victor@2026'.encode('utf-8'), bcrypt.gensalt()).decode('utf-8'),
                'role': 'gerente',
                'nome': 'Victor Paixão',
                'email': 'victor.paixao@polyexcel.com.br',
                'ativo': True
            }
        }
        with open(self.users_file, 'w', encoding='utf-8') as f:
            json.dump(default_users, f, indent=2, ensure_ascii=False)
        return default_users

    def authenticate(self, username, password):
        user = self.users.get(username)
        if user and user['ativo']:
            if bcrypt.checkpw(password.encode('utf-8'), user['password'].encode('utf-8')):
                return user
        return None

    def create_user(self, username, password, role='user', nome='', email=''):
        if username in self.users:
            return False
        self.users[username] = {
            'id': max([u['id'] for u in self.users.values()] + [0]) + 1,
            'username': username,
            'password': bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8'),
            'role': role,
            'nome': nome,
            'email': email,
            'ativo': True
        }
        self.save_users()
        return True

    def save_users(self):
        with open(self.users_file, 'w', encoding='utf-8') as f:
            json.dump(self.users, f, indent=2, ensure_ascii=False)


@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')
        remember = request.form.get('remember', False)

        user_manager = UserManager()
        user = user_manager.authenticate(username, password)

        if user:
            from app import User
            login_user(User(user), remember=remember)
            session['user_name'] = user['nome']
            session['user_role'] = user['role']

            # Registrar log de acesso
            logging.info(f"Usuário {username} acessou o sistema em {datetime.now()}")

            return redirect(url_for('dashboard'))
        else:
            flash('Usuário ou senha inválidos!', 'danger')

    return render_template('login.html')


@auth_bp.route('/logout')
@login_required
def logout():
    username = current_user.username
    logout_user()
    session.clear()
    logging.info(f"Usuário {username} saiu do sistema em {datetime.now()}")
    flash('Você foi desconectado com sucesso!', 'info')
    return redirect(url_for('auth.login'))


@auth_bp.route('/change-password', methods=['POST'])
@login_required
def change_password():
    old_password = request.form.get('old_password')
    new_password = request.form.get('new_password')
    confirm_password = request.form.get('confirm_password')

    if new_password != confirm_password:
        flash('As senhas não coincidem!', 'danger')
        return redirect(url_for('dashboard'))

    user_manager = UserManager()
    user = user_manager.users.get(current_user.username)

    if not bcrypt.checkpw(old_password.encode('utf-8'), user['password'].encode('utf-8')):
        flash('Senha atual incorreta!', 'danger')
        return redirect(url_for('dashboard'))

    user['password'] = bcrypt.hashpw(new_password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    user_manager.save_users()
    flash('Senha alterada com sucesso!', 'success')
    return redirect(url_for('dashboard'))
```

---

## 4. DASHBOARD COM GRÁFICOS DE PEDIDOS

**Requisitos:**

- Dashboard completo com gráficos interativos (Plotly)
- Cards com métricas principais
- Gráficos:
  - **Evolução Semanal**: Pedidos por semana (últimos 3 meses)
  - **Distribuição por Item**: Pizza com EMB vs MPG
  - **Top Fornecedores**: Barras dos 10 maiores fornecedores
  - **Status de Entrega**: Calendário de entregas
  - **Previsão de Entregas**: Próximas semanas
- Filtros:
  - Período (última semana, mês, trimestre, ano)
  - Tipo de Item (EMB, MPG, todos)
  - Fornecedor
  - Status
- Exportação de gráficos (PNG, SVG)
- Atualização automática a cada 5 minutos

**Layout do Dashboard:**

```
+----------------------------------------------------------+
| DASHBOARD DE PEDIDOS DE COMPRAS                          |
|                                                           |
| +-----------+ +-----------+ +-----------+ +-----------+  |
| | Total     | | EMB       | | MPG       | | Pend.     |  |
| | 1.500     | | 980       | | 520       | | 45        |  |
| +-----------+ +-----------+ +-----------+ +-----------+  |
|                                                           |
| Filtros: [Período] [Item] [Fornecedor] [Atualizar]      |
|                                                           |
| +---------------------------+ +--------------------------+ |
| | Evolução Semanal          | | Distribuição             | |
| | [GRÁFICO DE LINHAS]       | | [GRÁFICO DE PIZZA]       | |
| +---------------------------+ +--------------------------+ |
|                                                           |
| +---------------------------+ +--------------------------+ |
| | Top Fornecedores          | | Calendário Entrega       | |
| | [GRÁFICO DE BARRAS]       | | [CALENDÁRIO HEATMAP]     | |
| +---------------------------+ +--------------------------+ |
|                                                           |
| +------------------------------------------------------+ |
| | Últimos Pedidos Filtrados                             | |
| | Tabela com paginação e busca                          | |
| +------------------------------------------------------+ |
+----------------------------------------------------------+
```

**Código Base para Dashboard:**

```python
# components/dashboard.py
import os
import dash
from dash import dcc, html, Input, Output, State
import dash_bootstrap_components as dbc
import plotly.express as px
import plotly.graph_objects as go
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import logging

# Carregar configuração
with open('config.json', 'r', encoding='utf-8') as f:
    _config = json.load(f)
    CAMINHO_BASE = _config['CAMINHO_BASE']
    PASTA_SAIDA = _config['PASTA_SAIDA']


def create_dashboard_layout():
    return html.Div([
        # Cards de Métricas
        dbc.Row([
            dbc.Col([
                dbc.Card([
                    dbc.CardBody([
                        html.H6("Total de Pedidos", className="card-subtitle text-muted"),
                        html.H2(id="total-pedidos", children="0", className="card-title"),
                        html.Small("Última atualização: agora", className="text-muted")
                    ])
                ], className="metric-card")
            ], width=3),
            dbc.Col([
                dbc.Card([
                    dbc.CardBody([
                        html.H6("Pedidos EMB", className="card-subtitle text-muted"),
                        html.H2(id="total-emb", children="0", className="card-title text-primary"),
                        html.Small("Filtrados por EMB", className="text-muted")
                    ])
                ], className="metric-card")
            ], width=3),
            dbc.Col([
                dbc.Card([
                    dbc.CardBody([
                        html.H6("Pedidos MPG", className="card-subtitle text-muted"),
                        html.H2(id="total-mpg", children="0", className="card-title text-success"),
                        html.Small("Filtrados por MPG", className="text-muted")
                    ])
                ], className="metric-card")
            ], width=3),
            dbc.Col([
                dbc.Card([
                    dbc.CardBody([
                        html.H6("Pendentes", className="card-subtitle text-muted"),
                        html.H2(id="total-pendentes", children="0", className="card-title text-warning"),
                        html.Small("Entregas pendentes", className="text-muted")
                    ])
                ], className="metric-card")
            ], width=3)
        ], className="mb-4"),

        # Filtros
        dbc.Row([
            dbc.Col([
                dbc.Card([
                    dbc.CardBody([
                        dbc.Row([
                            dbc.Col([
                                html.Label("Período"),
                                dcc.Dropdown(
                                    id="filter-periodo",
                                    options=[
                                        {"label": "Última Semana", "value": "7d"},
                                        {"label": "Último Mês", "value": "30d"},
                                        {"label": "Último Trimestre", "value": "90d"},
                                        {"label": "Último Ano", "value": "365d"},
                                        {"label": "Personalizado", "value": "custom"}
                                    ],
                                    value="30d"
                                )
                            ], width=3),
                            dbc.Col([
                                html.Label("Tipo de Item"),
                                dcc.Dropdown(
                                    id="filter-item",
                                    options=[
                                        {"label": "Todos", "value": "all"},
                                        {"label": "EMB", "value": "EMB"},
                                        {"label": "MPG", "value": "MPG"}
                                    ],
                                    value="all"
                                )
                            ], width=3),
                            dbc.Col([
                                html.Label("Fornecedor"),
                                dcc.Dropdown(
                                    id="filter-fornecedor",
                                    options=[],
                                    placeholder="Selecione um fornecedor..."
                                )
                            ], width=3),
                            dbc.Col([
                                html.Label("Status"),
                                dcc.Dropdown(
                                    id="filter-status",
                                    options=[
                                        {"label": "Todos", "value": "all"},
                                        {"label": "Entregue", "value": "entregue"},
                                        {"label": "Pendente", "value": "pendente"},
                                        {"label": "Atrasado", "value": "atrasado"}
                                    ],
                                    value="all"
                                )
                            ], width=3)
                        ]),
                        html.Div([
                            dcc.DatePickerRange(
                                id="date-picker-range",
                                start_date=datetime.now() - timedelta(days=30),
                                end_date=datetime.now(),
                                display_format="DD/MM/YYYY",
                                style={"display": "none"}
                            )
                        ], id="date-picker-container")
                    ])
                ], className="mb-4")
            ])
        ]),

        # Gráficos
        dbc.Row([
            dbc.Col([
                dbc.Card([
                    dbc.CardHeader([
                        html.H5("Evolução Semanal de Pedidos"),
                        html.Button("Baixar", className="btn btn-sm btn-outline-primary float-end")
                    ]),
                    dbc.CardBody([
                        dcc.Graph(id="graph-evolucao")
                    ])
                ], className="mb-4")
            ], width=8),
            dbc.Col([
                dbc.Card([
                    dbc.CardHeader([
                        html.H5("Distribuição por Item")
                    ]),
                    dbc.CardBody([
                        dcc.Graph(id="graph-distribuicao")
                    ])
                ], className="mb-4")
            ], width=4)
        ]),

        dbc.Row([
            dbc.Col([
                dbc.Card([
                    dbc.CardHeader([
                        html.H5("Top 10 Fornecedores")
                    ]),
                    dbc.CardBody([
                        dcc.Graph(id="graph-fornecedores")
                    ])
                ], className="mb-4")
            ], width=6),
            dbc.Col([
                dbc.Card([
                    dbc.CardHeader([
                        html.H5("Calendário de Entregas")
                    ]),
                    dbc.CardBody([
                        dcc.Graph(id="graph-calendario")
                    ])
                ], className="mb-4")
            ], width=6)
        ]),

        # Tabela de Pedidos
        dbc.Row([
            dbc.Col([
                dbc.Card([
                    dbc.CardHeader([
                        html.H5("Últimos Pedidos Filtrados"),
                        html.Div([
                            dbc.Input(
                                id="search-pedidos",
                                placeholder="Buscar pedido...",
                                type="text",
                                className="form-control-sm"
                            )
                        ], style={"width": "300px"})
                    ]),
                    dbc.CardBody([
                        html.Div(id="tabela-pedidos")
                    ])
                ])
            ])
        ]),

        # Interval para atualização automática
        dcc.Interval(
            id="interval-dashboard",
            interval=300000,  # 5 minutos
            n_intervals=0
        )
    ])


# Callbacks do Dashboard
def register_dashboard_callbacks(app):

    @app.callback(
        [
            Output("total-pedidos", "children"),
            Output("total-emb", "children"),
            Output("total-mpg", "children"),
            Output("total-pendentes", "children"),
            Output("graph-evolucao", "figure"),
            Output("graph-distribuicao", "figure"),
            Output("graph-fornecedores", "figure"),
            Output("graph-calendario", "figure"),
            Output("filter-fornecedor", "options")
        ],
        [
            Input("filter-periodo", "value"),
            Input("filter-item", "value"),
            Input("filter-fornecedor", "value"),
            Input("filter-status", "value"),
            Input("date-picker-range", "start_date"),
            Input("date-picker-range", "end_date"),
            Input("interval-dashboard", "n_intervals")
        ]
    )
    def update_dashboard(periodo, item_filter, fornecedor_filter, status_filter, start_date, end_date, n):
        try:
            # Carregar dados
            df = carregar_dados_pedidos()

            if df is None or df.empty:
                return criar_dashboard_vazio()

            # Aplicar filtros
            df_filtrado = aplicar_filtros(df, periodo, item_filter, fornecedor_filter,
                                         status_filter, start_date, end_date)

            # Calcular métricas
            total = len(df_filtrado)
            total_emb = len(df_filtrado[df_filtrado['Item'].str.upper() == 'EMB'])
            total_mpg = len(df_filtrado[df_filtrado['Item'].str.upper() == 'MPG'])
            total_pendentes = len(df_filtrado[df_filtrado['Status'] == 'Pendente'])

            # Criar gráficos
            fig_evolucao = criar_grafico_evolucao(df_filtrado)
            fig_distribuicao = criar_grafico_distribuicao(df_filtrado)
            fig_fornecedores = criar_grafico_fornecedores(df_filtrado)
            fig_calendario = criar_grafico_calendario(df_filtrado)

            # Opções de fornecedores
            fornecedores = [{"label": f, "value": f} for f in df['Fornecedor'].unique()]
            fornecedores.insert(0, {"label": "Todos", "value": "all"})

            return total, total_emb, total_mpg, total_pendentes, fig_evolucao, fig_distribuicao, fig_fornecedores, fig_calendario, fornecedores

        except Exception as e:
            logging.error(f"Erro ao atualizar dashboard: {str(e)}")
            return criar_dashboard_vazio()


def criar_grafico_evolucao(df):
    if df.empty:
        return go.Figure()

    df_agrupado = df.groupby(df['Dt Entrega'].dt.to_period('W')).agg({
        'Nº do Pedido': 'count'
    }).reset_index()
    df_agrupado.columns = ['Semana', 'Quantidade']
    df_agrupado['Semana'] = df_agrupado['Semana'].astype(str)

    fig = px.line(
        df_agrupado,
        x='Semana',
        y='Quantidade',
        title='Evolução Semanal de Pedidos',
        markers=True
    )
    fig.update_layout(
        template='plotly_white',
        xaxis_title='Semana',
        yaxis_title='Quantidade de Pedidos'
    )
    return fig


def criar_grafico_distribuicao(df):
    if df.empty:
        return go.Figure()

    df_item = df['Item'].str.upper().value_counts().reset_index()
    df_item.columns = ['Item', 'Quantidade']

    fig = px.pie(
        df_item,
        values='Quantidade',
        names='Item',
        title='Distribuição por Tipo de Item',
        color_discrete_sequence=px.colors.qualitative.Set3
    )
    fig.update_traces(textposition='inside', textinfo='percent+label')
    return fig


def criar_grafico_fornecedores(df):
    if df.empty:
        return go.Figure()

    df_forn = df['Fornecedor'].value_counts().head(10).reset_index()
    df_forn.columns = ['Fornecedor', 'Quantidade']

    fig = px.bar(
        df_forn,
        x='Quantidade',
        y='Fornecedor',
        title='Top 10 Fornecedores',
        orientation='h',
        color='Quantidade',
        color_continuous_scale='Blues'
    )
    fig.update_layout(
        template='plotly_white',
        xaxis_title='Quantidade de Pedidos',
        yaxis_title='Fornecedor'
    )
    return fig


def criar_grafico_calendario(df):
    if df.empty:
        return go.Figure()

    # Criar matriz de calor para calendário
    df_cal = df.groupby([df['Dt Entrega'].dt.dayofweek, df['Dt Entrega'].dt.week]).size().reset_index()
    df_cal.columns = ['DiaSemana', 'Semana', 'Quantidade']

    fig = px.density_heatmap(
        df_cal,
        x='Semana',
        y='DiaSemana',
        z='Quantidade',
        title='Calendário de Entregas',
        color_continuous_scale='Viridis',
        labels={'DiaSemana': 'Dia da Semana', 'Semana': 'Semana', 'Quantidade': 'Quantidade'}
    )
    return fig


def criar_dashboard_vazio():
    fig_vazia = go.Figure()
    fig_vazia.add_annotation(
        text="Sem dados para exibir",
        x=0.5, y=0.5,
        showarrow=False,
        font=dict(size=20, color="gray")
    )
    return 0, 0, 0, 0, fig_vazia, fig_vazia, fig_vazia, fig_vazia, []


def carregar_dados_pedidos():
    """Carrega os dados do arquivo Excel mais recente"""
    try:
        # Buscar arquivo mais recente na pasta filtrada
        pasta_filtro = os.path.join(CAMINHO_BASE, PASTA_SAIDA)
        if not os.path.exists(pasta_filtro):
            return pd.DataFrame()

        arquivos = [f for f in os.listdir(pasta_filtro) if f.endswith('.xlsx')]
        if not arquivos:
            return pd.DataFrame()

        # Pegar o arquivo mais recente
        arquivos.sort(key=lambda x: os.path.getmtime(os.path.join(pasta_filtro, x)), reverse=True)
        arquivo = os.path.join(pasta_filtro, arquivos[0])

        df = pd.read_excel(arquivo, engine='openpyxl')

        # Converter data
        df['Dt Entrega'] = pd.to_datetime(df['Dt Entrega'], format='%d/%m/%Y', errors='coerce')

        # Adicionar coluna de status
        df['Status'] = df['Dt Entrega'].apply(
            lambda x: 'Atrasado' if x and x < datetime.now() else 'Pendente'
        )

        return df
    except Exception as e:
        logging.error(f"Erro ao carregar dados: {str(e)}")
        return pd.DataFrame()


def aplicar_filtros(df, periodo, item_filter, fornecedor_filter, status_filter, start_date, end_date):
    df_filtrado = df.copy()

    if df_filtrado.empty:
        return df_filtrado

    # Filtrar por data
    if periodo == 'custom' and start_date and end_date:
        df_filtrado = df_filtrado[
            (df_filtrado['Dt Entrega'] >= pd.to_datetime(start_date)) &
            (df_filtrado['Dt Entrega'] <= pd.to_datetime(end_date))
        ]
    elif periodo:
        dias = int(periodo.replace('d', ''))
        data_corte = datetime.now() - timedelta(days=dias)
        df_filtrado = df_filtrado[df_filtrado['Dt Entrega'] >= data_corte]

    # Filtrar por item
    if item_filter and item_filter != 'all':
        df_filtrado = df_filtrado[df_filtrado['Item'].str.upper() == item_filter.upper()]

    # Filtrar por fornecedor
    if fornecedor_filter and fornecedor_filter != 'all':
        df_filtrado = df_filtrado[df_filtrado['Fornecedor'] == fornecedor_filter]

    # Filtrar por status
    if status_filter and status_filter != 'all':
        df_filtrado = df_filtrado[df_filtrado['Status'] == status_filter]

    return df_filtrado
```

---

## 5. EXPORTAÇÃO PARA PDF DO RELATÓRIO

**Requisitos:**

- Gerar relatório PDF profissional
- Incluir:
  - Cabeçalho com logo e dados da empresa
  - Resumo executivo com métricas
  - Gráficos convertidos para imagens
  - Lista detalhada de pedidos
  - Rodapé com data de geração
- Opções de exportação:
  - Relatório Completo
  - Resumo Executivo
  - Apenas Lista de Pedidos
- Agendamento de relatórios
- Envio automático por e-mail

**Código Base para PDF:**

```python
# components/reports.py
import os
import json
import pdfkit
from jinja2 import Template
import plotly.io as pio
import base64
from datetime import datetime
import logging

class ReportGenerator:
    def __init__(self):
        self.template_dir = 'templates'
        self.output_dir = 'relatorios'
        os.makedirs(self.output_dir, exist_ok=True)

    def generate_pdf_report(self, df, titulo="Relatório de Pedidos de Compras"):
        """Gera relatório PDF completo"""
        try:
            # Preparar dados
            data = self.prepare_report_data(df)

            # Carregar template
            with open(os.path.join(self.template_dir, 'report_template.html'), 'r', encoding='utf-8') as f:
                template_content = f.read()

            template = Template(template_content)

            # Renderizar HTML
            html_content = template.render(
                titulo=titulo,
                empresa="Polyexcel Comércio de Plásticos Ltda",
                data_geracao=datetime.now().strftime('%d/%m/%Y %H:%M'),
                **data
            )

            # Gerar PDF
            pdf_filename = f"relatorio_pedidos_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
            pdf_path = os.path.join(self.output_dir, pdf_filename)

            options = {
                'page-size': 'A4',
                'margin-top': '20mm',
                'margin-right': '15mm',
                'margin-bottom': '20mm',
                'margin-left': '15mm',
                'encoding': 'UTF-8',
                'no-outline': None,
                'enable-local-file-access': None
            }

            pdfkit.from_string(html_content, pdf_path, options=options)

            return pdf_path

        except Exception as e:
            logging.error(f"Erro ao gerar PDF: {str(e)}")
            return None

    def prepare_report_data(self, df):
        """Prepara os dados para o relatório"""
        if df.empty:
            return {
                'total_pedidos': 0,
                'total_emb': 0,
                'total_mpg': 0,
                'total_fornecedores': 0,
                'graficos': [],
                'pedidos': []
            }

        # Métricas
        total_pedidos = len(df)
        total_emb = len(df[df['Item'].str.upper() == 'EMB'])
        total_mpg = len(df[df['Item'].str.upper() == 'MPG'])
        total_fornecedores = df['Fornecedor'].nunique()

        # Gerar gráficos como imagens
        graficos = self.generate_chart_images(df)

        # Dados dos pedidos
        pedidos = df.to_dict('records')

        return {
            'total_pedidos': total_pedidos,
            'total_emb': total_emb,
            'total_mpg': total_mpg,
            'total_fornecedores': total_fornecedores,
            'graficos': graficos,
            'pedidos': pedidos[:50]  # Limitar a 50 para o PDF
        }

    def generate_chart_images(self, df):
        """Gera imagens dos gráficos para o PDF"""
        graficos = []

        try:
            from components.dashboard import (
                criar_grafico_evolucao,
                criar_grafico_distribuicao,
                criar_grafico_fornecedores
            )

            # Gerar cada gráfico
            fig_evolucao = criar_grafico_evolucao(df)
            fig_distribuicao = criar_grafico_distribuicao(df)
            fig_fornecedores = criar_grafico_fornecedores(df)

            # Converter para imagens base64
            for nome, fig in [
                ('Evolução Semanal', fig_evolucao),
                ('Distribuição por Item', fig_distribuicao),
                ('Top Fornecedores', fig_fornecedores)
            ]:
                img_bytes = pio.to_image(fig, format='png', scale=2)
                img_base64 = base64.b64encode(img_bytes).decode('utf-8')
                graficos.append({
                    'nome': nome,
                    'imagem': img_base64
                })
        except Exception as e:
            logging.error(f"Erro ao gerar imagens dos gráficos: {str(e)}")

        return graficos
```

**Template HTML para o relatório** (`templates/report_template.html`):

```html
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>{{ titulo }}</title>
    <style>
        body {
            font-family: 'Segoe UI', Arial, sans-serif;
            margin: 40px;
            color: #333;
        }
        .header {
            border-bottom: 3px solid #667eea;
            padding-bottom: 20px;
            margin-bottom: 30px;
        }
        .header h1 {
            color: #667eea;
            margin: 0;
        }
        .header .subtitle {
            color: #666;
            font-size: 14px;
        }
        .metrics {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 15px;
            margin-bottom: 30px;
        }
        .metric-card {
            background: #f8f9fa;
            padding: 15px;
            border-radius: 8px;
            border-left: 4px solid #667eea;
        }
        .metric-value {
            font-size: 24px;
            font-weight: bold;
            color: #667eea;
        }
        .metric-label {
            font-size: 12px;
            color: #666;
            margin-top: 5px;
        }
        .chart-container {
            margin: 30px 0;
            text-align: center;
        }
        .chart-container img {
            max-width: 100%;
            height: auto;
        }
        .table-container {
            margin-top: 30px;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 12px;
        }
        th {
            background: #667eea;
            color: white;
            padding: 10px;
            text-align: left;
        }
        td {
            padding: 8px 10px;
            border-bottom: 1px solid #dee2e6;
        }
        tr:hover {
            background: #f8f9fa;
        }
        .footer {
            margin-top: 40px;
            padding-top: 20px;
            border-top: 1px solid #dee2e6;
            text-align: center;
            font-size: 12px;
            color: #666;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>{{ titulo }}</h1>
        <div class="subtitle">
            {{ empresa }} - Gerado em {{ data_geracao }}
        </div>
    </div>

    <div class="metrics">
        <div class="metric-card">
            <div class="metric-value">{{ total_pedidos }}</div>
            <div class="metric-label">Total de Pedidos</div>
        </div>
        <div class="metric-card" style="border-left-color: #4ec9b0;">
            <div class="metric-value" style="color: #4ec9b0;">{{ total_emb }}</div>
            <div class="metric-label">Pedidos EMB</div>
        </div>
        <div class="metric-card" style="border-left-color: #f093fb;">
            <div class="metric-value" style="color: #f093fb;">{{ total_mpg }}</div>
            <div class="metric-label">Pedidos MPG</div>
        </div>
        <div class="metric-card" style="border-left-color: #ffc107;">
            <div class="metric-value" style="color: #ffc107;">{{ total_fornecedores }}</div>
            <div class="metric-label">Fornecedores</div>
        </div>
    </div>

    <div class="charts">
        {% for grafico in graficos %}
        <div class="chart-container">
            <h3>{{ grafico.nome }}</h3>
            <img src="data:image/png;base64,{{ grafico.imagem }}" alt="{{ grafico.nome }}">
        </div>
        {% endfor %}
    </div>

    <div class="table-container">
        <h3>Lista de Pedidos</h3>
        <table>
            <thead>
                <tr>
                    <th>N Pedido</th>
                    <th>Fornecedor</th>
                    <th>Item</th>
                    <th>Descricao</th>
                    <th>Dt Entrega</th>
                </tr>
            </thead>
            <tbody>
                {% for pedido in pedidos %}
                <tr>
                    <td>{{ pedido.get('N do Pedido', '-') }}</td>
                    <td>{{ pedido.get('Fornecedor', '-') }}</td>
                    <td>{{ pedido.get('Item', '-') }}</td>
                    <td>{{ pedido.get('Dscription', '-')[:50] }}</td>
                    <td>{{ pedido.get('Dt Entrega', '-') }}</td>
                </tr>
                {% endfor %}
            </tbody>
        </table>
        {% if pedidos|length > 50 %}
        <p style="text-align: center; color: #666; margin-top: 10px;">
            * Mostrando 50 de {{ total_pedidos }} pedidos
        </p>
        {% endif %}
    </div>

    <div class="footer">
        <p>
            Este relatório foi gerado automaticamente pelo Sistema de Automação de Pedidos.
            Em caso de dúvidas, entre em contato com o suporte.
        </p>
        <p>Polyexcel Comércio de Plásticos Ltda - {{ data_geracao }}</p>
    </div>
</body>
</html>
```

---

## 6. NOTIFICAÇÕES VIA WEBSOCKET

**Requisitos:**

- Notificações em tempo real
- Tipos de notificação:
  - **Sucesso**: "Automação concluída com sucesso"
  - **Aviso**: "Nenhum pedido encontrado no período"
  - **Erro**: "Falha ao enviar e-mail"
  - **Informação**: "Novo arquivo disponível"
- Barra de notificações no topo
- Histórico de notificações
- Som para notificações importantes
- Animações de entrada/saída

**Código Base para Notificações:**

```python
# components/notifications.py
import socketio
import json
from datetime import datetime
import logging

# Configurar Socket.IO
sio = socketio.Server(cors_allowed_origins='*')
socketio_app = socketio.WSGIApp(sio)

class NotificationManager:
    def __init__(self):
        self.notifications = []
        self.max_notifications = 100

    def send_notification(self, tipo, titulo, mensagem, duracao=5000):
        """Envia uma notificação para todos os clientes conectados"""
        notification = {
            'id': len(self.notifications) + 1,
            'tipo': tipo,  # success, warning, error, info
            'titulo': titulo,
            'mensagem': mensagem,
            'data': datetime.now().strftime('%d/%m/%Y %H:%M:%S'),
            'duracao': duracao
        }

        self.notifications.append(notification)

        # Manter apenas as últimas X notificações
        if len(self.notifications) > self.max_notifications:
            self.notifications = self.notifications[-self.max_notifications:]

        # Emitir para todos os clientes
        sio.emit('new_notification', notification)

        logging.info(f"Notificação enviada: {tipo} - {titulo}")

        return notification

    def get_notifications(self, limit=50):
        """Retorna as últimas notificações"""
        return self.notifications[-limit:]

# Inicializar gerenciador
notification_manager = NotificationManager()

# Eventos Socket.IO
@sio.event
def connect(sid, environ):
    logging.info(f"Cliente conectado: {sid}")
    # Enviar últimas notificações
    notificacoes = notification_manager.get_notifications(20)
    sio.emit('initial_notifications', notificacoes, room=sid)

@sio.event
def disconnect(sid):
    logging.info(f"Cliente desconectado: {sid}")

# Função para notificar eventos da automação
def notificar_processo_iniciado():
    notification_manager.send_notification(
        'info',
        'Processo Iniciado',
        'A automação de pedidos foi iniciada. Aguarde o processamento...'
    )

def notificar_processo_concluido(registros, ignorados):
    notification_manager.send_notification(
        'success',
        'Processo Concluído',
        f'Automação finalizada com sucesso! {registros} pedidos encontrados. {ignorados} ignorados.'
    )

def notificar_erro(erro):
    notification_manager.send_notification(
        'error',
        'Erro no Processamento',
        f'Ocorreu um erro durante a automação: {erro}'
    )

def notificar_arquivo_gerado(nome_arquivo):
    notification_manager.send_notification(
        'info',
        'Arquivo Gerado',
        f'Arquivo filtrado gerado com sucesso: {nome_arquivo}'
    )

def notificar_email_enviado():
    notification_manager.send_notification(
        'success',
        'E-mail Enviado',
        'O e-mail com os pedidos filtrados foi enviado com sucesso!'
    )
```

---

## 7. DOCKER PARA DEPLOY FÁCIL

**Requisitos:**

- Containerização completa com Docker
- Fácil implantação em qualquer servidor
- Escalabilidade
- Gestão de ambiente

**Dockerfile:**

```dockerfile
FROM python:3.9-slim

WORKDIR /app

# Instalar dependências do sistema
RUN apt-get update && apt-get install -y \
    gcc \
    g++ \
    wkhtmltopdf \
    && rm -rf /var/lib/apt/lists/*

# Copiar requirements
COPY requirements.txt .

# Instalar dependências Python
RUN pip install --no-cache-dir -r requirements.txt

# Copiar código
COPY . .

# Criar diretórios necessários
RUN mkdir -p logs relatorios database

# Expor portas
EXPOSE 8050 5001

# Variáveis de ambiente
ENV PYTHONUNBUFFERED=1
ENV TZ=America/Sao_Paulo

# Comando para rodar a aplicação
CMD ["python", "app.py"]
```

**docker-compose.yml:**

```yaml
version: '3.8'

services:
  app:
    build: .
    container_name: automacao_pedidos
    restart: always
    ports:
      - "8050:8050"      # Dash
      - "5001:5001"      # Socket.IO
    volumes:
      - ./logs:/app/logs
      - ./database:/app/database
      - ./relatorios:/app/relatorios
      - ./config.json:/app/config.json
      - ./users.json:/app/users.json
      - //192.168.202.21/CaminhosSAP/SBO_SHARE/Integração Arquivos/Suprimentos:/app/dados
    environment:
      - TZ=America/Sao_Paulo
      - PYTHONUNBUFFERED=1
      - CONFIG_PATH=/app/config.json
    networks:
      - automacao_network
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"

  redis:
    image: redis:alpine
    container_name: automacao_redis
    restart: always
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    networks:
      - automacao_network

networks:
  automacao_network:
    driver: bridge

volumes:
  redis_data:
```

**Arquivo .env:**

```env
# Configurações do Sistema
SECRET_KEY=your-secret-key-here-change-in-production
DEBUG=False
HOST=0.0.0.0
PORT=8050
SOCKETIO_PORT=5001

# Configurações do Banco
DATABASE_URL=sqlite:///database/pedidos.db

# Configurações de E-mail
SMTP_SERVER=smtp.office365.com
SMTP_PORT=587
SMTP_USER=victor.paixao@polyexcel.com.br
SMTP_PASSWORD=your-smtp-password

# Configurações de Rede
REDIS_URL=redis://redis:6379/0
```

**Script de Deploy** (`deploy.sh`):

```bash
#!/bin/bash

echo "Iniciando deploy da Automação de Pedidos..."

# Verificar Docker
if ! command -v docker &> /dev/null; then
    echo "Docker não instalado. Instale o Docker primeiro."
    exit 1
fi

# Verificar Docker Compose
if ! command -v docker-compose &> /dev/null; then
    echo "Docker Compose não instalado. Instale o Docker Compose primeiro."
    exit 1
fi

# Criar diretórios necessários
echo "Criando diretórios..."
mkdir -p logs database relatorios

# Copiar arquivos de configuração
echo "Copiando arquivos de configuração..."
if [ ! -f config.json ]; then
    cp config.example.json config.json
fi

if [ ! -f users.json ]; then
    echo '{}' > users.json
fi

# Construir e iniciar containers
echo "Construindo containers..."
docker-compose build

echo "Iniciando containers..."
docker-compose up -d

# Verificar status
echo "Verificando status..."
sleep 5
docker-compose ps

echo "Deploy concluído!"
echo "Acesse: http://localhost:8050"
echo "Para ver logs: docker-compose logs -f"
```

---

## 8. APLICAÇÃO PRINCIPAL (app.py)

```python
# app.py
import dash
from dash import dcc, html, Input, Output, State, callback_context
import dash_bootstrap_components as dbc
from flask import Flask, session, redirect, url_for, request
from flask_login import LoginManager, login_required, current_user
import socketio
import eventlet
from eventlet import wsgi
import threading
import logging
import json
import os
from datetime import datetime

# Configurar logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('logs/aplicacao.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# Carregar configuração
with open('config.json', 'r', encoding='utf-8') as f:
    config = json.load(f)

# ========== INICIALIZAÇÃO FLASK ==========
server = Flask(__name__)
server.config['SECRET_KEY'] = config['SECRET_KEY']

# ========== SOCKET.IO ==========
sio = socketio.Server(cors_allowed_origins='*')
socket_app = socketio.WSGIApp(sio, server)

# ========== LOGIN MANAGER ==========
login_manager = LoginManager()
login_manager.init_app(server)
login_manager.login_view = 'auth.login'


class User:
    def __init__(self, user_data):
        self.id = user_data.get('id')
        self.username = user_data.get('username')
        self.role = user_data.get('role', 'user')
        self.nome = user_data.get('nome', '')
        self.email = user_data.get('email', '')

    def get_id(self):
        return str(self.id)


@login_manager.user_loader
def load_user(user_id):
    with open('users.json', 'r', encoding='utf-8') as f:
        users = json.load(f)
    for user_data in users.values():
        if str(user_data['id']) == user_id:
            return User(user_data)
    return None

# ========== INICIALIZAÇÃO DASH ==========
app = dash.Dash(
    __name__,
    server=server,
    external_stylesheets=[dbc.themes.BOOTSTRAP],
    suppress_callback_exceptions=True,
    url_base_pathname='/'
)

# Importar componentes
from components.auth import auth_bp
from components.dashboard import create_dashboard_layout, register_dashboard_callbacks
from components.logs import create_log_layout
from components.notifications import notification_manager, notificar_processo_iniciado

# Registrar blueprints
server.register_blueprint(auth_bp)

# ========== LAYOUT PRINCIPAL ==========
app.layout = html.Div([
    # Notificações Socket.IO
    dcc.Store(id='notifications-store', storage_type='session'),

    # Layout Principal
    html.Div(id='main-container', children=[
        # Barra de Navegação
        dbc.Navbar(
            [
                html.A(
                    dbc.Row([
                        dbc.Col(html.Img(src='/assets/logo.png', height="40px"), className="me-2"),
                        dbc.Col(dbc.NavbarBrand("Automação de Pedidos", className="ms-2 fw-bold text-white")),
                    ], align="center"),
                    href="/",
                    className="text-decoration-none"
                ),
                dbc.NavbarToggler(id="navbar-toggler"),
                dbc.Collapse(
                    dbc.Nav([
                        dbc.NavItem(dbc.NavLink("Dashboard", href="/", active=True)),
                        dbc.NavItem(dbc.NavLink("Logs", href="/logs")),
                        dbc.NavItem(dbc.NavLink("Relatórios", href="/reports")),
                        dbc.NavItem(dbc.NavLink("Configurações", href="/settings")),
                        dbc.NavItem(dbc.NavLink(
                            f"{current_user.nome if hasattr(current_user, 'nome') else 'Usuário'}",
                            href="/profile"
                        )),
                        dbc.NavItem(dbc.Button(
                            "Sair",
                            id="btn-logout",
                            color="danger",
                            size="sm",
                            className="ms-2"
                        )),
                    ], className="ms-auto", navbar=True)
                ),
            ],
            color="primary",
            dark=True,
            className="mb-4"
        ),

        # Container principal
        dbc.Container([
            dcc.Location(id='url', refresh=False),
            html.Div(id='page-content')
        ], fluid=True, className="px-4")
    ]),

    # Componentes de notificação
    html.Div(id='notification-container', className="notification-container"),
    dcc.Interval(id='notification-interval', interval=500, n_intervals=0),

    # Socket.IO Script
    html.Script(src="https://cdn.socket.io/4.5.0/socket.io.min.js"),
    html.Script("""
        var socket = io();

        socket.on('new_notification', function(data) {
            showNotification(data);
        });

        function showNotification(data) {
            // Implementação de notificação visual
            console.log('Notificação:', data);
        }
    """)
], id='app-container')

# ========== CALLBACKS ==========
@app.callback(
    Output('page-content', 'children'),
    [Input('url', 'pathname')]
)
def display_page(pathname):
    if pathname == '/logs':
        return create_log_layout()
    elif pathname == '/reports':
        # Implementar página de relatórios
        return html.Div("Página de Relatórios - Em desenvolvimento")
    elif pathname == '/settings':
        # Implementar página de configurações
        return html.Div("Página de Configurações - Em desenvolvimento")
    else:
        # Dashboard principal
        return create_dashboard_layout()

# Registrar callbacks do dashboard
register_dashboard_callbacks(app)

@app.callback(
    Output('url', 'pathname'),
    [Input('btn-logout', 'n_clicks')]
)
def handle_logout(n_clicks):
    if n_clicks:
        return '/auth/logout'
    return dash.no_update

# ========== EVENTOS SOCKET.IO ==========
@sio.event
def connect(sid, environ):
    logger.info(f"Cliente conectado: {sid}")
    # Enviar últimas notificações
    notificacoes = notification_manager.get_notifications(20)
    sio.emit('initial_notifications', notificacoes, room=sid)

@sio.event
def disconnect(sid):
    logger.info(f"Cliente desconectado: {sid}")

# ========== FUNÇÕES DE AUTOMAÇÃO (Integração) ==========
def executar_automacao():
    """Função que executa a automação e envia notificações"""
    try:
        notificar_processo_iniciado()

        # Importar e executar o script de automação
        from scripts.automacao import processar_pedidos
        resultado = processar_pedidos()

        if resultado['success']:
            notification_manager.send_notification(
                'success',
                'Processo Concluído',
                f'Automação finalizada! {resultado["total"]} pedidos processados.'
            )
        else:
            notification_manager.send_notification(
                'error',
                'Erro no Processamento',
                resultado.get('mensagem', 'Erro desconhecido')
            )
    except Exception as e:
        logger.error(f"Erro na automação: {str(e)}")
        notification_manager.send_notification(
            'error',
            'Erro Crítico',
            f'Ocorreu um erro: {str(e)}'
        )

# ========== INICIALIZAÇÃO ==========
if __name__ == '__main__':
    logger.info("Iniciando aplicação de automação de pedidos")

    # Criar diretórios necessários
    os.makedirs('logs', exist_ok=True)
    os.makedirs('database', exist_ok=True)
    os.makedirs('relatorios', exist_ok=True)

    # Iniciar servidor com Socket.IO
    try:
        eventlet.wsgi.server(eventlet.listen(('0.0.0.0', 8050)), socket_app)
    except KeyboardInterrupt:
        logger.info("Aplicação interrompida pelo usuário")
    except Exception as e:
        logger.error(f"Erro ao iniciar servidor: {str(e)}")
```

---

## 9. ARQUIVO DE LOGS (logs.py)

```python
# components/logs.py
import dash
from dash import dcc, html, Input, Output
import dash_bootstrap_components as dbc
import pandas as pd
import os
from datetime import datetime
import json

def create_log_layout():
    return dbc.Container([
        dbc.Row([
            dbc.Col([
                html.H4("Sistema de Logs"),
                html.P("Acompanhe todas as atividades do sistema em tempo real.")
            ])
        ]),

        dbc.Row([
            dbc.Col([
                dbc.Card([
                    dbc.CardHeader([
                        dbc.Row([
                            dbc.Col(html.H5("Logs em Tempo Real")),
                            dbc.Col([
                                dbc.ButtonGroup([
                                    dbc.Button("Filtrar", color="primary", size="sm"),
                                    dbc.Button("Exportar", color="success", size="sm"),
                                    dbc.Button("Limpar", color="danger", size="sm")
                                ], className="float-end")
                            ], width="auto")
                        ])
                    ]),
                    dbc.CardBody([
                        dbc.Row([
                            dbc.Col([
                                dcc.Dropdown(
                                    id="log-filter-level",
                                    options=[
                                        {"label": "Todos", "value": "all"},
                                        {"label": "INFO", "value": "INFO"},
                                        {"label": "WARNING", "value": "WARNING"},
                                        {"label": "ERROR", "value": "ERROR"},
                                        {"label": "SUCCESS", "value": "SUCCESS"}
                                    ],
                                    value="all",
                                    placeholder="Filtrar por nível..."
                                )
                            ], width=3),
                            dbc.Col([
                                dcc.Dropdown(
                                    id="log-filter-date",
                                    options=[
                                        {"label": "Última Hora", "value": "1h"},
                                        {"label": "Últimas 24h", "value": "24h"},
                                        {"label": "Últimos 7 dias", "value": "7d"},
                                        {"label": "Último Mês", "value": "30d"}
                                    ],
                                    value="24h",
                                    placeholder="Filtrar por período..."
                                )
                            ], width=3),
                            dbc.Col([
                                dbc.Input(
                                    id="log-filter-search",
                                    placeholder="Buscar nos logs...",
                                    type="text",
                                    className="form-control"
                                )
                            ], width=6)
                        ]),
                        html.Hr(),
                        html.Div(
                            id="log-content",
                            className="log-container",
                            style={
                                "height": "500px",
                                "overflow-y": "auto",
                                "backgroundColor": "1e1e1e",
                                "color": "#d4d4d4",
                                "padding": "15px",
                                "borderRadius": "8px",
                                "fontFamily": "Consolas, monospace",
                                "fontSize": "12px",
                                "whiteSpace": "pre-wrap"
                            }
                        )
                    ])
                ])
            ])
        ]),

        dcc.Interval(
            id="log-interval",
            interval=2000,
            n_intervals=0
        )
    ])

def load_logs(level='all', date_filter='24h', search=''):
    """Carrega os logs do arquivo"""
    log_file = 'logs/aplicacao.log'
    if not os.path.exists(log_file):
        return "Nenhum log encontrado."

    logs = []
    try:
        with open(log_file, 'r', encoding='utf-8') as f:
            for line in f:
                logs.append(line.strip())

        # Filtrar por nível
        if level != 'all':
            logs = [l for l in logs if f' - {level} - ' in l]

        # Filtrar por data
        if date_filter != 'all':
            # Implementar filtro por data
            pass

        # Filtrar por busca
        if search:
            logs = [l for l in logs if search.lower() in l.lower()]

        # Últimos 1000 logs
        logs = logs[-1000:]

        return '\n'.join(logs)
    except Exception as e:
        return f"Erro ao carregar logs: {str(e)}"
```

---

## 10. RESUMO DE REQUISITOS PARA APRESENTAÇÃO

Para apresentar à diretoria, preparei um resumo executivo:

### SISTEMA DE AUTOMAÇÃO DE PEDIDOS DE COMPRAS
**Apresentação Executiva**

**Problema que Resolvemos:**
- Processo manual de filtragem de pedidos
- Demora na identificação de entregas da semana
- Risco de erros humanos
- Falta de visibilidade dos dados
- Processo repetitivo toda sexta-feira

**Nossa Solução:**

Sistema automatizado que:
- Lê automaticamente o arquivo de pedidos
- Filtra entregas da semana seguinte
- Seleciona apenas itens EMB e MPG
- Gera relatório em Excel e PDF
- Envia e-mail para os responsáveis
- Disponibiliza dashboard com gráficos
- Notifica em tempo real o status

**Funcionalidades Principais:**

| Funcionalidade               | Benefício                                     |
|------------------------------|-----------------------------------------------|
| Automação Completa           | Elimina trabalho manual, reduz erros          |
| Dashboard Interativo         | Visualização em tempo real dos dados           |
| Relatórios PDF               | Documentação profissional para diretoria      |
| Notificações em Tempo Real   | Acompanhamento do processo                    |
| Controle de Acesso           | Segurança com login e níveis de acesso         |
| Histórico de Execuções       | Rastreabilidade e auditoria                   |
| Gráficos Analíticos          | Insights para tomada de decisão               |

**Benefícios para a Empresa:**
- Economia de Tempo: 2 horas/semana automatizadas
- Redução de Erros: 99% menos erros manuais
- Visibilidade: Dados disponíveis em tempo real
- Profissionalismo: Relatórios com identidade visual
- Segurança: Acesso controlado e logs de auditoria
- Escalabilidade: Fácil adaptação para novas necessidades

**Tecnologias Utilizadas:**
- Python (Dash, Flask, Pandas)
- Gráficos interativos (Plotly)
- Docker para deploy fácil
- WebSocket para notificações em tempo real
- Relatórios PDF profissionais

**ROI (Retorno sobre Investimento):**
- Custo de desenvolvimento: 40 horas
- Economia semanal: 2 horas
- Retorno em: 5 meses
- Melhoria contínua: Automatização de novos processos

**Próximos Passos:**
- Protótipo funcional
- Testes com dados reais
- Ajustes e melhorias
- Deploy em produção
- Treinamento da equipe
- Monitoramento e suporte

---

### Como Usar

**1. Instalação Rápida (Docker)**

```bash
# Clonar o repositório
git clone https://github.com/sua-empresa/automacao-pedidos.git

# Executar deploy
./deploy.sh

# Acessar o sistema
http://localhost:8050
```

**2. Acessar o Sistema**
- URL: http://servidor:8050
- Login padrão: admin / Admin@123
- Alterar senha: Primeiro acesso

**3. Executar Automação**
1. Faça login no sistema
2. Clique em "Executar Automação"
3. Acompanhe o progresso
4. Receba notificações em tempo real
5. Baixe os relatórios gerados
