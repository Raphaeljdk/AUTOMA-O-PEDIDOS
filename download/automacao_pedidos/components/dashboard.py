# components/dashboard.py
import os
import json
import dash
from dash import dcc, html, Input, Output, State, callback
import dash_bootstrap_components as dbc
import plotly.express as px
import plotly.graph_objects as go
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import logging

logger = logging.getLogger(__name__)

# Base dir do projeto
BASE_DIR = os.path.dirname(os.path.dirname(__file__))


def _load_config():
    config_path = os.path.join(BASE_DIR, 'config.json')
    with open(config_path, 'r', encoding='utf-8') as f:
        return json.load(f)


def _carregar_dados_pedidos():
    """Carrega dados do arquivo Excel mais recente."""
    try:
        config = _load_config()
        pasta = config['CAMINHO_BASE']
        if not os.path.exists(pasta):
            logger.warning(f"Pasta não encontrada: {pasta}")
            return pd.DataFrame()

        arquivos = []
        for f in os.listdir(pasta):
            if f.endswith('.xlsx') and 'filtrado' not in f.lower():
                arquivos.append(os.path.join(pasta, f))

        if not arquivos:
            return pd.DataFrame()

        arquivos.sort(key=lambda x: os.path.getmtime(x), reverse=True)
        df = pd.read_excel(arquivos[0], engine='openpyxl')

        # Normalizar colunas
        col_map = {}
        for c in df.columns:
            cl = c.strip().lower()
            if 'pedido' in cl and 'n' in cl:
                col_map[c] = 'N do Pedido'
            elif 'fornecedor' in cl:
                col_map[c] = 'Fornecedor'
            elif c.strip() in ['Item', 'ITEM', 'item']:
                col_map[c] = 'Item'
            elif 'dscription' in cl or 'descri' in cl.lower():
                col_map[c] = 'Dscription'
            elif 'entrega' in cl or 'dt ' in cl.lower():
                col_map[c] = 'Dt Entrega'
        df = df.rename(columns=col_map)

        # Converter data
        if 'Dt Entrega' in df.columns:
            df['Dt Entrega'] = pd.to_datetime(df['Dt Entrega'], format='%d/%m/%Y', errors='coerce')
        else:
            df['Dt Entrega'] = pd.NaT

        # Normalizar Item
        if 'Item' in df.columns:
            df['Item'] = df['Item'].astype(str).str.strip().str.upper()

        # Status
        hoje = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        df['Status'] = df['Dt Entrega'].apply(
            lambda x: 'Entregue' if pd.notna(x) and x < hoje else ('Pendente' if pd.notna(x) else 'Sem Data')
        )

        return df

    except Exception as e:
        logger.error(f"Erro ao carregar dados: {e}")
        return pd.DataFrame()


def _aplicar_filtros(df, periodo, item_filter, fornecedor_filter, status_filter, start_date, end_date):
    df_f = df.copy()
    if df_f.empty:
        return df_f

    # Período
    if periodo == 'custom' and start_date and end_date:
        sd = pd.to_datetime(start_date)
        ed = pd.to_datetime(end_date)
        df_f = df_f[(df_f['Dt Entrega'] >= sd) & (df_f['Dt Entrega'] <= ed)]
    elif periodo and periodo != 'custom':
        dias = int(periodo.replace('d', ''))
        corte = datetime.now() - timedelta(days=dias)
        df_f = df_f[df_f['Dt Entrega'] >= corte]

    # Item
    if item_filter and item_filter != 'all':
        df_f = df_f[df_f['Item'] == item_filter.upper()]

    # Fornecedor
    if fornecedor_filter and fornecedor_filter != 'all':
        df_f = df_f[df_f['Fornecedor'] == fornecedor_filter]

    # Status
    if status_filter and status_filter != 'all':
        df_f = df_f[df_f['Status'] == status_filter]

    return df_f


def _empty_fig():
    fig = go.Figure()
    fig.add_annotation(text="Sem dados para exibir", x=0.5, y=0.5,
                        showarrow=False, font=dict(size=18, color="#a0aec0"))
    fig.update_layout(plot_bgcolor='rgba(0,0,0,0)', paper_bgcolor='rgba(0,0,0,0)')
    return fig


def _make_evolucao_fig(df):
    if df.empty or 'Dt Entrega' not in df.columns:
        return _empty_fig()
    df_v = df.dropna(subset=['Dt Entrega']).copy()
    if df_v.empty:
        return _empty_fig()
    df_v['Semana'] = df_v['Dt Entrega'].dt.to_period('W').astype(str)
    df_agg = df_v.groupby('Semana').size().reset_index(name='Qtd')
    fig = px.bar(df_agg, x='Semana', y='Qtd',
                 title='Pedidos por Semana',
                 color_discrete_sequence=['#667eea'])
    fig.update_layout(
        template='plotly_white',
        xaxis_title='', yaxis_title='Quantidade',
        margin=dict(t=40, b=80),
        xaxis_tickangle=-45
    )
    return fig


def _make_distribuicao_fig(df):
    if df.empty or 'Item' not in df.columns:
        return _empty_fig()
    df_item = df['Item'].value_counts().reset_index()
    df_item.columns = ['Tipo', 'Qtd']
    colors = {'EMB': '#667eea', 'MPG': '#48bb78'}
    fig = px.pie(df_item, values='Qtd', names='Tipo',
                 title='Distribuição EMB vs MPG', hole=0.55,
                 color='Tipo', color_discrete_map=colors)
    fig.update_traces(textposition='inside', textinfo='percent+label',
                      marker=dict(line=dict(color='white', width=2)))
    fig.update_layout(margin=dict(t=40), showlegend=True,
                      legend=dict(orientation='h', yanchor='bottom', y=-0.1))
    return fig


def _make_fornecedores_fig(df):
    if df.empty or 'Fornecedor' not in df.columns:
        return _empty_fig()
    df_f = df['Fornecedor'].value_counts().head(10).reset_index()
    df_f.columns = ['Fornecedor', 'Qtd']
    df_f = df_f.sort_values('Qtd')
    fig = px.bar(df_f, x='Qtd', y='Fornecedor', orientation='h',
                 title='Top 10 Fornecedores',
                 color='Qtd', color_continuous_scale='Blues')
    fig.update_layout(
        template='plotly_white',
        xaxis_title='Pedidos', yaxis_title='',
        margin=dict(t=40),
        yaxis=dict(tickfont=dict(size=11))
    )
    return fig


def _make_calendario_fig(df):
    if df.empty or 'Dt Entrega' not in df.columns:
        return _empty_fig()
    df_v = df.dropna(subset=['Dt Entrega']).copy()
    if df_v.empty:
        return _empty_fig()
    df_v['DiaSemana'] = df_v['Dt Entrega'].dt.dayofweek
    df_v['Semana'] = df_v['Dt Entrega'].dt.isocalendar().week.astype(int)
    dias_labels = {0: 'Seg', 1: 'Ter', 2: 'Qua', 3: 'Qui', 4: 'Sex', 5: 'Sáb', 6: 'Dom'}
    df_v['DiaLabel'] = df_v['DiaSemana'].map(dias_labels)
    df_agg = df_v.groupby(['DiaLabel', 'Semana']).size().reset_index(name='Qtd')
    fig = px.density_heatmap(
        df_agg, x='Semana', y='DiaLabel', z='Qtd',
        title='Calendário de Entregas',
        color_continuous_scale='Viridis',
        category_orders={'DiaLabel': ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']}
    )
    fig.update_layout(margin=dict(t=40),
                      yaxis_title='', xaxis_title='Semana do Ano')
    return fig


def create_dashboard_layout():
    """Cria o layout completo do dashboard."""
    return html.Div([
        # Linha de métricas
        dbc.Row([
            dbc.Col(_metric_card('total-pedidos', 'Total de Pedidos', '0', '#667eea', 'Todos os pedidos'), width=3),
            dbc.Col(_metric_card('total-emb', 'Pedidos EMB', '0', '#4ec9b0', 'Embalagens'), width=3),
            dbc.Col(_metric_card('total-mpg', 'Pedidos MPG', '0', '#48bb78', 'Matéria-prima'), width=3),
            dbc.Col(_metric_card('total-pendentes', 'Pendentes', '0', '#f6ad55', 'Aguardando entrega'), width=3),
        ], className='mb-4'),

        # Filtros
        dbc.Card([
            dbc.CardBody([
                dbc.Row([
                    dbc.Col([
                        html.Label('Período', className='form-label mb-1 small fw-bold'),
                        dcc.Dropdown(
                            id='filter-periodo',
                            options=[
                                {'label': 'Última Semana', 'value': '7d'},
                                {'label': 'Último Mês', 'value': '30d'},
                                {'label': 'Último Trimestre', 'value': '90d'},
                                {'label': 'Último Ano', 'value': '365d'},
                                {'label': 'Personalizado', 'value': 'custom'}
                            ],
                            value='90d', clearable=False
                        )
                    ], width=3),
                    dbc.Col([
                        html.Label('Tipo de Item', className='form-label mb-1 small fw-bold'),
                        dcc.Dropdown(
                            id='filter-item',
                            options=[
                                {'label': 'Todos', 'value': 'all'},
                                {'label': 'EMB', 'value': 'EMB'},
                                {'label': 'MPG', 'value': 'MPG'}
                            ],
                            value='all', clearable=False
                        )
                    ], width=2),
                    dbc.Col([
                        html.Label('Fornecedor', className='form-label mb-1 small fw-bold'),
                        dcc.Dropdown(id='filter-fornecedor', options=[], placeholder='Todos...')
                    ], width=3),
                    dbc.Col([
                        html.Label('Status', className='form-label mb-1 small fw-bold'),
                        dcc.Dropdown(
                            id='filter-status',
                            options=[
                                {'label': 'Todos', 'value': 'all'},
                                {'label': 'Entregue', 'value': 'Entregue'},
                                {'label': 'Pendente', 'value': 'Pendente'},
                                {'label': 'Sem Data', 'value': 'Sem Data'}
                            ],
                            value='all', clearable=False
                        )
                    ], width=2),
                    dbc.Col([
                        html.Label('&nbsp;', className='form-label mb-1'),
                        html.Button('Atualizar', id='btn-atualizar', n_clicks=0,
                                    className='btn btn-primary w-100', style={'margin-top': '1px'})
                    ], width=2)
                ]),
                html.Div([
                    dcc.DatePickerRange(
                        id='date-picker-range',
                        start_date=datetime.now() - timedelta(days=90),
                        end_date=datetime.now(),
                        display_format='DD/MM/YYYY',
                        style={'display': 'none'}
                    )
                ], id='date-picker-container')
            ])
        ], className='mb-4 shadow-sm'),

        # Botão de executar automação
        dbc.Row([
            dbc.Col([
                dbc.Button(
                    [html.I(className='bi bi-play-fill me-2'), 'Executar Automação'],
                    id='btn-executar-automacao',
                    color='success', size='lg', className='me-2'
                ),
                html.Span(id='automacao-status', className='ms-3 text-muted align-middle', style={'font-size': '14px'})
            ])
        ], className='mb-4'),

        # Gráficos linha 1
        dbc.Row([
            dbc.Col([
                dbc.Card([dbc.CardBody([dcc.Graph(id='graph-evolucao', config={'displayModeBar': False})])],
                          className='shadow-sm h-100')
            ], width=8),
            dbc.Col([
                dbc.Card([dbc.CardBody([dcc.Graph(id='graph-distribuicao', config={'displayModeBar': False})])],
                          className='shadow-sm h-100')
            ], width=4)
        ], className='mb-4'),

        # Gráficos linha 2
        dbc.Row([
            dbc.Col([
                dbc.Card([dbc.CardBody([dcc.Graph(id='graph-fornecedores', config={'displayModeBar': False})])],
                          className='shadow-sm h-100')
            ], width=6),
            dbc.Col([
                dbc.Card([dbc.CardBody([dcc.Graph(id='graph-calendario', config={'displayModeBar': False})])],
                          className='shadow-sm h-100')
            ], width=6)
        ], className='mb-4'),

        # Tabela de pedidos
        dbc.Card([
            dbc.CardHeader([
                dbc.Row([
                    dbc.Col(html.H5('Últimos Pedidos', className='mb-0'), width=8),
                    dbc.Col([
                        dbc.Input(id='search-pedidos', placeholder='Buscar pedido...',
                                  type='text', className='form-control-sm')
                    ], width=4)
                ])
            ]),
            dbc.CardBody([html.Div(id='tabela-pedidos')])
        ], className='shadow-sm mb-4'),

        # Histórico de execuções
        dbc.Card([
            dbc.CardHeader(html.H5('Histórico de Execuções', className='mb-0')),
            dbc.CardBody([html.Div(id='tabela-historico')])
        ], className='shadow-sm mb-4'),

        # Auto-refresh
        dcc.Interval(id='interval-dashboard', interval=300000, n_intervals=0)
    ])


def _metric_card(component_id, title, value, color, subtitle):
    return dbc.Card([
        dbc.CardBody([
            html.Div([
                html.Span(title, style={'fontSize': '13px', 'color': '#718096', 'fontWeight': 500}),
            ]),
            html.H3(id=component_id, children=value,
                    style={'color': color, 'fontWeight': 700, 'marginTop': '5px', 'marginBottom': '2px'}),
            html.Small(subtitle, style={'color': '#a0aec0', 'fontSize': '11px'})
        ], style={'padding': '16px 20px'})
    ], style={'borderLeft': f'4px solid {color}', 'borderRadius': '8px'})


def register_dashboard_callbacks(app):
    """Registra todos os callbacks do dashboard."""

    # Mostrar/esconder date picker
    @app.callback(
        Output('date-picker-container', 'style'),
        [Input('filter-periodo', 'value')]
    )
    def toggle_date_picker(periodo):
        if periodo == 'custom':
            return {'display': 'block', 'padding': '10px 0'}
        return {'display': 'none'}

    # Atualizar dashboard principal
    @app.callback(
        [
            Output('total-pedidos', 'children'),
            Output('total-emb', 'children'),
            Output('total-mpg', 'children'),
            Output('total-pendentes', 'children'),
            Output('graph-evolucao', 'figure'),
            Output('graph-distribuicao', 'figure'),
            Output('graph-fornecedores', 'figure'),
            Output('graph-calendario', 'figure'),
            Output('filter-fornecedor', 'options'),
            Output('tabela-pedidos', 'children'),
        ],
        [
            Input('filter-periodo', 'value'),
            Input('filter-item', 'value'),
            Input('filter-fornecedor', 'value'),
            Input('filter-status', 'value'),
            Input('date-picker-range', 'start_date'),
            Input('date-picker-range', 'end_date'),
            Input('btn-atualizar', 'n_clicks'),
            Input('interval-dashboard', 'n_intervals'),
            Input('search-pedidos', 'value'),
        ]
    )
    def update_dashboard(periodo, item_filter, fornecedor_filter, status_filter,
                          start_date, end_date, btn_click, n_intervals, search):
        df = _carregar_dados_pedidos()
        if df.empty:
            return (0, 0, 0, 0, _empty_fig(), _empty_fig(), _empty_fig(), _empty_fig(),
                    [], html.P('Nenhum dado disponível. Gere dados de exemplo primeiro.',
                              className='text-muted text-center mt-4'))

        df_f = _aplicar_filtros(df, periodo, item_filter, fornecedor_filter,
                                status_filter, start_date, end_date)

        # Busca na tabela
        if search and not df_f.empty:
            s = search.lower()
            df_f = df_f[
                df_f.astype(str).apply(lambda row: row.str.lower().str.contains(s, na=False)).any(axis=1)
            ]

        total = len(df_f)
        emb = len(df_f[df_f['Item'] == 'EMB']) if 'Item' in df_f.columns else 0
        mpg = len(df_f[df_f['Item'] == 'MPG']) if 'Item' in df_f.columns else 0
        pend = len(df_f[df_f['Status'] == 'Pendente'])

        forn_opts = [{'label': 'Todos', 'value': 'all'}]
        if 'Fornecedor' in df.columns:
            for f in sorted(df['Fornecedor'].dropna().unique()):
                forn_opts.append({'label': f, 'value': f})

        tabela = _build_tabela(df_f)

        return (total, emb, mpg, pend,
                _make_evolucao_fig(df_f),
                _make_distribuicao_fig(df_f),
                _make_fornecedores_fig(df_f),
                _make_calendario_fig(df_f),
                forn_opts, tabela)

    # Executar automação
    @app.callback(
        Output('automacao-status', 'children'),
        [Input('btn-executar-automacao', 'n_clicks')],
        prevent_initial_call=True
    )
    def executar_automacao_callback(n_clicks):
        if not n_clicks:
            return dash.no_update
        try:
            from scripts.automacao import processar_pedidos
            resultado = processar_pedidos()
            if resultado['success']:
                return html.Span([
                    html.I(className='bi bi-check-circle-fill text-success me-1'),
                    f"{resultado['mensagem']}"
                ])
            else:
                return html.Span([
                    html.I(className='bi bi-exclamation-triangle-fill text-warning me-1'),
                    resultado['mensagem']
                ], className='text-warning')
        except Exception as e:
            return html.Span([
                html.I(className='bi bi-x-circle-fill text-danger me-1'),
                f'Erro: {str(e)}'
            ], className='text-danger')

    # Histórico de execuções
    @app.callback(
        Output('tabela-historico', 'children'),
        [Input('interval-dashboard', 'n_intervals'), Input('btn-executar-automacao', 'n_clicks')]
    )
    def update_historico(n, btn):
        try:
            from scripts.automacao import get_historico
            historico = get_historico()
            if not historico:
                return html.P('Nenhuma execução registrada.', className='text-muted text-center mt-3')

            rows = []
            for h in historico[:20]:
                status_color = 'success' if h.get('status') == 'sucesso' else 'danger'
                rows.append(html.Tr([
                    html.Td(h.get('data_execucao', '-'), style={'whiteSpace': 'nowrap'}),
                    html.Td(str(h.get('total_pedidos', 0)), className='text-center'),
                    html.Td(str(h.get('ignorados', 0)), className='text-center'),
                    html.Td(h.get('arquivo_gerado', '-') or '-', style={'fontSize': '12px'}),
                    html.Td(dbc.Badge(h.get('status', '-').capitalize(), color=status_color), className='text-center'),
                ]))

            return dbc.Table([
                html.Thead(html.Tr([
                    html.Th('Data/Hora'), html.Th('Pedidos', className='text-center'),
                    html.Th('Ignorados', className='text-center'),
                    html.Th('Arquivo'), html.Th('Status', className='text-center')
                ])),
                html.Tbody(rows)
            ], bordered=True, striped=True, hover=True, size='sm', responsive=True)

        except Exception as e:
            return html.P(f'Erro ao carregar histórico: {e}', className='text-danger')


def _build_tabela(df):
    """Monta tabela HTML dos pedidos com paginação simples."""
    if df.empty:
        return html.P('Nenhum registro encontrado.', className='text-muted text-center mt-3')

    cols_visiveis = []
    for c in ['N do Pedido', 'Fornecedor', 'Item', 'Dscription', 'Dt Entrega', 'Status']:
        if c in df.columns:
            cols_visiveis.append(c)

    df_show = df[cols_visiveis].head(100).copy()

    # Formatar data
    if 'Dt Entrega' in df_show.columns:
        df_show['Dt Entrega'] = df_show['Dt Entrega'].apply(
            lambda x: x.strftime('%d/%m/%Y') if pd.notna(x) else '-'
        )

    # Status badge
    def _status_badge(s):
        colors = {'Entregue': 'success', 'Pendente': 'warning', 'Atrasado': 'danger', 'Sem Data': 'secondary'}
        c = colors.get(s, 'secondary')
        return dbc.Badge(s, color=c, className='rounded-pill')

    rows = []
    for _, row in df_show.iterrows():
        cells = []
        for c in cols_visiveis:
            val = str(row[c]) if pd.notna(row[c]) else '-'
            if c == 'Status':
                cells.append(html.Td(_status_badge(val), className='text-center'))
            elif c == 'Dscription':
                cells.append(html.Td(val[:45] + ('...' if len(val) > 45 else ''), style={'fontSize': '13px'}))
            elif c == 'Item':
                item_color = '#667eea' if val == 'EMB' else '#48bb78'
                cells.append(html.Td(html.Span(val, style={'fontWeight': 600, 'color': item_color})))
            else:
                cells.append(html.Td(val, style={'fontSize': '13px', 'whiteSpace': 'nowrap'}))
        rows.append(html.Tr(cells))

    total_msg = f'Mostrando {min(len(df), 100)} de {len(df)} pedidos' if len(df) > 100 else f'{len(df)} pedidos'

    return html.Div([
        dbc.Table([
            html.Thead(html.Tr([html.Th(c) for c in cols_visiveis])),
            html.Tbody(rows)
        ], bordered=True, striped=True, hover=True, size='sm', responsive=True),
        html.Small(total_msg, className='text-muted mt-2 d-block text-end')
    ])
