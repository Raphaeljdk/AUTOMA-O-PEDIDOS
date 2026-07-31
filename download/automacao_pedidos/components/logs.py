# components/logs.py
import os
import dash
from dash import dcc, html, Input, Output, callback
import dash_bootstrap_components as dbc
from datetime import datetime, timedelta

BASE_DIR = os.path.dirname(os.path.dirname(__file__))
LOG_FILE = os.path.join(BASE_DIR, 'logs', 'aplicacao.log')


def create_log_layout():
    return html.Div([
        dbc.Row([
            dbc.Col(html.H4('Sistema de Logs', className='mb-3'))
        ]),
        dbc.Card([
            dbc.CardBody([
                dbc.Row([
                    dbc.Col([
                        html.Label('Nível', className='form-label mb-1 small fw-bold'),
                        dcc.Dropdown(
                            id='log-filter-level',
                            options=[
                                {'label': 'Todos', 'value': 'all'},
                                {'label': 'INFO', 'value': 'INFO'},
                                {'label': 'WARNING', 'value': 'WARNING'},
                                {'label': 'ERROR', 'value': 'ERROR'},
                            ],
                            value='all', clearable=False
                        )
                    ], width=3),
                    dbc.Col([
                        html.Label('Período', className='form-label mb-1 small fw-bold'),
                        dcc.Dropdown(
                            id='log-filter-date',
                            options=[
                                {'label': 'Última Hora', 'value': '1h'},
                                {'label': 'Últimas 24h', 'value': '24h'},
                                {'label': 'Últimos 7 dias', 'value': '7d'},
                                {'label': 'Tudo', 'value': 'all'},
                            ],
                            value='24h', clearable=False
                        )
                    ], width=3),
                    dbc.Col([
                        html.Label('Buscar', className='form-label mb-1 small fw-bold'),
                        dbc.Input(
                            id='log-filter-search',
                            placeholder='Buscar nos logs...',
                            type='text'
                        )
                    ], width=4),
                    dbc.Col([
                        html.Label('&nbsp;', className='form-label mb-1'),
                        dbc.ButtonGroup([
                            dbc.Button('Exportar', id='btn-export-logs', color='outline-primary', size='sm'),
                            dbc.Button('Limpar Tela', id='btn-clear-logs', color='outline-danger', size='sm'),
                        ])
                    ], width=2, style={'paddingTop': '26px'})
                ]),
                html.Hr(),
                html.Div(
                    id='log-content',
                    style={
                        'height': '500px', 'overflowY': 'auto',
                        'backgroundColor': '#1a1a2e', 'color': '#e0e0e0',
                        'padding': '16px', 'borderRadius': '8px',
                        'fontFamily': '"Fira Code", Consolas, monospace',
                        'fontSize': '12px', 'whiteSpace': 'pre-wrap',
                        'lineHeight': '1.6'
                    }
                )
            ])
        ], className='shadow-sm'),
        dcc.Interval(id='log-interval', interval=3000, n_intervals=0)
    ])


def register_log_callbacks(app):
    @app.callback(
        Output('log-content', 'children'),
        [
            Input('log-filter-level', 'value'),
            Input('log-filter-date', 'value'),
            Input('log-filter-search', 'value'),
            Input('log-interval', 'n_intervals'),
            Input('btn-clear-logs', 'n_clicks')
        ]
    )
    def update_logs(level, date_filter, search, n, btn_clear):
        if not os.path.exists(LOG_FILE):
            return html.Code('Nenhum log encontrado. Execute alguma ação para gerar logs.',
                             style={'color': '#718096'})

        try:
            with open(LOG_FILE, 'r', encoding='utf-8') as f:
                lines = f.readlines()
        except Exception:
            return html.Code('Erro ao ler arquivo de log.')

        lines = [l.rstrip() for l in lines if l.strip()]

        # Filtro por nível
        if level != 'all':
            lines = [l for l in lines if f' - {level} - ' in l]

        # Filtro por data
        if date_filter != 'all':
            horas = {'1h': 1, '24h': 24, '7d': 168}
            h = horas.get(date_filter, 24)
            cutoff = datetime.now() - timedelta(hours=h)
            filtered = []
            for l in lines:
                try:
                    ts_str = l[:19]
                    ts = datetime.strptime(ts_str, '%Y-%m-%d %H:%M:%S')
                    if ts >= cutoff:
                        filtered.append(l)
                except (ValueError, IndexError):
                    filtered.append(l)
            lines = filtered

        # Busca
        if search:
            s = search.lower()
            lines = [l for l in lines if s in l.lower()]

        # Últimos 500
        lines = lines[-500:]

        # Colorir por nível
        colored = []
        for l in lines:
            if ' - ERROR - ' in l:
                color = '#fc8181'
            elif ' - WARNING - ' in l:
                color = '#f6e05e'
            elif ' - INFO - ' in l:
                color = '#a0aec0'
            else:
                color = '#e0e0e0'
            colored.append(html.Div(l, style={'color': color, 'padding': '1px 0'}))

        return colored
